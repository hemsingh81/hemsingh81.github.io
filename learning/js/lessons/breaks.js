/* Breaks: a reminder to stand up after 25 minutes, and "I'm sleepy" with something active to do */
import { esc, store, detail } from "lab/core";
import { films, practice } from "lab/extras";
import { openLesson } from "lab/lesson-page";

/* ---------- Stand up after 25 minutes ---------- */
const SIT = 25 * 60, WALK = 180;
let sat = store.get("lab-sit", { s: 0, t: 0 }), moved = Date.now(), wait = 0;
if (Date.now() - sat.t > 6e5) sat.s = 0;          // away for ten minutes: that was a break
export const restDue = () => store.get("lab-rest", 1) && sat.s >= SIT + wait && !document.querySelector(".st-rest");
["pointerdown", "keydown", "wheel", "touchmove"].forEach((e) => document.addEventListener(e, () => { moved = Date.now(); }, { passive: true }));
export const speaking = () => !!(window.LabReader && LabReader.playing && LabReader.playing());
const busy = () => /^#(mock|labs)\/./.test(location.hash) || !!document.querySelector(".film:not([hidden]), dialog[open]");
setInterval(() => {
  const now = Date.now();
  if (document.querySelector(".st-rest.on")) return;
  if (!document.hidden && location.hash.length > 1 && (now - moved < 12e4 || speaking())) { sat.s += 15; sat.t = now; store.set("lab-sit", sat); }
  else if (now - sat.t > 6e5 && sat.s) { sat = { s: 0, t: now }; wait = 0; store.set("lab-sit", sat); }
  // In a lesson it waits for the end, but not longer than ten minutes
  { const m = openLesson(); if (restDue() && !busy() && (!m || !m.on() || sat.s >= SIT + wait + 600)) rest(); }
}, 15000);
const chime = () => { try { const c = new AudioContext(); [660, 880].forEach((f, j) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + j * 0.25; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.7); }); setTimeout(() => c.close(), 1600); } catch (e) { /* no sound */ } };
export const rest = (now = false) => {
  document.querySelectorAll(".st-rest").forEach((e) => e.remove());
  const b = document.createElement("div"); b.className = "st-rest"; b.setAttribute("role", "status");
  let timer = 0;
  const end = (s, more) => { clearInterval(timer); b.remove(); sat = { s, t: Date.now() }; wait = more; store.set("lab-sit", sat); };
  const walk = () => {
    if (window.LabReader) LabReader.pause();
    b.classList.add("on"); const till = Date.now() + WALK * 1000;
    b.innerHTML = `<p><b class="st-time" aria-hidden="true">3:00</b><span>Stand up and walk a little. Drink some water and look out of the window.</span></p><div><button type="button" data-r="end">I'm back</button></div>`;
    timer = setInterval(() => {
      const left = Math.max(0, Math.round((till - Date.now()) / 1000));
      b.querySelector(".st-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (!left) { clearInterval(timer); chime(); b.querySelector("p span").textContent = "Welcome back. Ready for the next lesson?"; b.querySelector("button").textContent = "Go on"; }
    }, 500);
  };
  b.innerHTML = `<p><b aria-hidden="true">🚶</b><span><strong>You've been learning for ${Math.round(sat.s / 60)} minutes.</strong> Walk for 3 minutes, then go on fresh.</span></p><div><button type="button" class="btn-go" data-r="walk">Start 3 minutes</button><button type="button" data-r="later">In 10 minutes</button><button type="button" class="st-link" data-r="never">Don't remind me again</button></div><button type="button" class="st-x" data-r="close" aria-label="Close">✕</button>`;
  b.addEventListener("click", (e) => { const r = (e.target.closest("[data-r]") || { dataset: {} }).dataset.r; if (r === "walk") walk(); else if (r === "later") end(sat.s, sat.s - SIT + 600); else if (r === "end" || r === "close") end(0, 0);
    else if (r === "never") {
      store.set("lab-rest", 0); end(0, 0);
      b.innerHTML = `<p><b aria-hidden="true">✓</b><span>No more reminders. You can switch them on again in <a href="#me">My learning</a>.</span></p>`;
      document.body.append(b); setTimeout(() => b.remove(), 7000);
    } });
  document.body.append(b); if (now) walk();
};

/* ---------- "I'm sleepy" ---------- */
export const sleepy = async () => {
  const m = openLesson(); if (!m) return;
  if (window.LabReader) LabReader.pause();
  const pick = await practice().then((p) => p.suggest(m.x.slug)).catch(() => ({})), film = films().find((f) => f.x === m.x);
  const d = document.createElement("dialog"); d.className = "st-dlg"; d.setAttribute("aria-label", "Something active");
  const row = (a, i, t, s) => `<button type="button" data-a="${a}"><i aria-hidden="true">${i}</i><span><b>${t}</b>${s}</span></button>`;
  d.innerHTML = `<h2>Sleepy? Do something, don't only read</h2><p>Choose one. Your place in this chapter is kept.</p><div>
    ${row("walk", "🚶", "Walk for 3 minutes", "I count the time and call you back.")}
    ${pick.mock ? row("mock", "🎤", "Answer one interview question aloud", esc(pick.mock.title)) : ""}
    ${pick.lab ? row("lab", "🛠", "Repair some code", `${esc(pick.lab.title)} · ${pick.lab.min} min`) : ""}
    ${film ? row("film", "🎬", "Watch a short film", `${esc(film.title)} · ${film.min} min`) : ""}
    ${row("aloud", "🗣", "Read the next lines aloud yourself", "Switch the voice off and be the teacher.")}</div>
    <p class="st-nap">Still very tired? Then stop for today, or sleep for 10 minutes. A tired hour teaches you little.</p>
    <button type="button" class="st-x" data-a="close" aria-label="Close">✕</button>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => {
    if (e.target === d) return d.close();
    const a = (e.target.closest("[data-a]") || { dataset: {} }).dataset.a; if (!a) return;
    d.close();
    if (a === "walk") rest(true);
    else if (a === "film") { const f = detail.querySelector(`.film-btn[data-slug="${film.id}"]`); if (f) f.click(); }
    else if (a === "mock" || a === "lab") { back = { slug: m.x.slug, title: m.x.title }; location.hash = a === "mock" ? `#mock/${pick.mock.id}` : `#labs/${pick.lab.id}`; }
  });
};
// The way back from a lab or an interview to the chapter
let back = null; const pill = document.createElement("a"); pill.className = "st-back"; pill.hidden = true; document.body.append(pill);
addEventListener("hashchange", () => {
  const away = back && /^#(mock|labs)\b/.test(location.hash); pill.hidden = !away;
  if (away) { pill.href = `#${back.slug}`; pill.textContent = `‹ Back to ${back.title}`; } else back = null;
});
