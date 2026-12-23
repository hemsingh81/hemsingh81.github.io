/* Story chapters: a guess, a decision, a closed ending */
import { app } from "lab/state";
import { esc, store, shortHead } from "lab/core";

/* ---------- Story chapters: an early guess, a decision to click, a closed ending and a short story mode ----------
   A chapter turns this on in its front matter: "guess: B" and "decide: A" name the right letters. */
app.picks = store.get("lab-picks", {});         // slug -> { d: letter, dr: 1 if right, g: letter, gr: 1 if right }
export const picked = (k) => Object.values(app.picks).filter((v) => v[k] != null);
const IN_STORY = /^h-(previously-on-|[137]-|the-root-cause|phase-a-|saarthi-s-diary|key-takeaways)/;
export const hiddenNow = (el) => !!el.closest(".story-mode .prose > .long-only, .prose > .st-off");
// A link or a search result can point into a part that is folded away
export const unfold = (el) => {
  const d = el.closest("details"); if (d) d.open = true;
  const pane = el.closest(".pane"); if (pane && pane.toPart) pane.toPart(el);
  if (pane && pane.setStory && hiddenNow(el)) pane.setStory(false);
};
const wordsIn = (el) => el.textContent.split(/\s+/).filter(Boolean).length;
const choices = (x, prose, ul, kind, best, after) => {
  const letterOf = (el) => ((el.querySelector("strong") || el).textContent.trim().match(/^[ABC]\b/) || [""])[0];
  const lis = [...ul.children], msg = document.createElement("div");
  ul.classList.add("pick"); ul.dataset.kind = kind;
  msg.className = "pick-msg"; msg.setAttribute("role", "status");
  ul.after(msg);
  const textOf = (l) => { const c = lis.find((li) => letterOf(li) === l).cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent.trim().replace(/^[ABC]\.\s*/, ""); };
  const draw = () => {
    const p = (app.picks[x.slug] || {})[kind[0]];
    ul.classList.toggle("done", !!p);
    lis.forEach((li) => {
      const l = letterOf(li);
      li.classList.toggle("mine", l === p); li.classList.toggle("best", !!p && kind === "decide" && l === best);
    });
    const again = ` <button type="button" class="pick-again">Clear my choice</button>`;
    if (!p) msg.innerHTML = "";
    else if (kind === "guess") msg.innerHTML = `<p>Your guess is <b>${p}</b>. You'll see if you were right when the team finds the cause.${again}</p>`;
    else {
      const all = picked("d"), ok = all.filter((v) => v.dr).length;
      msg.innerHTML = `<p class="${p === best ? "ok" : "no"}">${p === best ? `<b>Good choice.</b> ${p} is the best one here.` : `You chose <b>${p}</b>. The best one here is <b>${best}</b>. The box below tells you why.`}${again}</p>
        <p class="pick-score">Your decisions so far: ${ok} of ${all.length} right</p>`;
    }
    after(p, textOf);
  };
  const choose = (l) => {
    const v = { ...(app.picks[x.slug] || {}) };
    if (l) { v[kind[0]] = l; v[kind[0] + "r"] = l === best ? 1 : 0; } else { delete v[kind[0]]; delete v[kind[0] + "r"]; }
    if (Object.keys(v).length) app.picks[x.slug] = v; else delete app.picks[x.slug];
    store.set("lab-picks", app.picks); if (l) logDay(x.slug); draw();
  };
  lis.forEach((li) => {
    const l = letterOf(li), b = document.createElement("button");
    b.type = "button"; b.className = "pick-btn"; b.textContent = `Choose ${l}`;
    const t = document.createElement("span"); t.className = "pick-text"; t.append(...li.childNodes);
    li.append(t, b);
    li.addEventListener("click", (e) => {
      if (ul.classList.contains("done") || e.target.closest("a") || String(getSelection())) return;
      choose(l); msg.querySelector("button").focus({ preventScroll: true });
      if (kind === "decide") { let d = msg; while (d && d.tagName !== "DETAILS") d = d.nextElementSibling; if (d) d.open = true; }
    });
  });
  msg.addEventListener("click", (e) => { if (e.target.closest(".pick-again")) { choose(null); lis[0].querySelector("button").focus({ preventScroll: true }); } });
  draw();
};
export const storyTools = (x, pane, prose, meta, mins, direct) => {
  // The map of a series: the column that gives the causes away is closed, line by line
  prose.querySelectorAll("table").forEach((t) => {
    const c = [...t.querySelectorAll("thead th")].findIndex((h) => h.textContent.trim() === "What really happened");
    if (c >= 0) t.querySelectorAll("tbody tr").forEach((tr) => {
      const td = tr.cells[c], s = document.createElement("span"), b = document.createElement("button");
      s.className = "spoil"; s.hidden = true; s.append(...td.childNodes);
      b.type = "button"; b.className = "spoil-btn"; b.textContent = "Show the cause";
      b.addEventListener("click", () => { s.hidden = false; b.remove(); });
      td.append(b, s);
    });
  });
  if (!meta.decide) return;
  const nextUl = (el) => { while (el && el.tagName !== "UL") el = el.nextElementSibling; return el; };

  // 1. The ending: everything in "In short" before the case card
  const short = prose.querySelector("#h-in-short");
  if (short) {
    const els = [];
    for (let e = short.nextElementSibling; e && !/^(H2|TABLE)$/.test(e.tagName); e = e.nextElementSibling) if (!e.matches(".alert")) els.push(e);
    if (els.length && els[els.length - 1].tagName === "P" && /^This (card|table)/.test(els[els.length - 1].textContent)) els.pop();
    if (els.length) {
      const d = document.createElement("details");
      d.className = "reveal ending box box-short"; d.innerHTML = "<summary>Show the ending</summary>";
      const tip = [...prose.querySelectorAll(":scope > .box-short.alert")].pop();
      if (tip) tip.after(d); else els[0].before(d);
      d.append(...els);
      els.forEach((e) => e.classList.remove("box", "box-short", "box-last"));
      d.open = !!direct && !!d.querySelector("mark");
    }
  }

  // 2. The early guess, answered when the team finds the cause
  const gp = [...prose.querySelectorAll(":scope > p")].find((p) => /^Your guess\./.test(p.textContent)), cause = prose.querySelector("#h-the-root-cause");
  if (gp && cause) {
    const card = document.createElement("div"); card.className = "guess-card"; card.hidden = true;
    let end = cause; while (end.nextElementSibling && !/^H[23]$/.test(end.nextElementSibling.tagName)) end = end.nextElementSibling;
    end.after(card); gp.classList.add("guess-q");
    choices(x, prose, nextUl(gp), "guess", meta.guess, (p, textOf) => {
      card.hidden = !p;
      if (p) card.innerHTML = p === meta.guess ? `<b>🎯 You guessed it before the team did.</b> ${p}: ${esc(textOf(p))}`
        : `<b>Your guess at the start was ${p}:</b> ${esc(textOf(p))} <br><b>The real cause was ${meta.guess}:</b> ${esc(textOf(meta.guess))}`;
    });
  }

  // 3. The decision
  const dh = prose.querySelector("#h-you-decide"), dul = dh && nextUl(dh.nextElementSibling);
  if (dul) choices(x, prose, dul, "decide", meta.decide, (p) => {
    let e = dul; while (e && e.tagName !== "DETAILS") e = e.nextElementSibling;
    if (e) e.querySelectorAll(":scope > p").forEach((q) => {
      const s = q.firstElementChild, l = s && s.tagName === "STRONG" && (s.textContent.match(/^([ABC])[.,]/) || [])[1];
      if (l) { q.classList.toggle("mine", l === p); q.classList.toggle("best", !!p && l === meta.decide); }
    });
  });

  // 4. Story mode: the scene, the mystery, your decision, the cause, the first aid, the diary and the lesson
  let keep = true, h2 = true, n = 0, run = null; const runs = [];
  [...prose.children].forEach((e) => {
    if (e.tagName === "H2") keep = h2 = IN_STORY.test(e.id); else if (e.tagName === "H3") keep = h2 || IN_STORY.test(e.id);
    if (keep) { run = null; if (!e.matches(".guess-card")) n += wordsIn(e); return; }
    e.classList.add("long-only");
    if (!run) runs.push(run = { h: e, w: 0 });
    run.w += wordsIn(e);
  });
  runs.slice(1, -1).filter((r) => r.w > 80).forEach((r) => {
    const p = document.createElement("p"); p.className = "skipped";
    p.innerHTML = `<span>Left out here: <b>${esc(shortHead(r.h.textContent))}</b>${r.w > 330 ? ` and more, ${Math.round(r.w / 220)} min` : ""}</span> <button type="button">Read it</button>`;
    p.querySelector("button").addEventListener("click", () => { pane.setStory(false); r.h.scrollIntoView(); });
    r.h.before(p);
  });
  pane.querySelectorAll(".toc-list a").forEach((a) => { const h = document.getElementById(a.dataset.id); if (h && h.classList.contains("long-only")) a.classList.add("long-only"); });
  const bar = document.createElement("div");
  bar.className = "mode-bar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "How much to read");
  bar.innerHTML = `<button type="button" data-m="story">Story only <em>${Math.max(1, Math.round(n / 220))} min</em></button><button type="button" data-m="full">Full chapter <em>${mins} min</em></button>`;
  pane.querySelector(".note-head").after(bar);
  const show = (story) => {
    pane.classList.toggle("story-mode", story);
    bar.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.m === "story") === story));
    document.dispatchEvent(new Event("lab-mode"));
  };
  pane.showStory = show;
  pane.setStory = (story) => { store.set("lab-mode", story ? "story" : "full"); show(story); };
  bar.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pane.setStory(b.dataset.m === "story"); });
  show(!direct && store.get("lab-mode", "full") === "story");
};
