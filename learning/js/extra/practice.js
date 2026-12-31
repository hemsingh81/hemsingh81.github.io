/* Mock interviews (#mock) and hands-on labs (#labs). Loaded by js/app/extras.js when needed.
   Texts: mock/<id>.md and labs/<id>.md, with a list of each in index.json (made by tools/build-practice-index.py).
   A recording of your voice stays in this page's memory: it's never sent or stored. */
window.LabPractice = ((c) => {
  const { esc, icon, store, detail, bySlug, V } = c;
  const lists = {}, texts = {};
  const load = async (url) => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); return r; };
  const list = async (kind) => lists[kind] || (lists[kind] = await (await load(`${kind}/index.json`)).json());
  const text = async (kind, id) => texts[id] || (texts[id] = (await (await load(`${kind}/${id}.md`)).text()).replace(/^---\n[\s\S]*?\n---\n/, ""));
  const md = (s) => { const d = document.createElement("div"); d.innerHTML = window.marked ? marked.parse(s || "", { gfm: true }) : `<p>${esc(s || "")}</p>`; d.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; }); return d.innerHTML; };
  const line = (s) => md(s).replace(/^<div>|<\/div>$/g, "").replace(/^\s*<p>|<\/p>\s*$/g, "");
  const code = (s) => ((s || "").match(/```\w*\n([\s\S]*?)\n```/) || ["", ""])[1];
  // "## Name" parts of a text; a # inside a code block is not a heading
  const parts = (s, mark = "## ") => {
    const out = {}; let k = null, inCode = false;
    s.split("\n").forEach((l) => {
      if (/^```/.test(l)) inCode = !inCode;
      if (!inCode && l.startsWith(mark)) { k = l.slice(mark.length).trim(); out[k] = ""; } else if (k !== null) out[k] += l + "\n";
    });
    return out;
  };
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const page = (html, cls) => { detail.innerHTML = `<div class="pane px-pane ${cls || ""}">${html}</div>`; detail.scrollTop = 0; return detail.querySelector(".pane"); };
  const lost = (again) => { page(`<h1>Sorry</h1><p class="lead">This page couldn't be loaded. Check your connection and try again.</p><button type="button" class="btn-go">Try again</button>`).querySelector("button").addEventListener("click", again); };
  const chaptersOf = (x) => x.read.filter((s) => bySlug.has(s)).map((s) => `<li><a href="#${s}">${esc(bySlug.get(s).title)}</a> <small>${esc(bySlug.get(s).track.title)}</small></li>`).join("");
  const quiet = () => { if (window.LabReader) LabReader.close(); };
  const read = (el) => {
    if (!window.LabReader || !el) return;
    const w = document.createTreeWalker(el, 4); let n = w.nextNode(); while (n && !n.data.trim()) n = w.nextNode();
    if (!n) return;
    const r = document.createRange(); r.selectNodeContents(n); LabReader.sync(); LabReader.from(r);
  };
  let left = () => {};                              // stops timers and the microphone when you leave the page
  let turn = 0;
  const enter = () => { left(); left = away = () => {}; return ++turn; };
  // Another tab or app: the clock and the recording stop until you press "Go on"
  let away = () => {};
  document.addEventListener("visibilitychange", () => { if (document.hidden) { away(); detail.querySelectorAll(".px-pane audio").forEach((a) => a.pause()); } });
  window.addEventListener("hashchange", () => { if (!/^#(mock|labs)(\/|$)/.test(location.hash)) enter(); });

  /* ---------- The two lists ---------- */
  let mocks = store.get("lab-mock", {});            // id -> { t, p: last %, best, n: times }
  let open = store.get("lab-mock-now", {});         // id -> { i: question, got, at: the points ticked now }: an interview that isn't finished
  let labs = store.get("lab-labs", {});             // id -> { t, ok: 1 } and the code you wrote in "lab-code"
  const pick = {};                                  // the topic chosen in each list
  const KIND = { js: "JavaScript", sql: "SQL", yaml: "YAML", python: "Python" };
  const LEVELS = ["Easy", "Junior", "Medium", "Senior", "Hard", "Architect"];
  const showList = async (kind) => {
    const id = enter(), mock = kind === "mock"; let xs;
    document.title = `${mock ? "Mock interviews" : "Hands-on labs"} | Learning Lab`;
    try { xs = await list(kind); } catch (e) { return void lost(() => showList(kind)); }
    if (id !== turn) return;
    const isDone = (x) => (mock ? !!mocks[x.id] : !!(labs[x.id] && labs[x.id].ok)), done = xs.filter(isDone), topics = [...new Set(xs.map((x) => x.topic))], levels = [...new Set(xs.map((x) => x.level))].sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
    const f = pick[kind] = { topic: "", level: "", open: false, q: "", ...pick[kind] };
    const fits = (x, skip) => (skip === "topic" || !f.topic || x.topic === f.topic) && (!f.level || x.level === f.level) && (!f.open || !isDone(x)) && f.q.toLowerCase().split(/\s+/).every((w) => `${x.title} ${x.about} ${x.topic} ${KIND[x.kind] || ""}`.toLowerCase().includes(w));
    const card = (x) => {
      const m = mocks[x.id], l = labs[x.id], ok = isDone(x);
      return `<a class="px-card${ok ? " ok" : ""}" href="#${kind}/${x.id}"><small>${esc(x.topic)} · ${esc(x.level)}</small><b>${esc(x.title)}</b><span>${esc(x.about)}</span>
        <em>${mock ? `${x.n} questions · ${x.min} min · with ${esc(x.by)}, ${esc(x.role)}` : `${KIND[x.kind]} · ${x.min} min`}${ok ? ` · <i>✓ ${mock ? `${m.p}%` : "Done"}</i>` : !mock && l ? " · <i>Started</i>" : ""}${mock && open[x.id] ? ` · <i>Stopped at question ${open[x.id].i + 1}</i>` : ""}</em></a>`;
    };
    const easy = (x) => LEVELS.indexOf(x.level), next = done.length ? xs.find((x) => !isDone(x)) : [...xs].sort((a, b) => easy(a) - easy(b))[0];
    const pane = page(`<p class="crumb">${icon(mock ? "users" : "code")}${mock ? "Speak, don't only read" : "Do it yourself"}</p>
      <h1>${mock ? "Mock interviews" : "Hands-on labs"}</h1>
      <p class="lead">${mock ? "An interviewer asks, you answer aloud against the clock. Then you hear yourself, compare with a good answer and tick what you said. What you missed comes back in Practise today."
        : "Small tasks of 15 to 30 minutes. You repair real code, SQL or configuration here in the browser, and the page checks your work. There's nothing to install."}</p>
      <div class="lab-stats"><div><b>${done.length}</b>of ${xs.length} done</div>${mock ? `<div><b>${xs.reduce((n, x) => n + x.n, 0)}</b>questions</div>` : ""}${mock && done.length ? `<div><b>${Math.round(done.reduce((n, x) => n + mocks[x.id].p, 0) / done.length)}%</b>average result</div>` : ""}</div>
      <p class="px-next">${next ? `<a class="btn-go" href="#${kind}/${next.id}">${done.length ? "Next" : "Start"}: ${esc(next.title)} ›</a>` : ""}<button type="button" data-a="any">🎲 Choose one for me</button></p>
      <div class="px-find"><input type="search" placeholder="Search ${mock ? "interviews" : "labs"}" aria-label="Search ${mock ? "interviews" : "labs"}" value="${esc(f.q)}">
        <select aria-label="Level"><option value="">All levels</option>${levels.map((l) => `<option${l === f.level ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <label><input type="checkbox"${f.open ? " checked" : ""}> Not done yet</label></div>
      <div class="film-tabs" role="group" aria-label="Topic"></div><p class="px-count" role="status"></p><div class="px-grid"></div>`);
    const tabs = pane.querySelector(".film-tabs"), grid = pane.querySelector(".px-grid");
    const draw = () => {
      const now = xs.filter((x) => fits(x));
      tabs.innerHTML = ["", ...topics].map((t) => `<button type="button" data-t="${esc(t)}" aria-pressed="${t === f.topic}">${esc(t || "All")} <em>${xs.filter((x) => (!t || x.topic === t) && fits(x, "topic")).length}</em></button>`).join("");
      grid.innerHTML = now.map(card).join("");
      pane.querySelector(".px-count").textContent = now.length === xs.length ? "" : now.length ? `${plural(now.length, mock ? "interview" : "lab")} found` : "Nothing found. Try another word, level or topic.";
      pane.querySelector('[data-a="any"]').disabled = !now.length;
    };
    draw();
    tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (!b) return; f.topic = b.dataset.t; draw(); const same = [...tabs.children].find((z) => z.dataset.t === f.topic); if (same) same.focus({ preventScroll: true }); });
    pane.querySelector('[type="search"]').addEventListener("input", (e) => { f.q = e.target.value.trim(); draw(); });
    pane.querySelector("select").addEventListener("change", (e) => { f.level = e.target.value; draw(); });
    pane.querySelector('[type="checkbox"]').addEventListener("change", (e) => { f.open = e.target.checked; draw(); });
    // From what you have chosen above, first those you haven't done
    pane.querySelector('[data-a="any"]').addEventListener("click", () => { const now = xs.filter((x) => fits(x)), left = now.filter((x) => !isDone(x)), from = left.length ? left : now; if (from.length) location.hash = `#${kind}/${from[Math.floor(Math.random() * from.length)].id}`; });
  };

  /* ---------- A mock interview ---------- */
  const session = async (id) => {
    const p = parts(await text("mock", id));
    return { intro: p.Intro, tips: p.Tips, qs: Object.entries(p).filter(([k]) => /^Q\d+ · /.test(k)).map(([k, v]) => {
      const s = parts(v, "### ");
      return { q: k.replace(/^Q\d+ · /, ""), sec: +(v.match(/^seconds: (\d+)/m) || [0, 120])[1], points: s.Points.split("\n").filter((l) => /^- /.test(l)).map((l) => l.slice(2)), good: s["Good answer"], many: s["Many people say"], fq: s["Follow-up"], fa: s["Follow-up answer"] };
    }) };
  };
  // For "Practise today": the questions of a session as cards
  const cardsOf = async (id) => (await session(id)).qs.map((x, n) => ({ key: `${id}~${n + 1}`, slug: id, sec: "", full: true, q: `<p><strong>${line(x.q)}</strong></p>`, a: `<ul>${x.points.map((v) => `<li>${line(v)}</li>`).join("")}</ul>${md(x.good)}` }));
  const showMock = async (id) => {
    const me = enter(); let x, s;
    try { x = (await list("mock")).find((z) => z.id === id); if (!x) return void (location.hash = "#mock"); s = await session(id); } catch (e) { return void lost(() => showMock(id)); }
    if (me !== turn) return;
    document.title = `${x.title} | Mock interview`;
    const N = s.qs.length, got = [];                // per question: { hit: [ticked points], sec }
    let voice = store.get("lab-mic", true), aloud = store.get("lab-ask", true), i = 0, rec = null, stream = null, clock = 0, urls = [];
    const micOff = () => { clearInterval(clock); if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); } rec = null; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; away = () => {}; };
    const keep = (at) => { if (i || at) open[id] = { i, got, at }; else delete open[id]; store.set("lab-mock-now", open); };
    left = () => { micOff(); quiet(); urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
    const head = (sub) => `<p class="crumb"><a href="#mock">${icon("users")}Mock interviews</a></p><h1${sub ? "" : ` class="small"`}>${esc(x.title)}</h1>${sub}`;
    const dots = () => `<p class="prac-dots" role="img" aria-label="Question ${i + 1} of ${N}">${s.qs.map((_, n) => `<i class="${n < i ? (share(n) >= 60 ? "yes" : "no") : n === i ? "now" : ""}"></i>`).join("")}<span>Question ${i + 1} of ${N}</span></p>`;
    const share = (n) => Math.round((got[n].hit.length / s.qs[n].points.length) * 100);
    const face = `<p class="mi-by"><i aria-hidden="true">${esc(x.by[0])}</i><span><b>${esc(x.by)}</b>${esc(x.role)}</span></p>`;

    const start = () => {
      const was = open[id] && open[id].i < N && open[id];
      const can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
      const pane = page(`${head(`<p class="lead">${esc(x.about)}</p>`)}
        <div class="lab-stats"><div><b>${N}</b>questions</div><div><b>${x.min}</b>minutes</div><div>${esc(x.level)}</div>${mocks[id] ? `<div><b>${mocks[id].best}%</b>your best</div>` : ""}</div>
        <div class="prac-card">${face}<div class="prose">${md(s.intro)}</div>
          <label class="px-opt"><input type="checkbox" data-o="mic"${voice && can ? " checked" : ""}${can ? "" : " disabled"}> <span><b>Record my voice</b>${can ? "You can listen to your answer. The recording stays on this device and is deleted when you leave the page." : "This browser can't record. You can still answer aloud."}</span></label>
          <label class="px-opt"><input type="checkbox" data-o="ask"${aloud ? " checked" : ""}> <span><b>Ask me the questions aloud</b>As in a real interview.</span></label>
          <div class="prac-act">${was ? `<button type="button" class="btn-go" data-a="on">Go on with question ${was.i + 1} of ${N} ›</button><button type="button" data-a="new">Start from the beginning</button>` : `<button type="button" class="btn-go" data-a="new">Start the interview</button>`}</div></div>
        <h2>Before you start</h2><div class="prose">${md(s.tips)}</div>
        <h2>Read about it first</h2><ul class="px-links">${chaptersOf(x)}</ul>`);
      pane.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => {
        const on = b.dataset.a === "on"; i = on ? was.i : 0; got.length = 0; if (on) got.push(...was.got);
        if (can) store.set("lab-mic", voice = pane.querySelector('[data-o="mic"]').checked); else voice = false;
        store.set("lab-ask", aloud = pane.querySelector('[data-o="ask"]').checked); on && was.at ? check(null, was.at.sec, was.at.hit) : ask();
      }));
    };
    const ask = () => {
      micOff(); keep(); const z = s.qs[i];
      const pane = page(`${head("")}${dots()}<div class="prac-card">${face}<div class="prose" tabindex="-1"><p class="mi-q">${line(z.q)}</p></div>
        <p class="mi-aim">Aim for about ${mmss(z.sec)}. Think for a few seconds first; that's normal in an interview.</p>
        <div class="prac-act"><button type="button" class="btn-go" data-a="go">${voice ? "● Record my answer" : "Start my answer"}</button><button type="button" data-a="hear">🎧 Ask me aloud</button><button type="button" data-a="skip">I don't know this one</button></div></div>`);
      const prose = pane.querySelector(".prose"); prose.focus({ preventScroll: true });
      if (aloud) read(prose);
      pane.querySelector('[data-a="hear"]').addEventListener("click", () => read(prose));
      pane.querySelector('[data-a="skip"]').addEventListener("click", () => { quiet(); check(null, 0); });
      pane.querySelector('[data-a="go"]').addEventListener("click", () => { quiet(); answer(pane); });
    };
    const answer = async (pane) => {
      const z = s.qs[i], chunks = [], at = i; let say = "";
      const act = pane.querySelector(".prac-act"); act.innerHTML = `<p>One moment…</p>`;
      if (voice) {
        try {
          const st = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (me !== turn || at !== i) return void st.getTracks().forEach((t) => t.stop());
          stream = st; rec = new MediaRecorder(st); rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); }; rec.start();
        } catch (e) { if (me !== turn) return; micOff(); voice = false; say = "The microphone isn't available, so this isn't recorded. Answer aloud anyway."; }
      }
      const t0 = Date.now(), R = 54, len = 2 * Math.PI * R;
      act.innerHTML = `<div class="mi-clock"><svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true"><circle cx="60" cy="60" r="${R}"/><circle class="go" cx="60" cy="60" r="${R}" stroke-dasharray="${len}"/></svg><b role="timer" aria-label="Time left">${mmss(z.sec)}</b></div>
        <div class="mi-now"><p>${rec ? `<i class="mi-rec"></i>Recording. Speak now.` : esc(say || "Speak now.")}</p><button type="button" class="btn-go" data-a="on" hidden>▶ Go on</button><button type="button" class="btn-go" data-a="fin">I'm finished</button></div>`;
      act.classList.add("mi-live");
      const ring = act.querySelector(".go"), num = act.querySelector("b"), fin = act.querySelector('[data-a="fin"]'), on = act.querySelector('[data-a="on"]'), now = act.querySelector(".mi-now p"), told = now.innerHTML;
      let gone = 0, held = 0;                       // time you were away; the moment you left
      const secs = () => ((held || Date.now()) - t0 - gone) / 1000;
      away = () => {
        if (held) return; held = Date.now(); if (rec && rec.state === "recording") rec.pause();
        now.textContent = "Paused while you were away."; on.hidden = false; fin.classList.remove("btn-go");
      };
      on.addEventListener("click", () => {
        gone += Date.now() - held; held = 0; if (rec && rec.state === "paused") rec.resume();
        now.innerHTML = told; on.hidden = true; fin.classList.add("btn-go"); fin.focus({ preventScroll: true });
      });
      const done = () => {
        const sec = Math.round(secs()); clearInterval(clock); away = () => {};
        if (!rec) return check(null, sec);
        const r = rec; rec = null;
        r.onstop = () => { micOff(); if (me !== turn) return; const u = URL.createObjectURL(new Blob(chunks, { type: r.mimeType })); urls.push(u); check(u, sec); };
        if (r.state === "inactive") r.onstop(); else r.stop();      // a phone may have stopped it while you were away
      };
      clock = setInterval(() => {
        const t = secs(), over = t - z.sec;
        ring.style.strokeDashoffset = len * Math.min(1, t / z.sec);
        num.textContent = over < 0 ? mmss(Math.ceil(-over)) : `+${mmss(over)}`;
        act.classList.toggle("over", over >= 0);
        if (t > 300) done();                        // five minutes is enough for any answer
      }, 250);
      fin.focus({ preventScroll: true }); fin.addEventListener("click", done, { once: true });
      if (document.hidden) away();                  // you left while the browser asked for the microphone
    };
    const check = (url, sec, hit = []) => {
      const z = s.qs[i], gap = sec - z.sec;
      const pace = !sec ? "" : sec < z.sec * .4 ? "That was short. Add a reason and one example." : gap > 45 ? "That was long. Say the main point first, then stop earlier." : "Good length.";
      const pane = page(`${head("")}${dots()}<div class="prac-card"><p class="mi-q">${line(z.q)}</p>
        ${sec ? `<p class="mi-aim">You spoke for ${mmss(sec)}; the aim was ${mmss(z.sec)}. ${pace}</p>` : ""}
        ${url ? `<h3>1. Listen to yourself</h3><audio controls src="${url}"></audio>` : ""}
        <h3>${url ? "2. " : ""}${sec ? "Tick what you said" : "The points to say"}</h3>
        <div class="mi-points">${z.points.map((v, n) => `<label><input type="checkbox" value="${n}"${hit.includes(n) ? " checked" : ""}><span>${line(v)}</span></label>`).join("")}</div>
        <details class="mi-good"${sec ? "" : " open"}><summary>${url ? "3. " : ""}A good answer</summary><div class="prose">${md(z.good)}</div><button type="button" data-a="hear">🎧 Read it to me</button></details>
        ${z.many ? `<details class="mi-good"><summary>What many people say, and why it's weak</summary><div class="prose">${md(z.many)}</div></details>` : ""}
        <details class="mi-good"><summary>A follow-up question</summary><div class="prose"><p><strong>${line(z.fq)}</strong></p></div><details><summary>Show an answer</summary><div class="prose">${md(z.fa)}</div></details></details>
        <div class="prac-act"><button type="button" class="btn-go" data-a="next">${i + 1 < N ? "Next question ›" : "See my result ›"}</button><button type="button" data-a="again">Try this answer again</button></div></div>`);
      c.seeIt(pane.querySelector(".prac-act"), "mock", id, i + 1);
      c.learnFirst(id, i + 1).then((h) => { if (h && pane.isConnected) pane.querySelector(".prac-act").insertAdjacentHTML("beforebegin", h.replace("Learn this first", "Learn more about it")); }).catch(() => {});
      const ticked = () => [...pane.querySelectorAll(".mi-points input:checked")].map((b) => +b.value), save = () => keep({ sec, hit: ticked() });
      save(); pane.querySelector(".mi-points").addEventListener("change", save);
      pane.querySelector('[data-a="hear"]').addEventListener("click", () => read(pane.querySelector(".mi-good .prose")));
      const au = pane.querySelector("audio"); if (au) au.addEventListener("play", quiet);
      pane.querySelector('[data-a="again"]').addEventListener("click", () => { quiet(); ask(); });
      pane.querySelector('[data-a="next"]').addEventListener("click", () => {
        quiet(); got[i] = { hit: ticked(), sec };
        if (++i < N) ask(); else end();
      });
      c.logDay(id);
    };
    const end = () => {
      const all = s.qs.reduce((n, z) => n + z.points.length, 0), hit = got.reduce((n, g) => n + g.hit.length, 0), pc = Math.round((hit / all) * 100), was = mocks[id];
      mocks[id] = { t: Date.now(), p: pc, best: Math.max(pc, was ? was.best : 0), n: (was ? was.n : 0) + 1 }; store.set("lab-mock", mocks); delete open[id]; store.set("lab-mock-now", open);
      const weak = s.qs.map((_, n) => n).filter((n) => share(n) < 60);
      weak.forEach((n) => c.comeBack(`${id}~${n + 1}`));
      const pane = page(`${head("")}<div class="prac-card prac-end"><h2 tabindex="-1">${pc >= 80 ? "Strong interview!" : pc >= 60 ? "Good. A few points are missing." : "A useful first try."} You said ${hit} of ${all} points (${pc}%).</h2>
        ${was ? `<p>Last time: ${was.p}%.</p>` : ""}
        <ul class="mi-res">${s.qs.map((z, n) => `<li><p>${line(z.q)}</p><i><b style="width:${share(n)}%"></b></i><em>${share(n)}%</em>${got[n].hit.length < z.points.length ? `<details><summary>What was missing</summary><ul>${z.points.filter((_, k) => !got[n].hit.includes(k)).map((v) => `<li>${line(v)}</li>`).join("")}</ul></details>` : ""}</li>`).join("")}</ul>
        ${weak.length ? `<p>${plural(weak.length, "question")} will come back in <a href="#practise">Practise today</a>, starting tomorrow.</p>` : ""}
        <div class="prac-act"><button type="button" class="btn-go">Do it again</button><a href="#mock">All interviews ›</a></div></div>
        <h2>Read about it</h2><ul class="px-links">${chaptersOf(x)}</ul>`);
      pane.querySelector("h2").focus({ preventScroll: true });
      pane.querySelector(".btn-go").addEventListener("click", () => { i = 0; got.length = 0; ask(); });
    };
    start();
  };

  /* ---------- A lab ---------- */
  let worker = null, workerKind = "";
  const run = (job, tell) => new Promise((ok) => {
    // JavaScript gets a new worker each time; the database stays loaded between runs
    if (worker && workerKind === "js") { worker.terminate(); worker = null; }
    if (worker && workerKind !== job.kind) { worker.terminate(); worker = null; }
    if (!worker) { worker = new Worker(`js/extra/lab-run.js?v=${V}`, job.kind === "python" ? { type: "module" } : undefined); workerKind = job.kind; }
    const w = worker, stop = (r) => { clearTimeout(t); w.onmessage = w.onerror = null; ok(r); };
    const late = (s, error) => setTimeout(() => { w.terminate(); if (worker === w) worker = null; stop({ tests: [], log: [], error }); }, s * 1000), LOOP = (s) => `Your code ran longer than ${s} seconds, so it was stopped. Is there a loop that never ends?`;
    // Python: loading may take long, but then the code itself has ten seconds
    let t = job.kind === "js" ? late(6, LOOP(6)) : late(job.kind === "python" ? 120 : 60, "This took too long and was stopped. Check your connection and try again.");
    w.onmessage = (e) => { if (e.data.step) { if (e.data.go) { clearTimeout(t); t = late(10, LOOP(10)); } if (tell) tell(e.data.step); } else stop(e.data); };
    w.onerror = (e) => { w.terminate(); worker = null; stop({ tests: [], log: [], error: e.message || "The code couldn't be started." }); };
    w.postMessage(job);
  });
  const labOf = async (id) => { const p = parts(await text("labs", id)); return { p, setup: code(p.Setup), starter: code(p.Starter), check: code(p.Check), solution: code(p.Solution) }; };
  const showLab = async (id) => {
    const me = enter(); let xs, x, l;
    try { xs = await list("labs"); x = xs.find((z) => z.id === id); if (!x) return void (location.hash = "#labs"); l = await labOf(id); } catch (e) { return void lost(() => showLab(id)); }
    if (me !== turn) return;
    document.title = `${x.title} | Hands-on lab`;
    const saved = store.get("lab-code", {}), next = xs[xs.indexOf(x) + 1]; let hints = 0;
    left = () => { if (worker) { worker.terminate(); worker = null; } quiet(); };
    const pane = page(`<p class="crumb"><a href="#labs">${icon("code")}Hands-on labs</a></p><h1>${esc(x.title)}</h1><p class="lead">${esc(x.about)}</p>
      <p class="note-meta">${esc(x.topic)} · ${KIND[x.kind]} · ${esc(x.level)} · about ${x.min} min${labs[id] && labs[id].ok ? ` · <span class="lvl">✓ Done</span>` : ""}</p>
      <div class="prose">${md(l.p.Story)}<h2>Your task</h2>${md(l.p["Your task"])}</div>
      ${l.setup ? `<details class="mi-good"><summary>${x.kind === "python" ? "How the files are made" : "The tables and data"}</summary><pre><code class="language-${x.kind === "python" ? "python" : "sql"}">${esc(l.setup)}</code></pre></details>` : ""}
      <div class="lab-ed"><div class="lab-bar"><b>${KIND[x.kind]}</b><button type="button" data-a="reset">Start again</button></div>
        <textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Your code" aria-describedby="lab-tip"></textarea>
        <div class="lab-bar"><button type="button" class="btn-go" data-a="run">▶ Run and check</button><span id="lab-tip">Ctrl or ⌘ + Enter runs it. Esc, then Tab, leaves the box.</span></div></div>
      <div class="lab-out" role="status" aria-live="polite"></div>
      <div class="lab-help"><button type="button" data-a="hint">💡 Show a hint</button><button type="button" data-a="sol">Show the solution</button></div><div class="lab-hints"></div>
      <div class="lab-after" hidden></div>`, "lab-pane");
    const $ = (q) => pane.querySelector(q), ta = $("textarea"), out = $(".lab-out"), box = $(".lab-hints");
    const colour = (el) => { if (window.hljs) el.querySelectorAll("pre code").forEach((k) => hljs.highlightElement(k)); };
    colour(pane);
    const size = () => { ta.rows = Math.min(34, Math.max(10, ta.value.split("\n").length + 1)); };
    const keep = () => { const all = store.get("lab-code", {}); if (ta.value === l.starter) delete all[id]; else all[id] = ta.value; store.set("lab-code", all); };
    ta.value = saved[id] || l.starter; size();
    c.seeIt($(".lab-ed"), "labs", id);
    let free = false;
    ta.addEventListener("input", () => { size(); keep(); });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return void go(); }
      if (e.key === "Escape") { free = true; return; }
      const put = (t) => { e.preventDefault(); if (!document.execCommand("insertText", false, t)) { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, "end"); size(); keep(); } };
      if (e.key === "Tab" && !free && !e.shiftKey) put(x.kind === "python" ? "    " : "  ");
      else if (e.key === "Enter" && !e.isComposing) { const row = ta.value.slice(ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1, ta.selectionStart); put("\n" + row.match(/^\s*/)[0] + (x.kind === "python" && /:\s*$/.test(row) ? "    " : "")); }
      if (e.key !== "Shift") free = false;
    });
    const after = (won) => {
      const a = $(".lab-after"); if (!a.hidden) return;
      a.hidden = false;
      a.innerHTML = `<div class="prose"><h2>Why it works</h2>${md(l.p["Why it works"])}<h2>Try next</h2>${md(l.p["Try next"])}</div><h2>Read about it</h2><ul class="px-links">${chaptersOf(x)}</ul>
        <div class="prac-act">${next ? `<a class="btn-go" href="#labs/${next.id}">Next lab: ${esc(next.title)} ›</a>` : ""}<a href="#labs">All labs ›</a></div>`;
      colour(a);
    };
    const go = async () => {
      const b = $('[data-a="run"]'); if (b.disabled) return;
      b.disabled = true; out.innerHTML = `<p class="lab-wait">Running…</p>`;
      const r = await run({ kind: x.kind, code: ta.value, setup: l.setup, check: l.check }, (m) => { if (me === turn) out.innerHTML = `<p class="lab-wait">${esc(m)}</p>`; });
      if (me !== turn) return;
      b.disabled = false;
      const n = r.tests.filter((t) => t.ok).length, won = !r.error && n && n === r.tests.length;
      out.innerHTML = `${r.error ? `<div class="lab-err"><b>It stopped with an error</b><pre>${esc(r.error)}</pre></div>` : `<p class="lab-sum ${won ? "yes" : "no"}">${won ? `✓ All ${n} checks pass. Well done!` : `${n} of ${r.tests.length} checks pass`}</p>`}
        <ul class="lab-tests">${r.tests.map((t) => `<li class="${t.ok ? "yes" : "no"}"><b>${t.ok ? "✓" : "✗"}</b><span>${esc(t.name)}${t.ok ? "" : `<small>${esc(t.why)}</small>`}</span></li>`).join("")}</ul>
        ${r.table ? `<div class="lab-table"><p>Your last statement gave ${plural(r.table.n, "row")}${r.table.n > r.table.rows.length ? `; the first ${r.table.rows.length} are shown` : ""}</p><div tabindex="0"><table><thead><tr>${r.table.cols.map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead><tbody>${r.table.rows.map((w) => `<tr>${w.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>` : ""}
        ${r.log && r.log.length ? `<div class="lab-log"><p>Output</p><pre>${esc(r.log.join("\n"))}</pre></div>` : ""}${(r.charts || []).map((p) => `<img class="py-img" alt="The chart that your code has drawn" src="data:image/png;base64,${p}">`).join("")}`;
      labs[id] = { t: Date.now(), ok: won || (labs[id] && labs[id].ok) ? 1 : 0 }; store.set("lab-labs", labs); c.logDay(id);
      if (won) after(true);
      out.scrollIntoView({ block: "nearest" });
    };
    $('[data-a="run"]').addEventListener("click", go);
    $('[data-a="reset"]').addEventListener("click", () => { if (ta.value === l.starter || confirm("Throw away your changes and start this lab again?")) { ta.value = l.starter; size(); keep(); out.innerHTML = ""; } });
    $('[data-a="hint"]').addEventListener("click", (e) => {
      hints++; box.insertAdjacentHTML("beforeend", `<div class="lab-hint prose"><b>Hint ${hints}</b>${md(l.p[`Hint ${hints}`])}</div>`); colour(box);
      if (hints === 3) e.currentTarget.remove(); else e.currentTarget.textContent = `💡 Show hint ${hints + 1} of 3`;
    });
    $('[data-a="sol"]').addEventListener("click", (e) => {
      if (!(labs[id] && labs[id].ok) && !confirm("Show the solution? You learn more when you try the hints first.")) return;
      e.currentTarget.remove(); box.insertAdjacentHTML("beforeend", `<div class="lab-hint prose"><b>One good solution</b>${md(l.p.Solution)}</div>`); colour(box); after();
    });
  };

  // Under a chapter: the labs and interviews that practise it
  const forChapter = async (slug) => {
    const [a, b] = await Promise.all([list("labs"), list("mock")]), of = (xs, k, w) => xs.filter((x) => x.read.includes(slug)).slice(0, 3).map((x) => `<a href="#${k}/${x.id}"><small>${w} · ${x.min} min</small>${esc(x.title)}</a>`).join("");
    const h = of(a, "labs", "Lab") + of(b, "mock", "Mock interview");
    return h ? `<div class="px-more"><p><b>Now do it yourself</b></p><div>${h}</div></div>` : "";
  };
  // At the end of a reading path: the interviews that ask only about its chapters
  const forPath = async (steps) => {
    const xs = (await list("mock")).filter((x) => x.read.length && x.read.every((r) => steps.includes(r)));
    return xs.length ? `<div class="path-mocks">${xs.map((x) => `<a href="#mock/${x.id}"${mocks[x.id] ? ` class="read"` : ""}><small>${esc(x.level)} · ${x.min} min</small>${esc(x.title)}</a>`).join("")}</div>` : "";
  };
  // "I'm sleepy": one lab and one interview, first those of this chapter, first those you haven't done
  const suggest = async (slug) => {
    const [a, b] = await Promise.all([list("labs"), list("mock")]), one = (xs, done) => { const s = xs.map((x) => [(x.read.includes(slug) ? 0 : 2) + (done(x) ? 1 : 0) + Math.random() / 2, x]).sort((p, q) => p[0] - q[0]); return s[0] && s[0][1]; };
    return { lab: one(a, (x) => labs[x.id] && labs[x.id].ok), mock: one(b, (x) => mocks[x.id]) };
  };
  // From the console: every lab's starter must fail and its solution must pass, in this browser
  const checkAll = async (kinds = ["sql", "yaml", "js", "python"], ids = null) => {
    const bad = []; let n = 0;
    for (const x of (await list("labs")).filter((z) => kinds.includes(z.kind) && (!ids || ids.includes(z.id)))) {
      const l = await labOf(x.id), job = { kind: x.kind, setup: l.setup, check: l.check }; n++;
      const s = await run({ ...job, code: l.solution }), a = await run({ ...job, code: l.starter });
      if (s.error || !s.tests.length || s.tests.some((t) => !t.ok)) bad.push([x.id, "solution", s.error || s.tests.filter((t) => !t.ok)]);
      if (!a.error && a.tests.every((t) => t.ok)) bad.push([x.id, "starter already passes"]);
      if (a.error) bad.push([x.id, "starter stops with an error", a.error]);
    }
    return { n, bad };
  };
  const show = (raw) => { const [kind, id] = raw.split("/"); return !id ? showList(kind) : kind === "mock" ? showMock(id) : showLab(id); };
  const counts = async () => { const [a, b] = await Promise.all([list("labs"), list("mock")]); return { labs: [a.filter((x) => labs[x.id] && labs[x.id].ok).length, a.length], mock: [b.filter((x) => mocks[x.id]).length, b.length] }; };
  const backup = () => ({ mock: mocks, labs, code: store.get("lab-code", {}) });
  const merge = (d) => {
    const newer = (a, b) => { Object.entries(b || {}).forEach(([k, v]) => { if (v && v.t && (!a[k] || v.t > a[k].t)) a[k] = { ...v, ...(a[k] && a[k].ok ? { ok: 1 } : {}) }; }); return a; };
    store.set("lab-mock", mocks = newer(mocks, d.mock)); store.set("lab-labs", labs = newer(labs, d.labs)); store.set("lab-code", { ...(d.code || {}), ...store.get("lab-code", {}) });
  };
  return { show, cardsOf, title: async (id) => ((await list("mock")).find((x) => x.id === id) || { title: id }).title, forChapter, forPath, suggest, counts, backup, merge, checkAll, run, stop: () => { if (worker) { worker.terminate(); worker = null; } } };
})(window.LabPracticeKit);
