/* Learning Lab: short films. A film is a list of scenes; each scene is a drawing (SVG) and some lines. The reading player
   speaks the lines, so play, pause, the time bar, the speed and the voices are the same as for a page.
   Every moment can be drawn from nothing (show(k)), so jumping to any place in the film always gives the right picture. */
(() => {
  const films = {}, NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- 1. Drawing ---------- */
  const g = (id, x, y, inner, { s = 1, c = "" } = {}) => `<g transform="translate(${x} ${y}) scale(${s})"><g data-id="${id}" class="${c}">${inner}</g></g>`;
  const text = (x, y, t, { size = 20, fill = "#22303c", w = 600, a = "middle", id = "", c = "" } = {}) =>
    `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${size}" font-weight="${w}" fill="${fill}"${id ? ` data-id="${id}"` : ""} class="${c}">${esc(t)}</text>`;

  const HAIR = {
    short: (h) => `<path d="M-33 -74C-38 -116 38 -116 33 -74C28 -90 14 -95 0 -94C-14 -95 -28 -90 -33 -74Z" fill="${h}"/>`,
    old: (h) => `<path d="M-33 -68C-42 -92 -28 -106 -20 -104C-26 -92 -30 -82 -30 -70ZM33 -68C42 -92 28 -106 20 -104C26 -92 30 -82 30 -70Z" fill="${h}"/>`,
    bun: (h) => `<circle cx="0" cy="-116" r="14" fill="${h}"/><path d="M-34 -66C-40 -116 40 -116 34 -66C30 -88 12 -96 0 -98C-12 -96 -30 -88 -34 -66Z" fill="${h}"/><path d="M-4 -101C-14 -99 -26 -90 -31 -76" stroke="#d9dbe0" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-24 -126L22 -108" stroke="#e8a33d" stroke-width="5" stroke-linecap="round"/><path d="M22 -108l6 2.4" stroke="#33302c" stroke-width="4" stroke-linecap="round"/>`,
    curly: (h) => `<g fill="${h}"><circle cx="-27" cy="-88" r="11"/><circle cx="-17" cy="-102" r="13"/><circle cx="2" cy="-107" r="14"/><circle cx="19" cy="-101" r="13"/><circle cx="28" cy="-87" r="11"/><circle cx="0" cy="-96" r="14"/></g>`,
    plait: (h) => `<path d="M-34 -62C-42 -118 42 -118 34 -62C31 -88 10 -95 -4 -99C-14 -93 -30 -86 -34 -62Z" fill="${h}"/><path d="M31 -72C44 -54 40 -34 36 -20C32 -4 38 8 34 26" stroke="${h}" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M30 -40l14 5M29 -22l14 5M29 -4l13 4" stroke="#0003" stroke-width="2.5"/><circle cx="34" cy="28" r="5" fill="#e5484d"/>`,
    cap: (h) => `<path d="M-32 -62V-82M32 -62V-82" stroke="${h}" stroke-width="7" stroke-linecap="round"/><path d="M-35 -84C-36 -120 36 -120 35 -84C20 -90 -20 -90 -35 -84Z" fill="#7a4b2a"/><path d="M-35 -84C-20 -91 20 -91 35 -84L35 -79C20 -86 -20 -86 -35 -79Z" fill="#5f3820"/>`,
  };
  const person = (id, x, y, { skin = "#b97a4b", hair = "#1f1b1a", style = "short", cloth = "#3b6ea5", trim = "#fff5", moustache = "", beard = "", glasses = false, bindi = false, tired = false, shawl = "", tag = "", s = 1, c = "" }) => g(id, x, y, `
    <path d="M-66 70C-66 18 -52 -8 -20 -16L20 -16C52 -8 66 18 66 70Z" fill="${cloth}"/>
    <path d="M-14 -18L0 8L14 -18Z" fill="${skin}"/><path d="M-16 -17L0 12L16 -17" fill="none" stroke="${trim}" stroke-width="4"/>
    ${shawl ? `<path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70L-10 70C-34 58 -50 46 -60 30Z" fill="${shawl}"/>` : ""}
    <rect x="-11" y="-44" width="22" height="32" rx="9" fill="${skin}"/><path d="M-11 -30C-4 -22 4 -22 11 -30L11 -36L-11 -36Z" fill="#0002"/>
    <g class="head">
      <circle cx="-32" cy="-68" r="7" fill="${skin}"/><circle cx="32" cy="-68" r="7" fill="${skin}"/>
      <path d="M-32 -76C-32 -112 32 -112 32 -76C32 -50 18 -32 0 -32C-18 -32 -32 -50 -32 -76Z" fill="${skin}"/>
      ${beard ? `<path d="M-32 -68C-31 -44 -18 -30 0 -30C18 -30 31 -44 32 -68C26 -56 16 -56 0 -57C-16 -56 -26 -56 -32 -68Z" fill="${beard}"/>` : ""}
      ${HAIR[style](hair)}
      <g class="eyes" fill="#1d1a19"><ellipse cx="-12" cy="-70" rx="3.5" ry="4.5"/><ellipse cx="12" cy="-70" rx="3.5" ry="4.5"/></g>
      ${tired ? `<path d="M-18 -74h12M6 -74h12" stroke="${skin}" stroke-width="5"/><path d="M-17 -72h11M6 -72h11" stroke="#0006" stroke-width="1.8"/><path d="M-17 -61q5 3 10 0M7 -61q5 3 10 0" stroke="#0003" stroke-width="2" fill="none"/>` : ""}
      <path class="brows" d="M-19 -81q7 -4 13 0M6 -81q6 -4 13 0" stroke="${style === "curly" ? hair : hair === "#e4e4e4" ? "#bbb" : hair}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M0 -68q5 8 -1 10" stroke="#0004" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      ${bindi ? `<circle cx="0" cy="-84" r="2.6" fill="#c8243b"/>` : ""}
      ${glasses ? `<g fill="#ffffff2e" stroke="#2b2b2b" stroke-width="2.4"><circle cx="-12" cy="-69" r="10"/><circle cx="12" cy="-69" r="10"/><path d="M-2 -70h4M-22 -71l-9 -2M22 -71l9 -2"/></g>` : ""}
      <path class="smile" d="M-8 -48q8 6 16 0" stroke="#5b2a22" stroke-width="3" fill="none" stroke-linecap="round"/>
      <ellipse class="mouth" cx="0" cy="-46" rx="8" ry="6" fill="#5b1f1c"/>
      ${moustache ? `<path d="M0 -55C-6 -60 -17 -58 -20 -50C-13 -52 -6 -50 0 -52C6 -50 13 -52 20 -50C17 -58 6 -60 0 -55Z" fill="${moustache}"/>` : ""}
    </g>
    ${tag ? `<g transform="translate(-34 26) rotate(-4)"><rect x="-2" width="46" height="24" rx="4" fill="#fff"/><rect x="-2" width="46" height="7" rx="3" fill="#e5484d"/><path d="M4 15h32M4 19h20" stroke="#8793a0" stroke-width="2"/></g>` : ""}`, { s, c: "person " + c });

  const parcel = (id, x, y, { s = 1, label = "SEALED", c = "" } = {}) => g(id, x, y, `
    <ellipse cx="0" cy="2" rx="62" ry="7" fill="#0003"/>
    <g class="box"><path d="M-55 -70L-38 -88L58 -88L55 -70Z" fill="#d8a566"/><rect x="-55" y="-70" width="110" height="70" rx="3" fill="#c48d4c"/><path d="M-8 -70L4 -88L22 -88L12 -70Z" fill="#efd9a7"/><rect x="-8" y="-70" width="20" height="26" fill="#e7cc92"/>
    <g transform="translate(-46 -36)"><rect width="66" height="27" rx="3" fill="#ffd54a"/><text x="33" y="19" font-size="14" font-weight="800" text-anchor="middle" fill="#3a2b08">${esc(label)}</text></g></g>`, { s, c });
  const crow = (id, x, y, t = "KUKDOO-KOO!", s = 1) => g(id, x, y, `<path d="M-104 0L-84 -13L-92 -32L-64 -29L-56 -48L-30 -36L-8 -54L10 -37L38 -49L48 -30L78 -34L74 -14L106 -4L82 9L92 28L62 27L50 44L24 32L0 48L-16 32L-46 43L-54 26L-84 28L-78 11Z" fill="#ffdf57" stroke="#d9891e" stroke-width="4" stroke-linejoin="round"/>${text(0, 6, t, { size: 22, w: 800, fill: "#7a2b10" })}`, { s, c: "h burst" });
  const rooster = (id, x, y, { s = 1, c = "" } = {}) => g(id, x, y, `
    <path d="M34 -40C62 -62 66 -20 44 -8ZM36 -48C54 -84 76 -46 48 -28Z" fill="#1f8a5b"/>
    <path d="M-14 0v12M14 0v12M-22 13h16M6 13h16" stroke="#e07b1a" stroke-width="5" stroke-linecap="round"/>
    <circle cx="4" cy="-36" r="38" fill="#2ba36c"/><g class="rhead"><path d="M-36 -100C-34 -116 -26 -112 -24 -104C-20 -118 -10 -114 -11 -103C-4 -112 4 -106 0 -94Z" fill="#e5484d"/><path d="M-38 -50C-44 -92 -8 -112 6 -84C12 -70 8 -54 4 -46Z" fill="#f08c2e"/><path d="M-36 -82L-54 -76L-36 -70Z" fill="#ffc531"/><path class="beak" d="M-36 -72L-50 -70L-35 -64Z" fill="#e6a817"/><circle cx="-20" cy="-84" r="5" fill="#fff"/><circle cx="-21" cy="-84" r="2.6" fill="#111"/><path d="M-34 -64q-3 12 4 14q6 -4 2 -14z" fill="#e5484d"/></g>
    <circle cx="6" cy="-30" r="25" fill="#fff" stroke="#155c3e" stroke-width="4"/><g stroke="#155c3e" stroke-width="3" stroke-linecap="round"><path d="M6 -50v4M6 -14v4M-14 -30h4M22 -30h4"/><path class="hand" d="M6 -30v-15"/><path d="M6 -30l10 6"/></g>`, { s, c });
  const clockFace = (x, y, r, col, k) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fffaf0" stroke="${col}" stroke-width="${r / 5}"/><g class="hands" style="--d:${-k * 3.7}s"><path d="M0 0V${-r * 0.62}" stroke="#333" stroke-width="${r / 11}" stroke-linecap="round"/></g><path d="M0 0L${r * 0.36} ${r * 0.18}" stroke="#333" stroke-width="${r / 8}" stroke-linecap="round"/><circle r="${r / 11}" fill="#c0392b"/></g>`;
  const node = (id, x, y, label, { w = 124, h = 54, fill = "#f4f7fb", ink = "#1f2f45", icon = "", c = "" } = {}) => g(id, x, y, `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="#0002" stroke-width="2"/>${icon ? `<text x="${-w / 2 + 21}" y="7" font-size="20" text-anchor="middle">${icon}</text>` : ""}${text(icon ? 14 : 0, 7, label, { size: 18.5, w: 700, fill: ink })}<circle class="lamp" cx="${w / 2 - 4}" cy="${-h / 2 + 4}" r="8" fill="#35c46a" stroke="#0f2138" stroke-width="3"/>`, { c: "node " + c });
  const wire = (id, x1, y1, x2, y2, c = "") => `<path data-id="${id}" class="wire ${c}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
  const bubble = (id, x, y, t, { fill = "#dff5e3", w = 0 } = {}) => { const W = w || t.length * 9.6 + 26; return g(id, x, y, `<path d="M${-W / 2 + 10} -18H${W / 2 - 10}Q${W / 2} -18 ${W / 2} -8V8Q${W / 2} 18 ${W / 2 - 10} 18H${-W / 2 + 26}L${-W / 2 + 8} 28L${-W / 2 + 12} 18H${-W / 2 + 10}Q${-W / 2} 18 ${-W / 2} 8V-8Q${-W / 2} -18 ${-W / 2 + 10} -18Z" fill="${fill}" stroke="#0002"/>${text(0, 6, t, { size: 17, w: 600 })}`, { c: "h" }); };
  const bike = (id, x, y, s = 1) => g(id, x, y, `<circle cx="-26" cy="0" r="14" fill="none" stroke="#e8eef7" stroke-width="5"/><circle cx="28" cy="0" r="14" fill="none" stroke="#e8eef7" stroke-width="5"/><path d="M-26 0L-8 -22L16 -22L28 0M-8 -22L4 0L-26 0" stroke="#ff9f43" stroke-width="6" fill="none" stroke-linejoin="round"/><path d="M16 -22l-2 -14h10" stroke="#ff9f43" stroke-width="5" fill="none"/><path d="M-12 -26C-14 -50 0 -56 6 -46L14 -32" stroke="#ffd54a" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="6" cy="-64" r="11" fill="#b97a4b"/><path d="M-6 -66A12 12 0 0 1 18 -66Z" fill="#e5484d"/><rect x="-42" y="-44" width="24" height="22" rx="3" fill="#c48d4c"/>`, { s });
  const draw = { g, text, person, parcel, crow, rooster, clockFace, node, wire, bubble, bike, esc };

  /* ---------- 2. The stage ---------- */
  let box = null, film = null, cur = -1, scene = null, live = false, runs = 0, chosen = null, before = null;
  const $ = (s) => box.querySelector(s), it = (id) => box.querySelector(`.fl-svg [data-id="${id}"]`);
  const speed = () => { try { return JSON.parse(localStorage.getItem("lab-reader")).speed || 1; } catch (e) { return 1; } };
  const api = {
    show: (...ids) => ids.forEach((id, k) => { const e = it(id); if (!e) return; e.style.transitionDelay = live ? `${k * 0.18}s` : ""; e.classList.remove("h"); }),
    hide: (...ids) => ids.forEach((id) => { const e = it(id); if (e) { e.style.transitionDelay = ""; e.classList.add("h"); } }),
    on: (id, c) => it(id) && it(id).classList.add(c),
    off: (id, c) => it(id) && it(id).classList.remove(c),
    set: (id, t) => { const e = it(id); if (e) e.textContent = t; },
    move: (id, x, y, s = 1) => { const e = it(id); if (e) e.style.transform = `translate(${x}px, ${y}px) scale(${s})`; },
    // The camera looks at a point, closer or further away
    cam: (x = 320, y = 200, z = 1) => { x = Math.max(320 / z, Math.min(640 - 320 / z, x)); y = Math.max(200 / z, Math.min(400 - 200 / z, y)); $(".fl-cam").style.transform = `translate(${320 - x * z}px, ${200 - y * z}px) scale(${z})`; },
    // Something travels along a line of points. Only when the film really plays this moment
    send: async (points, { t = "", fill = "#ffd54a", wait = 0, ms = 750, stop = false, w = 0 } = {}) => {
      if (!live || still.matches) return;
      const my = runs, e = document.createElementNS(NS, "g"), W = w || Math.max(34, t.length * 10 + 18);
      e.innerHTML = `<rect x="${-W / 2}" y="-14" width="${W}" height="28" rx="7" fill="${fill}" stroke="#0004" stroke-width="2"/>${t ? text(0, 6, t, { size: 16, w: 700 }) : `<path d="M${-W / 2 + 3} -11L0 3L${W / 2 - 3} -11" fill="none" stroke="#0006" stroke-width="2.5"/>`}`;
      e.style.opacity = 0; $(".fl-fx").append(e);
      const at = ([x, y]) => `translate(${x}px, ${y}px)`, n = points.length - 1;
      const a = e.animate([{ transform: at(points[0]), opacity: 0 }, ...points.slice(0, -1).flatMap((p, k) => [{ transform: at(p), opacity: 1, offset: (k + 0.08) / n }, { transform: at(points[k + 1]), opacity: 1, offset: Math.min(0.98, (k + 0.9) / n) }]), { transform: at(points[n]), opacity: stop ? 1 : 0 }], { duration: n * ms, delay: wait, fill: "both", easing: "linear" });
      a.playbackRate = speed();
      try { await a.finished; } catch (x) { return; }
      if (stop && my === runs) { const b = e.animate([{ transform: at(points[n]) }, { transform: at([points[n][0] - 26, points[n][1] + 4]), offset: 0.25 }, { transform: at([points[n][0] - 34, points[n][1] + 90]) + " rotate(24deg)", opacity: 0 }], { duration: 1500, fill: "both", easing: "ease-in" }); b.playbackRate = speed(); try { await b.finished; } catch (x) { return; } }
      e.remove();
    },
  };

  const steps = () => film.steps;
  const setScene = (s, soft) => {
    scene = s; runs++;
    const svg = $(".fl-svg");
    svg.innerHTML = `<g class="fl-cam">${s.draw(draw)}<g class="fl-fx"></g></g>`;
    svg.classList.remove("fade"); if (soft) { void svg.getBoundingClientRect(); svg.classList.add("fade"); }
  };
  const act = (k) => { const s = steps()[k]; if (s.do) s.do(api); };
  const show = (k) => {
    const s = steps()[k], fresh = s.scene !== scene || k !== cur + 1;
    live = false; box.classList.add("jump");
    if (fresh) {
      const soft = s.scene !== scene;
      setScene(s.scene, soft);
      for (let j = steps().findIndex((x) => x.scene === s.scene); j < k; j++) act(j);
      void $(".fl-svg").getBoundingClientRect();
    } else { runs++; $(".fl-fx").innerHTML = ""; }
    box.classList.remove("jump"); live = true; cur = k; act(k);
    box.querySelectorAll(".person.talk").forEach((e) => e.classList.remove("talk"));
    const who = film.cast[s.by] || {}, e = it(s.by); if (e) e.classList.add("talk");
    $(".fl-who").textContent = who.name || ""; $(".fl-who").style.setProperty("--who", who.color || "#8fb7ff"); $(".fl-who").hidden = !who.name;
    $(".fl-say").textContent = s.cap || s.say;
    const ask = $(".fl-ask"); ask.hidden = !s.ask; $(".fl-end").hidden = true;
    if (s.ask) {
      ask.innerHTML = s.ask.map((o) => `<button type="button" data-pick="${o.l}"><b>${o.l}</b><span>${esc(o.t)}</span></button>`).join("");
      if (chosen) ask.querySelector(`[data-pick="${chosen}"]`).classList.add("mine");
    }
  };
  const lineOf = (k, l) => { const s = steps()[k]; if (!s.answers) return; const o = s.answers[l]; s.say = o; s.cap = null; };

  /* ---------- 3. Opening and closing ---------- */
  const REST = ".lab-top, .lab-shell, .dock, .skip";
  const close = () => {
    if (!box) return;
    const b = box; box = null; film = null; cur = -1; scene = null; runs++;
    b.remove(); document.body.classList.remove("filming");
    document.querySelectorAll(REST).forEach((e) => { e.inert = false; });
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    removeEventListener("keydown", keys, true); removeEventListener("hashchange", leave);
    if (before && before.isConnected) before.focus({ preventScroll: true });
  };
  const leave = () => window.LabReader.close();
  const keys = (e) => {
    if (e.key === "Escape" && !document.fullscreenElement) { e.preventDefault(); leave(); }
    if (e.key === " " && !e.target.closest("button, select, input")) { e.preventDefault(); document.querySelector('.player [data-p="play"]').click(); }
  };
  const open = (slug) => {
    const f = films[slug]; if (!f || box) return;
    before = document.querySelector(`.film-btn[data-slug="${slug}"]`); film = { ...f, steps: [] }; chosen = null;
    f.scenes.forEach((s) => s.lines.forEach((l) => film.steps.push({ ...l, scene: s, part: s.name })));
    film.steps.forEach((s, k) => { if (s.answers) lineOf(k, s.best); });
    box = document.createElement("section");
    box.className = "film jump"; box.setAttribute("role", "region"); box.setAttribute("aria-label", `Film: ${f.title}`);
    box.innerHTML = `<header><b>🎬 ${esc(f.title)}</b><button type="button" data-f="full" title="Full screen" aria-label="Full screen">⛶</button><button type="button" data-f="close" title="Close the film" aria-label="Close the film">✕</button></header>
      <div class="fl-mid"><div class="fl-stage"><svg class="fl-svg" viewBox="0 0 640 400" aria-hidden="true"></svg></div>
      <div class="fl-cap"><p><span class="fl-who"></span><span class="fl-say"></span></p><div class="fl-ask" hidden></div>
      <div class="fl-end" hidden><button type="button" data-f="again">Watch again</button><button type="button" data-f="read" class="main">Read the chapter</button></div></div></div>`;
    document.body.append(box); document.body.classList.add("filming");
    document.querySelectorAll(REST).forEach((e) => { e.inert = true; });
    if (!document.documentElement.requestFullscreen) $('[data-f="full"]').hidden = true;
    show(0); live = false;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const f1 = b.dataset.f, l = b.dataset.pick;
      if (l) { chosen = l; $(".fl-ask").hidden = true; const k = steps().findIndex((s) => s.answers); lineOf(k, l); window.LabReader.say(k, steps()[k].say); }
      else if (f1 === "full") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
      else if (f1 === "again") window.LabReader.say(0);
      else leave();
    });
    addEventListener("keydown", keys, true); addEventListener("hashchange", leave);
    $('[data-f="close"]').focus({ preventScroll: true });
    window.LabReader.film({
      steps: film.steps, cast: film.cast, show, closed: close,
      state: (s) => { if (!box) return; box.classList.toggle("quiet", s !== "play"); $(".fl-svg").getAnimations({ subtree: true }).forEach((a) => { if (a.playState === "finished" || a instanceof CSSTransition) return; s === "play" ? a.play() : a.pause(); }); },
      ask: () => { const b = $(".fl-ask button"); if (b) b.focus({ preventScroll: true }); },
      end: () => { if (box) { $(".fl-end").hidden = false; $(".fl-end .main").focus({ preventScroll: true }); } },
    });
  };
  window.LabFilm = { films, open };
})();
