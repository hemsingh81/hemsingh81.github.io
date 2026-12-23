/* The words you searched for, highlighted in the open page */
import { esc, icon, reEsc } from "lab/core";
import { enc, words, qNum, markRe } from "lab/search";

/* ---------- Search words highlighted in the open note, with a bar back to the results ---------- */
const unmark = (root) => root.querySelectorAll("mark.hit").forEach((m) => m.replaceWith(...m.childNodes));
const highlight = (root, query, noPhrase) => {
  const ws = qNum(query) != null ? [] : words(query);
  let re = markRe(ws);
  if (!re) return [];
  // Several words that also appear together: highlight the phrase, not every single word
  let usedPhrase = false;
  if (ws.length > 1 && !noPhrase) {
    const phrase = new RegExp(`(${ws.map(reEsc).join("\\s+")})`, "gi");
    if (phrase.test(root.textContent)) { re = phrase; usedPhrase = true; }
    phrase.lastIndex = 0;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement.closest(".figure, .mermaid, .toc, mark, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((n) => {
    if (!re.test(n.data)) return;
    re.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    n.data.replace(re, (m, g, at) => {
      frag.append(n.data.slice(last, at));
      const mk = document.createElement("mark");
      mk.className = "hit";
      mk.textContent = m;
      frag.append(mk);
      last = at + m.length;
    });
    frag.append(n.data.slice(last));
    n.replaceWith(frag);
  });
  const marks = [...root.querySelectorAll("mark.hit")];
  // The phrase may only occur split across formatting; fall back to the single words
  return !marks.length && usedPhrase ? highlight(root, query, true) : marks;
};

export const searchBar = (pane, prose, query, section) => {
  pane.querySelector(".sbar")?.remove();
  unmark(prose);
  pane.dataset.q = query || "";
  pane.classList.toggle("has-sbar", !!query);
  if (!query) return;
  const marks = highlight(prose, query);
  const bar = document.createElement("div");
  bar.className = "sbar";
  bar.innerHTML = `<button type="button" class="sb-back">${icon("arrow-left")}<span>Back to results</span></button>
    <span class="sb-q">“${esc(query)}”</span>
    <span class="sb-n"></span>
    <button type="button" class="sb-prev" aria-label="Previous match">‹</button>
    <button type="button" class="sb-next" aria-label="Next match">›</button>
    <button type="button" class="sb-x" aria-label="Clear highlights">✕</button>`;
  pane.prepend(bar);
  const n = bar.querySelector(".sb-n");
  // Opened at a section: the first match from that heading on is the current one
  let cur = -1;
  const h = section && document.getElementById(section);
  if (h) cur = marks.findIndex((m) => h.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
  if (cur >= 0) marks[cur].classList.add("cur");
  const show = () => {
    n.textContent = !marks.length ? "no matches in the text" : cur >= 0 ? `${cur + 1} of ${marks.length}` : `${marks.length} match${marks.length === 1 ? "" : "es"}`;
  };
  const go = (d) => {
    if (!marks.length) return;
    marks[cur]?.classList.remove("cur");
    cur = (cur + d + marks.length) % marks.length;
    marks[cur].classList.add("cur");
    marks[cur].scrollIntoView({ block: "center" });
    show();
  };
  show();
  if (!marks.length) bar.querySelectorAll(".sb-n, .sb-prev, .sb-next").forEach((el) => el.remove());
  bar.querySelector(".sb-prev")?.addEventListener("click", () => go(-1));
  bar.querySelector(".sb-next")?.addEventListener("click", () => go(1));
  bar.querySelector(".sb-x").addEventListener("click", () => {
    history.replaceState({ ...(history.state || {}), q: null }, "");
    searchBar(pane, prose, null);
  });
  bar.querySelector(".sb-back").addEventListener("click", () => {
    if ((history.state || {}).fromSearch) history.back();
    else location.hash = `#search/${enc(query)}`;
  });
};
