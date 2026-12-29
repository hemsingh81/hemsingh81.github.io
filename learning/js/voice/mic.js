/* The 🎤 buttons: one in the bar at the top of every page, one in the settings of the player. The files of the voice control (listen.js and what it needs)
   are loaded when you press one, when a lesson plays, or when you had the microphone on last time. So a page opens fast for everybody else */
import { player, state } from "lab/player";
import { cfg } from "lab/voice-settings";

const can = !!(window.SpeechRecognition || window.webkitSpeechRecognition), make = (cls, row) => {
  const b = document.createElement("button"); b.type = "button"; b.className = cls; b.hidden = !can; b.innerHTML = row || "🎤<span> Hey</span>"; b.setAttribute("aria-pressed", "false"); if (row) return b;
  b.title = "Talk with the Learning Lab: ask anything, or say where to go"; b.setAttribute("aria-label", "Voice control"); return b;
};
export const buttons = [make("ear-btn pl-sw", '<span aria-hidden="true">🎤</span><span><b>Hey</b><small>Talk with the Learning Lab, without a mouse</small></span><i aria-hidden="true"></i>'), make("ear-btn ear-top-btn")];
player.querySelector(".pl-help").append(buttons[0]); document.querySelector(".lab-top .top-right").prepend(buttons[1]);
export const pressed = (on) => buttons.forEach((b) => b.setAttribute("aria-pressed", String(on)));

let there = null; const voice = () => there || (there = import("lab/listen").catch((e) => { there = null; throw e; }));
buttons.forEach((b) => b.addEventListener("click", async () => {
  b.setAttribute("aria-busy", "true"); try { (await voice()).toggle(); } catch (e) { b.title = "The voice control couldn't be loaded. Check your connection"; } b.removeAttribute("aria-busy");
}));
if (can && cfg.ear !== "off") {
  // The browser gives sound and microphone only after you touched the page
  const early = () => { if (cfg.ear === "on") voice(); }; ["pointerdown", "keydown"].forEach((n) => addEventListener(n, early, { once: true, passive: true }));
  const t = setInterval(() => { if (there) clearInterval(t); else if (state === "play" && cfg.ear !== "off") voice(); }, 1000);
}
