/*
 * Learning Lab content.
 * To add a topic: add an object to a track's `topics` list.
 *   status: "planned" | "progress" | "done"
 *   link (optional): "note.html?n=<slug>" for a note in learning/notes/<slug>.md
 *                    (copy learning/notes/TEMPLATE.md to start one), or any URL
 * To add a track: add a new object to TRACKS.
 */
const TRACKS = [
  {
    id: "ai",
    icon: "sparkles",
    title: "RAG & LLM applications",
    blurb: "Retrieval, grounding, orchestration and evaluation patterns.",
    topics: [
      { title: "RAG fundamentals", note: "Chunking, embeddings, retrieval and grounding: the end-to-end pipeline.", status: "done", link: "note.html?n=rag-fundamentals" },
      { title: "LangGraph agents", note: "Stateful, multi-step agent workflows with tool calling.", status: "progress" },
      { title: "Evaluating RAG with LangSmith", note: "Datasets, evaluators and regression checks for answers.", status: "progress" },
      { title: "Vector databases compared", note: "Chroma, pgvector, Azure AI Search: trade-offs.", status: "planned" },
    ],
  },
  {
    id: "data",
    icon: "flow",
    title: "Data engineering & orchestration",
    blurb: "Pipelines that land on time, every time.",
    topics: [
      { title: "Airflow DAG design", note: "Dependency-aware sequencing, retries, sensors and alerting.", status: "progress" },
      { title: "Snowflake performance", note: "Clustering, warehouses and query profiling.", status: "progress" },
      { title: "ADF vs Airflow vs Tidal", note: "When to use which orchestrator.", status: "planned" },
    ],
  },
  {
    id: "arch",
    icon: "arch",
    title: "Architecture patterns",
    blurb: "Designs that scale across teams and modules.",
    topics: [
      { title: "Microservices on Azure", note: "Decomposition, hosting topology and integration contracts.", status: "progress" },
      { title: "Event-driven & serverless", note: "Azure Functions, queues and idempotency.", status: "progress" },
      { title: "AI integration reference architecture", note: "A reusable pattern for bringing LLMs into enterprise apps.", status: "planned" },
    ],
  },
  {
    id: "dotnet",
    icon: "code",
    title: ".NET & Azure",
    blurb: "Keeping the core stack sharp.",
    topics: [
      { title: "What's new in modern .NET", note: "Minimal APIs, performance and AOT.", status: "planned" },
      { title: "Azure DevOps pipelines", note: "Multi-stage YAML, environments and approvals.", status: "progress" },
    ],
  },
];

(() => {
  const label = { done: "Done", progress: "In progress", planned: "Planned" };
  const all = TRACKS.flatMap((t) => t.topics);
  const count = (s) => all.filter((t) => t.status === s).length;

  document.getElementById("lab-stats").innerHTML = `
    <div><b>${TRACKS.length}</b>tracks</div>
    <div><b>${all.length}</b>topics</div>
    <div><b>${count("done")}</b>done</div>
    <div><b>${count("progress")}</b>in progress</div>`;

  const icon = (id) => `<svg width="18" height="18" class="ic" aria-hidden="true"><use href="/assets/img/icons.svg?v=20261130f#${id}"/></svg>`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const tracksEl = document.getElementById("tracks");
  tracksEl.innerHTML = TRACKS.map((t) => {
    const pct = Math.round((t.topics.filter((x) => x.status === "done").length / t.topics.length) * 100);
    return `
    <section class="track reveal" data-track="${t.id}">
      <div class="track-head">
        <div class="ti">${icon(t.icon)}</div>
        <div><h2>${esc(t.title)}</h2><p>${esc(t.blurb)} · ${pct}% complete</p></div>
      </div>
      <div class="track-bar"><span data-w="${pct}"></span></div>
      <div class="topics">
        ${t.topics.map((x) => `
          <article class="topic">
            <h3>${esc(x.title)}</h3>
            <p>${esc(x.note)}</p>
            <div class="foot">
              <span class="status ${x.status}">${label[x.status]}</span>
              ${x.link ? `<a class="open" href="${esc(x.link)}">Open →</a>` : ""}
            </div>
          </article>`).join("")}
      </div>
    </section>`;
  }).join("");

  const filters = document.getElementById("filters");
  filters.innerHTML = [`<button class="on" data-f="all">All</button>`]
    .concat(TRACKS.map((t) => `<button data-f="${t.id}">${icon(t.icon)}${esc(t.title)}</button>`)).join("");
  filters.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    filters.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll(".track").forEach((s) => {
      s.style.display = b.dataset.f === "all" || s.dataset.track === b.dataset.f ? "" : "none";
    });
  });

  // Reveal + progress bars (main.js observed only elements present at load)
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    const bar = e.target.querySelector(".track-bar span");
    if (bar) bar.style.width = bar.dataset.w + "%";
    io.unobserve(e.target);
  }), { threshold: 0.1 });
  document.querySelectorAll(".track").forEach((el) => io.observe(el));
})();
