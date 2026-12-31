/* "Run it" under a block of Python: the code really runs in the reader's browser (js/extra/lab-run.js).
   The blocks of a page belong together like a notebook: block 5 first runs 1 to 4 again without a word, so nothing old is left over.
   A block in <details> that begins with "# files" makes the files of the page. It runs before each run, in a clean folder.
   "Change it" opens a copy to play with; the block above stays as it was. Nothing is loaded before the first press. */
import { esc } from "lab/core";
import { practice } from "lab/extras";

export const placePython = (prose, signal) => {
  const all = [...prose.querySelectorAll("pre > code.language-python")].filter((c) => !c.closest("details")); if (!all.length) return;
  const first = all.map((c) => c.textContent.replace(/\n$/, "")), now = [...first],
    setup = [...prose.querySelectorAll("details pre > code.language-python")].map((c) => c.textContent).filter((s) => s.startsWith("# files")).join("\n"); let busy = false;
  all.forEach((c, k) => {
    const pre = c.parentElement, box = document.createElement("div"); box.className = "py-run";
    box.innerHTML = `<div class="py-bar"><button type="button" class="btn-go" data-p="run">▶ Run it</button><button type="button" data-p="edit">✎ Change it</button><span>block ${k + 1}</span></div><div class="py-out" role="status" aria-live="polite"></div>`;
    (pre.walk ? pre.walk.el : pre).after(box);
    const out = box.querySelector(".py-out"), edit = box.querySelector('[data-p="edit"]'); let ta = null;
    const run = async () => {
      if (busy) return; busy = true; out.innerHTML = `<p class="lab-wait">Running…</p>`;
      let r; try { r = await (await practice()).run({ kind: "python", cells: now, upto: k, setup }, (m) => { out.innerHTML = `<p class="lab-wait">${esc(m)}</p>`; }); } catch (e) { r = { log: [], error: "Python couldn't be started. Check your connection and try again." }; }
      busy = false;
      out.innerHTML = `${r.log.length ? `<pre>${esc(r.log.join("\n"))}</pre>` : ""}${(r.charts || []).map((c) => `<img class="py-img" alt="The chart that this code has drawn" src="data:image/png;base64,${c}">`).join("")}${r.error ? `<pre class="py-err">${esc(r.error)}</pre>` : ""}${r.log.length || r.error || (r.charts || []).length ? "" : `<p class="lab-wait">✓ It ran. It prints nothing.</p>`}`;
    };
    const change = () => {
      if (ta) { ta.remove(); ta = null; now[k] = first[k]; edit.textContent = "✎ Change it"; out.innerHTML = ""; return; }
      ta = document.createElement("textarea"); Object.assign(ta, { value: now[k], spellcheck: false, wrap: "off", rows: Math.min(24, first[k].split("\n").length + 1) });
      ta.setAttribute("aria-label", "Your copy of this code. Escape, then Tab leaves the box"); ta.setAttribute("autocapitalize", "off"); ta.setAttribute("autocorrect", "off");
      box.prepend(ta); edit.textContent = "↺ Back to the first version"; ta.focus({ preventScroll: true });
      let free = false;
      ta.addEventListener("input", () => { now[k] = ta.value; });
      ta.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return void run(); }
        if (e.key === "Escape") { free = true; return; }
        const put = (t) => { e.preventDefault(); if (!document.execCommand("insertText", false, t)) { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, "end"); now[k] = ta.value; } };
        if (e.key === "Tab" && !free && !e.shiftKey) put("    ");
        else if (e.key === "Enter" && !e.isComposing) { const row = ta.value.slice(ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1, ta.selectionStart); put("\n" + row.match(/^\s*/)[0] + (/:\s*$/.test(row) ? "    " : "")); }
        if (e.key !== "Shift") free = false;
      });
    };
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) (b.dataset.p === "run" ? run : change)(); });
  });
  signal.addEventListener("abort", () => { if (window.LabPractice) window.LabPractice.stop(); });
};
