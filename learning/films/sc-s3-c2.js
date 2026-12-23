/* Scale Chronicles 3.2: The professor's photo that vanished */
(() => {
  const T = window.LabFilm.team;
  // Shared by the six films: Duckworth, Ma, the whiteboard
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const keyboard = (x, y, w = 170) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2} -10H${w / 2}L${w / 2 + 10} 16H${-w / 2 - 10}Z" fill="#4a5260"/><path d="M${-w / 2 + 8} -3H${w / 2 - 8}M${-w / 2 + 5} 5H${w / 2 - 5}" stroke="#d5dbe4" stroke-width="5" stroke-dasharray="9 4"/></g>`;
  const ma = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "knot", hair: "#f4f2ee", glasses: true, bindi: true, cloth: "#f1e3bd", shawl: "#f8edd0", trim: "#c0392b", skin: "#b97a4b" })}
    <path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70" stroke="#c0392b" stroke-width="6" fill="none"/>
    <g transform="translate(40 30) rotate(8)"><rect x="-14" y="-24" width="28" height="46" rx="5" fill="#23282f"/><rect x="-10" y="-19" width="20" height="34" rx="2" fill="#dcecf8"/><ellipse cx="0" cy="22" rx="17" ry="10" fill="#b97a4b"/></g>`, { s, c });
  const board = (d, id, x, y, days, c = "") => d.g(id, x, y, `<rect x="-100" y="-38" width="200" height="76" rx="7" fill="#fdfefe" stroke="#8d99a6" stroke-width="6"/>${d.text(0, -8, "Fan-out incident:", { size: 19, w: 700 })}${d.text(0, 24, days + " days ago", { size: 24, w: 800, fill: "#b4432f" })}`, { c });
  const win = (x, y, sky = "#bfe0f2", rain = false) => `<g transform="translate(${x} ${y})"><rect width="112" height="96" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/>${rain ? `<path d="M14 12l-6 16M38 26l-6 16M70 10l-6 16M96 30l-6 16M22 58l-6 16M80 62l-6 16M50 68l-6 16M102 68l-5 14" stroke="#e8f2ff" stroke-width="3" stroke-linecap="round"/>` : ""}<path d="M56 0v96M0 48h112" stroke="#7a4b2a" stroke-width="4"/></g>`;
  const wall = (w = "#efe6da", f = "#cdb89d") => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const roundMa = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="60" fill="#f6d9b0" stroke="#7a4b2a" stroke-width="6"/>${ma(d, id + "-m", 0, 18, 0.5)}`, { c });
  const face = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-34" y="-30" width="68" height="60" rx="4" fill="#bfe0f2"/><path d="M-22 30Q0 0 22 30Z" fill="#23356b"/><circle cy="-4" r="14" fill="#b97a4b"/><path d="M-13 0Q0 24 13 0Q0 8 -13 0Z" fill="#cfcfcf"/><path d="M-10 -8h8M2 -8h8" stroke="#333" stroke-width="3"/></g>`;
  const plate = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-26" y="-26" width="52" height="52" rx="4" fill="#fff" stroke="#8793a0" stroke-width="2"/><ellipse cy="10" rx="21" ry="8" fill="#c9d3dd"/><circle cx="-9" cy="4" r="7" fill="#e8a33d"/><circle cx="7" cy="5" r="7" fill="#e8a33d"/><circle cx="-1" cy="-6" r="7" fill="#f0b552"/></g>`;
  const vc = (d, id, x, y, s, c = "") => d.person(id, x, y, { s, c, style: "old", hair: "#bdbdbd", beard: "#c9c9c9", glasses: true, cloth: "#23356b", trim: "#f1cf6a" });
  const hall = () => `<rect width="640" height="400" fill="#43294a"/><path d="M0 300H640V400H0Z" fill="#6b4252"/>${[0, 1, 2, 3].map((k) => `<path d="M${k * 160} 0Q${k * 160 + 80} 36 ${k * 160 + 160} 0" stroke="#4f7a55" stroke-width="5" fill="none"/>${[1, 2, 3, 4].map((j) => `<circle class="fl-lamp" style="--d:${(j + k) * 0.4}s" cx="${k * 160 + j * 32}" cy="${[0, 15, 20, 20, 15][j]}" r="4" fill="#ffd98a"/>`).join("")}`).join("")}`;
  const frame = (x, y, w = 200, h = 130) => `<rect x="${x - w / 2 - 14}" y="${y - h / 2 - 14}" width="${w + 28}" height="${h + 28}" rx="8" fill="#e8eef7"/><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="#2b3550" stroke="#c8912f" stroke-width="7"/>`;
  const taxi = (d, id, x, y, pic, c = "slow") => d.g(id, x, y, `<ellipse cy="2" rx="44" ry="6" fill="#0003"/><path d="M-40 -8V-24Q-26 -26 -22 -40H18Q28 -26 40 -24V-8Z" fill="#f3c022"/><path d="M-18 -36H-3V-26H-24ZM1 -36H15L22 -26H1Z" fill="#cfe8f6"/><path d="M-40 -16h80" stroke="#2b2b2b" stroke-width="4" stroke-dasharray="6 6"/><circle cx="-22" cy="-7" r="9" fill="#2b2b2b"/><circle cx="22" cy="-7" r="9" fill="#2b2b2b"/>${pic}`, { c });
  const roofPic = `<g transform="translate(-2 -58) scale(.55)"><rect x="-34" y="-30" width="68" height="60" rx="4" fill="#bfe0f2" stroke="#fff" stroke-width="5"/><path d="M-30 26L-8 0L6 14L16 4L30 26Z" fill="#4f7a55"/></g>`;
  window.LabFilm.films["sc-s3-c2"] = { title: "The professor's photo that vanished", cast: { ...T },
    scenes: [
      { name: "The big screen", draw: (d) => `${hall()}${frame(320, 230, 210, 130)}${d.g("photo", 320, 230, face(0, 0, 2))}
          ${d.title("The professor's photo", "that vanished", 72)}
          ${Array.from({ length: 11 }, (_, k) => `<g transform="translate(${20 + k * 60} ${356 + (k % 3) * 14})"><circle r="22" fill="#1c1220"/><path d="M-32 60Q-32 20 0 20Q32 20 32 60Z" fill="#1c1220"/></g>`).join("")}`,
        lines: [
          { say: "A professor posts his first photo. A whole hall is watching. And the photo is gone.", gap: 0.9, do: (s) => { s.hide("photo"); s.cam(320, 205, 1.03); } },
        ] },
      { name: "On the stage", draw: (d) => `${hall()}${frame(320, 214, 200, 130)}
          ${d.who("kalyani", 100, 274, 1.15)}<path d="M136 306L156 270" stroke="#222" stroke-width="7"/><circle cx="160" cy="263" r="11" fill="#555"/>
          ${vc(d, "vc", 540, 274, 1.15)}<g transform="translate(496 300) rotate(-12)"><rect x="-14" y="-24" width="28" height="46" rx="5" fill="#23282f"/><rect x="-10" y="-19" width="20" height="34" rx="2" fill="#dcecf8"/></g>
          <path d="M0 340H640V400H0Z" fill="#2c1c30"/>
          ${d.g("crowd", 0, 0, Array.from({ length: 24 }, (_, k) => `<rect x="${14 + k * 26}" y="${352 + (k % 4) * 8}" width="10" height="17" rx="2" fill="#dcecf8"/>`).join(""), { c: "h" })}
          ${d.num("users", 320, 72, "210,000", "users")}
          ${d.bubble("magic", 150, 90, "Magic!", { fill: "#fff1cf" })}
          ${d.g("p1", 270, 214, face(0, 0, 1.25), { c: "h" })}${d.g("p2", 370, 214, face(0, 0, 1.25), { c: "h" })}
          ${roundMa(d, "ma", 270, 64)}${d.g("sweets", 374, 64, `<rect x="-36" y="-42" width="104" height="84" rx="12" fill="#23282f"/>${plate(-7, 0)}<g transform="translate(46 0) scale(.95)">${plate(-3, 0)}</g>`, { c: "h" })}`,
        lines: [
          { say: "Five months have passed. Sangam now has two hundred and ten thousand users.", cap: "Five months have passed. Sangam now has 210,000 users.", gap: 0.5, do: (s) => { s.show("crowd", "users"); s.cam(320, 215, 1.06); } },
          { by: "kalyani", say: "He asked me on stage where his photo went. I said: magic!", gap: 0.9, do: (s) => { s.hide("users"); s.cam(300, 200, 1.06); s.show("magic"); } },
          { say: "So he posts it again. Now he has two.", gap: 0.8, do: (s) => { s.cam(); s.hide("magic"); s.show("p1", "p2"); } },
          { by: "kalyani", say: "My mother has two as well. She isn't pleased.", gap: 0.8, do: (s) => s.show("ma", "sweets") },
        ] },
      { name: "The puzzle", draw: (d) => `${wall("#3b3552", "#574a62")}${win(24, 40, "#1c2140")}<circle cx="56" cy="64" r="10" fill="#ffe9b0"/>
          <rect x="176" y="24" width="288" height="160" rx="10" fill="#20303f" stroke="#39434f" stroke-width="8"/>
          <ellipse cx="130" cy="344" rx="92" ry="44" fill="#c2572b"/><ellipse cx="510" cy="344" rx="92" ry="44" fill="#2f7f7c"/>
          ${d.who("keerthi", 130, 290, 1.1)}${d.who("kishore", 510, 290, 1.1)}<ellipse cx="130" cy="366" rx="92" ry="28" fill="#c2572b"/><ellipse cx="510" cy="366" rx="92" ry="28" fill="#2f7f7c"/>${duck(d, "duck", 320, 376, 0.8)}
          ${d.text(320, 62, "Errors: 0.1%", { size: 28, w: 800, fill: "#a9ecc4", id: "err" })}
          ${d.g("pairs", 320, 126, [-96, -40, 40, 96].map((x, k) => `<g transform="translate(${x} 0) scale(.7)">${k < 2 ? face(0, 0) : plate(0, 0)}</g>`).join(""), { c: "h" })}
          ${d.g("saved", 248, 106, `${face(0, 14, 1)}<circle cx="34" cy="-12" r="13" fill="#35c46a"/><path d="M28 -12l5 5l8 -10" stroke="#fff" stroke-width="3" fill="none"/>${d.text(0, 68, "Saved", { size: 19, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.g("empty", 392, 106, `<rect x="-42" y="-22" width="84" height="72" rx="6" fill="#fff"/><circle cx="-26" cy="-8" r="8" fill="#b9c6cc"/><path d="M-12 -8h42" stroke="#b9c6cc" stroke-width="5"/><rect x="-32" y="8" width="64" height="34" fill="none" stroke="#b9c6cc" stroke-width="2" stroke-dasharray="5 5"/>${d.text(0, 68, "Profile", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { by: "keerthi", say: "No errors. Nothing is down. But people post everything twice.", gap: 0.6, do: (s) => { s.cam(280, 200, 1.1); s.show("pairs"); } },
          { say: "The photo is saved. So why can't he see it?", gap: 1, do: (s) => { s.hide("pairs", "err"); s.show("saved", "empty"); s.cam(320, 170, 1.12); } },
        ] },
      { name: "How a post travels", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱"], app: [2, 2, "App", "🖥️"], main: [3, 2, "Main database", "", { drum: true }], c1: [4, 1, "Copy 1", "", { drum: true, w: 100, h: 74 }], c2: [4, 3, "Copy 2", "", { drum: true }] }, ["phone>app", "app>main", "main>c1", "main>c2"]),
        lines: [
          { say: "A new post goes into the main database.", gap: 0.4, do: (s) => s.send([[92, 158], [244, 158], [396, 158]], { t: "photo", wait: 300, ms: 1000 }) },
          { say: "Two copies write everything down too, a moment later.", gap: 0.4, do: (s) => { s.send([[396, 158], [548, 70]], { t: "photo", wait: 500, ms: 1300 }); s.send([[396, 158], [548, 246]], { t: "photo", wait: 500, ms: 1300 }); s.on("c1", "hot"); s.on("c2", "hot"); } },
          { say: "And whoever reads, reads from a copy.", gap: 0.6, do: (s) => { s.off("c1", "hot"); s.off("c2", "hot"); s.send([[92, 158], [244, 158], [548, 70]], { t: "my page", fill: "#c9f2d6", wait: 300, ms: 1100 }); s.on("c1", "hot"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#efe6da", "#cdb89d"), ["kishore", "ramesh", "lalita", "keerthi"], { tea: false, extra: `
          ${d.cups(158, 318)}${board(d, "bd", 376, 72, 0)}
          ${d.g("cache", 92, 356, `<rect x="-50" y="-26" width="100" height="52" rx="10" fill="#f4f7fb"/>${d.text(0, 7, "Cache", { size: 20, w: 800 })}`, { c: "h" })}${d.g("q", 92, 312, d.text(0, 0, "?", { size: 36, w: 800, fill: "#b4432f" }), { c: "h" })}${d.g("green", 138, 332, `<circle r="10" fill="#35c46a"/>`, { c: "h" })}
          ${d.g("napkin", 396, 340, `<path d="M-84 -46L82 -50L86 40L-80 44Z" fill="#fffdf6" stroke="#d8cfc0" stroke-width="2"/><g fill="none" stroke="#3b6ea5" stroke-width="3"><circle cx="-36" cy="-4" r="36"/><circle cx="46" cy="-4" r="30"/></g>${d.text(-36, 2, "Friends", { size: 16, w: 800 })}${d.text(46, 2, "Me", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("tick", 362, 357, `<path d="M-9 0l7 8l13 -16" stroke="#2f8f6b" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("note", 244, 90, `<ellipse cx="-7" cy="14" rx="9" ry="7" fill="#7d5a94"/><path d="M1 14V-18q12 2 14 16" stroke="#7d5a94" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}` }),
        lines: [
          { by: "kishore", say: "Is our new cache losing posts? It's only ten days old.", gap: 0.5, do: (s) => { s.cam(280, 210, 1.1); s.show("cache", "q"); } },
          { by: "lalita", say: "Who can't see the photo? His friends, or only he?", gap: 0.6, do: (s) => { s.cam(360, 210, 1.1); s.show("napkin"); } },
          { by: "kishore", say: "His friends see it. Only he can't!", gap: 0.8, do: (s) => { s.cam(280, 215, 1.1); s.hide("q"); s.show("green", "tick"); } },
          { by: "ramesh", say: "Oh. We made copy one smaller, to save money.", gap: 0.9, do: (s) => { s.cam(300, 200, 1.1); s.show("note"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 19, "20:19, and the dance begins at 20:45"),
        lines: [
          { say: "Now you. Copy one is late. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Let every post wait until both copies have it" },
            { l: "B", t: "Show authors their page from the main database for 30 seconds" },
            { l: "C", t: "Empty the new cache" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then the slowest copy decides how long everybody waits. Tonight, that's many seconds. B is better: only the author reads from the main database.",
            B: { say: "Good choice! They see their own photo at once. Everybody else can read from the copies.", cap: "Good choice! For 30 seconds, authors read from the main database." },
            C: "But the cache is fine. The friends see the photo there. B is better: only the author reads from the main database." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f0b98a"/><path d="M0 120H640V400H0Z" fill="#d98f7a" opacity=".5"/>
          <g stroke="#7b5a6e" stroke-width="7" fill="none"><path d="M0 232H640"/><path d="M150 232V100M490 232V100"/><path d="M0 200Q80 190 150 104Q320 290 490 104Q560 190 640 200" stroke-width="4"/></g>
          <path d="M0 300H640V400H0Z" fill="#6d6470"/><path d="M0 372H640" stroke="#e8ddd0" stroke-width="4" stroke-dasharray="24 20"/>
          <g transform="translate(72 346)"><rect x="-62" y="-136" width="124" height="136" fill="#f3e2c4"/><path d="M-72 -134L0 -176L72 -134Z" fill="#a6583c"/><rect x="-18" y="-52" width="36" height="52" fill="#7a4b2a"/></g>
          <g transform="translate(578 346)"><rect x="-42" y="-86" width="84" height="86" fill="#f3e2c4"/><path d="M-50 -84L0 -116L50 -84Z" fill="#2f7f7c"/><rect x="-16" y="-48" width="32" height="48" fill="#4d2c16"/></g>
          ${d.sign("mn", 90, 140, "Main database", { c: "", size: 19 })}${d.sign("cp", 578, 204, "Copy 1", { c: "", size: 19 })}
          ${[0, 1, 2, 3].map((k) => taxi(d, "t" + k, 100 + k * 96, 352, k === 2 ? `<g transform="translate(-2 -58) scale(.55)"><rect x="-38" y="-34" width="76" height="68" rx="4" fill="#fff"/>${face(0, 0)}</g>` : roofPic)).join("")}
          ${d.g("worker", 508, 344, `${d.person("wk", 0, -30, { s: 0.45, style: "short", cloth: "#c8912f" })}<rect x="-14" y="-32" width="28" height="22" rx="2" fill="#bfe0f2" stroke="#fff" stroke-width="3"/>`, { c: "h slow" })}
          ${d.sign("late", 516, 76, "11.8 seconds late", { fill: "#22303c", ink: "#ffd54a", size: 22 })}
          ${d.g("prof", 0, 0, `<rect x="212" y="120" width="190" height="126" rx="8" fill="#fff3d6" stroke="#7a4b2a" stroke-width="7"/>${vc(d, "vcw", 264, 208, 0.54)}<rect x="318" y="150" width="66" height="56" fill="#2b3550" stroke="#c8912f" stroke-width="5"/>`, { c: "h" })}
          ${d.who("kishore", 484, 350, 1, { c: "h" })}
          ${d.rule("A copy is always a little late.", "Show people their own work first.")}`,
        lines: [
          { say: "Every new photo drives to the copy. But the small copy unpacks too slowly.", gap: 0.5, do: (s) => { [0, 1, 2, 3].forEach((k) => s.move("t" + k, 86 + k * 4, 0)); s.show("worker"); s.move("worker", 66, -4); } },
          { say: "It's nearly twelve seconds behind. The professor looked after three.", cap: "It's 11.8 seconds behind. The professor looked after 3.", gap: 0.8, do: (s) => { s.hide("worker"); s.show("late", "prof"); } },
          { by: "kishore", say: "So it didn't disappear. It was just in Kolkata traffic.", gap: 0.9, do: (s) => { s.hide("late", "prof"); s.show("kishore"); s.cam(430, 300, 1.4); } },
          { say: "A copy is always a little late. Show people their own work first.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱"], app: [2, 2, "App", "🖥️"], main: [3, 2, "Main database", "", { drum: true }], c1: [4, 1, "Copy 1", "", { drum: true }], c2: [4, 3, "Copy 2", "", { drum: true }] }, ["phone>app", "app>main", "main>c1", "main>c2"], `
          ${d.sign("n1", 548, 136, "341", { fill: "#9aa3ad", ink: "#fff", size: 19 })}${d.sign("n2", 548, 314, "342", { fill: "#35c46a", ink: "#fff", size: 19 })}
          ${d.sign("price", 230, 316, "The price: a bigger copy", { size: 21 })}${d.then("Before: 7,450 double posts", "Test: 0 double posts", 370)}`),
        lines: [
          { say: "Now every author gets a small ticket with a number.", gap: 0.4, do: (s) => s.send([[244, 158], [92, 158]], { t: "No. 342", wait: 300, ms: 1500, stop: false }) },
          { say: "A copy may only answer if it has reached this number.", gap: 0.6, do: (s) => { s.show("n1", "n2"); s.on("c2", "hot"); s.send([[244, 158], [548, 246]], { t: "my page", fill: "#c9f2d6", wait: 900, ms: 1400 }); } },
          { say: "And every photo has its own number. Send it twice, and it's saved once.", gap: 0.6, do: (s) => { s.off("c2", "hot"); s.send([[92, 158], [244, 158], [396, 158]], { t: "No. 7", ms: 1100 }); s.send([[92, 158], [244, 158]], { t: "No. 7", wait: 1200, ms: 1100, stop: true }); s.on("main", "hot"); } },
          { say: "The price: a bigger copy, and one more question after each post.", gap: 0.5, do: (s) => { s.off("main", "hot"); s.show("price"); s.on("c1", "shake"); } },
          { say: "In the test, they post and look fifty thousand times. The photo is always there.", cap: "In the test: 50,000 tries, 100% correct. The photo is always there.", gap: 0.8, do: (s) => { s.off("c1", "shake"); s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "Fresh? Let it prove it.", "A copy needs the same power.", "One photo. Once.", `
          <rect x="54" y="78" width="104" height="92" rx="4" fill="#fffaf0" stroke="#c8912f" stroke-width="7"/>
          <g transform="translate(106 318) scale(1.7)">${taxi(d, "tx", 0, 0, "", "")}</g>
          ${d.g("pic", 106, 214, face(0, 0, 1.15), { c: "slow" })}`),
        lines: [
          { by: "lalita", say: "Don't guess that a copy is fresh. Let it prove it.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "ramesh", say: "And a copy isn't a cheap main database.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "kalyani", say: "The professor's photo is on the big screen. Once! I could cry.", gap: 0.8, do: (s) => { s.show("l3"); s.move("pic", 0, -90); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.03) },
        ] },
    ] };
})();
