/* The film of The Scale Chronicles, season 2, chapter 6: the fourth door that nobody owned */
(() => {
  const T = window.LabFilm.team;
  const WALL = "#efe6da", FLOOR = "#cdb89d";
  const bg = (w, f) => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/>`;
  const lampAt = (x, y, col = "#35c46a", r = 10) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="#22262d" stroke-width="3"/>`;
  const door = (x, y, w, h, col = "#7d5a94") => `<rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" rx="8" fill="${col}" stroke="#5f3820" stroke-width="4"/><circle cx="${x + w / 2 - 12}" cy="${y - h / 2}" r="4" fill="#f1cf6a"/>`;
  const jar = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-22" y="-52" width="44" height="54" rx="8" fill="#c9d3dc" stroke="#7d8b99" stroke-width="3"/><rect x="-18" y="-46" width="36" height="44" fill="#e0a93a"/><rect x="-25" y="-61" width="50" height="11" rx="4" fill="#7d8b99"/></g>`;
  const can = (x, y) => `<g transform="translate(${x} ${y})"><circle r="17" fill="#aab4bf" stroke="#5d6975" stroke-width="3"/><circle r="4" fill="#5d6975"/><circle cy="-9" r="3.5" fill="#5d6975"/><circle cy="9" r="3.5" fill="#5d6975"/><circle cx="-9" r="3.5" fill="#5d6975"/><circle cx="9" r="3.5" fill="#5d6975"/></g>`;
  const mob = (col = "#bfe0f2") => `<rect x="-9" y="-15" width="18" height="30" rx="4" fill="#23282f"/><rect x="-6" y="-11" width="12" height="21" rx="2" fill="${col}"/>`;
  const player = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-19" y="-14" width="38" height="28" rx="4" fill="#d8c7a0" stroke="#7a6a48" stroke-width="3"/><path d="M-5 -7l12 7l-12 7z" fill="#7a4b2a"/></g>`;
  const screen = (d, id, x, t, col, c = "") => d.g(id, x, 70, `<rect x="-132" y="-44" width="264" height="88" rx="10" fill="#1f3350" stroke="#39434f" stroke-width="6"/>${d.text(0, 8, t, { size: 22, w: 800, fill: col })}`, { c });

  window.LabFilm.films["sc-s2-c6"] = { title: "The fourth door that nobody owned", cast: { ...T },
    scenes: [
      { name: "The house", draw: (d) => `${bg("#e9c9a0", "#a9a86a")}<path d="M70 172L280 84L490 172Z" fill="#a6583c"/><rect x="90" y="170" width="380" height="170" fill="#f6e7cf"/>
          ${[150, 270, 390].map((x) => door(x, 340, 70, 118) + lampAt(x, 200)).join("")}
          ${door(538, 340, 46, 74, "#8d96a3")}<g fill="#5f8a4a"><circle cx="584" cy="322" r="32"/><circle cx="556" cy="340" r="22"/><circle cx="610" cy="340" r="26"/></g>
          ${d.text(320, 46, "The fourth door", { size: 40, w: 800, id: "t1" })}${d.text(320, 82, "that nobody owned", { size: 28, w: 800, fill: "#7a3b1e", id: "t2" })}`,
        lines: [{ say: "This house has three doors. Everybody knows them. Tonight, somebody uses the fourth.", gap: 0.8 }] },
      { name: "The coffee hill", auto: false, draw: (d) => `${bg(WALL, FLOOR)}
          ${[280, 400, 520].map((x) => `<rect x="${x}" y="26" width="108" height="190" rx="6" fill="#cde9f5" stroke="#7a4b2a" stroke-width="6"/><path d="M${x + 3} 213V170q18 -26 36 -6q16 -30 38 -4q18 -12 28 8v45Z" fill="#4f8a5a"/>`).join("")}
          <rect x="24" y="24" width="220" height="92" rx="8" fill="#fff" stroke="#8793a0" stroke-width="5"/>
          ${d.g("q", 134, 70, `${d.text(0, -6, "What did the", { size: 23, w: 800 })}${d.text(0, 24, "system allow?", { size: 23, w: 800 })}`, { c: "h" })}
          ${d.who("murali", 120, 262, 1.15)}${d.who("sharada", 350, 262, 1.15)}${d.who("damini", 540, 262, 1.15)}${d.table()}
          <g fill="#fff" stroke="#8793a0" stroke-width="2"><path d="M70 338h70l6 36h-82zM168 342h62l6 30h-74z"/><path d="M84 350h42M82 360h46" fill="none"/></g>${jar(285, 368)}${jar(420, 368)}
          ${d.sign("rs", 350, 78, "₹2,140", { fill: "#fff1cf", size: 30 })}
          ${d.sign("test", 540, 78, ["Test:", "Sunday, 19:00"], { fill: "#fffdf6", size: 20 })}`,
        lines: [
          { say: "The final is over. The team of Chitra meets between coffee bushes.", gap: 0.4, do: (s) => { s.cam(320, 215, 1.05); } },
          { by: "murali", say: "Today we ask what the system allowed. Not who did it.", gap: 0.7, do: (s) => { s.show("q"); s.cam(190, 170, 1.4); } },
          { by: "sharada", say: "Two hundred and fourteen shortcuts in four years. Most of them were right.", cap: "214 shortcuts in 4 years. Most of them were right.", gap: 0.6, do: (s) => { s.cam(); s.show("rs"); } },
          { by: "damini", say: "The league wants proof. Turn off one video network, on a real Sunday.", gap: 0.6, do: (s) => { s.hide("rs"); s.show("test"); s.cam(325, 190, 1.04); } },
        ] },
      { name: "How video travels", draw: (d) => d.system({ ph: [1, 2, "Phones", "📱"], a: [2.5, 1, "Network A", "", { c: "h" }], b: [2.5, 2, "Network B", "", { c: "h" }], c: [2.5, 3, "Network C", "", { c: "h" }], st: [4, 2, "Film store", "🎞️"] }, ["st>a", "st>b", "st>c", "a>ph", "b>ph", "c>ph"], `
          ${d.g("few", 0, 0, Array.from({ length: 20 }, (_, k) => `<g transform="translate(${46 + (k % 10) * 30} ${322 + Math.floor(k / 10) * 42})">${mob(k === 13 ? "#ffd54a" : "#bfe0f2")}</g>`).join(""), { c: "h" })}
          ${d.sign("stop", 490, 342, "Another alarm? Stop!", { fill: "#fff1cf", size: 21 })}`),
        lines: [
          { say: "Three networks bring the films to the phones.", gap: 0.4, do: (s) => { s.show("a", "b", "c"); s.go("st", "a", { t: "film", wait: 900, ms: 900 }); s.go("a", "ph", { t: "film", wait: 1800, ms: 900 }); } },
          { say: "If A is gone, the phones go to B or C.", gap: 0.4, do: (s) => { s.hide("a", "st-a", "a-ph"); s.go("st", "b", { t: "film", wait: 500, ms: 900 }); s.go("b", "ph", { t: "film", wait: 1400, ms: 900 }); } },
          { say: "The test is for five viewers in a hundred. And it has a stop rule.", cap: "The test is for 5% of viewers. And it has a stop rule.", gap: 0.6, do: (s) => s.show("few", "stop") },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#d9d3e0", "#a99c95")}${screen(d, "s1", 164, "Test viewers: fine", "#a9ecc4")}${screen(d, "s2", 476, "Film store: too busy", "#ffd1a8", "h")}
          ${d.who("murali", 130, 262, 1.2)}${d.who("raghunath", 510, 262, 1.2)}${d.table()}
          ${d.g("wait", 320, 176, [-34, 0, 34].map((x) => `<g transform="translate(${x} 0) scale(1.5)">${mob("#8d96a3")}</g>`).join(""), { c: "h" })}
          ${d.g("plan", 320, 362, `<rect x="-90" y="-32" width="180" height="66" rx="5" fill="#fff" stroke="#8793a0" stroke-width="2"/>${["A", "B", "C"].map((l, k) => `<rect x="${-70 + k * 52}" y="-22" width="36" height="46" rx="4" fill="#c9b6d6"/>${d.text(-52 + k * 52, 9, l, { size: 20, w: 800 })}`).join("")}`)}`,
        lines: [
          { by: "raghunath", say: "The phones moved in forty-one seconds. It's boring. I love it.", cap: "The phones moved in 41 seconds. It's boring. I love it.", gap: 0.8, do: (s) => s.cam(325, 230, 1.04) },
          { say: "Then an alarm rings, for people who aren't in the test. Their films start slowly.", gap: 0.5, do: (s) => { s.cam(); s.show("s2", "wait"); } },
          { say: "Everything on the plan works. So who is emptying the film store?", gap: 1, do: (s) => { s.hide("s1", "s2"); s.cam(320, 300, 1.25); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room(WALL, FLOOR, { sky: "#7a6a9a" }), ["murali", "pavitra", "raghunath", "sharada"], { tea: false, extra: `
          ${d.g("note", 244, 364, `<rect x="-66" y="-26" width="132" height="54" rx="5" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/>${d.text(0, -2, "Why, though?", { size: 17, w: 800 })}<path d="M-48 10h96M-48 20h80" stroke="#8793a0" stroke-width="2"/>`, { c: "h" })}
          ${d.g("lap", 320, 66, `<rect x="-120" y="-44" width="240" height="84" rx="9" fill="#39434f"/><rect x="-112" y="-36" width="224" height="68" rx="4" fill="#20303f"/><path d="M-140 40H140L130 52H-130Z" fill="#aab4bf"/>${d.text(0, 5, "31 of 101: unknown", { size: 20, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("sw", 92, 360, `<rect x="-56" y="-26" width="112" height="54" rx="10" fill="#fffaf0" stroke="#7a4b2a" stroke-width="3"/>${d.text(0, -4, "Test: on", { size: 17, w: 800 })}<rect x="-24" y="4" width="48" height="18" rx="9" fill="#35c46a"/><circle cx="15" cy="13" r="8" fill="#fff"/>`, { c: "h" })}` }),
        lines: [
          { by: "raghunath", say: "Are networks B and C too small?", gap: 0.8 },
          { by: "pavitra", say: "No, they're fine. Something takes films directly from the store.", gap: 0.6, do: (s) => { s.cam(); s.show("note", "lap"); } },
          { by: "murali", say: "Then let's look at the clock, not at the owner.", gap: 0.8, do: (s) => { s.hide("lap"); s.show("sw"); s.cam(150, 270, 1.4); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 5, "19:05, and the stop rule gives you 2 minutes"),
        lines: [
          { say: "Now you. The test is going well. But other viewers are waiting. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Stop the test with one switch" }, { l: "B", t: "Go on, because the store is only a little too full" }, { l: "C", t: "First find out who owns the unknown traffic" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Three minutes later, everything is normal. And you've already learned the most important thing.",
            B: "Those people never joined the test. If you break your own stop rule, nobody will trust the next one. A is better.",
            C: "Here, the answer is: nobody. The viewers would wait while you search. A is better." } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#f0dcc0", "#b8a37e")}<path d="M16 120L170 60L320 120Z" fill="#a6583c"/><rect x="26" y="118" width="288" height="222" fill="#f6e7cf"/>
          <rect x="314" y="80" width="310" height="260" fill="#8b7765"/><path d="M314 80h310" stroke="#5f3820" stroke-width="10"/>
          ${["A", "B", "C"].map((l, k) => door(76 + k * 82, 340, 56, 104) + lampAt(76 + k * 82, 214) + d.text(76 + k * 82, 192, l, { size: 24, w: 800 })).join("")}
          ${door(336, 340, 40, 68, "#8d96a3")}
          ${d.g("cans", 0, 0, [152, 232, 312].map((y) => `<path d="M376 ${y}h232" stroke="#5f3820" stroke-width="7"/>${[0, 1, 2, 3, 4].map((k) => can(398 + k * 48, y - 21)).join("")}`).join(""))}
          ${d.g("dark", 76, 340, `${door(0, 0, 56, 104, "#4a4058")}${lampAt(0, -126, "#4a4f58")}`, { c: "h" })}
          ${d.g("openb", 158, 340, `<rect x="-24" y="-100" width="48" height="98" fill="#3a2a1c"/><path d="M-24 -100l-18 10v96l18 -8z" fill="#7d5a94"/>`, { c: "h" })}
          ${d.g("old", 46, 364, `${player(0, 0)}<rect x="24" y="-30" width="62" height="42" rx="4" fill="#fff" stroke="#8793a0" stroke-width="2"/>${d.text(55, -3, "News", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("leaf", 334, 232, `<path d="M0 0q14 -12 24 2q-12 14 -24 -2z" fill="#c9822f"/>`, { c: "h slow" })}
          ${d.sign("faded", 345, 240, ["Downloads,", "year 1"], { fill: "#d9d3c7", ink: "#6b6357", size: 21 })}
          ${d.g("many", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => player(110 + (k % 4) * 52, 356 + Math.floor(k / 4) * 30)).join(""), { c: "h" })}
          ${d.g("hole", 336, 340, `<rect x="-18" y="-66" width="36" height="64" fill="#3a2a1c"/>`, { c: "h" })}
          ${d.g("roll", 340, 366, can(0, 0) + can(38, 6) + can(78, -2) + can(118, 8) + can(158, 2), { c: "h" })}
          ${d.g("staff", 0, 0, `${[152, 232].map((y) => `<path d="M376 ${y}h232" stroke="#5f3820" stroke-width="7"/>`).join("")}${[["Films", 386, "#3b6ea5"], ["Converter", 476, "#4d6b45"], ["Pictures", 568, "#a5366f"]].map(([t, x, col], k) => d.person("p" + k, x, 290, { s: 0.55, cloth: col, style: ["short", "plait", "curly"][k] }) + `<rect x="${x - (t === "Converter" ? 45 : 36)}" y="304" width="${t === "Converter" ? 90 : 72}" height="28" rx="6" fill="#fff"/>` + d.text(x, 324, t, { size: 16, w: 800 })).join("")}`, { c: "h" })}
          ${d.rule("Every door needs an owner.", "Look at the traffic, not the plan.")}`,
        lines: [
          { say: "Years ago, Sharada built a small door for downloads. Then everybody forgot it.", gap: 0.5, do: (s) => { s.show("faded", "leaf"); s.move("leaf", -16, 100); s.cam(330, 200, 1.2); } },
          { say: "Old players on news sites remembered it. When A was gone, they didn't go to B.", gap: 0.5, do: (s) => { s.cam(170, 280, 1.45); s.hide("faded", "leaf"); s.show("dark", "openb", "old"); } },
          { say: "Twelve thousand viewers went straight through the fourth door.", cap: "12,400 viewers went straight through the fourth door.", gap: 0.6, do: (s) => { s.cam(); s.hide("old"); s.show("many", "hole", "roll"); s.move("many", 130, -34, 0.9); } },
          { say: "One store served everybody. So everybody had to wait.", gap: 0.6, do: (s) => { s.hide("many", "cans", "roll"); s.show("staff"); s.cam(470, 230, 1.4); } },
          { say: "Every door needs an owner. Find the doors in the traffic, not on the plan.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ ph: [1, 1.62, "Phones", "📱"], a: [2.5, 0.77, "Network A"], b: [2.5, 1.62, "Network B"], c: [2.5, 2.48, "Network C"], st: [4, 1.62, "Film store", "🎞️"], films: [4, 1.1, "Films", "", { c: "h" }], dls: [4, 2.2, "Downloads", "", { c: "h" }] }, ["st>a", "st>b", "st>c", "a>ph", "b>ph", "c>ph", "films>a", "films>b", "dls>b", "dls>c"], `
          ${d.g("way", 548, 288, `<rect x="-72" y="-25" width="144" height="50" rx="12" fill="#c3c9d1"/>${d.text(0, 7, "Downloads", { size: 19, w: 700 })}`)}
          ${d.g("green", 388, 263, lampAt(0, 0, "#35c46a", 9), { c: "h" })}
          ${d.g("all", 320, 200, `<rect x="-304" y="-185" width="608" height="372" rx="14" fill="#fffdf6"/>${d.text(0, -142, "All doors: 1,211", { size: 26, w: 800 })}${Array.from({ length: 14 }, (_, k) => `<rect x="${k < 7 ? -250 : 20}" y="${-118 + (k % 7) * 40}" width="230" height="30" rx="6" fill="#ffe28a"/>${d.text(k < 7 ? -135 : 135, -97 + (k % 7) * 40, "Owner: ?", { size: 18, w: 800 })}`).join("")}`, { c: "h" })}
          ${d.sign("rel", 320, 362, "No owner? No release.", { fill: "#ffd1a8", size: 24 })}
          ${d.then("First test: stopped", "Second test: no alarm", 362)}`),
        lines: [
          { say: "Now downloads also use the three networks.", gap: 0.4, do: (s) => { s.move("way", -228, 0); s.show("green"); } },
          { say: "Films and downloads get separate stores.", gap: 0.5, do: (s) => { s.hide("st", "st-a", "st-b", "st-c"); s.show("films", "dls"); } },
          { say: "Every night, a list finds all doors. There were twelve hundred. Fourteen had no owner.", cap: "Every night, a list finds all doors. There were 1,211 doors. 14 had no owner.", gap: 0.7, do: (s) => { s.hide("a"); s.show("all"); } },
          { say: "The price: a new door without an owner stops the release.", gap: 0.6, do: (s) => { s.hide("all"); s.show("a", "rel"); } },
          { say: "Two weeks later, they test with five times more people. No alarm.", gap: 0.8, do: (s) => { s.hide("rel"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "A good test finds the unknown door.", "Every door has an owner.", "Amma: thumbs up", `
          ${door(70, 318, 80, 120, "#e8b93d")}${lampAt(70, 180)}
          ${d.g("jar", 160, 318, jar(0, 0))}
          ${d.sign("own", 80, 140, "Owner?", { fill: "#fff1cf", size: 19 })}${d.sign("team", 100, 140, "Playback team", { fill: "#a9ecc4", size: 19 })}
          ${d.g("amma", 108, 68, `<g transform="scale(.52)"><rect x="-54" y="-94" width="108" height="188" rx="17" fill="#23282f"/><rect x="-46" y="-80" width="92" height="160" rx="6" fill="#eef4fa"/><text y="18" font-size="52" text-anchor="middle">👍</text></g>`, { c: "h" })}`),
        lines: [
          { by: "raghunath", say: "Best test ever. It found the door before the next final did.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "sharada", say: "I'd like to give the old door to the debt jar.", gap: 0.8, do: (s) => { s.show("l2", "own"); s.move("jar", -20, 0); } },
          { by: "gokul", say: "And this time, Amma was in the test. Thumbs up!", gap: 0.8, do: (s) => { s.hide("own"); s.show("team", "l3", "amma"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.on("amma", "hop"); } },
        ] },
    ] };
})();
