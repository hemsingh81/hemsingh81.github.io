/* Wide screens: a narrow diagram stands on the right, beside the text that follows it, so that no space is lost (css/wide.css).
   It moves only when it stays easy to read there, and when enough text follows to stand beside it */
const TEXT = /^(P|UL|OL|BLOCKQUOTE|H3|H4|PRE|DETAILS)$/;
export const placeFigures = (prose) => {
  const room = prose.clientWidth; if (!room) return;
  moveAll(prose, room);
  // Still wider than its box: it scrolls sideways, also with the arrow keys
  prose.querySelectorAll(".mermaid").forEach((d) => {
    if (!d.clientWidth) return;
    d.classList.toggle("wide", d.scrollWidth > d.clientWidth + 4);
    if (d.classList.contains("wide")) d.tabIndex = 0; else d.removeAttribute("tabindex");
  });
};
const sizeOf = (f, room) => {
  const v = f.querySelector(".mermaid svg").viewBox.baseVal, max = room * .48, w = Math.min(v.width + 40, max);
  return v.width && v.width * .72 + 40 <= max ? { w, high: v.height * (w - 40) / v.width + 40 } : null;
};
// Only small tables fit into half of the page
const stands = (e) => (TEXT.test(e.tagName) || e.tagName === "TABLE" && e.rows[0].cells.length < 4) && !e.matches(".figure, .box");
const moveAll = (prose, room) => {
  prose.querySelectorAll(":scope > :is(.beside, .by, .below)").forEach((e) => e.classList.remove("beside", "by", "below"));
  if (room < 900) return;
  const figs = [...prose.querySelectorAll(":scope > .figure:not(.box, .in3d)")].filter((f) => f.offsetHeight && f.querySelector(".mermaid svg"));
  // Measure first, then move: moving one changes the place of the others
  figs.map((f) => {
    const size = sizeOf(f, room); if (!size) return null;
    const tables = [];
    let text = 0, head = null, e = f.nextElementSibling;
    for (; e && stands(e); e = e.nextElementSibling) {
      if (!e.offsetHeight) continue;
      if (e.tagName === "H3" && text < size.high) head = { e, text };
      if (e.tagName === "TABLE" && text < size.high) tables.push(e);
      text += e.offsetHeight * (/^H/.test(e.tagName) ? 1 : 1.35) + 18;
    }
    // A big diagram or table comes next, below this one: its heading goes down with it
    const big = e && e.offsetHeight && (e.tagName === "TABLE" || figs.includes(e) && !sizeOf(e, room));
    const below = big && head && text < size.high ? head.e : null;
    return (below ? head.text : text) > size.high * .35 ? { f, w: size.w, tables, below } : null;
  }).filter(Boolean).map((p) => {
    p.f.style.setProperty("--fw", Math.round(p.w) + "px"); p.f.classList.add("beside");
    if (p.below) p.below.classList.add("below");
    p.tables.forEach((t) => t.classList.add("by"));
    return p;
  }).forEach((p) => {
    // Pushed far down by the diagram before it: then it stands alone, so that its own text stays with it
    if (p.f.previousElementSibling && p.f.getBoundingClientRect().top - p.f.previousElementSibling.getBoundingClientRect().bottom > 120) {
      [p.f, p.below, ...p.tables].forEach((e) => e && e.classList.remove("beside", "below", "by")); return;
    }
    const end = p.f.getBoundingClientRect().bottom; p.tables.forEach((t) => { if (t.getBoundingClientRect().top > end - 8) t.classList.remove("by"); });
  });
};
