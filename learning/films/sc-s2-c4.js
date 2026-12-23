/* The film of The Scale Chronicles, season 2, chapter 4: six counters, and everybody stands at one */
(() => {
  const T = window.LabFilm.team;
  const WALL = "#efe6da", FLOOR = "#cdb89d";
  const bg = (w, f) => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/>`;
  const fig = (x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 44C-22 8 -14 -4 0 -4S22 8 22 44Z" fill="${col}"/><circle cy="-18" r="15" fill="#b97a4b"/><path d="M-15 -20C-14 -38 14 -38 15 -20C6 -28 -6 -28 -15 -20Z" fill="#241c1a"/></g>`;
  const raider = (col) => `<circle cy="-52" r="15" fill="#b97a4b"/><path d="M-15 -55C-12 -72 12 -72 15 -55C5 -62 -5 -62 -15 -55Z" fill="#241c1a"/><path d="M0 -36V8" stroke="${col}" stroke-width="28" stroke-linecap="round"/><path d="M-8 -26L-40 -10M8 -26L38 -44M-6 14L-34 34M8 14L40 22" stroke="#b97a4b" stroke-width="10" stroke-linecap="round" fill="none"/>`;
  const chair = (x, y) => `<rect x="${x - 82}" y="${y - 90}" width="164" height="180" rx="40" fill="#a6583c"/><rect x="${x - 98}" y="${y + 10}" width="34" height="90" rx="16" fill="#8d4730"/><rect x="${x + 64}" y="${y + 10}" width="34" height="90" rx="16" fill="#8d4730"/>`;
  const win = (d, id, x, y, name, c = "h") => d.g(id, x, y, `<rect x="-66" y="-52" width="132" height="102" rx="10" fill="#dfe8f5" stroke="#23282f" stroke-width="6"/>${d.who(name, 0, 20, 0.6).replace("</g></g>", "</g></g>")}`, { c });
  const drawer = (d, id, x, y, n, c = "") => d.g(id, x, y, `<rect x="-42" y="-30" width="84" height="66" rx="8" fill="#b98a5c"/><rect x="-34" y="-22" width="68" height="50" rx="5" fill="#d8ac7c"/>${d.text(0, 24, String(n), { size: 22, w: 800 })}<path d="M-12 -12h24" stroke="#7a4b2a" stroke-width="6" stroke-linecap="round"/>`, { c });
  const card = (d, id, x, y, t, w, c = "h") => d.g(id, x, y, `<rect x="${-w / 2}" y="-17" width="${w}" height="34" rx="6" fill="#ffd54a"/>${d.text(0, 6, t, { size: 17, w: 800 })}`, { c });
  const film = (x, y) => `<rect x="${x}" y="${y}" width="34" height="24" rx="3" fill="#ffd54a"/><path d="M${x + 12} ${y + 6}l12 6l-12 6z" fill="#7a4b2a"/>`;
  const sys = (d, extra) => d.system({ fans: [1, 1, "Fans", "👥", { c: "h" }], svc: [2.4, 1, "Comment service", "", { c: "h", w: 176 }], db: [3.9, 1, "Database", "🗄️", { c: "h" }] }, ["fans>svc", "svc>db"], extra);
  const clerkWin = (d, id, x, n, c = "") => d.g(id, x, 150, `<rect x="-34" y="-70" width="68" height="128" rx="8" fill="#7a4b2a"/><rect x="-27" y="-42" width="54" height="78" rx="4" fill="#bfe0f2"/>${n === "" ? "" : `${fig(0, 0, "#4d6b45", 0.8)}${d.text(0, -49, String(n), { size: 20, w: 800, fill: "#fff" })}`}<rect x="-34" y="36" width="68" height="12" fill="#c48d4c"/>`, { c });

  window.LabFilm.films["sc-s2-c4"] = { title: "Six counters, and everybody stands at one", cast: { ...T },
    scenes: [
      { name: "The raid", draw: (d) => `${bg("#efe6da", "#cdb89d")}<g fill="#fff6dc">${[60, 190, 450, 580].map((x) => `<circle cx="${x}" cy="26" r="11"/>`).join("")}</g>
          <path d="M40 270H600L640 400H0Z" fill="#c4634a"/><path d="M80 290H560L590 380H50Z" fill="none" stroke="#fff" stroke-width="4"/><path d="M320 290V380" stroke="#fff" stroke-width="4"/>
          ${[225, 320, 415].map((x) => `<g transform="translate(${x} 338)">${raider("#e0903a")}</g>`).join("")}
          <g transform="translate(330 208) rotate(24) scale(1.15)">${raider("#3b6ea5")}</g>
          ${d.text(320, 66, "Six counters,", { size: 36, w: 800, id: "t1" })}${d.text(320, 108, "and everybody stands at one", { size: 30, w: 800, fill: "#a0522d", id: "t2" })}`,
        lines: [{ say: "Seven points in one raid! The whole country wants to say something about it.", cap: "7 points in one raid! The whole country wants to say something about it.", gap: 0.5 }] },
      { name: "The wedding", draw: (d) => `${d.g("wed", 0, 0, `${bg("#f6e0c8", "#d9b08c")}${Array.from({ length: 33 }, (_, k) => `<circle cx="${k * 20}" cy="${22 + Math.abs(((k % 8) - 4)) * -6 + 26}" r="9" fill="${k % 2 ? "#f0a02a" : "#f4c542"}"/>`).join("")}
            ${d.person("g1", 500, 236, { style: "bun", cloth: "#a5366f", s: 0.72 })}${d.person("g2", 586, 236, { style: "short", cloth: "#12777a", s: 0.72, moustache: "#1f1b1a" })}
            ${d.who("murali", 186, 262, 1.3)}
            ${d.g("plate", 100, 326, `<ellipse rx="52" ry="17" fill="#fffaf0" stroke="#c8a064" stroke-width="3"/><ellipse cx="-14" cy="-6" rx="22" ry="11" fill="#e0a93a"/><ellipse cx="18" cy="-4" rx="18" ry="9" fill="#fff"/><circle cx="4" cy="-13" r="9" fill="#a85f2c"/><circle cx="-38" cy="8" r="11" fill="#a96b3d"/>`)}
            ${d.phone("ph", 312, 276, `${d.text(0, -34, "Comment", { size: 17, w: 800, fill: "#a33" })}${d.text(0, -12, "not sent", { size: 17, w: 800, fill: "#a33" })}<rect x="-36" y="8" width="72" height="30" rx="12" fill="#c3c9d1"/><circle cx="0" cy="92" r="1"/>`, { s: 0.95 })}
            <circle cx="276" cy="340" r="14" fill="#a96b3d"/>`)}
          ${d.g("home", 0, 0, `${bg("#efe6da", "#cdb89d")}${chair(190, 270)}${d.who("amma", 190, 262, 1.3)}${d.phone("ap", 190, 336, "", { s: 0.5 })}
            ${[0, 1, 2, 3].map((k) => d.bubble("b" + k, 450, 90 + k * 60, "super raid!!", { fill: "#c3c9d1", w: 180, c: "" })).join("")}`, { c: "h" })}
          ${d.g("stage", 0, 0, `${bg("#3a2f55", "#7a4b2a")}<rect x="150" y="30" width="340" height="120" rx="14" fill="#14243a" stroke="#ffd54a" stroke-width="6"/>${d.text(320, 102, "Comments: 48,210", { size: 32, w: 800, fill: "#fff" })}
            ${d.person("com", 320, 272, { style: "old", hair: "#cfcfcf", cloth: "#e8dcc0", trim: "#8a7a55", moustache: "#cfcfcf", skin: "#a96b3d", s: 1.05 })}<rect x="268" y="318" width="104" height="82" rx="8" fill="#a8743f"/>`, { c: "h" })}`,
        lines: [
          { say: "Murali is at a wedding. In one hand, he has his dinner.", gap: 0.4, do: (s) => s.cam(200, 255, 1.42) },
          { say: "In the other, he has a problem. Comments fail on the raid clip.", gap: 0.5, do: (s) => s.cam(300, 250, 1.48) },
          { by: "gokul", say: "Amma typed \"super raid\" four times. Nothing happened!", gap: 0.8, do: (s) => { s.cam(); s.hide("wed"); s.show("home"); } },
          { by: "damini", say: "And the commissioner is watching the number live, on stage.", gap: 0.5, do: (s) => { s.hide("home"); s.show("stage"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room(WALL, FLOOR)}
          ${d.g("gauge", 150, 230, `<circle r="104" fill="#fffaf0" stroke="#7a4b2a" stroke-width="8"/><path d="M-78 0A78 78 0 0 1 78 0" stroke="#d8dee6" stroke-width="18" fill="none"/><path d="M-78 0A78 78 0 0 1 -71 -33" stroke="#35a46a" stroke-width="18" fill="none"/><path d="M0 0L-62 -29" stroke="#22303c" stroke-width="7" stroke-linecap="round"/><circle r="9" fill="#22303c"/>${d.text(0, 56, "14% used", { size: 30, w: 800 })}`)}
          ${d.g("pile", 450, 370, [[-70, 0], [4, 0], [76, 0], [-38, -38], [38, -38], [-70, -76], [4, -76], [70, -76], [-30, -114], [42, -114], [6, -152]].map(([x, y]) => `<rect x="${x - 34}" y="${y - 30}" width="68" height="30" rx="12" fill="#c3c9d1" stroke="#8d96a3" stroke-width="2"/><path d="M${x - 20} ${y - 15}h40" stroke="#8d96a3" stroke-width="4" stroke-linecap="round"/>`).join(""))}
          ${d.sign("fail", 450, 134, "3 of 4 fail", { fill: "#22303c", ink: "#ffd54a", size: 27 })}
          ${win(d, "vw", 270, 72, "murali")}`,
        lines: [
          { by: "pavitra", say: "The database uses only fourteen percent. But three of four comments fail.", cap: "The database uses only 14%. But 3 of 4 comments fail.", gap: 0.7, do: (s) => s.show("fail") },
          { by: "murali", say: "Both can be true. An average hides one busy spot.", gap: 0.8, do: (s) => { s.show("vw"); s.cam(320, 170, 1.05); } },
        ] },
      { name: "How comments live", draw: (d) => sys(d, `${[0, 1, 2, 3, 4, 5].map((k) => drawer(d, "d" + k, 70 + k * 100, 310, k, "h")).join("")}
          ${[0, 1, 2, 3].map((k) => d.g("f" + k, 548, 140, film(-17, -12), { c: "h" })).join("")}
          ${card(d, "raid", 370, 254, "Raid clip", 106)}
          ${d.g("cm", 370, 196, [0, 1, 2].map((k) => `<rect x="-44" y="${k * 13 - 12}" width="88" height="10" rx="5" fill="#dff5e3"/>`).join(""), { c: "h" })}`),
        lines: [
          { say: "Every comment goes to a service, and then into the database.", gap: 0.4, do: (s) => { s.show("fans", "svc", "db"); s.send([[92, 70], [305, 70], [533, 70]], { t: "super raid!!", fill: "#dff5e3", wait: 900, ms: 1800 }); } },
          { say: "The database has six parts. Each video lives in one of them.", gap: 0.4, do: (s) => { s.show("d0", "d1", "d2", "d3", "d4", "d5", "f0", "f1", "f2", "f3"); [[-478, 120], [-378, 120], [-78, 120], [22, 120]].forEach(([x, y], k) => s.move("f" + k, x, y)); } },
          { say: "That's fast. All comments of one video lie together.", gap: 0.6, do: (s) => { s.hide("f0", "f1", "f2", "f3"); s.show("raid", "cm"); s.cam(370, 260, 1.5); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#e2d6cf", "#bfa68c", { sky: "#5b6a9a" }), ["sharada", "raghunath", "pavitra"], { tea: false, extra: `
          ${d.g("sweets", 320, 362, `<rect x="-44" y="-20" width="88" height="34" rx="6" fill="#c8243b"/>${[-27, -9, 9, 27].map((x) => `<circle cx="${x}" cy="-22" r="9" fill="#f0a02a"/>`).join("")}`)}
          ${[[225, 1], [415, 0]].map(([x, full]) => `<g transform="translate(${x} 358)"><rect x="-22" y="-40" width="44" height="58" rx="7" fill="#c9d3dc" stroke="#7d8b99" stroke-width="3"/><rect x="-18" y="${full ? -36 : 6}" width="36" height="${full ? 50 : 8}" fill="#e0a93a"/><rect x="-25" y="-48" width="50" height="10" rx="4" fill="#7d8b99"/></g>`).join("")}
          ${win(d, "vw", 92, 68, "murali", "")}
          ${d.g("six", 326, 62, `<rect x="-150" y="-54" width="300" height="108" rx="10" fill="#14243a"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-134 + k * 46}" y="${k === 3 ? -32 : 26}" width="34" height="${k === 3 ? 66 : 8}" rx="3" fill="${k === 3 ? "#ff9f8f" : "#8fc1ff"}"/>${d.text(-117 + k * 46, 50, String(k), { size: 16, fill: "#fff" })}`).join("")}${d.text(21, -35, "100%", { size: 18, w: 800, fill: "#fff" })}${d.text(-80, -4, "about 10%", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}` }),
        lines: [
          { by: "sharada", say: "Let's buy three times more database. More can't hurt.", gap: 0.5 },
          { by: "raghunath", say: "It can hurt the bill. Where would the new power go?", gap: 0.8, do: (s) => s.cam(320, 210, 1.06) },
          { by: "pavitra", say: "Part three is completely full. The other five are nearly asleep!", gap: 0.8, do: (s) => { s.cam(); s.show("six"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(22, 14, "22:14, and the commissioner speaks at 22:30"),
        lines: [
          { say: "Now you. One clip fills one part of the database. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Buy much more database power" }, { l: "B", t: "Turn off comments on the clip" }, { l: "C", t: "Let each fan write once in thirty seconds, and show a saved page of comments" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The clip still lives in one part, and that part has a limit. You'd pay for more empty space. C is better.",
            B: "All other videos work again at once. But the fans lose their voice, and the number stands still on stage. C is better.",
            C: { say: "Good choice! The load falls to a small part. And Damini has a sentence for the stage. Once in thirty seconds.", cap: "Good choice! The load falls to a small part. And Damini has a sentence for the stage. Once in 30 seconds." } } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#f1e5cf", "#c9b08e")}<path d="M0 46Q320 -6 640 46" stroke="#8a5a35" stroke-width="10" fill="none"/>
          ${[0, 1, 2, 3, 4, 5].map((k) => clerkWin(d, "w" + k, 48 + k * 76, k)).join("")}
          ${clerkWin(d, "n1", 520, "", "h")}${clerkWin(d, "n2", 596, "", "h")}
          ${["A", "E", "I", "M", "R", "V"].map((l, k) => d.g("l" + k, 48 + k * 76, 58, `<circle r="18" fill="#ffd54a"/>${d.text(0, 7, l, { size: 20, w: 800 })}`, { c: "h" })).join("")}
          ${d.g("walk", 0, 0, fig(48, 290, "#a5366f") + fig(200, 300, "#4d6b45") + fig(428, 292, "#c8912f"), { c: "h" })}
          ${[0, 1, 2, 4, 5].map((k) => d.g("tea" + k, 70 + k * 76, 186, `<path d="M-8 -8h16l-3 18h-10z" fill="#fff" stroke="#a85f2c" stroke-width="2"/>`, { c: "h" })).join("")}
          ${d.g("queue", 0, 0, fig(276, 240, "#3b6ea5", 0.95) + fig(262, 288, "#3b6ea5") + fig(290, 336, "#3b6ea5", 1.05) + fig(350, 362, "#3b6ea5", 1.1) + fig(420, 366, "#3b6ea5", 1.1), { c: "h" })}
          ${d.g("vas", 352, 288, `${d.who("vasanth", 0, 0, 0.72)}<g transform="translate(0 40)"><path d="M-28 -12H28L22 18H-22Z" fill="#b5652f"/><ellipse cy="-12" rx="30" ry="8" fill="#e0a93a"/></g>`, { c: "h" })}
          ${d.sign("other", 515, 272, "41,000 other videos", { fill: "#22303c", ink: "#ffd54a", size: 19 })}
          ${d.rule("Don't plan for the average.", "Plan for the busiest.")}`,
        lines: [
          { say: "Think of six ticket windows. The first letter of your name decides where you go.", gap: 0.4, do: (s) => { s.show("l0", "l1", "l2", "l3", "l4", "l5", "walk"); } },
          { say: "Then a team arrives, and all its fans have the same letter.", gap: 0.5, do: (s) => { s.hide("walk"); s.show("queue", "tea0", "tea1", "tea2", "tea4", "tea5"); } },
          { say: "More clerks don't help. The rule sends everybody to one window.", gap: 0.6, do: (s) => s.show("n1", "n2") },
          { say: "And forty-one thousand other videos stand in that queue too.", cap: "And 41,000 other videos stand in that queue too.", gap: 0.8, do: (s) => { s.show("vas", "other"); s.cam(320, 230, 1.04); } },
          { say: "Don't plan for the average video. Plan for the busiest one.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ fans: [1, 1, "Fans", "👥"], svc: [2.4, 1, "Comment service", "", { w: 176 }], db: [3.9, 1, "Database", "🗄️"] }, ["fans>svc", "svc>db"], `
          ${d.g("shelf", 0, 0, Array.from({ length: 12 }, (_, k) => drawer(d, "e" + k, 70 + (k % 6) * 100, 236 + Math.floor(k / 6) * 92, k < 6 ? k : "")).join(""))}
          ${card(d, "raid", 370, 160, "Raid clip", 106, "")}
          ${Array.from({ length: 16 }, (_, k) => d.g("m" + k, 370, 160, `<rect x="-11" y="-8" width="22" height="16" rx="3" fill="#ffd54a"/>`, { c: "h" })).join("")}
          ${card(d, "quiet", 70, 184, "Quiet video", 104)}
          ${d.g("low", 320, 200, `<rect x="-280" y="-70" width="560" height="120" rx="10" fill="#0f1d30"/>${Array.from({ length: 16 }, (_, k) => `<rect x="${-266 + k * 34}" y="-55" width="26" height="90" rx="4" fill="#ffffff18"/><rect x="${-266 + k * 34}" y="${35 - [30, 26, 32, 24][k % 4]}" width="26" height="${[30, 26, 32, 24][k % 4]}" rx="4" fill="#8fc1ff"/>`).join("")}`, { c: "h" })}
          ${d.sign("full", 320, 320, "Busiest box: 36% full", { fill: "#a9ecc4", size: 26 })}
          ${d.g("into", 320, 0, `${Array.from({ length: 16 }, (_, k) => `<path d="M${-253 + k * 34} 250L${-75 + k * 10} 318" stroke="#ffd54a" stroke-width="2"/>`).join("")}<rect x="-110" y="318" width="220" height="62" rx="8" fill="#fffdf6"/>${d.text(0, 356, "Newest comments", { size: 21, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "Now a busy video gets sixteen small boxes, for one hour.", cap: "Now a busy video gets 16 small boxes, for 1 hour.", gap: 0.4, do: (s) => { s.hide("raid"); for (let k = 0; k < 16; k++) { s.show("m" + k); const c = k % 12; s.move("m" + k, 70 + (c % 6) * 100 - 370 + (k > 11 ? 24 : 0), 222 + Math.floor(c / 6) * 92 - 160); } } },
          { say: "Quiet videos stay in one box. They're quick to read.", gap: 0.4, do: (s) => { for (let k = 0; k < 16; k++) s.hide("m" + k); s.show("quiet"); s.cam(150, 250, 1.55); } },
          { say: "In the test, six thousand comments a second arrived. The busiest box was not even half full.", cap: "In the test, 6,000 comments a second arrived. The busiest box was not even half full.", gap: 0.6, do: (s) => { s.cam(); s.hide("shelf", "quiet"); s.show("low", "full"); } },
          { say: "The price: to read a busy video, you open sixteen boxes.", cap: "The price: to read a busy video, you open 16 boxes.", gap: 0.6, do: (s) => { s.hide("full"); s.show("into"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["An average can look calm", "while one part is full."], "Slow mode: every fan gets a turn", "super raid!! x 4", `
          ${chair(104, 322)}${d.who("amma", 104, 320, 0.85)}${d.phone("ap", 104, 350, "", { s: 0.4 })}
          ${[0, 1, 2, 3].map((k) => d.bubble("a" + k, 104, 68 + k * 40, "super raid!!", { fill: "#c3c9d1", w: 150, c: "" }) + d.bubble("z" + k, 104, 68 + k * 40, "super raid!!", { fill: "#a9ecc4", w: 150 })).join("")}`),
        lines: [
          { by: "pavitra", say: "An average can look calm while one part is full.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "damini", say: "And I said: slow mode is on, so every fan gets a turn. The hall clapped!", gap: 0.8, do: (s) => s.show("l2") },
          { say: "Amma's comment arrived. All four of them.", gap: 0.8, do: (s) => { s.show("l3"); [0, 1, 2, 3].forEach((k) => { s.hide("a" + k); }); s.show("z0", "z1", "z2", "z3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
