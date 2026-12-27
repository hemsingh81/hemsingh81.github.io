/* Home page and reading paths */
import { app } from "lab/state";
import { esc, icon, bySlug, store, detail, share, notes } from "lab/core";
import { isRead, paths, markTree, nextUnread, lessonText, forgetLessons } from "lab/progress";
import { lessonIndex } from "lab/lesson-cut";
import { filmRow, practice } from "lab/extras";
import { stopsOf, stopsBox } from "lab/learn-first";
import { TRACKS, SHELVES } from "lab/courses";

const trackCard = (t) => {
  const ns = t.topics.filter((x) => x.md);
  const r = ns.filter((x) => isRead(x.slug)).length;
  const start = r && r < ns.length ? ns.find((x) => !isRead(x.slug)) : ns[0] || t.topics[0];
  return `<a class="ov-card ${t.tone}" href="#${start.slug}">
          <div class="ov-top"><div class="ti">${icon(t.icon)}</div>${t.level ? `<span class="lvl">${esc(t.level)}</span>` : ""}</div>
          <h3>${esc(t.title)}</h3><p>${esc(t.blurb)}</p>
          <div class="bar"><span style="width:${share(r, ns.length)}%"></span></div>
          <small>${ns.length} pages${r ? ` · ${r} done` : ""}${r && r < ns.length ? ` · next: ${esc(start.title)}` : ""}</small></a>`;
};
const QUESTIONS = /-interview-(?!framework)|-interview$|^(sa|perf)-m/;          // pages that only ask
const pathCard = (p) => {
  const r = p.steps.filter(isRead).length;
  const go = r === 0 ? "Start" : r === p.steps.length ? "Read again" : "Continue";
  return `<a class="path-card" href="#path/${p.id}">
      <div class="ov-top"><div class="ti">${icon(p.icon)}</div><span class="lvl">${p.steps.length} steps</span></div>
      <h3>${esc(p.title)}</h3><p>${esc(p.blurb)}</p>
      <div class="bar"><span style="width:${share(r, p.steps.length)}%"></span></div>
      <small>${r ? `${r} of ${p.steps.length} done · ` : ""}<b>${go} ›</b></small></a>`;
};

export const overview = () => {
  document.title = "Learning Lab | Hem Singh";
  const read = notes.filter((x) => isRead(x.slug)).length;
  const cont = app.recent.filter((r) => bySlug.has(r.s) && !isRead(r.s)).slice(0, 3), last = store.get("lab-last", null);
  detail.innerHTML = `
    <div class="pane">
      <h1>Learning <span class="grad">Lab</span></h1>
      <p class="lead">Every track is one company's story: a real-feeling crisis first, then how it works, the fix on Azure and the interview questions it prepares you for. Each chapter is cut into short lessons of 10 to 15 minutes, so you can finish one in a break.</p>
      <div class="lab-stats">
        <div><b>${TRACKS.length}</b>tracks</div><div><b>${notes.length}</b>pages</div><div data-lessons hidden></div>
        <div><b>${paths.length}</b>reading paths</div><a class="stat-link" href="#me"><b>${read}</b>chapters done ›</a>
      </div>
      ${last && last.h ? `<a class="resume-here" href="${esc(last.h)}">▶ Go on where you stopped: <b>${esc(last.t)}</b></a>` : ""}
      ${cont.length ? `<section class="ov-sec"><h2>Continue learning</h2><div class="cont-list">${cont.map((r) => {
        const x = bySlug.get(r.s);
        return `<a class="cont ${x.track.tone}" href="#${x.slug}" data-resume="${r.p}"><span class="cont-t">${icon(x.track.icon)}<span><small>${esc(x.track.title)}</small>${esc(x.title)}</span></span>
          <span class="cont-p"><i style="width:${Math.round(r.p * 100)}%"></i></span><em>${lessonText(x.slug) || Math.round(r.p * 100) + "%"} · Resume ›</em></a>`;
      }).join("")}</div></section>` : ""}
      <div class="film-tabs" role="group" aria-label="More on this page">${[["speak", "Mock interviews and labs"], ["films", "Short films"], ["paths", "Reading paths"], ["subjects", "Questions by subject"]].map(([k, l]) => `<button type="button" data-jump="${k}">${l} ↓</button>`).join("")}</div>
      ${SHELVES.map((sh) => {
        const ts = TRACKS.filter((t) => t.shelf === sh.id);
        return ts.length ? `<section class="ov-sec"><h2>${esc(sh.title)}</h2><p class="ov-sub">${esc(sh.blurb)}</p>
          <div class="ov-grid">${ts.map(trackCard).join("")}</div></section>` : "";
      }).join("")}
      <section class="ov-sec" data-part="speak"><h2>Speak and build</h2><p class="ov-sub">You remember what you say and do, not only what you read.</p>
        <div class="ov-grid px-two"><a class="px-card" href="#mock"><b>${icon("users")}Mock interviews</b><span>An interviewer asks, you answer aloud against the clock, then you compare with a good answer.</span></a>
          <a class="px-card" href="#labs"><b>${icon("code")}Hands-on labs</b><span>Repair real code, SQL and configuration in the browser. The page checks your work.</span></a></div></section>
      <section class="ov-sec" data-part="films"><h2>Short films</h2><p class="ov-sub">A whole story in three minutes, with voices and one decision for you.</p>
        ${filmRow()}</section>
      <section class="ov-sec" data-part="paths"><h2>Not sure where to start? Follow a path</h2>
        <p class="ov-sub">Short routes across tracks, in reading order. Your place is remembered in this browser.</p>
        <div class="ov-grid">${paths.filter((p) => p.kind !== "subject").map(pathCard).join("")}</div></section>
      <section class="ov-sec" data-part="subjects"><h2>One subject, then its questions</h2>
        <p class="ov-sub">First every chapter of the subject, then the pages with its interview questions, then the mock interviews.</p>
        <div class="ov-grid">${paths.filter((p) => p.kind === "subject").map(pathCard).join("")}</div></section>
      <p class="ov-foot">Tick a chapter as done from the left panel, the chapter page or My learning. Progress stays in this browser only.${read ? ` <button type="button" class="reset-read">Reset my progress</button>` : ""}</p>
    </div>`;
  detail.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => detail.querySelector(`[data-part="${b.dataset.jump}"]`).scrollIntoView()));
  detail.querySelectorAll("[data-resume]").forEach((a) => a.addEventListener("click", () => { app.resumeP = +a.dataset.resume; }));
  lessonIndex().then((ix) => { const el = detail.querySelector("[data-lessons]"); if (!ix || !el) return; el.innerHTML = `<b>${Object.values(ix).reduce((n, l) => n + l[0], 0).toLocaleString("en")}</b>short lessons`; el.hidden = false; });
  const rr = detail.querySelector(".reset-read");
  if (rr) rr.addEventListener("click", () => {
    if (!confirm("Clear the chapters you've marked as done and your reading history in this browser?")) return;
    app.readSet = {}; app.recent = []; app.pos = {}; store.set("lab-pos", app.pos); store.set("lab-read", app.readSet); store.set("lab-recent", app.recent); store.set("lab-path", null); app.picks = {}; store.set("lab-picks", app.picks);
    forgetLessons(); markTree(); overview();
  });
};

export const showPath = (p) => {
  app.shown = null;
  document.title = `${p.title} | Learning Lab`;
  const r = p.steps.filter(isRead).length;
  const nx = nextUnread(p);
  detail.innerHTML = `
    <div class="pane">
      <p class="crumb">${icon(p.icon)}Reading path</p>
      <h1>${esc(p.title)}</h1>
      <p class="lead">${esc(p.blurb)}</p>
      <div class="path-head"><div class="bar"><span style="width:${share(r, p.steps.length)}%"></span></div>
        <small>${r} of ${p.steps.length} done</small>
        <a class="btn-go" href="#${nx}" data-path="${p.id}">${r === 0 ? "Start reading" : r === p.steps.length ? "Read again" : "Continue"} ›</a></div>
      <ol class="path-steps">${p.steps.map((sl, i) => {
        const x = bySlug.get(sl), ask = p.kind === "subject" && QUESTIONS.test(sl) && !QUESTIONS.test(p.steps[i - 1] || "") ? `<li class="path-ask"><h2>Now the questions</h2><p>Under many questions a link opens the section that teaches it.</p></li>` : "";
        return `${ask}<li class="${isRead(sl) ? "done" : ""}${sl === nx && r < p.steps.length ? " next" : ""}"><a href="#${sl}" data-path="${p.id}">
          <span class="n">${isRead(sl) ? "✓" : i + 1}</span>
          <span class="st"><small>${esc(x.track.title)}</small><b>${esc(x.title)}</b><em>${esc(x.desc)}</em></span></a></li>`;
      }).join("")}</ol>
      <div class="path-mock"></div>
      <p class="ov-foot"><a href="#">‹ All paths and tracks</a></p>
    </div>`;
  detail.querySelectorAll("[data-path]").forEach((a) => a.addEventListener("click", () => store.set("lab-path", p.id)));
  if (p.kind === "subject") p.steps.filter((sl) => QUESTIONS.test(sl)).forEach((sl) => stopsOf(p.id, sl).then((l) => { const a = detail.querySelector(`.path-steps a[href="#${sl}"]`); if (a) a.insertAdjacentHTML("beforebegin", stopsBox(l)); }));
  const box = detail.querySelector(".path-mock");
  practice().then((k) => k.forPath(p.steps)).then((h) => { if (h && box.isConnected) box.innerHTML = `<h2>Then answer aloud</h2><p>Mock interviews about the chapters of this path.</p>${h}`; }).catch(() => {});
};
