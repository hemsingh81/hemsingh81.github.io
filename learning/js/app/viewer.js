/* Full-screen viewer for diagrams and pictures */
import { app } from "lab/state";
import { detail } from "lab/core";

/* ---------- Full-screen viewer for diagrams and images ---------- */
const zoomIcon = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;

export function figure(name, onZoom) {
  const fig = document.createElement("div");
  fig.className = "figure";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "zoom-btn";
  btn.innerHTML = `${zoomIcon}Enlarge`;
  btn.setAttribute("aria-label", `Open "${name}" full screen`);
  btn.addEventListener("click", () => (onZoom ? onZoom() : openViewer(fig.querySelector("img, svg"), name)));
  fig.appendChild(btn);
  return fig;
}

export const viewer = document.getElementById("viewer");
const stage = viewer.querySelector(".viewer-stage");
const inner = viewer.querySelector(".viewer-inner");
const pct = viewer.querySelector(".pct");
let scale = 1, natW = 0, natH = 0, lastFocus = null;

const apply = () => {
  const el = inner.firstElementChild;
  if (!el) return;
  el.style.minWidth = 0;
  el.style.width = Math.round(natW * scale) + "px";
  el.style.height = Math.round(natH * scale) + "px";
  pct.textContent = Math.round(scale * 100) + "%";
};
const fit = () => {
  // Fit to the screen width so text stays readable; tall diagrams scroll down
  const w = stage.clientWidth - 48;
  scale = Math.max(0.2, Math.min(w / natW, 2.5));
  apply();
};
const zoom = (f) => { scale = Math.min(6, Math.max(0.2, scale * f)); apply(); };

export function openViewer(src, name) {
  if (!src) return;
  const copy = src.cloneNode(true);
  if (src.tagName.toLowerCase() === "svg") {
    const vb = src.viewBox && src.viewBox.baseVal;
    natW = vb && vb.width ? vb.width : src.getBoundingClientRect().width;
    natH = vb && vb.height ? vb.height : src.getBoundingClientRect().height;
    copy.removeAttribute("style");
    copy.removeAttribute("width");
    copy.removeAttribute("height");
  } else {
    natW = src.naturalWidth || src.width;
    natH = src.naturalHeight || src.height;
  }
  inner.replaceChildren(copy);
  viewer.querySelector(".title").textContent = name;
  lastFocus = document.activeElement;
  viewer.hidden = false;
  fit();
  viewer.querySelector("[data-z=close]").focus();
}
const closeViewer = () => {
  viewer.hidden = true;
  inner.replaceChildren();
  (lastFocus && lastFocus.isConnected ? lastFocus : detail).focus({ preventScroll: true });
};

viewer.querySelector(".viewer-bar").addEventListener("click", (e) => {
  const z = e.target.closest("button")?.dataset.z;
  if (z === "in") zoom(1.25);
  else if (z === "out") zoom(0.8);
  else if (z === "fit") fit();
  else if (z === "real") { scale = 1; apply(); }
  else if (z === "close") closeViewer();
});
document.addEventListener("keydown", (e) => {
  if (viewer.hidden) return;
  if (e.key === "Tab") {                          // Tab stays inside the open window
    const b = [...viewer.querySelectorAll("button")], k = b.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1);
    e.preventDefault(); b[(k + b.length) % b.length].focus();
  } else if (e.key === "Escape") closeViewer();
  else if (e.key === "+" || e.key === "=") zoom(1.25);
  else if (e.key === "-") zoom(0.8);
  else if (e.key === "0") fit();
});
stage.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  zoom(e.deltaY < 0 ? 1.1 : 0.9);
}, { passive: false });
// Drag to move around a zoomed diagram
let drag = null;
stage.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "mouse") return;
  drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop };
  stage.classList.add("drag");
});
window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  stage.scrollLeft = drag.l - (e.clientX - drag.x);
  stage.scrollTop = drag.t - (e.clientY - drag.y);
});
window.addEventListener("pointerup", () => { drag = null; stage.classList.remove("drag"); });
window.addEventListener("resize", () => { if (!viewer.hidden) fit(); });

app.shown = null; app.hitPages = null;
