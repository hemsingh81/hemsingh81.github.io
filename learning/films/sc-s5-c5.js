/* Security Case Files, season 5, case 5: three seconds of money */
(() => {
  const T = window.LabFilm.team;
  const tiffin = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 -30V-56Q0 -70 22 -56V-30" fill="none" stroke="#6f7c88" stroke-width="5"/>${[-30, -8, 14].map((v) => `<rect x="-28" y="${v}" width="56" height="21" rx="6" fill="#c5ced6" stroke="#6f7c88" stroke-width="2.5"/>`).join("")}</g>`;
  const mark = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="#b23b2e" stroke-width="3"/>`;
  const stamp = (d, id, x, y, size = 30, c = "") => d.g(id, x, y, `<g transform="rotate(-8)"><rect x="${-size * 2.6}" y="${-size}" width="${size * 5.2}" height="${size * 1.8}" rx="8" fill="#fff6ee" stroke="#b23b2e" stroke-width="5"/>${d.text(0, size * 0.28, "Delivered", { size, w: 800, fill: "#b23b2e" })}</g>`, { c });
  const book = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const safe = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-36" y="-62" width="72" height="60" rx="8" fill="#c9a24a"/><rect x="-36" y="-62" width="72" height="60" rx="8" fill="url(#fl-down)"/><rect x="-28" y="-54" width="56" height="44" rx="4" fill="none" stroke="#8c6a22" stroke-width="3"/><circle cx="-8" cy="-32" r="11" fill="#f1d98c" stroke="#7a5a18" stroke-width="3"/><path d="M-8 -32v-8M14 -40v18" stroke="#7a5a18" stroke-width="4" stroke-linecap="round"/><path d="M-26 -2v6M26 -2v6" stroke="#7a5a18" stroke-width="8"/>`, { c });
  const sheet = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-60" y="-62" width="120" height="132" rx="5" fill="#fffdf6" stroke="#0003" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M-45 ${-42 + k * 20}h66" stroke="#8793a0" stroke-width="5"/><circle cx="40" cy="${-42 + k * 20}" r="6" fill="#f29a3c"/>`).join("")}`, { c });
  const bigBook = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-156 -84Q-80 -100 0 -76Q80 -100 156 -84V74Q80 60 0 84Q-80 60 -156 74Z" fill="#fffdf6" stroke="#7a4b2a" stroke-width="8"/><path d="M0 -76V84" stroke="#c9b48f" stroke-width="3"/>${[-52, -24, 4, 32].map((v) => `<path d="M-134 ${v}H-24M24 ${v}H134" stroke="#d8cdb8" stroke-width="3" stroke-dasharray="6 8"/>`).join("")}`, { s, c });
  const platform = `<rect width="640" height="400" fill="#f4dcae"/><path d="M0 300H640V400H0Z" fill="#b79a78"/><path d="M0 300H640V310H0Z" fill="#f2c94c"/>`;
  const night = (d) => d.room("#2f3a52", "#3f4a63", { sky: "#1a2244" });
  const screens = (d) => d.g("screens", 0, 0, [[100, 0], [255, 1], [410, 2]].map(([x, k]) => `<rect x="${x - 66}" y="32" width="132" height="88" rx="8" fill="#16202e" stroke="#76839a" stroke-width="4"/><path d="M${x - 50} ${96 - k * 6}l24 -18l22 10l26 -30l28 12" fill="none" stroke="#7df0a8" stroke-width="4"/>`).join(""));
  const lampDot = (x, y, col, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="#0004" stroke-width="2"/>`;
  const india = (d) => d.g("map", 0, 0, `<g transform="translate(51 -4) scale(.84)"><rect x="150" y="14" width="340" height="132" rx="10" fill="#16202e" stroke="#76839a" stroke-width="4"/><path d="M296 22L316 32L314 50L346 62L378 58L372 74L346 76L340 92L318 108L308 134L294 112L282 92L262 82L250 70L272 62L284 46L282 30Z" fill="#46586a"/>
      ${lampDot(312, 68, "#35c46a")}${d.text(432, 50, "Central", { size: 18, fill: "#fff" })}<path d="M322 64L394 46" stroke="#fff6" stroke-width="2"/>
      ${lampDot(272, 78, "#35c46a")}${d.text(196, 62, "West", { size: 18, fill: "#fff" })}<path d="M263 75L222 62" stroke="#fff6" stroke-width="2"/>
      ${lampDot(308, 108, "#35c46a")}${d.text(412, 126, "South", { size: 18, fill: "#fff" })}<path d="M318 110L382 121" stroke="#fff6" stroke-width="2"/>
      <g data-id="cout" class="h">${lampDot(312, 68, "#1b222c", 11)}</g><g data-id="sup" class="h"><circle cx="308" cy="108" r="18" fill="#35c46a55"/>${lampDot(308, 108, "#8dffb4", 11)}</g>
      <g data-id="card" class="h"><rect x="170" y="94" width="66" height="40" rx="6" fill="#f2c94c"/><path d="M170 105h66" stroke="#7a5a10" stroke-width="7"/><circle cx="230" cy="130" r="14" fill="#35c46a"/><path d="M223 130l5 5l9 -10" stroke="#fff" stroke-width="4" fill="none"/></g></g>`, { c: "h" });
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" });
  const area = (id, x, y, w, h, label, d, lx, ly) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#ffffff10" stroke="#9fb3cf" stroke-width="2"/>${d.text(lx, ly, label, { size: 18, fill: "#fff" })}`;
  const SPOT = { w1: [86, 220], c1: [235, 80], c2: [405, 80], s1: [235, 328], s2: [405, 328] };

  window.LabFilm.films["sc-s5-c5"] = { title: "Three seconds of money", cast: { ...T },
    scenes: [
      { name: "The lunch boxes", draw: (d) => `${platform}
          <rect x="330" y="120" width="330" height="172" rx="14" fill="#7a4b4b"/><rect x="350" y="142" width="62" height="46" rx="6" fill="#ffe9b0"/><rect x="430" y="142" width="110" height="150" fill="#2f2230"/><rect x="560" y="142" width="62" height="46" rx="6" fill="#ffe9b0"/><circle cx="380" cy="296" r="18" fill="#3a3136"/><circle cx="600" cy="296" r="18" fill="#3a3136"/>
          ${d.g("carrier", 130, 0, `<path d="M-30 280H30L24 372H6L0 320L-6 372H-24Z" fill="#f4f1e8"/>${d.person("cp", 0, 246, { style: "cap", hair: "#ffffff", cloth: "#f4f1e8", trim: "#b9b2a0", moustache: "#2a201c", s: 0.85 })}<rect x="30" y="272" width="120" height="12" rx="4" fill="#a9743f"/>${tiffin(60, 236)}${tiffin(120, 236)}`)}
          ${stamp(d, "st", 190, 90, 34, "h")}`,
        lines: [
          { say: "Lunch boxes go by train. Imagine that they get the stamp \"delivered\" before the train arrives.", gap: 0.8, do: (s) => { s.show("st"); s.move("carrier", 40, 0); } },
        ] },
      { name: "Sale evening", draw: (d) => d.talk(night(d), ["jaya", "mallika", "arvind"], { tea: false,
          extra: screens(d) + india(d) + tiffin(225, 362, 0.9) + tiffin(415, 362, 0.9)
            + d.g("list", 318, 358, `<rect x="-52" y="-22" width="104" height="66" fill="#fffdf6"/>${[0, 1, 2].map((k) => `<path d="M-40 ${-8 + k * 17}h80" stroke="#8793a0" stroke-width="4"/>`).join("")}<ellipse cy="-22" rx="56" ry="8" fill="#e6dcc4"/>`)
            + sheet(d, "up", 130, 320) }),
        lines: [
          { say: "It's Friday evening, the biggest sale of the year. Seema brought dinner, and a printed list.", gap: 0.4, do: (s) => s.cam(290, 250, 1.08) },
          { by: "jaya", say: "I don't trust a screen on a night like this.", gap: 0.6, do: (s) => { s.cam(250, 250, 1.08); s.move("list", -110, 0); } },
          { by: "mallika", say: "Central India is dark! We can't reach one machine there.", gap: 0.8, do: (s) => { s.cam(320, 170, 1.15); s.hide("screens"); s.show("map", "cout"); } },
          { by: "arvind", say: "We have a copy in South India. We switch, and cards work again.", gap: 0.5, do: (s) => { s.cam(360, 170, 1.15); s.show("sup", "card"); } },
          { by: "jaya", say: "But these payments aren't in our book. And there are lots of them!", gap: 0.8, do: (s) => { s.hide("list", "map"); s.show("up"); s.cam(200, 260, 1.35); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9e1d6"/><path d="M0 336H640V400H0Z" fill="#cdbba6"/>
          ${bigBook(d, "bk", 385, 240)}${d.phone("ph", 96, 236, `<circle cy="-24" r="23" fill="#35c46a"/><path d="M-11 -24l8 9l15 -18" stroke="#fff" stroke-width="6" fill="none"/>${d.text(0, 34, "Done", { size: 24, w: 800 })}`)}
          ${d.num("n", 385, 70, "48,000", "records are missing")}
          ${bigBook(d, "a", 255, 250, 0.55, "h")}${bigBook(d, "b", 480, 250, 0.55, "h")}${d.g("q", 368, 120, d.text(0, 0, "?", { size: 80, w: 800, fill: "#b23b2e" }), { c: "h" })}`,
        lines: [
          { say: "Forty-eight thousand records are missing. Every customer had already seen \"done\".", cap: "48,000 records are missing. Every customer had already seen \"done\".", gap: 0.8, do: (s) => s.show("n") },
          { say: "And Kosh saves everything twice before it says \"done\". So where are they?", gap: 1, do: (s) => { s.hide("bk", "n"); s.show("a", "b", "q"); } },
        ] },
      { name: "How Kosh saves", draw: (d) => d.system({ ko: [1, 1, "Kosh", "", { c: "h" }], b1: [2.4, 1, "Building 1", "🏢", { c: "h" }], b2: [3.8, 1, "Building 2", "🏢", { c: "h" }], so: [3.8, 3, "South India", "", { c: "h" }] }, ["ko>b1", "b1>b2", "b2>so"],
          d.sign("done", 92, 130, "done ✓", { fill: "#b9e8c8", size: 22 }) + d.g("late", 320, 246, `${d.wallClock(-30, -20, 9, 10)}`, { c: "h" }) + d.sign("sec", 290, 290, "2 to 4 seconds later", { size: 22 })),
        lines: [
          { say: "Each record goes into two buildings. Then Kosh says \"done\".", gap: 0.4, do: (s) => { s.show("ko", "b1", "b2", "done"); s.send([[92, 70], [305, 70], [518, 70]], { t: "record" }); s.send([[518, 100], [92, 100]], { t: "done", fill: "#b9e8c8", wait: 2100 }); } },
          { say: "After that, a copy goes to South India. It arrives a few seconds later.", cap: "After that, a copy goes to South India. It arrives 2 to 4 seconds later.", gap: 0.8, do: (s) => { s.show("so", "late", "sec"); s.go("b2", "so", { t: "record", ms: 3200 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#3a4560", "#515c76", { sky: "#1a2244" }), ["subhash", "vimala", "padma", "mallika"], { tea: false,
          extra: d.cups(160, 232) + safe(d, "safe", 396, 378) + book(d, "why", 92, 346, "", "h")
            + d.g("disks", 280, 68, `<rect x="-150" y="-54" width="300" height="108" rx="10" fill="#e6e1d6" stroke="#7a4b2a" stroke-width="5"/>${Array.from({ length: 16 }, (_, k) => `<g transform="translate(${-122 + (k % 8) * 35} ${-22 + Math.floor(k / 8) * 44})"><circle r="15" fill="#8b929b"/><circle r="4" fill="#e6e1d6"/></g>`).join("")}`, { c: "h" })
            + d.g("green", 280, 68, Array.from({ length: 16 }, (_, k) => `<circle cx="${-110 + (k % 8) * 35}" cy="${-34 + Math.floor(k / 8) * 44}" r="6" fill="#35c46a" stroke="#fff" stroke-width="2"/>`).join(""), { c: "h" })
            + d.laptop("lap", 540, 338, d.text(0, 8, "Cleaning...", { size: 27, w: 800, fill: "#ffd54a" }), { s: 0.7, c: "h" }) }),
        lines: [
          { by: "subhash", say: "Did the copy in the south stop working?", gap: 0.6, do: (s) => { s.show("why"); s.look("subhash", 1.3); } },
          { by: "vimala", say: "No. It did exactly what we told it to do.", gap: 0.6, do: (s) => s.look("vimala", 1.3) },
          { by: "padma", say: "Whose money is it, and where is it right now?", gap: 0.8, do: (s) => { s.cam(396, 270, 1.4); s.on("safe", "hop"); } },
          { by: "vimala", say: "In Central India. On sixteen disks that we can't reach.", cap: "In Central India. On 16 disks that we can't reach.", gap: 0.6, do: (s) => { s.off("safe", "hop"); s.cam(); s.show("disks"); } },
          { by: "mallika", say: "Wait. Central India is back! And the cleaning program has already started.", gap: 0.8, do: (s) => { s.show("green", "lap"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 3, "21:03, and the cleaning program is running"),
        lines: [
          { say: "Now you. The old disks are back, and the plan says: clean them. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Follow the plan, and make the old disks like the new ones" },
            { l: "B", t: "Switch everything back to Central India at once" },
            { l: "C", t: "Stop the cleaning, and copy every missing record first" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The plan would write over the only copy of the missing records. C is better: stop, and copy them first.",
            B: "But South India took new payments for almost two hours. Those would be missing next. C is better: stop, and copy them first.",
            C: { say: "Good choice! It was stopped forty seconds before it was too late. The repair takes thirty-one hours.", cap: "Good choice! It was stopped 40 seconds before it was too late. The repair takes 31 hours." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#dfe3c8"/>
          <path d="M0 292H640M0 306H640" stroke="#7a6a5c" stroke-width="4"/>${Array.from({ length: 22 }, (_, k) => `<path d="M${10 + k * 30} 284v30" stroke="#a9895f" stroke-width="7"/>`).join("")}
          <rect x="16" y="92" width="206" height="168" rx="12" fill="#f6ead0" stroke="#7a4b2a" stroke-width="4"/>${d.text(119, 122, "Central", { size: 24, w: 800 })}
          ${[[68, "1"], [168, "2"]].map(([x, n]) => `<path d="M${x - 42} 170L${x} 134L${x + 42} 170Z" fill="#b5603a"/><rect x="${x - 36}" y="170" width="72" height="72" fill="#fffdf6" stroke="#b5603a" stroke-width="3"/>${d.text(x, 191, n, { size: 20, w: 800 })}`).join("")}
          ${d.g("l1", 68, 226, tiffin(0, 0, 0.55), { c: "h" })}${d.g("l2", 168, 226, tiffin(0, 0, 0.55), { c: "h" })}
          <path d="M520 112L560 80L600 112Z" fill="#3f7a78"/><rect x="525" y="112" width="70" height="44" fill="#fffdf6" stroke="#3f7a78" stroke-width="3"/>${d.text(560, 182, "South", { size: 24, w: 800 })}
          ${d.g("dark", 0, 0, `<rect x="16" y="92" width="206" height="168" rx="12" fill="#141a30cc"/>`, { c: "h" })}
          ${d.g("wag", 326, 270, `<rect x="-84" y="-44" width="168" height="62" rx="9" fill="#7a4b4b"/><circle cx="-52" cy="24" r="12" fill="#3a3136"/><circle cx="52" cy="24" r="12" fill="#3a3136"/>${[-52, 0, 52].map((x) => tiffin(x, -12, 0.65) + mark(x + 8, -10)).join("")}`, { c: "h" })}
          ${stamp(d, "st", 326, 186, 22, "h")}${d.sign("three", 326, 186, "3 seconds", { fill: "#22303c", ink: "#ffd54a", size: 30 })}
          ${d.who("vimala", 540, 306, 1.2, { c: "h" })}
          ${d.rule("First, a copy far away.", "Then say \"done\".")}`,
        lines: [
          { say: "Two buildings, two copies. But both stood in the same region.", gap: 0.5, do: (s) => { s.cam(170, 190, 1.4); s.show("l1", "l2"); } },
          { say: "The region went dark, and the last three seconds never left.", gap: 0.8, do: (s) => { s.cam(); s.show("dark", "wag", "st"); } },
          { by: "vimala", say: "We didn't lose a region. We lost three seconds, sixteen times.", cap: "We didn't lose a region. We lost 3 seconds, 16 times.", gap: 0.8, do: (s) => { s.hide("st"); s.show("vimala", "three"); s.cam(); } },
          { say: "First, a copy far away. Then say \"done\".", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.g("net", 0, 0, `${area("", 16, 160, 140, 116, "West", d, 86, 184)}${area("", 170, 20, 300, 116, "Central", d, 320, 44)}${area("", 170, 268, 300, 116, "South", d, 320, 292)}
            ${Object.values(SPOT).map(([x, y]) => `<path d="M320 200L${x} ${y}" stroke="#9fb3cf" stroke-width="3" stroke-dasharray="7 6"/>`).join("")}`)}
          ${Object.entries(SPOT).map(([id, [x, y]]) => d.drum(id, x, y, "copy", { w: 74, h: 64, c: "h" })).join("")}
          ${d.node("lead", 320, 200, "Leader", { fill: "#f2c94c" })}
          ${tick(d, "t1", 279, 62)}${tick(d, "t2", 449, 62)}${tick(d, "t3", 279, 310)}
          ${d.sign("done", 540, 200, "done ✓", { fill: "#b9e8c8", size: 24 })}${d.sign("price", 540, 200, ["The price:", "20 milliseconds"], { size: 20 })}
          ${d.g("dark", 0, 0, `<rect x="170" y="20" width="300" height="116" rx="14" fill="#05080fcc"/>`, { c: "h" })}${d.sign("flag", 540, 328, "Leader", { fill: "#f2c94c", size: 22 })}
          ${d.then("Before: 48,000 missing", "Test: 0 missing", 200)}${d.g("ok", 320, 300, `<circle r="44" fill="#35c46a"/><path d="M-20 0l14 17l28 -34" stroke="#fff" stroke-width="10" fill="none"/>`, { c: "h" })}`,
        lines: [
          { say: "Now there are five copies in three regions. Three of them must say yes.", cap: "Now there are 5 copies in 3 regions. 3 of them must say yes.", gap: 0.4, do: (s) => { s.show("w1", "c1", "c2", "s1", "s2"); ["c1", "c2", "s1"].forEach((k) => s.go("lead", k, { t: "record" })); s.show("t1", "t2", "t3"); } },
          { say: "So one yes always comes from another region.", gap: 0.6, do: (s) => { s.cam(320, 215, 1.06); s.show("done"); } },
          { say: "The price: every save waits for a trip to another region. Twenty milliseconds.", cap: "The price: every save waits for a trip to another region. 20 milliseconds.", gap: 0.5, do: (s) => { s.cam(); s.hide("done"); s.show("price"); s.send([[320, 120], [320, 290]], { t: "record", ms: 1600 }); } },
          { say: "In the test, a whole region goes dark. After three seconds, the others go on.", cap: "In the test, a whole region goes dark. After 2.6 seconds, the others go on.", gap: 0.6, do: (s) => { s.hide("price", "t1", "t2", "t3", "lead"); s.show("dark", "flag"); } },
          { say: "And they check four million records. Not one is missing.", cap: "And they check 4.1 million records. Not one is missing.", gap: 0.8, do: (s) => { s.hide("net", "w1", "c1", "c2", "s1", "s2", "dark", "flag"); s.show("before", "after", "ok"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["\"Delivered\" means: it's", "safe in another station."], "Protect the old disks first.", "First a far copy, then \"done\".", `
          ${tiffin(80, 222, 1.5)}${d.g("st", 105, 110, `<g transform="rotate(-10)"><rect x="-56" y="-20" width="112" height="38" rx="7" fill="#fff6ee" stroke="#b23b2e" stroke-width="4"/>${d.text(0, 6, "Delivered", { size: 20, w: 800, fill: "#b23b2e" })}</g>`)}
          ${d.g("roll", 160, 160, `<rect x="-28" y="0" width="56" height="128" fill="#fffdf6" stroke="#0003" stroke-width="2"/>${Array.from({ length: 6 }, (_, k) => `<path d="M-18 ${18 + k * 18}h36" stroke="#8793a0" stroke-width="4"/>`).join("")}<ellipse rx="34" ry="9" fill="#e6dcc4"/>`, { c: "h" })}
          ${book(d, "why", 82, 324, "Page 240")}`),
        lines: [
          { say: "\"Delivered\" means: it's safe in another station.", gap: 0.5, do: (s) => { s.show("l1"); s.move("st", -24, 108); } },
          { say: "And after an accident, protect the old disks first.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "jaya", say: "And I'll still print my list.", gap: 0.8, do: (s) => s.show("l3", "roll") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
