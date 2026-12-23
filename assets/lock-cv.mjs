#!/usr/bin/env node
/* Locks the CV with a password:  node assets/lock-cv.mjs
   Reads the open files, which stay on this computer (cv/ is in .gitignore), and writes the locked ones:
     cv/notes/cv-*.md     -> learning/notes/cv.lock   (the CV chapters of the Learning Lab)
     cv/Hem_Singh_CV.pdf  -> assets/cv.lock           (the PDF, opened by cv.html)
   It asks for the password and never saves it. The file format is explained in assets/js/lock.js. */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { pbkdf2Sync, randomBytes, createCipheriv } from "node:crypto";
import { createInterface } from "node:readline";

const root = new URL("..", import.meta.url), at = (p) => new URL(p, root);
const ask = (q) => new Promise((ok) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl.question(q, (a) => { rl.close(); process.stdout.write("\n"); ok(a); });
  rl._writeToOutput = () => {};                     // don't show what is typed
});
let word = process.env.CV_WORD;
if (!word) { word = await ask("Password for the CV: "); if (word !== await ask("Once more: ")) { console.error("The two are not the same."); process.exit(1); } }
if (word.length < 8) { console.error("Use at least 8 characters."); process.exit(1); }

const times = +readFileSync(at("assets/js/lock.js"), "utf8").match(/TIMES = (\d+)/)[1];
const salt = randomBytes(16), key = pbkdf2Sync(word, salt, times, 32, "sha256");       // one salt: one password opens both files
const lock = (data, to) => {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  writeFileSync(at(to), Buffer.concat([salt, iv, c.update(data), c.final(), c.getAuthTag()])); console.log("locked", to);
};
const notes = Object.fromEntries(readdirSync(at("cv/notes")).filter((f) => /^cv-.*\.md$/.test(f)).map((f) => [f.slice(0, -3), readFileSync(at(`cv/notes/${f}`), "utf8")]));
lock(Buffer.from(JSON.stringify(notes)), "learning/notes/cv.lock");
lock(readFileSync(at("cv/Hem_Singh_CV.pdf")), "assets/cv.lock");
