/* Colours for headings, boxes and diagrams */
/* ---------- Callouts: give each kind of box its own look ----------
   Labels already used in the notes ("War story:", "Boundary check:", "Mini-challenge:"...) pick a family. */
const CALLOUT = [
  ["why", "⚖️", "Why this, not that", /^why .+,? (and )?not .+\?$/i],
  ["story", "🔥", "Real story", /^(production )?war story|^real[- ]world (scenario|example)|^real[- ]life example|^the setting|^lesson\b|^what actually happened|example:$/i],
  ["plain", "💬", "In plain English", /plain[- ]english|^in one line|^the idea\b|^what it is\b|^the (everyday )?analogy|analogy\b|^picture this|^think of it/i],
  ["limits", "🚧", "Limits and exceptions", /boundary|^hard boundaries|^watch out|^avoid it when|^when not to|^ivory tower|^common mistake|exception|edge case|^gotcha|^caveat|where it breaks|^the catch|^red flags|^don't use it/i],
  ["challenge", "🧩", "Your turn", /mini-challenge|^try this|^quick check|^interview check|^your turn|^puzzle|^predict|^spot the bug/i],
  ["tip", "💡", "Tip", /^rule of thumb|tip$|^how to choose|^why it works|^remember|^key idea|^the rule\b|^use it when|^when to use/i],
];
// Special sections get a soft box; other headings take a colour in turn
const BOXES = { "h-learning-objectives": "goals", "h-check-your-knowledge": "quiz", "h-summary": "sum", "h-next-steps": "next", "h-words-you-need": "words", "h-in-short": "short" };
const ALERTS = { note: "ℹ️ Note", tip: "💡 Tip", important: "📌 Important", caution: "⚠️ Caution", warning: "🛑 Warning" };
export const colourSections = (prose) => {
  let n = -1;
  prose.querySelectorAll(":scope > h2").forEach((h) => {
    const els = [];
    for (let e = h.nextElementSibling; e && e.tagName !== "H2"; e = e.nextElementSibling) els.push(e);
    const box = BOXES[h.id];
    if (box) {
      els.unshift(h);
      els.forEach((e) => e.classList.add("box", "box-" + box));
      h.classList.add("box-first");
      els[els.length - 1].classList.add("box-last");
    } else {
      const hue = "t-" + (++n % 8);
      [h, ...els.filter((e) => e.tagName === "H3")].forEach((e) => e.classList.add(hue));
    }
  });
  // > [!NOTE] and friends
  prose.querySelectorAll("blockquote").forEach((bq) => {
    const p = bq.querySelector("p");
    const t = p && p.firstChild && p.firstChild.nodeType === 3 ? p.firstChild : null;
    const m = t && t.data.match(/^\[!(NOTE|TIP|IMPORTANT|CAUTION|WARNING)\]\s*/);
    if (!m) return;
    const kind = m[1].toLowerCase();
    t.data = t.data.slice(m[0].length);
    if (!p.textContent.trim() && !p.children.length) p.remove();
    bq.classList.add("alert", "alert-" + kind);
    const title = document.createElement("p");
    title.className = "alert-t";
    title.textContent = ALERTS[kind];
    bq.prepend(title);
  });
};
export const diagramColours = (light) => {
  const soft = light ? ["#e0eeec", "#e6edf6", "#e8f1e4", "#f8eedb", "#f7e8e2", "#e3f0f3", "#eef2e0", "#ebeef2"]
    : ["#21393b", "#26364a", "#283a2b", "#3d3324", "#402d28", "#203840", "#343a26", "#2d363c"];
  const ink = light ? "#26343a" : "#e4ecea", line = light ? "#637980" : "#93a9a8", paper = light ? "#f3f6f5" : "#151d1f";
  const v = {
    fontSize: "16px", darkMode: !light, background: paper, textColor: ink, lineColor: line,
    primaryColor: soft[0], primaryBorderColor: light ? "#4f9298" : "#82c5c5", primaryTextColor: ink,
    secondaryColor: soft[1], secondaryBorderColor: light ? "#6488b5" : "#a3bfdf", secondaryTextColor: ink,
    tertiaryColor: light ? "#f1f5f4" : "#1c2729", tertiaryBorderColor: light ? "#b3c6c5" : "#46595b", tertiaryTextColor: ink,
    noteBkgColor: soft[3], noteBorderColor: light ? "#c2954a" : "#e2b872", noteTextColor: ink,
    actorBkg: soft[2], actorBorder: light ? "#6f9e76" : "#9ccb9f", actorTextColor: ink,
    edgeLabelBackground: paper, labelBoxBkgColor: soft[0], activationBkgColor: soft[1],
  };
  v.xyChart = { backgroundColor: paper, titleColor: ink, xAxisTitleColor: ink, yAxisTitleColor: ink, xAxisLabelColor: ink, yAxisLabelColor: ink,
    xAxisTickColor: line, yAxisTickColor: line, xAxisLineColor: line, yAxisLineColor: line, plotColorPalette: light ? "#2f7d84,#c98a35,#4f76ab,#5c9160,#b0614c" : "#82c5c5,#e2b872,#a3bfdf,#9ccb9f,#e0a898" };   // clear lines and bars
  soft.forEach((c, i) => { v["cScale" + i] = c; v["cScaleLabel" + i] = ink; v["pie" + (i + 1)] = light ? c : line; });
  return v;
};
export const callouts = (prose) => {
  const kindOf = (el) => {
    const b = el.firstElementChild;
    if (!b || b.tagName !== "STRONG" || el.firstChild !== b && el.firstChild.textContent.trim()) return null;
    const label = b.textContent.trim().replace(/:$/, "");
    if (label.length > (label.endsWith("?") ? 140 : 48)) return null;
    const hit = CALLOUT.find(([, , , re]) => re.test(label));
    return hit ? { hit, label } : null;
  };
  prose.querySelectorAll("blockquote").forEach((bq) => {
    const p = bq.querySelector("p");
    const k = p && kindOf(p);
    if (!k) return;
    bq.classList.add("co", "co-" + k.hit[0]);
    bq.dataset.ico = k.hit[1];
  });
  prose.querySelectorAll(":scope > p").forEach((p) => {
    const k = kindOf(p);
    if (!k || !["plain", "limits", "story"].includes(k.hit[0])) return;
    p.classList.add("co-line", "co-" + k.hit[0]);
    p.dataset.ico = k.hit[1];
  });
  // Answers: a tap-to-reveal card
  prose.querySelectorAll("details").forEach((d) => {
    const sm = d.querySelector("summary");
    if (!sm || d.closest(".toc")) return;
    d.classList.add("reveal");
    if (/^(answer|show answer|solution|hint)$/i.test(sm.textContent.trim())) sm.dataset.hint = "tap to reveal";
  });
};
