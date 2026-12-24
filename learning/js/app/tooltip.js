/* A quick hint beside a button that shows only an icon (and beside every button of the player), with the mouse or the Tab key.
   The words are the button's own title or aria-label. The bulbs have a box of their own (js/app/highlights.js) */
const tip = document.createElement("div");
tip.className = "tip"; tip.popover = "manual"; tip.setAttribute("aria-hidden", "true"); document.body.append(tip);
let at = null, timer = 0, last = 0, top = 0;

const wordsOf = (el) => el.title || el.dataset.tip || el.getAttribute("aria-label") || "";
const wants = (el) => el && !el.matches(".sec-ex") && wordsOf(el) && (el.closest(".player") || !/[\p{L}\p{N}]/u.test(el.innerText));
const put = () => {
  tip.textContent = wordsOf(at);
  const b = at.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, up = b.top - h - 8;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2))}px`;
  tip.style.top = `${up > 8 ? up : b.bottom + 8}px`;
};
// The browser's own slow hint must not come too: the title waits in data-tip, also when the page sets it again
const take = () => { if (at && at.title) { at.dataset.tip = at.title; at.removeAttribute("title"); if (tip.matches(":popover-open")) put(); } };
const watch = new MutationObserver(take);
const hide = () => {
  clearTimeout(timer); watch.disconnect();
  if (at && at.dataset.tip) { if (!at.title) at.title = at.dataset.tip; delete at.dataset.tip; }
  if (tip.matches(":popover-open")) { tip.hidePopover(); last = Date.now(); }
  at = null;
};
const show = (el) => {
  if (el === at) return;
  hide(); if (!wants(el)) return;
  at = el; top = el.getBoundingClientRect().top; take(); watch.observe(el, { attributes: true, attributeFilter: ["title"] });
  timer = setTimeout(() => { if (!at || !at.isConnected) return hide(); tip.showPopover(); put(); }, Date.now() - last < 400 ? 0 : 250);
};
const SPOT = "button, a, summary, .pl-awake";
if (tip.showPopover) {
  document.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") show(e.target.closest(SPOT)); });
  document.documentElement.addEventListener("pointerleave", hide);
  document.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) show(e.target.closest(SPOT)); });
  document.addEventListener("focusout", hide);
  document.addEventListener("pointerdown", () => { clearTimeout(timer); if (tip.matches(":popover-open")) tip.hidePopover(); });
  document.addEventListener("scroll", () => { if (at && Math.abs(at.getBoundingClientRect().top - top) > 4) hide(); }, { capture: true, passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
}
