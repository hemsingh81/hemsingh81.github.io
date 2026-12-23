/* The film of the Security Case Files, season 4, case 6: the recipe that nobody wrote down */
(() => {
  const T = window.LabFilm.team;
  const bg = (w, f, y = 250) => `<rect width="640" height="400" fill="${w}"/><path d="M0 ${y}H640V400H0Z" fill="${f}"/>`;
  const sweet = (x, y, r = 14) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e9a824" stroke="#a96f16" stroke-width="2"/><circle cx="${x - r / 3}" cy="${y - r / 3}" r="${r / 4}" fill="#f9d774"/>`;
  const stand = (d, x, y) => `<path d="M${x} ${y + 30}v70M${x - 30} ${y + 100}h60" stroke="#7a4b2a" stroke-width="9"/><rect x="${x - 52}" y="${y - 32}" width="104" height="64" rx="6" fill="#b23a2e" stroke="#6d1f18" stroke-width="4"/>${d.text(x, y + 6, "Recipes", { size: 20, w: 800, fill: "#ffe9b0" })}`;
  const pan = (x, y) => `${[-60, -30, 0, 30, 60].map((k) => sweet(x + k, y - 6, 17)).join("")}${[-44, -14, 16, 46].map((k) => sweet(x + k, y - 28, 17)).join("")}<path d="M${x - 92} ${y}H${x + 92}Q${x + 70} ${y + 52} ${x} ${y + 52}T${x - 92} ${y}Z" fill="#59616d"/>`;
  const cook = (d, id, x, y, s = 1) => d.person(id, x, y, { s, cloth: "#fffaf0", trim: "#c8912f", style: "cap" });
  const rain = (d, x, y, col) => `<rect x="${x}" y="${y}" width="96" height="84" rx="6" fill="${col}" stroke="#7a4b2a" stroke-width="6"/>${[0, 1, 2, 3].map((k) => `<path d="M${x + 18 + k * 20} ${y + 12}l-7 20M${x + 26 + k * 18} ${y + 46}l-7 20" stroke="#fff" stroke-width="3" opacity=".7"/>`).join("")}`;
  const PICS = [
    `<rect x="-18" y="-12" width="36" height="24" rx="4" fill="#f1cf6a"/><path d="M6 -12v24" stroke="#8a6a3a" stroke-width="2" stroke-dasharray="3 3"/>`,
    `<g fill="#c9d3dc" stroke="#7d8b99" stroke-width="2"><rect x="-13" y="-18" width="26" height="12" rx="3"/><rect x="-13" y="-6" width="26" height="12" rx="3"/><rect x="-13" y="6" width="26" height="12" rx="3"/></g>`,
    `<circle r="17" fill="#fff" stroke="#7d8b99" stroke-width="3"/><circle r="9" fill="none" stroke="#c9a37c" stroke-width="3"/>`,
    sweet(0, 0, 16),
    `<circle cy="2" r="12" fill="#c58a5a"/><path d="M-17 -6Q0 -28 17 -6Z" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-12 18h24" stroke="#f4f4ee" stroke-width="8"/>`,
    `<rect x="-15" y="-18" width="30" height="36" rx="3" fill="#b23a2e"/><path d="M-8 -8h16M-8 0h16" stroke="#ffe9b0" stroke-width="3"/>`,
  ];
  const card = (d, x, y, t, id) => `<g transform="translate(${x} ${y})"><rect x="-62" y="-18" width="124" height="36" rx="8" fill="#fff1cf"/>${d.text(0, 7, t, { size: 19, w: 800, id })}</g>`;
  const key = (d) => `<circle cx="-14" r="13" fill="none" stroke="#f1cf6a" stroke-width="7"/><path d="M-1 0H34M22 0v12M33 0v12" stroke="#f1cf6a" stroke-width="7" fill="none"/>`;
  const E = { or: [1, 2, "Orders", "🧾"], lg: [2.2, 2, "Log", "📒"], e1: [3.4, 1.2, "Engine 1", "⚙️"], e2: [3.4, 3, "Engine 2", "⚙️"] };
  const meeting = (d, names, more) => `${bg("#c9d2d0", "#a9805c")}${names}${d.table()}${more}`;

  window.LabFilm.films["sc-s4-c6"] = { title: "The recipe that nobody wrote down", cast: { ...T },
    scenes: [
      { name: "The kitchen", draw: (d) => `${bg("#f6dfb8", "#c9a37c", 280)}<path d="M28 280V150Q84 96 140 150V280Z" fill="#fff4cf"/>
          ${d.text(320, 46, "The recipe", { size: 40, w: 800 })}${d.text(320, 86, "that nobody wrote down", { size: 30, w: 800, fill: "#8a3b1e" })}
          <rect x="508" y="112" width="112" height="170" rx="54" fill="#7a4b2a" opacity=".35"/>
          ${cook(d, "cook", 78, 250, 0.9)}${d.person("tr", 200, 244, { s: 0.95, cloth: "#8a5b3f", style: "old", hair: "#d9d9d9", glasses: true, moustache: "#d9d9d9", shawl: "#e6d6ae" })}
          ${pan(348, 300)}${stand(d, 554, 232)}
          ${d.g("bite", 224, 224, sweet(0, 0, 13), { c: "h" })}${d.g("hm", 262, 130, d.text(0, 14, "?!", { size: 46, w: 800, fill: "#8a3b1e" }), { c: "h" })}`,
        lines: [{ say: "The new cook follows the recipe book exactly. But the sweet is wrong. Why?", gap: 0.9, do: (s) => { s.show("bite", "hm"); } }] },
      { name: "The rainy weekend", draw: (d) => meeting(d, `${rain(d, 26, 24, "#8fa6b8")}${d.who("sahana", 82, 262, 1.15)}${d.who("kumud", 558, 262, 1.15)}`, `
          <path d="M620 110q-26 8 -30 40h60q-4 -32 -30 -40zM620 150v80" fill="#94485f" stroke="#5f3820" stroke-width="4" opacity="0"/>
          <g transform="translate(320 344)"><path d="M-20 14Q-18 -22 0 -22T20 14Z" fill="#e8b93d" stroke="#8a6a1a" stroke-width="3"/><circle cy="-25" r="5" fill="#8a6a1a"/><circle cy="18" r="5" fill="#8a6a1a"/></g>
          <rect x="476" y="338" width="120" height="34" rx="4" fill="#94485f"/>${d.text(536, 361, "Why Book 2", { size: 17, w: 800, fill: "#fff" })}
          <g transform="translate(64 356)"><path d="M0 0q22 -34 44 0z" fill="#3d6f8e"/><path d="M22 -2v30" stroke="#5f3820" stroke-width="4"/><path d="M34 6q22 -34 44 0z" fill="#a6583c"/><path d="M56 4v26" stroke="#5f3820" stroke-width="4"/></g>
          ${d.g("board", 0, 0, `<rect x="170" y="24" width="300" height="168" rx="10" fill="#fffdf6" stroke="#8793a0" stroke-width="6"/>
            ${d.g("q", 320, 76, `${d.text(0, -6, "Who decides", { size: 27, w: 800 })}${d.text(0, 26, "the order?", { size: 27, w: 800 })}`, { c: "h" })}
            ${[0, 1, 2, 3, 4].map((k) => d.g("i" + k, 204 + k * 46, 152, PICS[k], { c: "h" })).join("")}
            ${d.g("i5", 434, 152, `<rect x="-19" y="-20" width="38" height="40" rx="5" fill="none" stroke="#8793a0" stroke-width="3" stroke-dasharray="6 5"/>`, { c: "h" })}`)}
          ${d.g("night", 0, 0, `${bg("#3a4260", "#4a4a63")}${rain(d, 24, 24, "#1c2140")}${d.wallClock(166, 68, 3, 0, 1.15)}
            ${d.who("sahana", 92, 262, 1.15)}${d.who("naveen", 320, 262, 1.15)}${d.who("kumud", 548, 262, 1.15)}${d.table()}
            ${d.g("frame", 286, 68, `<rect x="-60" y="-48" width="120" height="96" rx="8" fill="#d9e2ea" stroke="#22303c" stroke-width="6"/>${d.person("off", 0, 24, { s: 0.45, cloth: "#8d96a3", style: "side", glasses: true })}<rect x="18" y="16" width="28" height="24" rx="3" fill="#c9a35a"/>`)}
            ${d.laptop("lap", 320, 326, `${d.g("res", 0, 0, `${d.text(0, -14, "New leader:", { size: 21, w: 700, fill: "#fff" })}${d.text(0, 20, "0.64 seconds", { size: 23, w: 800, fill: "#a9ecc4" })}${d.text(0, 50, "✓", { size: 24, w: 800, fill: "#35c46a" })}`, { c: "h" })}`, { s: 0.9 })}
            ${d.g("pj", 470, 68, `<rect x="-60" y="-48" width="120" height="96" rx="8" fill="#f3d9c4" stroke="#22303c" stroke-width="6"/>${d.who("shankar", 0, 26, 0.45)}<path d="M-23 27V45M-11 26V45M11 26V45M23 27V45" stroke="#fff" stroke-width="4"/>${d.g("clap", 34, 26, `<circle cx="-4" r="7" fill="#b97a4b"/><circle cx="8" cy="-3" r="7" fill="#b97a4b"/><path d="M2 -18v-8M14 -14l6 -6" stroke="#a6583c" stroke-width="3"/>`)}`, { c: "h" })}`, { c: "h" })}`),
        lines: [
          { say: "After four years, the team looks back. Sahana writes one question on the board.", cap: "After 4 years, the team looks back. Sahana writes one question on the board.", do: (s) => { s.show("q"); s.cam(320, 190, 1.1); } },
          { by: "kumud", say: "Two tickets, lunch boxes, dirty plates, laddoos, two umpires. There's room for one more.", gap: 0.8, do: (s) => { s.cam(330, 200, 1.15); s.show("i0", "i1", "i2", "i3", "i4", "i5"); } },
          { say: "Sunday, three in the morning: a test. They switch off a real engine.", cap: "Sunday, 3:00 in the morning: a test. They switch off a real engine.", do: (s) => { s.cam(); s.hide("board"); s.show("night"); } },
          { say: "An officer watches. The second engine takes over in less than a second. Nothing is lost!", cap: "An officer watches. The second engine takes over in 0.64 seconds. Nothing is lost!", gap: 0.7, do: (s) => { s.show("res"); s.cam(320, 215, 1.06); } },
          { by: "shankar", say: "Perfect! I'm clapping in my pyjamas!", gap: 0.9, do: (s) => { s.show("pj"); s.on("clap", "shake"); s.cam(330, 195, 1.06); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#d9d3e0", "#a99c95", 310)}
          <g transform="translate(60 62)">${sweet(0, 0, 22)}</g>${d.text(92, 70, "Laddoo coin price", { size: 24, w: 800, a: "start" })}
          ${d.g("lim", 0, 0, `<path d="M40 150H560M40 270H560" stroke="#8a3b6e" stroke-width="3" stroke-dasharray="10 7"/>${d.text(592, 157, "+5%", { size: 22, w: 800, fill: "#8a3b6e" })}${d.text(592, 277, "-5%", { size: 22, w: 800, fill: "#8a3b6e" })}`)}
          <path d="M40 232L90 210L140 236L190 196L240 214L290 180" fill="none" stroke="#2f5d8c" stroke-width="6" stroke-linejoin="round"/>
          ${d.g("up", 0, 0, `<path d="M290 180L340 146L400 134L460 118L520 102" fill="none" stroke="#2f5d8c" stroke-width="6" stroke-linejoin="round"/>${[[400, 134, "6%"], [460, 118, "7%"], [520, 102, "8%"]].map(([x, y, t]) => `<circle cx="${x}" cy="${y}" r="10" fill="#ff9f43" stroke="#22262d" stroke-width="3"/>${d.text(x, y - 18, t, { size: 19, w: 800 })}`).join("")}`, { c: "h" })}
          ${d.g("lamps", 0, 0, Array.from({ length: 10 }, (_, k) => `<circle cx="${95 + k * 50}" cy="348" r="12" fill="#35c46a" stroke="#22262d" stroke-width="3" class="fl-lamp"/>`).join(""), { c: "h" })}`,
        lines: [
          { say: "The market was told: this price may move only five percent today.", cap: "The market was told: this price may move only 5% today.", gap: 0.7, do: (s) => { s.on("lim", "hop"); s.cam(320, 200, 1.02); } },
          { say: "Then sales come at six, seven, eight percent. And every lamp is green. So what's wrong?", cap: "Then sales come at 6, 7, 8%. And every lamp is green. So what's wrong?", gap: 1, do: (s) => { s.cam(); s.show("up", "lamps"); } },
        ] },
      { name: "How the engine learns", draw: (d) => d.system(Object.fromEntries(Object.entries(E).map(([k, v]) => [k, [...v, { c: "h" }]])), ["or>lg", "lg>e1", "lg>e2"], `${d.g("c1", 0, 0, card(d, 457, 145, "Limit 10%"), { c: "h" })}${d.g("c2", 0, 0, card(d, 457, 303, "Limit 10%"), { c: "h" })}`),
        lines: [
          { say: "Everything goes into the log first. Both engines read it.", do: (s) => { s.show("or", "lg", "e1", "e2"); s.go("or", "lg", { t: "order", wait: 800, ms: 900 }); s.go("lg", "e1", { t: "order", wait: 1900, ms: 900 }); s.go("lg", "e2", { t: "order", wait: 1900, ms: 900 }); } },
          { say: "So both always know the same things. That's what everybody thought.", gap: 0.8, do: (s) => { s.show("c1", "c2"); s.cam(320, 200, 1.05); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${bg("#3d4766", "#4a4a63")}<circle cx="590" cy="52" r="22" fill="#ffe9b0"/>
          ${[["naveen", 92], ["kumud", 244], ["hari", 396], ["nirmala", 548]].map(([n, x]) => d.who(n, x, 262, 1.1)).join("")}${d.table()}
          <rect x="30" y="338" width="46" height="32" rx="5" fill="#a6432f"/><rect x="39" y="344" width="28" height="11" fill="#cde9c0"/>
          <path d="M602 336l-20 38" stroke="#e5484d" stroke-width="8" stroke-linecap="round"/>
          ${d.g("paper", 532, 355, `<rect x="-54" y="-20" width="108" height="42" rx="4" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/>${d.text(0, 7, "Limit 5%", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("key", 396, 346, `${key(d)}<rect x="-55" y="14" width="110" height="26" rx="6" fill="#fffdf6"/>${d.text(0, 33, "Emergency", { size: 17, w: 800 })}`, { c: "h" })}`,
        lines: [
          { by: "kumud", say: "Did the change to the second engine fail?", gap: 0.8, do: (s) => s.cam(270, 250, 1.3) },
          { by: "naveen", say: "No, it was perfect. It perfectly brought back last month's rule.", gap: 0.9, do: (s) => s.cam(180, 250, 1.3) },
          { by: "nirmala", say: "The rule was five percent. I have it here, on paper.", cap: "The rule was 5%. I have it here, on paper.", gap: 0.7, do: (s) => { s.show("paper"); s.cam(470, 270, 1.4); } },
          { by: "hari", say: "Then engine one knew it. Who told it, and how?", cap: "Then Engine 1 knew it. Who told it, and how?", gap: 0.8, do: (s) => { s.cam(380, 250, 1.2); } },
          { by: "hari", say: "Oh. My emergency tool, from the laddoo night.", gap: 1, do: (s) => { s.hide("paper"); s.show("key"); s.cam(396, 250, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(3, 8, "3:08, and the officer is writing something down"),
        lines: [
          { say: "Now you. The test is stopped. What do you repair?", gap: 0.2, ask: [
            { l: "A", t: "The way the second engine takes over" }, { l: "B", t: "Close the side door: every change goes through the log" }, { l: "C", t: "No more changes of rules at night" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That part worked. Nothing was lost. B is better: every change goes through the log.",
            B: "Good choice! Then every engine knows every rule. And the normal way must be fast enough for an emergency.",
            C: "Emergencies come at night too. Then somebody builds a new side door. B is better: every change goes through the log." } },
        ] },
      { name: "The cause", draw: (d) => d.system({ lg: [1.3, 2.7, "Log", "📒"], e1: [3, 1.3, "Engine 1", "⚙️"], e2: [3, 3, "Engine 2", "⚙️"] }, ["lg>e1", "lg>e2"], `
          ${d.g("door", 270, 96, `<rect x="-24" y="-40" width="48" height="76" fill="#0d1b2c" stroke="#a8743f" stroke-width="6"/><path d="M-24 -40l-22 9v76l22 -9z" fill="#a8743f"/>`)}
          ${card(d, 548, 96, "Limit 10%", "k1")}${card(d, 548, 246, "Limit 10%", "k2")}${card(d, 138, 268, "Limit 10%", "k3")}
          ${d.g("hand", 120, 92, `<path d="M-80 4h40" stroke="#3d6f8e" stroke-width="22"/><circle cx="-34" cy="4" r="13" fill="#b97a4b"/>${key(d)}<rect x="-58" y="22" width="110" height="26" rx="6" fill="#fffdf6"/>${d.text(-3, 41, "Emergency", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("kit", 0, 0, `${bg("#f6dfb8", "#c9a37c", 280)}${d.person("old", 130, 236, { s: 1.1, cloth: "#c8912f", style: "old", hair: "#d9d9d9", moustache: "#d9d9d9" })}${cook(d, "new", 440, 236, 1.1)}${pan(285, 310)}${stand(d, 560, 232)}${d.bubble("less", 170, 72, "Less sugar!", { fill: "#fffaf0", c: "", w: 140 })}`, { c: "h" })}
          ${d.rule("What isn't in the book is lost.", "One book, one door.")}`),
        lines: [
          { say: "Five weeks ago, there was an emergency. Somebody used the quick tool, with permission.", cap: "5 weeks ago, there was an emergency. Somebody used the quick tool, with permission.", gap: 0.6, do: (s) => { s.show("hand"); s.send([[190, 96], [396, 96]], { t: "5%", wait: 800, ms: 1100 }); } },
          { say: "Engine one learned the new rule. But the log never heard about it.", cap: "Engine 1 learned the new rule. But the log never heard about it.", gap: 0.7, do: (s) => { s.set("k1", "Limit 5%"); s.cam(350, 200, 1.06); } },
          { say: "The old cook knew less sugar, but he never wrote it down. The new cook read the book.", gap: 0.7, do: (s) => { s.cam(); s.hide("hand"); s.show("kit"); } },
          { say: "What isn't in the book is lost. One book, one door.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ ...E, lg: [2.2, 2, "Log", "📒", { fill: "#ffd54a" }] }, ["or>lg", "lg>e1", "lg>e2"], `
          ${d.g("door", 274, 62, `<rect x="-24" y="-40" width="48" height="76" fill="#0d1b2c" stroke="#a8743f" stroke-width="6"/><path d="M-34 -18L34 -2v14L-34 -4Z" fill="#c9954f" stroke="#5f3820" stroke-width="3"/>`)}
          ${card(d, 457, 145, "Limit 10%", "k1")}${card(d, 457, 303, "Limit 10%", "k2")}
          ${d.sign("t1", 365, 112, "✓", { fill: "#a9ecc4", size: 22 })}${d.sign("t2", 365, 208, "✓", { fill: "#a9ecc4", size: 22 })}
          ${d.g("key", 110, 66, key(d))}
          ${d.then("First test: 312 outside", "Second test: 0", 362)}
          ${d.sign("price", 190, 355, "The price: no quick tool", { fill: "#fff1cf", size: 21 })}${d.sign("three", 470, 355, "⏱ 3 s", { fill: "#fff1cf", size: 24 })}`),
        lines: [
          { say: "Now orders, stops and rules all go through one door.", gap: 0.6, do: (s) => { ["order", "stop", "rule 5%"].forEach((t, k) => s.go("or", "lg", { t, wait: 300 + k * 700, ms: 800 })); s.go("lg", "e1", { t: "rule 5%", wait: 2600, ms: 800 }); s.go("lg", "e2", { t: "rule 5%", wait: 2600, ms: 800 }); s.set("k1", "Limit 5%"); s.set("k2", "Limit 5%"); } },
          { say: "Each engine compares itself with the log. If it's different, it can't lead.", gap: 0.6, do: (s) => { s.show("t1", "t2"); s.cam(320, 195, 1.05); } },
          { say: "Three hundred and twelve sales were outside the limit. In the second test, it's none.", cap: "312 sales were outside the limit. In the second test, it's 0.", gap: 0.7, do: (s) => { s.cam(); s.show("before", "after"); } },
          { say: "The price: the quick tool is gone. So the normal way must work within three seconds.", cap: "The price: the quick tool is gone. So the normal way must work within 3 seconds.", gap: 0.8, do: (s) => { s.hide("before", "after", "key"); s.show("price", "three"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Who decides the order?", "One log, and one door."], "", "Write every change down, also in a hurry.", `
          ${stand(d, 106, 210)}<ellipse cx="106" cy="346" rx="44" ry="13" fill="#fff" stroke="#8793a0" stroke-width="3"/>${d.g("gold", 106, 334, sweet(0, 0, 17))}
          ${d.g("write", 106, 146, `<rect x="-70" y="-19" width="140" height="38" rx="6" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/>${d.text(0, 7, "Less sugar", { size: 19, w: 800 })}<path d="M62 10l24 24" stroke="#b97a4b" stroke-width="14" stroke-linecap="round"/><path d="M52 2l16 14" stroke="#2f5d8c" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}`) + `
          ${PICS.map((p, k) => d.g("p" + k, 254 + k * 62, 354, `<circle r="26" fill="#fffdf6"/>${p}`, { c: "h" })).join("")}`,
        lines: [
          { by: "sahana", say: "Who decides the order? One log, and one door.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "Write every change down, also in a hurry.", gap: 0.8, do: (s) => s.show("l3", "write") },
          { by: "naveen", say: "And before anyone asks: it was never the clocks.", gap: 0.9, do: (s) => s.show("p0", "p1", "p2", "p3", "p4", "p5") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.on("gold", "hop"); s.cam(320, 200, 1.02); } },
        ] },
    ] };
})();
