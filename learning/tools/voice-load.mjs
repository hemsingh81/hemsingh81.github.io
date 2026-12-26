// Loads the command files of the voice control without a browser
import { readFileSync } from "fs";
const read = (f) => readFileSync(new URL(`../js/voice/${f}.js`, import.meta.url), "utf8"), url = (s) => "data:text/javascript;base64," + Buffer.from(s).toString("base64");
const brain = url(read("brain"));
export const B = await import(brain);
export const V = await import(url(read("commands").replace('"lab/meaning"', JSON.stringify(url(read("meaning")))).replace('"lab/brain"', JSON.stringify(brain))));
if (!process.env.NOBRAIN) { const b = readFileSync(new URL("../js/voice/brain/brain.bin", import.meta.url)); B.setBrain(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
export const M = await import(url(read("meaning")));
// One line for a command, to compare it: "part 1", "speed -0.15", "open pattern map"
export const short = (c) => !c ? "-" : (c.do === "language" ? `language ${c.l}${c.on == null ? "" : c.on ? " on" : " off"}` : c.do === "scene" ? `scene ${c.by || (c.on ? "on" : "off")}` : c.do === "explain" && c.code ? "explain code" : c.do === "guess" ? "? " + short(c.c) : c.do === "speed" || ((c.do === "lesson" || c.do === "scroll") && (c.k != null || c.to != null)) ? `${c.do} ${c.by != null ? c.by : "=" + (c.k != null ? c.k : c.to)}` : c.do === "who" ? `who ${c.who} ${+c.on}` : c.do === "knew" ? `knew ${+c.yes}` : c.do === "theme" ? (c.dark == null ? "theme" : `theme ${c.dark ? "dark" : "light"}`) : /^(menu|focus|auto|numbers|awake)$/.test(c.do) ? `${c.do} ${c.on ? "on" : "off"}` : c.do === "explain" ? (c.fig ? "explain fig" : "explain") : [c.do, c.by ?? c.k ?? c.q ?? c.text ?? c.sort ?? c.to].filter((v) => v != null && v !== "").join(" ")) + (c.then ? " + " + c.then.map(short).join(" + ") : "");
