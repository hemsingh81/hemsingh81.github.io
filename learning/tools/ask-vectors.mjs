// Works out the meanings of the answer books ahead, so that the page can talk after a second or two instead of ten.
// Run it after every change in learning/explain/ask/. It needs the package once, in any folder outside the site:
//   npm i --prefix /tmp/ask @huggingface/transformers && node learning/tools/ask-vectors.mjs /tmp/ask
// check: only looks if every book has fresh meanings (publish.sh does that)
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";
import { pathToFileURL } from "url";
import { createRequire } from "module";
const dir = new URL("../explain/ask/", import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const { makeBook, stamp } = await import("data:text/javascript;base64," + readFileSync(new URL("../js/voice/ask-find.js", import.meta.url)).toString("base64"));
const only = process.argv[2] === "check"; let run = null, old = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "common.json")) {
  const s = makeBook([...json(f), ...json("common.json")]).sentences, out = new URL(f.replace(".json", ".bin"), dir), h = stamp(s);
  if (existsSync(out)) { const b = readFileSync(out); if (b.length === 4 + s.length * 384 && b.readUInt32BE(0) === h) { console.log(f, "is fresh"); continue; } }
  if (only) { console.log(`✗ ${f} was changed: run learning/tools/ask-vectors.mjs`); old = 1; continue; }
  if (!run) { const T = await import(pathToFileURL(createRequire(process.argv[2] + "/x.js").resolve("@huggingface/transformers")).href), e = await T.pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "int8" }); run = async (l) => (await e(l, { pooling: "mean", normalize: true })).tolist(); }
  const b = Buffer.alloc(4 + s.length * 384); b.writeUInt32BE(h, 0);
  for (let k = 0; k < s.length; k += 24) (await run(s.slice(k, k + 24))).forEach((v, j) => v.forEach((x, i) => b.writeInt8(Math.max(-127, Math.min(127, Math.round(x * 127))), 4 + (k + j) * 384 + i)));
  writeFileSync(out, b); console.log(f, s.length, "sentences,", b.length, "bytes");
}
process.exit(old);
