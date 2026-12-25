#!/usr/bin/env python3
"""Write learning/meaning.bin: what every section of the site is about, as 128 small numbers, so that search and voice find it by meaning
("stop charging twice" -> idempotency). publish.sh runs it after build-search-index.py; the rows are the rows of search-index.json.

  python3 -m venv .claude/meaning-venv && .claude/meaning-venv/bin/pip install onnxruntime tokenizers numpy huggingface_hub     (once)
  .claude/meaning-venv/bin/python learning/tools/build-meaning.py        only new and changed sections are read by the model

Without that folder nothing breaks: new sections are found by their words only, until this has run.
Model: all-MiniLM-L6-v2 (Apache-2.0), the same file as in the browser (js/voice/ask-worker.js). Its 384 numbers are pressed to 128:
the test questions gave the same results. The file: length of the header, header (JSON), middle and directions (float32), names of the
headings (uint32), numbers (int8)."""
import json, os, re, struct, sys, zlib
import numpy as np
L = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(L, "meaning.bin"); KEYS = os.path.join(L, "tools", "meaning-keys.txt"); D = 128
MODEL, FILE = "Xenova/all-MiniLM-L6-v2", "onnx/model_int8.onnx"
key = lambda s: re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", re.sub(r"<[^>]+>", "", s.lower())))
crc = lambda s: zlib.crc32(s.encode())
def fnv(s):                                              # the same in ask.js
    h = 0x811c9dc5
    for c in s.encode(): h = ((h ^ c) * 0x01000193) & 0xffffffff
    return h
def texts():
    d = json.load(open(os.path.join(L, "search-index.json"), encoding="utf-8")); js = open(os.path.join(L, "js/data/courses.js"), encoding="utf-8").read(); ex = {}
    title = {m[1]: m[0] for m in re.findall(r'title: "([^"]+)"[^{}]*?md: "([^"]+)"', js)}
    for pi, _, h, s, _ in d["s"]:
        p = d["p"][pi]
        if p not in ex:
            f = os.path.join(L, "explain", p + ".json"); ex[p] = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}
        w = ex[p].get(key(h)); yield p, h, f"{title.get(p, p)}: {h}. {s}" + (" " + " ".join(w.split()[:45]) if isinstance(w, str) else "")      # the spoken explanation says it in daily words
def read(T):
    import onnxruntime as ort
    from huggingface_hub import hf_hub_download
    from tokenizers import Tokenizer
    tk = Tokenizer.from_file(hf_hub_download(MODEL, "tokenizer.json")); tk.enable_truncation(160); tk.enable_padding(); se = ort.InferenceSession(hf_hub_download(MODEL, FILE)); o = np.zeros((len(T), 384), np.float32); by = sorted(range(len(T)), key=lambda i: len(T[i]))
    for k in range(0, len(T), 32):
        l = by[k:k + 32]; e = tk.encode_batch([T[i] for i in l]); a = np.array([x.attention_mask for x in e], np.int64)
        h = se.run(None, {"input_ids": np.array([x.ids for x in e], np.int64), "attention_mask": a, "token_type_ids": np.zeros_like(a)})[0]; v = (h * a[..., None]).sum(1) / a.sum(1, keepdims=True); o[l] = v / np.linalg.norm(v, axis=1, keepdims=True)
        if k % 3200 == 0 and len(T) > 3000: print(k, "of", len(T), flush=True)
    return o
def main():
    R = list(texts()); ks = [f"{crc(t):08x}" for _, _, t in R]; old, mu, P, top = {}, None, None, 0
    if os.path.exists(OUT) and os.path.exists(KEYS):
        b = open(OUT, "rb").read(); n = struct.unpack("<I", b[:4])[0]; H = json.loads(b[4:4 + n]); at = 4 + n; mu = np.frombuffer(b, "<f4", 384, at); P = np.frombuffer(b, "<f4", 384 * D, at + 1536).reshape(D, 384); top = H["top"]
        V = np.frombuffer(b, np.int8, H["n"] * D, at + 1536 + 1536 * D + 4 * H["n"]).reshape(-1, D); old = {k: V[i] for i, k in enumerate(open(KEYS).read().split()) if V[i].any()}
    new = [i for i, k in enumerate(ks) if k not in old]; out = np.zeros((len(R), D), np.int8)
    for i, k in enumerate(ks):
        if k in old: out[i] = old[k]
    try: E = read([R[i][2] for i in new]) if new else None
    except ImportError: E = None; print(len(new), "new sections can be found by their words only: see the top of build-meaning.py")
    if P is None:
        if E is None: return print("no meaning.bin yet")
        mu = E.mean(0); P = np.linalg.svd((E - mu)[::4], full_matrices=False)[2][:D].astype(np.float32)
    if E is not None:
        x = (E - mu) @ P.T; x /= np.linalg.norm(x, axis=1, keepdims=True); top = top or float(np.abs(x).max()); out[new] = np.clip(np.round(x / top * 127), -127, 127)
    pages = []
    for p, _, _ in R:
        if not pages or pages[-1][0] != p: pages.append([p, 0])
        pages[-1][1] += 1
    head = json.dumps({"n": len(R), "d": D, "top": top, "pages": pages}, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
    b = struct.pack("<I", len(head)) + head + np.asarray(mu, "<f4").tobytes() + np.asarray(P, "<f4").tobytes() + np.array([fnv(key(h)) for _, h, _ in R], "<u4").tobytes() + out.tobytes()
    if not os.path.exists(OUT) or open(OUT, "rb").read() != b: open(OUT, "wb").write(b); open(KEYS, "w").write("\n".join(k if out[i].any() else "0" for i, k in enumerate(ks)) + "\n")
    print(len(R), "sections by meaning,", 0 if E is None else len(new), "new,", len(b) >> 10, "KB")
if __name__ == "__main__": main()
