/* Shows on a screenshot what the voice explains: a frame around the setting, the rest a little darker, and the picture comes closer when its text is small.
   The places come from shots/places.json (written by .claude/skills/screen-marks): { picture: { name of the field: "x y w h" } }, thousandths of the picture.
   Without the voice: point at a line of the list, and its place is shown */
import { V } from "lab/core";
import { shared } from "lab/voice-state";

let all = null, on = null; const known = new WeakMap();                    // known: line of the list → { img, name }
const places = () => (all = all || fetch(`shots/places.json?v=${V}`).then((r) => r.json()).catch(() => { all = null; return {}; }));
let table = {}; const idOf = (img) => (img.getAttribute("src").match(/shots\/([\w-]+)\./) || [])[1];
const nameOf = (li) => (li.querySelector("strong") || li).textContent.trim();

const lens = (img) => {
  const old = img.closest(".shot-lens"); if (old) return old;
  const cam = document.createElement("span"), l = document.createElement("span"); cam.className = "shot-cam"; l.className = "shot-lens";
  img.before(cam); l.append(img); cam.append(l); return l;
};
export const unframe = () => { if (!on) return; on.l.style.transform = ""; on.f.remove(); on.li.classList.remove("shot-said"); on = null; };
/** Frame the setting of this line. → its frame on the screen, or null when the line has no place on a picture */
export const frame = (li) => {
  const k = li && known.get(li), at = k && (table[idOf(k.img)] || {})[k.name]; if (!at || !k.img.isConnected) return null;
  if (on && on.li === li) return on.f;
  const l = lens(k.img), [x, y, w, h] = at.split(" ").map((v) => v / 10), same = on && on.l === l, f = same ? on.f : document.createElement("i");
  if (on && !same) unframe(); if (same) on.li.classList.remove("shot-said"); else { f.className = "shot-frame"; f.setAttribute("aria-hidden", "true"); l.append(f); }
  f.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
  const small = (k.img.naturalWidth || k.img.width) / (k.img.clientWidth || 1), zoom = Math.max(1, Math.min(2, 1.1 * small, 85 / w, 85 / h));    // as near as its text needs, the frame stays whole
  l.style.transformOrigin = `${x + w / 2}% ${y + h / 2}%`; l.style.transform = zoom > 1.08 ? `scale(${zoom.toFixed(2)})` : "";
  li.classList.add("shot-said"); on = { li, l, f }; return f;
};
export const markable = (img, lines) => {
  places().then((t) => { table = t; });
  lines.forEach((li) => {
    known.set(li, { img, name: nameOf(li) });
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !(shared.playing && shared.playing())) frame(li); });
    li.addEventListener("pointerleave", () => { if (on && on.li === li && !(shared.playing && shared.playing())) unframe(); });
    li.addEventListener("click", () => { if (!(shared.playing && shared.playing())) frame(li); });
  });
};
shared.frame = (node) => { const e = node && (node.nodeType === 1 ? node : node.parentElement); return frame(e && e.closest("li")); };
shared.unframe = unframe;
