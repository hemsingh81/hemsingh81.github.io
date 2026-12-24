"""Teaches the small language model of the voice control and writes js/voice/brain/brain.bin (about 2.3 MB).
Two bigger open models learn teach.txt first; then they teach the tiny one, which runs in the browser.
  python3 -m venv /tmp/brain && /tmp/brain/bin/pip install torch transformers tokenizers safetensors numpy
  /tmp/brain/bin/python learning/tools/voice-brain/train.py        (about 7 minutes on a Mac; downloads the open models once)
Usual result: 82 to 87 % of new sentences for the tiny model alone. Keep the old brain.bin when a new one is worse.
Then: node learning/tools/check-commands.mjs   and   node learning/tools/check-commands.mjs site"""
import json, os, random, re, struct, sys, glob, numpy as np, torch
from huggingface_hub import hf_hub_download
from safetensors.numpy import load_file
from tokenizers import Tokenizer
from transformers import AutoModel, AutoTokenizer
HERE = os.path.dirname(os.path.abspath(__file__)); LAB = os.path.join(HERE, "..", ".."); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(LAB, "js/voice/brain/brain.bin")
random.seed(1); np.random.seed(1); torch.manual_seed(1); dev = "mps" if torch.backends.mps.is_available() else "cpu"
norm = lambda s: re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]+", " ", s.lower().replace("’", "'"))).strip()
def load(f):
    out, w = [], ""
    for l in open(os.path.join(HERE, f), encoding="utf8"):
        m = re.fullmatch(r"\[(.+)\]", l.strip())
        if m: w = m[1]
        elif w and not l.startswith("#"): out += [(w, norm(s)) for s in l.split("|") if s.strip()]
    return list(dict.fromkeys(out))
teach = load("teach.txt"); known = {s for _, s in teach}; test = [x for x in load("test.txt") if x[1] not in known]
L = sorted({w for w, _ in teach}); ix = {l: i for i, l in enumerate(L)}
NEAR = [{"open", "search"}, {"sleepy", "rest"}]
def report(name, P, D):
    n = right = sure = good = wrong = none = 0
    for p, (w, _) in zip(P, D):
        g, c = L[int(p.argmax())], float(p.max()); ok = g == w or any(g in x and w in x for x in NEAR)
        if w == "none": none += 1; wrong += g != "none" and c >= .5; continue
        n += 1; right += ok
        if c >= .5 and g != "none": sure += 1; good += ok
    print(f"{name}: right {100*right/n:.1f}% of {n} new sentences; when sure, right {100*good/max(1,sure):.1f}%; talk taken as a command {wrong} of {none}", flush=True)
# Sentences of the lessons: they are no commands
site = set()
for f in glob.glob(os.path.join(LAB, "notes/*.md")) + glob.glob(os.path.join(LAB, "explain/*.json")):
    for s in re.split(r"(?<=[.!?:;])\s+|\n|\|", open(f, encoding="utf8").read()):
        s = norm(s)
        if 4 <= len(s.split()) <= 16 and re.search("[a-z]{3}", s): site.add(s)
site = random.sample(sorted(site), 12000)
WHY = ["i have a meeting", "my boss is here", "somebody is at the door", "my phone is ringing", "i am in a hurry", "my eyes hurt", "i am tired", "the baby is sleeping", "the fan is making noise", "i have an interview tomorrow", "i already know it", "i was not listening", "i am eating", "my hands are busy", "i am in the office", "i am writing notes", "i am on the train", "i did this yesterday", "this is boring"]
OH = ["hmm", "hmm wait", "oh", "sorry", "listen", "arey"]
real = [x for x in teach if x[0] != "none"]; A = teach + [("none", s) for s in site[:900]] + [("none", y) for y in WHY if y not in ("i am tired", "this is boring")] * 2
for _ in range(1300):
    w, s = random.choice(real); y = random.choice(WHY + OH); A.append((w, f"{y} {s}" if y in OH else random.choice([f"{y} so {s}", f"{y} {s}", f"{s} {y}", f"{s} because {y}"])))
class Big(torch.nn.Module):
    def __init__(s, name):
        super().__init__(); s.b = AutoModel.from_pretrained(name); s.h = torch.nn.Linear(s.b.config.hidden_size, len(L)); s.d = torch.nn.Dropout(.1)
    def forward(s, t):
        o = s.b(input_ids=t.input_ids, attention_mask=t.attention_mask).last_hidden_state; m = t.attention_mask[..., None].float(); return s.h(s.d((o * m).sum(1) / m.sum(1)))
def tune(name, ep):
    tok, m = AutoTokenizer.from_pretrained(name), Big(name).to(dev); opt = torch.optim.AdamW([{"params": m.b.parameters(), "lr": 1e-4}, {"params": m.h.parameters(), "lr": 3e-3}], weight_decay=.01)
    steps = ep * (len(A) // 32 + 1); sch = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, s / 50) * max(.02, 1 - s / steps)); loss = torch.nn.CrossEntropyLoss(label_smoothing=.05); idx = list(range(len(A)))
    for _ in range(ep):
        random.shuffle(idx); m.train()
        for k in range(0, len(idx), 32):
            b = idx[k:k + 32]; S = [" ".join(x for x in A[i][1].split() if len(x) < 4 or random.random() > .07) or A[i][1] for i in b]
            l = loss(m(tok(S, padding=True, truncation=True, max_length=40, return_tensors="pt").to(dev)), torch.tensor([ix[A[i][0]] for i in b]).to(dev)); opt.zero_grad(); l.backward(); opt.step(); sch.step()
    m.eval(); return tok, m
def ask(big, S):
    out = []
    with torch.no_grad():
        for k in range(0, len(S), 64): out.append(torch.softmax(big[1](big[0](S[k:k + 64], padding=True, truncation=True, max_length=40, return_tensors="pt").to(dev)), 1).cpu())
    return torch.cat(out)
bigs = [tune("sentence-transformers/all-MiniLM-L6-v2", 12), tune("BAAI/bge-small-en-v1.5", 10)]
both = lambda S: sum(ask(b, S) for b in bigs) / 2
report("the two teachers", both([s for _, s in test]), test)
# Many more ways to say it, for the tiny one; the teachers say what each means
PRE = ["please", "hey", "ok", "okay", "yaar", "can you", "could you please", "i want to", "i want you to", "now", "so", "maybe", "just", "kindly", "bhai", "actually", "let us", "you should", "hey please", "i think", "um", "the"]
SUF = ["please", "now", "yaar", "for me", "na", "quickly", "ok", "again please", "a bit", "thanks", "if you can", "right now", "kind of thing"]
def other(s):
    w = s.split()
    if random.random() < .3 and len(w) > 2: w.pop(random.randrange(len(w)))
    if random.random() < .4: w = random.choice(PRE).split() + w
    if random.random() < .25: w += random.choice(SUF).split()
    if random.random() < .12 and len(w) > 3: i = random.randrange(len(w) - 1); w[i], w[i + 1] = w[i + 1], w[i]
    if random.random() < .12: i = random.randrange(len(w)); w.insert(i, w[i])
    return " ".join(w)
cmd = [s for _, s in real]; U = [s for _, s in A] + [other(s) for _ in range(9) for s in cmd] + site[:3500]
for _ in range(9000): a, b = random.choice(cmd).split(), random.choice(cmd).split(); U.append(" ".join(a[:random.randint(1, len(a))] + b[random.randrange(len(b)):])[:90])
U = list(dict.fromkeys(U)); Y = both(U); gold = {s: ix[w] for w, s in A}
for i, s in enumerate(U):
    if s in gold: Y[i] *= .4; Y[i, gold[s]] += .6
P2 = "minishlab/potion-base-2M"; tok = Tokenizer.from_file(hf_hub_download(P2, "tokenizer.json")); E = torch.tensor(list(load_file(hf_hub_download(P2, "model.safetensors")).values())[0]).float(); E /= E.norm(dim=1).mean(); d, H = E.shape[1], 160
class Tiny(torch.nn.Module):
    def __init__(s):
        super().__init__(); s.e = torch.nn.Embedding.from_pretrained(E.clone(), freeze=False); s.a = torch.nn.Linear(d * 3, H); s.b = torch.nn.Linear(H, len(L)); s.d = torch.nn.Dropout(.15)
    def forward(s, B):
        n = max(len(b) for b in B); T = torch.zeros(len(B), n, dtype=torch.long); M = torch.zeros(len(B), n)
        for i, b in enumerate(B): T[i, :len(b)] = torch.tensor(b); M[i, :len(b)] = 1
        e = s.e(T) * M[..., None]; q = M.sum(1, keepdim=True).sqrt()          # all words, neighbours, and the later words
        x = torch.cat([e.sum(1) / q, (e[:, :-1] * e[:, 1:]).sum(1) if n > 1 else torch.zeros(len(B), d), (e * (torch.arange(n) / 8.).clamp(max=1)[None, :, None]).sum(1) / q], 1)
        return s.b(s.d(torch.nn.functional.gelu(s.a(x), approximate="tanh")))
enc = lambda s: tok.encode(s, add_special_tokens=False).ids or [100]
X = [enc(s) for s in U]; order = list(range(len(U))); random.shuffle(order); held, rest = order[:2500], order[2500:]
def tiny(seed):
    random.seed(seed); torch.manual_seed(seed); m = Tiny(); opt = torch.optim.AdamW([{"params": m.e.parameters(), "lr": 2e-3, "weight_decay": 0}, {"params": [*m.a.parameters(), *m.b.parameters()], "lr": 3e-3, "weight_decay": 1e-2}]); idx, mean, n = list(rest), None, 0
    for e in range(26):
        random.shuffle(idx); m.train()
        for k in range(0, len(idx), 128): b = idx[k:k + 128]; l = -(Y[b] * torch.log_softmax(m([X[i] for i in b]), 1)).sum(1).mean(); opt.zero_grad(); l.backward(); opt.step()
        for g in opt.param_groups: g["lr"] *= .9
        if e > 17: n += 1; s = m.state_dict(); mean = {k: v.clone() for k, v in s.items()} if mean is None else {k: mean[k] + (s[k] - mean[k]) / n for k in s}      # the mean of the last rounds is steadier
    m.load_state_dict(mean); m.eval()
    with torch.no_grad(): return float(-(Y[held] * torch.log_softmax(m([X[i] for i in held]), 1)).sum(1).mean()), seed, m
# Chance moves the result by a few points: three are trained, and sentences that were held back choose one (never test.txt)
m = min((tiny(s) for s in (1, 2, 3)), key=lambda x: x[0])[2]
m.eval()
with torch.no_grad(): report("the tiny model", torch.softmax(m([enc(s) for _, s in test]), 1), test)
# One file: words, their numbers in 8 bits, and the small net (read by js/voice/brain.js)
inv = [t for t, _ in sorted(tok.get_vocab().items(), key=lambda x: x[1])]; keep = [i for i, t in enumerate(inv) if re.fullmatch(r"(##)?[a-z0-9]+|'|\[UNK\]", t)]
W = m.e.weight.detach().numpy()[keep]; sc = np.abs(W).max(1); sc[sc == 0] = 1
head = json.dumps({"labels": L, "d": d, "h": H, "n": len(keep), "words": " ".join(inv[i] for i in keep)}).encode(); head += b" " * (-len(head) % 4)
fl = np.concatenate([sc / 127, *[p.detach().numpy().ravel() for p in (m.a.weight, m.a.bias, m.b.weight, m.b.bias)]]).astype("<f4")
with open(OUT, "wb") as f: f.write(struct.pack("<I", len(head)) + head + fl.tobytes() + np.round(W / sc[:, None] * 127).astype(np.int8).tobytes())
print(OUT, os.path.getsize(OUT) / 1e6, "MB")
