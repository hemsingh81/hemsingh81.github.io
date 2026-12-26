/**
 * Pictures of real service screens (learning/shots/). In a note: a line in bold with the name, the picture, a list "what to look at", a small line with the source.
 * "Test me" covers the name and the list: first remember which service it is and what you'd set there, then look.
 */
const eye = `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const LS = "lab-shot-test";
import { markable } from "lab/screen-marks";
let on = false; try { on = localStorage.getItem(LS) === "1"; } catch (e) {}

export function shots(prose) {
  const figs = [...prose.querySelectorAll(".figure > img[src*='shots/']")].map((img) => {
    const fig = img.parentElement; fig.classList.add("shot");
    const top = fig.parentElement.matches("p") ? fig.parentElement : fig, name = top.previousElementSibling, look = top.nextElementSibling;
    if (look && look.matches("ul, ol")) markable(img, [...look.children]);
    return { fig, img, parts: [name && name.matches("p") ? name : null, look && look.matches("ul, ol") ? look : null].filter(Boolean) };
  });
  if (!figs.length) return;
  const cover = (f, yes) => {
    f.fig.classList.toggle("covered", yes); f.parts.forEach((p) => { p.classList.toggle("shot-cover", yes); p.toggleAttribute("aria-hidden", yes); });
    f.show.hidden = !yes; f.img.alt = yes ? "Which service is this?" : f.alt;
  };
  const all = [];
  const setAll = (yes) => { on = yes; try { localStorage.setItem(LS, yes ? "1" : "0"); } catch (e) {} figs.forEach((f) => cover(f, yes)); all.forEach((b) => { b.setAttribute("aria-pressed", yes); b.title = yes ? "Show all names and notes again" : "Cover the names, and remember them yourself"; b.querySelector("span").textContent = yes ? "Show all" : "Test me"; }); };
  figs.forEach((f) => {
    f.alt = f.img.alt;
    f.show = document.createElement("button"); f.show.type = "button"; f.show.className = "shot-show"; f.show.textContent = "Which service is it? What would you set here? Tap to see";
    f.show.addEventListener("click", () => cover(f, false)); f.fig.append(f.show);
  });
  // One button at the first picture of each section
  const seen = new Set();
  figs.forEach((f) => {
    let h = f.fig; while (h && !/^H2$/.test(h.tagName)) h = h.previousElementSibling || h.parentElement;
    if (seen.has(h)) return; seen.add(h);
    const b = document.createElement("button"); b.type = "button"; b.className = "shot-test"; b.innerHTML = `${eye}<span></span>`;
    b.addEventListener("click", () => setAll(!on)); all.push(b);
    (f.parts[0] || f.fig).before(b);
  });
  setAll(on);
}
