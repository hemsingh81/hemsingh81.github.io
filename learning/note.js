/*
 * Renders learning/notes/<slug>.md as a styled page: note.html?n=<slug>
 *
 * A note file may start with front matter:
 *   ---
 *   title: RAG fundamentals
 *   track: RAG & LLM applications
 *   date: 2026-11-30
 *   summary: One line shown under the title.
 *   ---
 * Code blocks are highlighted; ```mermaid blocks become diagrams.
 */
(async () => {
  const el = document.getElementById("note");
  const tocEl = document.getElementById("toc");
  const slug = new URLSearchParams(location.search).get("n") || "";

  const fail = (msg) => {
    el.innerHTML = `<p class="note-loading">${msg} <a href="./">Back to the Learning Lab →</a></p>`;
  };
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return fail("No note selected.");

  let src;
  try {
    const res = await fetch(`notes/${slug}.md`, { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    src = await res.text();
  } catch (e) {
    return fail("This note doesn't exist yet.");
  }

  // Front matter
  const meta = {};
  const fm = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (fm) {
    fm[1].split(/\r?\n/).forEach((line) => {
      const m = line.match(/^(\w+):\s*(.*)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
    });
    src = src.slice(fm[0].length);
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const words = src.split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 220));
  const title = meta.title || slug.replace(/-/g, " ");
  document.title = `${title} | Learning Lab`;

  const body = window.marked ? marked.parse(src, { gfm: true }) : `<pre>${esc(src)}</pre>`;
  el.innerHTML = `
    <header class="note-head">
      ${meta.track ? `<p class="kicker">${esc(meta.track)}</p>` : ""}
      <h1>${esc(title)}</h1>
      ${meta.summary ? `<p class="lead">${esc(meta.summary)}</p>` : ""}
      <p class="note-meta">${meta.date ? esc(meta.date) + " · " : ""}${mins} min read</p>
    </header>
    <div class="prose">${body}</div>`;

  // Heading ids + table of contents
  const heads = [...el.querySelectorAll(".prose h2, .prose h3")];
  const used = new Set();
  heads.forEach((h) => {
    // "h-" prefix so a heading can't collide with page ids like "note" or "toc"
    let id = "h-" + (h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section");
    while (used.has(id)) id += "-x";
    used.add(id);
    h.id = id;
  });
  if (heads.length > 1) {
    tocEl.innerHTML = `<p class="kicker">On this page</p>` + heads
      .map((h) => `<a href="#${h.id}" class="${h.tagName === "H3" ? "sub" : ""}">${esc(h.textContent)}</a>`).join("");
  } else {
    tocEl.remove();
  }

  // External links open in a new tab
  el.querySelectorAll(".prose a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });

  // Code highlighting first, so it never waits on the diagram library
  if (window.hljs) el.querySelectorAll("pre code:not(.language-mermaid)").forEach((c) => hljs.highlightElement(c));

  // Mermaid diagrams (loaded only when a note uses them, redrawn when the theme changes)
  const mermaidBlocks = [...el.querySelectorAll("pre code.language-mermaid")];
  if (mermaidBlocks.length) {
    const diagrams = mermaidBlocks.map((code) => {
      const div = document.createElement("div");
      div.className = "mermaid";
      div.dataset.src = code.textContent;
      div.textContent = code.textContent;
      code.parentElement.replaceWith(div);
      return div;
    });
    try {
      const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.esm.min.mjs");
      const draw = async () => {
        const light = document.documentElement.dataset.theme === "light";
        mermaid.initialize({ startOnLoad: false, theme: light ? "default" : "dark", securityLevel: "strict" });
        diagrams.forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; });
        await mermaid.run({ nodes: diagrams });
      };
      await draw();
      new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    } catch (e) { /* diagram source stays visible as text */ }
  }
})();
