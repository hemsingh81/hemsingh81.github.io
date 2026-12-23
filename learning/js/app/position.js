/* Back, Forward and "go on where you stopped" */
import { app } from "lab/state";
import { store, detail } from "lab/core";
import { touch } from "lab/progress";
import { LabStudy } from "lab/lesson-page";

/* ---------- Back and Forward come back to where you were reading ---------- */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
let saveT;
const saveY = () => { try { history.replaceState({ ...(history.state || {}), y: Math.round(detail.scrollTop), pt: LabStudy.partNow() }, ""); } catch (e) { /* rate-limited */ } };
detail.addEventListener("scroll", () => { clearTimeout(saveT); saveT = setTimeout(saveY, 250); }, { passive: true });
// Reading progress: a thin bar under the top bar, "Continue reading" on the overview, and read at the end
const rbar = document.createElement("div");
rbar.className = "read-bar";
rbar.innerHTML = "<span></span>";
document.querySelector(".lab-top").append(rbar);
let touchT, mark = () => {};
const onRead = () => {
  const max = detail.scrollHeight - detail.clientHeight;
  const pn = app.shown && detail.querySelector(".pane"), in1 = app.shown && max > 200 ? Math.min(1, detail.scrollTop / max) : 0, p = pn && pn.through ? pn.through(in1) : in1;
  rbar.firstChild.style.width = `${Math.round(p * 100)}%`;
  if (!app.shown || !detail.querySelector(".prose svg, .prose p:not(.note-loading)")) return;
  const slug = app.shown;
  clearTimeout(touchT);
  mark = () => {
    mark = () => {}; clearTimeout(touchT);
    if (slug !== app.shown || p <= 0.02) return;
    const top = detail.getBoundingClientRect().top + 140;
    let h = "";
    for (const el of detail.querySelectorAll(".prose h2, .prose h3")) { if (el.getBoundingClientRect().top > top) break; h = el.textContent.trim(); }
    touch(slug, p, h, in1);
  };
  touchT = setTimeout(() => mark(), 400);
};
detail.addEventListener("scroll", onRead, { passive: true });
window.addEventListener("hashchange", () => setTimeout(onRead, 50));
document.addEventListener("click", (e) => { if (e.target.closest("a[href^='#']")) { clearTimeout(saveT); saveY(); } }, true);

// You leave the tab, the app or the page: save the exact place now
const keepNow = () => {
  clearTimeout(saveT); saveY(); onRead(); mark();
  try { sessionStorage.setItem("lab-y", JSON.stringify({ h: location.hash, y: history.state.y, pt: history.state.pt })); } catch (e) { /* private mode */ }
  if (/^#(mock|labs|practise)(\/|$)/.test(location.hash)) store.set("lab-last", { h: location.hash, t: document.title.split(" | ")[0], at: Date.now() });
  else if (app.shown) store.set("lab-last", null);
};
document.addEventListener("visibilitychange", () => { if (document.hidden) keepNow(); });
window.addEventListener("pagehide", keepNow);
