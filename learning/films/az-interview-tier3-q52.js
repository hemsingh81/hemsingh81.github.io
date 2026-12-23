/* Interview film: the spare house (Azure, question 52) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  const key = `<path d="M-14 -16Q-30 -44 0 -46Q28 -44 6 -14" fill="none" stroke="#d2452f" stroke-width="5"/><circle r="13" fill="none" stroke="#e8b23d" stroke-width="8"/><path d="M13 0H52M40 0v13M51 0v13" stroke="#e8b23d" stroke-width="8" stroke-linecap="round"/>`;
  // the spare house, ground line at 0
  const house = `<rect x="-70" y="-90" width="140" height="90" fill="#efd9b4"/><path d="M-84 -86L0 -144L84 -86Z" fill="#a8564a"/><rect x="-18" y="-56" width="36" height="56" rx="4" fill="#7a4b2a"/><circle cx="10" cy="-28" r="3.5" fill="#f1cf6a"/><rect x="30" y="-66" width="28" height="28" rx="3" fill="#ffd96a"/><path d="M44 -66v28M30 -52h28" stroke="#a87a3a" stroke-width="3"/><rect x="-60" y="-66" width="28" height="28" rx="3" fill="#9fc3d8"/>`;
  const chair = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-12 -34V22M12 0V22M-12 0H14" stroke="#7a4b2a" stroke-width="7" stroke-linecap="round" fill="none"/></g>`;

  window.LabFilm.films["az-interview-tier3-q52"] = { title: "The spare house nobody could enter", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The spare house", draw: (d) => `<rect width="640" height="400" fill="#4a5288"/><path d="M0 170H640V400H0Z" fill="#c9798a" opacity=".65"/><path d="M0 400V300Q240 190 420 220Q540 240 640 300V400Z" fill="#587a5a"/>
          <path d="M418 236Q380 290 290 326" stroke="#d9c39a" stroke-width="20" fill="none" stroke-linecap="round" stroke-dasharray="40 4"/><path d="M278 332q-14 2 -26 12M270 326q-16 -6 -30 -2" stroke="#7da06a" stroke-width="5" fill="none"/>
          <g transform="translate(430 236)">${house}</g>
          ${d.g("glow", 430, 166, `<ellipse rx="62" ry="28" fill="#ffe9b0" opacity=".55"/>`, { c: "h" })}
          <rect x="402" y="156" width="56" height="20" rx="3" fill="#fffaf0" stroke="#7a4b2a" stroke-width="3"/>
          ${d.title("The spare house", "nobody could enter", 60)}`,
        lines: [ { say: "This house is for bad days. Everything is ready. Only one thing is missing.", gap: 0.8, do: (s) => { s.show("glow"); } } ] },
      { name: "The question", draw: (d) => `${room(d)}${d.g("key", 418, 302, key)}${d.sign("closed", 320, 62, ["Second site:", "4 hours closed"], { size: 22 })}`,
        lines: [
          { by: "madhavi", say: "A company tested its second site. For four hours, nobody could use it. How do you review that?", cap: "A company tested its second site. For 4 hours, nobody could use it. How do you review that?", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("closed"); } },
          { by: "tanay", say: "My uncle has a spare house, too. We never found it.", gap: 0.8, do: (s) => { s.hide("closed"); s.cam(420, 250, 1.4); s.on("key", "shake"); } },
        ] },
      { name: "The test day", draw: (d) => `${d.room("#dfe9e6", "#b7c8c3", { sky: null, extra: `<rect x="30" y="34" width="104" height="96" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M82 34v96M30 82h104" stroke="#7a4b2a" stroke-width="4"/>` })}
          ${d.wallClock(560, 70, 12, 0)}${d.g("t0", 560, 130, d.text(0, 0, "00:00", { size: 24 }))}${d.g("t12", 560, 130, `<rect x="-40" y="-24" width="80" height="32" rx="6" fill="#dfe9e6"/>` + d.text(0, 0, "00:12", { size: 24, fill: "#a8481f" }), { c: "h" })}
          ${[["one", 210, "Site 1"], ["two", 430, "Site 2"]].map(([id, x, n]) => d.g(id, x, 100, `<rect x="-42" y="-30" width="84" height="56" fill="#efd9b4"/><path d="M-52 -28L0 -68L52 -28Z" fill="#a8564a"/><rect x="-10" y="-6" width="20" height="32" fill="#7a4b2a"/>${d.text(0, 52, n, { size: 19 })}`)).join("")}
          ${d.g("ok", 494, 80, `<circle r="17" fill="#35c46a"/><path d="M-8 0l6 6l10 -12" stroke="#fff" stroke-width="4.500" fill="none"/>`, { c: "h" })}
          ${d.who("chitralekha", 320, 262, 1.2)}${d.table()}${d.cups(190)}
          ${d.g("list", 414, 306, `<rect x="-34" y="-42" width="68" height="84" rx="5" fill="#fffdf6" stroke="#8a6a4a" stroke-width="2"/><path d="M-22 -24h44M-22 -6h44M-22 12h44M-22 28h28" stroke="#9fb3c4" stroke-width="4"/>`)}
          ${d.g("app", 526, 300, `<rect x="-38" y="-26" width="76" height="52" rx="12" fill="#fffdf6" stroke="#3b6ea5" stroke-width="4"/>${d.text(0, 7, "Apps", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "Test day. Chitralekha switches to the second site. The data moves over nicely.", gap: 0.5, do: (s) => { s.send([[210, 100], [430, 100]], { t: "data", ms: 1600 }); s.show("ok"); } },
          { by: "chitralekha", say: "Twelve minutes later, our apps start, stop, and start again.", cap: "00:12. 12 minutes later, our apps start, stop, and start again.", gap: 0.8, do: (s) => { s.hide("t0"); s.show("t12", "app"); s.cam(390, 220, 1.12); s.on("app", "hop"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.grid()}
          ${d.sign("second", 320, 56, "Second site", { c: "", size: 24, fill: "#ffd54a" })}
          ${d.wire("w1", 172, 180, 252, 180, "h")}${d.wire("w2", 388, 180, 468, 180, "h")}${d.wire("w3", 320, 207, 320, 293, "h")}
          ${d.node("vis", 104, 180, "Visitors", { w: 136 })}${d.node("app", 320, 180, "App", { w: 136, c: "h" })}${d.node("db", 536, 180, "Database", { w: 136, c: "h", drum: true })}${d.node("sec", 320, 320, "Secrets", { w: 136, c: "h", icon: "🔐" })}
          ${d.g("q", 320, 122, d.text(0, 14, "?", { size: 52, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "The app needs its passwords from a safe. Then it needs the database.", do: (s) => { s.show("app", "w1", "sec", "w3", "db", "w2"); s.send([[320, 180], [320, 320]], { t: "password?", wait: 500, ms: 1300 }); s.send([[320, 180], [536, 180]], { t: "data?", wait: 2200, ms: 1300 }); } },
          { say: "All of it stands there. The boxes are there, the lights are on. So why does nothing work?", gap: 0.8, do: (s) => { s.show("q"); s.on("app", "hot"); } },
        ] },
      { name: "The first idea", draw: (d) => `${room(d)}${d.g("key", 312, 352, key, { s: 0.9 })}
          ${d.bubble("noaddr", 470, 88, "No address!")}
          ${d.g("mini", 320, 130, `<rect x="-118" y="-84" width="236" height="104" rx="12" fill="#fffdf6" stroke="#0002" stroke-width="2"/><path d="M-100 8Q-30 14 40 4" stroke="#c9a56a" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="18 6"/><g transform="translate(66 10) scale(.56)">${house}</g>`, { c: "h" })}
          ${d.g("held", 344, 262, key, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I know it! The app had no address for the database. So, one wrong address!", do: (s) => { s.cam(390, 210, 1.15); s.show("noaddr"); } },
          { by: "madhavi", say: "True. And after they added the address?", gap: 0.8, do: (s) => { s.hide("noaddr"); s.cam(260, 190, 1.15); s.show("mini"); } },
          { by: "tanay", say: "Then the door didn't open either. There's more than one thing!", gap: 0.8, do: (s) => { s.cam(390, 200, 1.12); s.hide("key"); s.show("held"); s.on("held", "shake"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(4, 5, "4 hours and 5 minutes later: it works"),
        lines: [
          { say: "Now you. You lead the review. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Write down the wrong address as the cause, and close the review" },
            { l: "B", t: "Find the person who built the second site" },
            { l: "C", t: "Find every cause, then build both sites from the same plan" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It's true, but it's only one of the causes. The next test stops at the next door. C is better: find all of them.",
            B: "Then people hide things next time. And the site still can't open. C is better: look for causes, not for somebody to blame.",
            C: "Good choice! Each cause gets a repair, an owner, and a date. And both sites stay the same." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#cfe6f4"/><path d="M0 300H640V400H0Z" fill="#8fb37a"/>
          <g transform="translate(266 300) scale(1.25)">${house}</g>
          <rect x="241" y="210" width="50" height="16" rx="3" fill="#fffaf0" stroke="#7a4b2a" stroke-width="2"/>
          <path d="M266 304Q250 340 190 366" stroke="#d9c39a" stroke-width="18" fill="none" stroke-linecap="round" stroke-dasharray="34 5"/><path d="M180 372q-14 0 -24 10M172 364q-16 -6 -28 -2" stroke="#5f8a50" stroke-width="5" fill="none"/>
          <g transform="translate(76 250)"><rect x="-44" y="-40" width="88" height="90" rx="10" fill="#5b6470"/><rect x="-34" y="-30" width="68" height="70" rx="6" fill="#77818f"/><circle cy="4" r="15" fill="none" stroke="#e8eef7" stroke-width="6"/><path d="M0 4l10 -10" stroke="#e8eef7" stroke-width="5"/></g>
          ${d.g("first", 76, 166, `<rect x="-68" y="-34" width="136" height="58" rx="6" fill="#fffdf6" stroke="#8a6a4a" stroke-width="2"/>${d.text(0, -10, "First house", { size: 19 })}${d.text(0, 14, "only", { size: 19, fill: "#a8481f" })}`, { c: "h" })}
          ${d.g("guest", 176, 326, `<path d="M-72 -26Q-36 -36 0 -26Q36 -36 72 -26V30Q36 20 0 30Q-36 20 -72 30Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M0 -26V30" stroke="#8a5a35" stroke-width="2"/>${d.text(-36, 4, "Name?", { size: 16 })}${d.text(36, 4, "Not here", { size: 15, fill: "#a8481f" })}`, { c: "h" })}
          ${d.g("seats", 526, 266, `${[-58, 0, 58].map((x) => chair(x, -34)).join("")}<rect x="-90" y="-14" width="180" height="16" rx="5" fill="#a8743f"/><path d="M-74 0v62M74 0v62" stroke="#8a5f35" stroke-width="10"/>${[-58, 0, 58].map((x) => chair(x, 40)).join("")}`, { c: "h" })}
          ${d.g("queue", 376, 312, [0, 1, 2].map((k) => `<g transform="translate(${k * 24} ${k * 12})"><rect x="-17" y="-15" width="34" height="30" rx="6" fill="#ffd54a" stroke="#8a6a1a" stroke-width="2"/><circle cx="-5" cy="-2" r="2.5"/><circle cx="5" cy="-2" r="2.5"/></g>`).join(""), { c: "h" })}
          ${d.sign("limit", 510, 134, "Limit: 6 machines", { size: 22, fill: "#22303c", ink: "#ffd54a" })}
          ${d.rule("Built once by hand?", "Then it isn't ready.")}`,
        lines: [
          { say: "The safe opened only for people from the first house.", gap: 0.5, do: (s) => { s.cam(150, 230, 1.35); s.show("first"); } },
          { say: "Nobody had the address of the database.", gap: 0.5, do: (s) => s.cam(230, 290, 1.5) },
          { say: "And with the address, the database didn't know the app's name.", gap: 0.5, do: (s) => { s.show("guest"); s.cam(190, 290, 1.4); } },
          { say: "And inside were only six chairs. The site couldn't grow past six machines.", cap: "And inside were only 6 chairs. The site couldn't grow past 6 machines.", gap: 0.8, do: (s) => { s.cam(440, 230, 1.3); s.hide("guest"); s.show("seats", "queue", "limit"); } },
          { say: "Somebody built this house once, by hand. Then nobody touched it again.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => { const site = (n, o, k) => `${d.text(160 + o, 138, n, { size: 22, fill: "#ffd54a" })}${k === "1" ? `<path d="M130 207L100 243M190 207L220 243" stroke="#a9ecc4" stroke-width="5" stroke-linecap="round"/>` : d.wire("a" + k, 130 + o, 207, 100 + o, 243) + d.wire("b" + k, 190 + o, 207, 220 + o, 243)}${d.node("app" + k, 160 + o, 180, "App", { w: 130 })}${d.node("sec" + k, 84 + o, 270, "Secrets", { w: 126 })}${d.node("db" + k, 236 + o, 270, "Database", { w: 130 })}`;
          const tick = (id, x, y) => d.g(id, x, y, `<circle r="14" fill="#35c46a"/><path d="M-7 0l5 5l9 -10" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" });
          return `${d.grid()}
          ${d.g("sites", 0, 0, `${site("Site 1", 0, "1")}${site("Site 2", 320, "2")}${d.page("plan", 320, 90, ["site", "safe", "address"], { head: "One plan" })}<path d="M320 170V330" stroke="#ffffff30" stroke-width="3"/>${d.who("chitralekha", 320, 360, 0.6)}`)}
          ${d.g("firm", 0, 0, `<path d="M450 207L420 243M510 207L540 243" stroke="#a9ecc4" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${tick("k1", 404, 312)}${tick("k2", 480, 232)}${tick("k3", 556, 312)}

          ${d.bars("bars", 130, 130, 360, [["The test took", 245, "4 h 05 min", "#ffb3a0"], ["Target", 60, "1 hour", "#a9ecc4"]])}
          ${d.g("cal", 320, 200, `<rect x="-160" y="-110" width="320" height="220" rx="14" fill="#fffdf6"/><rect x="-160" y="-110" width="320" height="46" rx="14" fill="#c96f4a"/>${d.text(0, -79, "One year", { size: 24, fill: "#fff" })}${Array.from({ length: 12 }, (_, k) => `<rect x="${-142 + (k % 4) * 74}" y="${-50 + Math.floor(k / 4) * 50}" width="62" height="40" rx="6" fill="${k % 3 === 2 ? "#ffd54a" : "#e8eef2"}"/>`).join("")}`, { c: "h" })}
          ${d.sign("practice", 320, 350, "Practice: 4 times a year", { size: 22 })}`; },
        lines: [
          { by: "chitralekha", say: "Now one plan builds both houses, at every release.", gap: 0.5, do: (s) => { s.send([[320, 90], [160, 180]], { t: "plan", ms: 1300 }); s.send([[320, 90], [480, 180]], { t: "plan", ms: 1300 }); s.show("firm"); } },
          { by: "chitralekha", say: "The safe knows us, the address is there, and the guest book has our name.", gap: 0.6, do: (s) => s.show("k1", "k2", "k3") },
          { say: "The test took over four hours. The target is one hour.", cap: "The test took 4 hours 5 minutes. The target is 1 hour.", gap: 0.6, do: (s) => { s.hide("sites", "firm", "k1", "k2", "k3"); s.show("bars"); } },
          { say: "The price: machines that wait, and a practice day every three months.", cap: "The price: machines that wait, and a practice day every 3 months.", gap: 0.8, do: (s) => { s.hide("bars"); s.show("cal", "practice"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Every cause, no blame", "One plan for both sites", "Practise every 3 months", `
          <path d="M106 250Q100 290 62 316" stroke="#c9a56a" stroke-width="16" fill="none" stroke-linecap="round"/><g transform="translate(106 250)">${house}</g>
          ${d.g("name", 106, 176, `<rect x="-22" y="-10" width="44" height="14" rx="3" fill="#fffaf0" stroke="#7a4b2a" stroke-width="2"/>`)}
          ${d.g("full", 106, 114, `<rect x="-78" y="-19" width="156" height="34" rx="6" fill="#fffaf0" stroke="#7a4b2a" stroke-width="3"/>${d.text(0, 5, "Spare house", { size: 20 })}`, { c: "h" })}
          ${d.g("more", 106, 296, [-72, -36, 0, 36, 72].map((x) => chair(x, 0)).join(""), { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Look for every cause, not for somebody to blame.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Build both sites from one plan.", do: (s) => s.show("l2") },
          { by: "madhavi", say: "And practise, before the bad day comes.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "And the spare house? Now it has an address. And more chairs.", gap: 0.8, do: (s) => s.show("full", "more") },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.on("full", "hop") },
        ] },
    ] };
})();
