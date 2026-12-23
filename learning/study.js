/* Study mode: a chapter in short parts. Each part ends with one question or "say it in your own words",
   a reminder to stand up comes after 25 minutes, and "I'm sleepy" offers something active to do.
   Nothing is written for it: questions come from the notes and from explain/<slug>.json and .blocks.json.
   learning.js calls LabStudy.start() when a chapter has rendered; reader.js reads only the open part. */
window.LabStudy = (() => {
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PART = 700, LEAST = 450, WPM = 190;         // words in a part, words before a new part may start, words a minute
  const detail = document.getElementById("detail");
  const isOn = () => !!get("lab-parts", get("lab-mode", "full") === "story" ? 0 : 1);
  const sizeOf = (e) => e.textContent.split(/\s+/).filter(Boolean).length * (e.matches("pre") ? 0.5 : 1);
  const mins = (w) => Math.max(1, Math.round(w / WPM));
  const title = (h) => { const c = h.cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent.trim(); };
  const plain = (t) => t.replace(/^(\d+(\.\d+)+\s+|(Q|Step |Part )?\d+([.):]\s+|\s*·\s*))/, "");
  const DULL = /^(learning objectives|in short|words you need|check your|check yourself|summary|sources|references|key takeaways|interview corner|next steps|where to go next|what next|learning path|previously on|mini-challenges|rapid-fire)/i;

  /* ---------- 1. Cut the page at its headings ---------- */
  const cut = (prose) => {
    const parts = []; let p = null, tail = false;
    [...prose.children].forEach((e) => {
      const w = sizeOf(e), head = /^H[234]$/.test(e.tagName);
      if (e.tagName === "H2") tail = /^(sources|references)$/i.test(title(e));
      const next = head && e.nextElementSibling, room = p && p.w >= { H2: LEAST, H3: PART, H4: PART + 200 }[e.tagName];
      // A heading right under another one stays with it
      const alone = p && p.els.length && /^H[234]$/.test(p.els[p.els.length - 1].tagName);
      if (!p || (head && next && room && !alone && !tail)) parts.push(p = { els: [], heads: [], w: 0 });
      p.els.push(e); p.w += w; if (head) p.heads.push(e);
    });
    if (parts.length > 2 && parts[parts.length - 1].w < 260) { const l = parts.pop(), b = parts[parts.length - 1]; b.els.push(...l.els); b.heads.push(...l.heads); b.w += l.w; }
    return parts;
  };

  /* ---------- 2. One question for each part ---------- */
  const STOP = new Set("about after again also another because been before being between both could does doing down each even every from have having here into just like made make makes many more most much must need only other over same should some such than that their them then there these they thing things this those through under until used uses using very want were what when where which while will with would your answer question show".split(" "));
  const wordsOf = (t) => new Set((t.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
  const textOf = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d.textContent; };
  // The questions of the chapter, each at the part that explains its subject
  const place = (parts, qs) => {
    const sets = parts.map((p) => wordsOf(p.els.map((e) => e.textContent).join(" "))), inN = (w) => sets.reduce((n, s) => n + s.has(w), 0);
    const out = parts.map(() => []);
    qs.forEach((q) => {
      const own = q.full ? parts.findIndex((p) => p.heads.some((h) => h.id === q.sec)) : -1;
      if (own >= 0) return out[own].push([1, q]);
      const ws = [...wordsOf(textOf(q.q))].filter((w) => inN(w)), all = ws.reduce((n, w) => n + 1 / inN(w), 0); if (ws.length < 3) return;
      const score = sets.map((s) => ws.reduce((n, w) => n + (s.has(w) ? 1 / inN(w) : 0), 0) / all);
      // The part that holds the question itself always fits best, so it doesn't count
      const home = parts.findIndex((p) => p.els.some((e) => e.textContent.includes(textOf(q.q).trim().slice(0, 60))));
      score[0] *= 0.6;                              // the start only names the topics, it doesn't teach them
      let k = -1; score.forEach((s, j) => { if (j !== home && (k < 0 || s > score[k])) k = j; });
      if (k >= 0 && score[k] > 0.42 && (home < 0 || k < home)) out[k].push([score[k], q]);
    });
    return out.map((l) => l.sort((a, b) => b[0] - a[0]).map(([, q]) => q));
  };
  const LOOSE = /^(all|each|both|these|those|they|this|that|it|one|the (first|second|last|other)s?)\b/i;
  const simple = (q, a, say) => ({ kind: "say", how: "Say it aloud, not only in your head. One or two sentences are enough.", q: `<p><strong>${q}</strong></p>`, a: a || "", say: say || q });
  const short = (t) => { const s = t.replace(/\s+/g, " ").trim(); if (s.length <= 420) return s; const c = s.slice(0, 420), e = Math.max(c.lastIndexOf(". "), c.lastIndexOf("? ")); return e > 100 ? c.slice(0, e + 1) : c.slice(0, c.lastIndexOf(" ")) + "."; };
  const askFor = (part, k, own, why, talk, name, last) => {
    // The biggest topic of the part that has an explanation: its first paragraph is the idea in simple words
    let best = null;
    part.heads.forEach((h, j) => {
      const t = why && why.get(h), first = t && t.split("\n")[0].trim(), n = first ? first.split(/\s+/).length : 0;
      if (n < 14 || n > 110 || DULL.test(plain(title(h)))) return;
      let w = 0; for (let e = h.nextElementSibling; e && part.els.includes(e) && !/^H[234]$/.test(e.tagName); e = e.nextElementSibling) w += sizeOf(e);
      if (!best || w > best.w) best = { w, h, first };
    });
    const tell = best && { kind: "say", h: best.h, q: `<p><strong>${esc(plain(title(best.h)))}</strong></p>`, a: `<p>${esc(best.first)}</p>`, say: `Now tell me in your own words, and say it aloud: ${plain(title(best.h)).replace(/[?.:]+$/, "")}. What is the main idea?` };
    const q = own[0] && { kind: "ask", key: own[0].key, q: own[0].q, a: own[0].a, say: short(textOf(own[0].q)) };
    if (last) return simple("What will you remember from this chapter? Say three things.", "", "That was the last part. What will you remember from this chapter? Say three things aloud.");
    if (!k && !tell && !q) return simple(`What do you already know about “${esc(name)}”?`, "", `Before we go deeper: what do you already know about ${name}? Say it in two sentences. It's fine if it's only a guess.`);
    if (k % 2 ? tell || q : q || tell) return k % 2 ? tell || q : q || tell;
    // Else a question from the spoken texts of a diagram, a table or a list
    for (const [el, t] of talk || []) {
      const m = part.els.some((e) => e.contains(el)) && t.b.split(/(?<=[.?!])\s+/).filter((s) => /\?$/.test(s) && s.split(" ").length > 6)[0], a = t.a.split("\n")[0];
      if (m && a && !LOOSE.test(a)) return { kind: "ask", q: `<p><strong>${esc(m)}</strong></p>`, a: `<p>${esc(a)}</p>`, say: m };
    }
    const h4 = part.heads.filter((h) => h.tagName === "H4" && !DULL.test(plain(title(h))))[0], t4 = h4 && esc(plain(title(h4)));
    if (h4) return simple(t4, "", `Now tell me in your own words, and say it aloud: ${plain(title(h4)).replace(/[?.:]+$/, "")}. What is the main idea?`);
    if (part.els.some((e) => e.matches("details") || e.querySelector("details"))) return simple("Which question in this part was the hardest for you? Give the answer once more, without looking.");
    const hs = part.heads.map((h) => plain(title(h))).filter((t) => !DULL.test(t)).slice(0, 5);
    return { kind: "say", q: "<p><strong>What was the most important point in this part?</strong></p>", a: hs.length ? `<p>You've just read about:</p><ul>${hs.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "", say: "What was the most important point in this part? Say it aloud in one sentence." };
  };

  /* ---------- 3. The page ---------- */
  let cur = null;                                   // the open chapter: { pane, x, k, n, ... }
  const start = (kit, x, pane, prose, { whole = false, section = null, resume = null, mins: full = 1 } = {}) => {
    cur = null;
    if (/^cv-/.test(x.slug) || x.track.shelf === "daily" || !prose.querySelector(":scope > h2")) return;
    const parts = cut(prose); if (parts.length < 3) return;
    const n = parts.length, me = { pane, x, kit, parts, n, k: 0, asks: [] };
    const bar = document.createElement("nav"); bar.className = "st-bar"; bar.setAttribute("aria-label", "Parts of this chapter");
    bar.innerHTML = `<p></p><div${n > 18 ? ' class="many"' : ""}>${parts.map((p, j) => { const h = p.heads.find((e) => !DULL.test(plain(title(e)))) || p.heads[0], t = h ? plain(title(h)) : x.title; p.name = t; return `<button type="button" data-k="${j}" title="${esc(t)}" aria-label="Part ${j + 1}: ${esc(t)}"></button>`; }).join("")}</div>`;
    prose.before(bar);
    const card = document.createElement("section"); card.className = "st-card"; card.setAttribute("aria-label", "A question before you go on"); prose.after(card);
    let modes = pane.querySelector(".mode-bar");
    if (!modes) {
      modes = document.createElement("div"); modes.className = "mode-bar"; modes.setAttribute("role", "group"); modes.setAttribute("aria-label", "How much to read");
      modes.innerHTML = `<button type="button" data-m="full">Whole chapter <em>${full} min</em></button>`;
      pane.querySelector(".note-head").after(modes);
    }
    modes.insertAdjacentHTML("afterbegin", `<button type="button" data-m="parts">Short parts <em>${n} × ${mins(parts.reduce((a, p) => a + p.w, 0) / n)} min</em></button>`);
    const press = () => { const on = pane.classList.contains("st-on"); modes.querySelectorAll("button").forEach((b) => { if (on) b.setAttribute("aria-pressed", b.dataset.m === "parts"); else if (b.dataset.m === "parts" || !pane.setStory) b.setAttribute("aria-pressed", b.dataset.m !== "parts"); }); };

    const ask = (j) => me.asks[j] || (me.asks[j] = askFor(parts[j], j, me.own ? me.own[j] : [], window.LabReader ? LabReader.explains(pane) : null, window.LabReader ? LabReader.talks(pane) : null, x.title.replace(/^(Ch(apter)?|Case( study)?|Module) \d+ · /, ""), j === n - 1));
    const drawCard = () => {
      const k = me.k, last = k === n - 1, q = ask(k), next = parts[k + 1];
      card.innerHTML = `<p class="st-kick">${q.kind === "say" ? "🗣 Say it in your own words" : "✋ Stop and answer"}</p>
        <div class="st-q">${q.q}</div>
        <p class="st-how">${q.how || (q.kind === "say" ? "Say the main idea aloud, in one or two sentences, as if you tell it to a new colleague." : "Say your answer aloud first. Then look.")}</p>
        <div class="st-act"><button type="button" class="btn-go" data-st="show">${q.a ? (q.kind === "say" ? "I said it, compare" : "Show the answer") : "I said it"}</button></div>
        <div class="st-foot">${last ? "<span>This is the last part. Well done!</span>" : `<button type="button" data-st="next">Skip the question, go to part ${k + 2} ›</button>`}<button type="button" data-st="sleepy">😴 I'm sleepy</button></div>`;
      me.next = next;
    };
    const answered = (msg) => {
      const last = me.k === n - 1, act = card.querySelector(".st-act");
      act.innerHTML = `<p>${msg}</p>${last ? "" : `<button type="button" class="btn-go" data-st="next">Part ${me.k + 2} of ${n}: ${esc(me.next.name)} › <em>${mins(me.next.w)} min</em></button>`}`;
      const f = card.querySelector('.st-foot [data-st="next"]'); if (f) f.remove();
      (act.querySelector("button") || act).focus({ preventScroll: true });
    };
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-st]"); if (!b) return;
      const q = ask(me.k), what = b.dataset.st;
      if (what === "show") {
        if (!q.a) return answered("Good. Speaking keeps you awake.");
        card.querySelector(".st-q").insertAdjacentHTML("beforeend", `<div class="st-a" tabindex="-1"><h4>${q.kind === "say" ? "One good way to say it" : "Answer"}</h4>${q.a}</div>`);
        card.querySelector(".st-how").remove();
        card.querySelector(".st-act").innerHTML = `<button type="button" data-st="yes">✓ I knew it</button><button type="button" data-st="no">↺ Not yet</button>`;
        card.querySelector(".st-a").focus({ preventScroll: true });
      } else if (what === "yes") { kit.logDay(x.slug); answered("Great, that's yours now."); }
      else if (what === "no") {
        kit.logDay(x.slug); if (q.key) kit.comeBack(q.key);
        answered(q.key ? "No problem. It comes back tomorrow in Practise today." : `No problem. <button type="button" class="st-link" data-st="again">Read this topic again</button>`);
      } else if (what === "again") (q.h || parts[me.k].els[0]).scrollIntoView();
      else if (what === "next") go(me.k + 1, { play: me.heard });
      else if (what === "sleepy") sleepy();
    });

    // Show one part. play: the voice was reading, so it goes on with this part
    const show = (k, { scroll = true, play = false } = {}) => {
      me.k = k = Math.max(0, Math.min(n - 1, k)); me.heard = false;
      parts.forEach((p, j) => p.els.forEach((e) => e.classList.toggle("st-off", j !== k)));
      pane.classList.add("st-on"); pane.classList.toggle("st-later", k > 0); pane.classList.toggle("st-last", k === n - 1);
      bar.querySelector("p").innerHTML = `<b>Part ${k + 1} of ${n}</b> · about ${mins(parts[k].w)} min${k ? "" : " · one question at the end"}`;
      bar.querySelectorAll("button").forEach((b, j) => { b.className = j < k ? "past" : j === k ? "now" : ""; if (j === k) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
      const saved = get("lab-part", {}); saved[x.slug] = k; set("lab-part", saved);
      drawCard(); press();
      if (scroll) { detail.scrollTop = 0; if (k) bar.scrollIntoView(); }
      if (window.LabReader && (play !== null || !speaking())) LabReader.quiet();      // the old part is gone, so the voice stops there
      document.dispatchEvent(new Event("lab-mode"));
      if (play && window.LabReader) LabReader.open();
    };
    const go = (k, o) => { show(k, o); if (restDue()) rest(); };
    const off = () => {
      parts.forEach((p) => p.els.forEach((e) => e.classList.remove("st-off")));
      pane.classList.remove("st-on", "st-later", "st-last"); press();
      document.dispatchEvent(new Event("lab-mode"));
    };
    bar.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) go(+b.dataset.k); });
    modes.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const on = b.dataset.m === "parts"; set("lab-parts", on ? 1 : 0);
      if (on) { if (pane.showStory) pane.showStory(false); const y = topPart(); show(y); } else { if (me.on()) off(); if (pane.setStory) pane.setStory(b.dataset.m === "story"); press(); }
    });
    // Which part is on the screen while the whole chapter is open
    const topPart = () => { const t = detail.getBoundingClientRect().top + 120, j = parts.findIndex((p) => p.els.some((e) => e.getBoundingClientRect().bottom > t)); return Math.max(0, j); };
    me.on = () => pane.classList.contains("st-on");
    pane.toPart = (el) => { if (!me.on()) return; const j = parts.findIndex((p) => p.els.some((e) => e.contains(el))); if (j >= 0 && j !== me.k) show(j, { scroll: false }); };
    pane.openPart = (k) => { if (me.on() && k != null && k !== me.k) show(k, { scroll: false }); };
    pane.through = (p) => (me.on() ? (me.k + Math.min(0.98, p)) / n : p);       // how far you are in the whole chapter
    me.show = show; me.ask = ask; me.redraw = () => {
      // Not while you answer, and not while the voice reads this part: it would ask another question than the card
      const keep = me.on() && (card.querySelector(".st-a, .st-act p") || speaking()) ? me.asks[me.k] : null; me.asks = []; if (keep) return void (me.asks[me.k] = keep);
      if (me.on()) { drawCard(); if (window.LabReader) LabReader.sync(); }
    };
    cur = me;
    if (isOn() && !whole) {
      if (pane.showStory) pane.showStory(false);
      const at = history.state && history.state.pt, h = section && document.getElementById(section), saved = get("lab-part", {})[x.slug];
      const k = h ? parts.findIndex((p) => p.els.some((e) => e.contains(h))) : at != null ? at : resume != null ? Math.floor(Math.min(0.999, resume) * n) : saved != null && !kit.isRead(x.slug) ? saved : 0;
      show(k, { scroll: false, play: null });
    } else press();
    // The chapter's own questions arrive a moment later
    kit.questionsOf(x.slug).then((qs) => { if (cur === me) { me.own = place(parts, qs); me.redraw(); } }).catch(() => {});
    return me;
  };

  /* ---------- 4. For the voice (reader.js) ---------- */
  const open = (pane) => (cur && cur.pane === pane && cur.on() ? cur : null);
  const voice = (pane) => {
    const m = open(pane); if (!m) return null;
    const q = m.ask(m.k);
    return { k: m.k, n: m.n, bar: pane.querySelector(".st-bar"), card: pane.querySelector(".st-card"), ask: q.say, kind: q.kind };
  };
  const ended = (pane) => { const m = open(pane); if (!m) return false; m.heard = true; pane.querySelector(".st-card").scrollIntoView({ block: "center" }); return m.k < m.n - 1; };

  /* ---------- 5. Stand up after 25 minutes ---------- */
  const SIT = 25 * 60, WALK = 180;
  let sat = get("lab-sit", { s: 0, t: 0 }), moved = Date.now(), wait = 0;
  if (Date.now() - sat.t > 6e5) sat.s = 0;          // away for ten minutes: that was a break
  const restDue = () => get("lab-rest", 1) && sat.s >= SIT + wait && !document.querySelector(".st-rest");
  ["pointerdown", "keydown", "wheel", "touchmove"].forEach((e) => document.addEventListener(e, () => { moved = Date.now(); }, { passive: true }));
  const speaking = () => !!(window.LabReader && LabReader.playing && LabReader.playing());
  const busy = () => /^#(mock|labs)\/./.test(location.hash) || !!document.querySelector(".film:not([hidden]), dialog[open]");
  setInterval(() => {
    const now = Date.now();
    if (document.querySelector(".st-rest.on")) return;
    if (!document.hidden && location.hash.length > 1 && (now - moved < 12e4 || speaking())) { sat.s += 15; sat.t = now; set("lab-sit", sat); }
    else if (now - sat.t > 6e5 && sat.s) { sat = { s: 0, t: now }; wait = 0; set("lab-sit", sat); }
    // In a chapter with parts it waits for the end of the part, but not longer than ten minutes
    if (restDue() && !busy() && (!cur || !cur.pane.isConnected || !cur.on() || sat.s >= SIT + wait + 600)) rest();
  }, 15000);
  const chime = () => { try { const c = new AudioContext(); [660, 880].forEach((f, j) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + j * 0.25; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.7); }); setTimeout(() => c.close(), 1600); } catch (e) { /* no sound */ } };
  const rest = (now = false) => {
    document.querySelectorAll(".st-rest").forEach((e) => e.remove());
    const b = document.createElement("div"); b.className = "st-rest"; b.setAttribute("role", "status");
    let timer = 0;
    const end = (s, more) => { clearInterval(timer); b.remove(); sat = { s, t: Date.now() }; wait = more; set("lab-sit", sat); };
    const walk = () => {
      if (window.LabReader) LabReader.pause();
      b.classList.add("on"); const till = Date.now() + WALK * 1000;
      b.innerHTML = `<p><b class="st-time" aria-hidden="true">3:00</b><span>Stand up and walk a little. Drink some water and look out of the window.</span></p><div><button type="button" data-r="end">I'm back</button></div>`;
      timer = setInterval(() => {
        const left = Math.max(0, Math.round((till - Date.now()) / 1000));
        b.querySelector(".st-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
        if (!left) { clearInterval(timer); chime(); b.querySelector("p span").textContent = "Welcome back. Ready for the next part?"; b.querySelector("button").textContent = "Go on"; }
      }, 500);
    };
    b.innerHTML = `<p><b aria-hidden="true">🚶</b><span><strong>You've been learning for ${Math.round(sat.s / 60)} minutes.</strong> Walk for 3 minutes, then go on fresh.</span></p><div><button type="button" class="btn-go" data-r="walk">Start 3 minutes</button><button type="button" data-r="later">In 10 minutes</button><button type="button" class="st-link" data-r="never">Don't remind me again</button></div><button type="button" class="st-x" data-r="close" aria-label="Close">✕</button>`;
    b.addEventListener("click", (e) => { const r = (e.target.closest("[data-r]") || { dataset: {} }).dataset.r; if (r === "walk") walk(); else if (r === "later") end(sat.s, sat.s - SIT + 600); else if (r === "end" || r === "close") end(0, 0);
      else if (r === "never") {
        set("lab-rest", 0); end(0, 0);
        b.innerHTML = `<p><b aria-hidden="true">✓</b><span>No more reminders. You can switch them on again in <a href="#me">My learning</a>.</span></p>`;
        document.body.append(b); setTimeout(() => b.remove(), 7000);
      } });
    document.body.append(b); if (now) walk();
  };

  /* ---------- 6. "I'm sleepy" ---------- */
  const sleepy = async () => {
    const m = cur && cur.pane.isConnected ? cur : null, kit = m && m.kit; if (!kit) return;
    if (window.LabReader) LabReader.pause();
    const pick = await kit.practice().then((p) => p.suggest(m.x.slug)).catch(() => ({})), film = kit.films().find((f) => f.x === m.x);
    const d = document.createElement("dialog"); d.className = "st-dlg"; d.setAttribute("aria-label", "Something active");
    const row = (a, i, t, s) => `<button type="button" data-a="${a}"><i aria-hidden="true">${i}</i><span><b>${t}</b>${s}</span></button>`;
    d.innerHTML = `<h2>Sleepy? Do something, don't only read</h2><p>Choose one. Your place in this chapter is kept.</p><div>
      ${row("walk", "🚶", "Walk for 3 minutes", "I count the time and call you back.")}
      ${pick.mock ? row("mock", "🎤", "Answer one interview question aloud", esc(pick.mock.title)) : ""}
      ${pick.lab ? row("lab", "🛠", "Repair some code", `${esc(pick.lab.title)} · ${pick.lab.min} min`) : ""}
      ${film ? row("film", "🎬", "Watch a short film", `${esc(film.title)} · ${film.min} min`) : ""}
      ${row("aloud", "🗣", "Read the next lines aloud yourself", "Switch the voice off and be the teacher.")}</div>
      <p class="st-nap">Still very tired? Then stop for today, or sleep for 10 minutes. A tired hour teaches you little.</p>
      <button type="button" class="st-x" data-a="close" aria-label="Close">✕</button>`;
    document.body.append(d); d.showModal();
    d.addEventListener("close", () => d.remove());
    d.addEventListener("click", (e) => {
      if (e.target === d) return d.close();
      const a = (e.target.closest("[data-a]") || { dataset: {} }).dataset.a; if (!a) return;
      d.close();
      if (a === "walk") rest(true);
      else if (a === "film") kit.openFilm(film);
      else if (a === "mock" || a === "lab") { back = { slug: m.x.slug, title: m.x.title }; location.hash = a === "mock" ? `#mock/${pick.mock.id}` : `#labs/${pick.lab.id}`; }
    });
  };
  // The way back from a lab or an interview to the chapter
  let back = null; const pill = document.createElement("a"); pill.className = "st-back"; pill.hidden = true; document.body.append(pill);
  addEventListener("hashchange", () => {
    const away = back && /^#(mock|labs)\b/.test(location.hash); pill.hidden = !away;
    if (away) { pill.href = `#${back.slug}`; pill.textContent = `‹ Back to ${back.title}`; } else back = null;
  });

  return { start, voice, ended, sleepy, rest, cut, partNow: () => (cur && cur.pane.isConnected && cur.on() ? cur.k : null), now: () => cur, refresh: () => cur && cur.redraw(), sit: (s) => { sat.s = s; } };   // cut, now, sit: checks from the console
})();
