/* The film of Case 4 of The Security Case Files: the number that opened every drawer */
(() => {
  const T = window.LabFilm.people({ teacher: ["m40", "The music teacher", { style: "side", hair: "#eeeeee", cloth: "#e9dfc4", trim: "#b9a88a", skin: "#b97a4b", glasses: true }] });
  const NUMS = ["05", "06", "07", "08", "09", "10", "67", "68", "69", "70", "71", "72", "85", "86", "87", "88", "89", "90"];
  const wall = (d, blank = []) => `<rect width="640" height="400" fill="#5a3a26"/>` + NUMS.map((n, k) => { const x = 62 + (k % 6) * 103, y = 70 + Math.floor(k / 6) * 76;
    return `<rect x="${x - 46}" y="${y - 32}" width="92" height="66" rx="6" fill="#a9713f"/><rect x="${x - 46}" y="${y - 32}" width="92" height="66" rx="6" fill="url(#fl-down)"/><rect x="${x - 22}" y="${y - 20}" width="44" height="22" rx="4" fill="#e8c56a"/>${d.text(x, y - 3, blank.includes(n) ? "" : n, { size: 17, w: 800, fill: "#4a2f10" })}<circle cx="${x}" cy="${y + 17}" r="6" fill="#e8c56a"/>`; }).join("");
  const open = (d, id, n) => { const k = NUMS.indexOf(n), x = 62 + (k % 6) * 103, y = 70 + Math.floor(k / 6) * 76;
    return d.g(id, x, y, `<ellipse cy="-8" rx="60" ry="46" fill="#ffe9a8" opacity=".4"/><rect x="-46" y="-32" width="92" height="66" rx="6" fill="#3a2212"/><path d="M-38 -26H38L30 2H-30Z" fill="#fff1bd"/><rect x="-50" y="6" width="100" height="40" rx="6" fill="#bd8250" stroke="#7a4b2a" stroke-width="3"/>${d.text(0, 32, n, { size: 18, w: 800, fill: "#3a2208" })}`, { c: "h" }); };
  const slip = (d, id, x, y, n, last, c = "", col = "#22303c") => d.g(id, x, y, `<rect x="-96" y="-30" width="192" height="60" rx="5" fill="#fffaf0" stroke="#d9c9a0" stroke-width="2"/><text x="0" y="11" text-anchor="middle" font-size="32" font-weight="800" fill="#22303c">${n}<tspan fill="${col}">${last}</tspan></text>`, { c });
  const card = (d, id, x, t, c = "h") => d.g(id, x, 68, `<rect x="-80" y="-46" width="160" height="92" rx="12" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, -14, t, { size: 21, w: 800 })}<path d="M-50 4H50M-50 20H30" stroke="#c4ccd3" stroke-width="7" stroke-linecap="round"/>`, { c });
  const flask = (d) => `<g transform="translate(105 250)"><rect x="-40" y="-120" width="80" height="182" rx="18" fill="#efc23a"/><rect x="-40" y="-120" width="80" height="182" rx="18" fill="url(#fl-cloth)"/><rect x="-26" y="-148" width="52" height="32" rx="8" fill="#56657a"/><path d="M40 -80q34 6 30 46q-2 30 -30 34" stroke="#b98d1e" stroke-width="12" fill="none"/><rect x="-44" y="-50" width="88" height="30" rx="4" fill="#fff"/>${d.text(0, -29, "48198044", { size: 17, w: 800 })}</g>`;
  const badge = (d) => d.g("badge", 130, 290, `<rect x="-58" y="-18" width="116" height="36" rx="10" fill="#35c46a"/>${d.text(0, 7, "Signed in", { size: 19, w: 800, fill: "#fff" })}`);
  const sys = (d, extra) => d.system({ pat: [1, 2, "Patient"], sig: [2, 2, "Sign-in"], lst: [3, 2, "My list"], rep: [4, 2, "Reports"], num: [3, 3, "Open by number", "", { c: "h", w: 162 }] }, ["pat>sig", "sig>lst", "lst>rep", "sig>num", "num>rep"], extra);
  const WHERE = [[92, 158], [244, 158], [396, 158], [548, 158]];

  window.LabFilm.films["lock-c04"] = {
    title: "The number that opened every drawer",
    cast: { ...T },
    scenes: [
      { name: "The drawers", draw: (d) => `${wall(d, NUMS.slice(0, 6))}<rect width="640" height="400" fill="url(#fl-room)"/><path d="M0 312H640V400H0Z" fill="#7a4b2a"/><rect y="312" width="640" height="10" fill="#c99a63"/>
          ${open(d, "d70", "70")}${d.g("tt", 320, 0, `<rect x="-250" y="10" width="500" height="106" rx="16" fill="#1c1020cc"/>${d.text(0, 52, "The number", { size: 38, w: 800, fill: "#fff" })}${d.text(0, 98, "that opened every drawer", { size: 36, w: 800, fill: "#ffd54a" })}`)}
          ${slip(d, "s1", 320, 362, "482113", "07")}${slip(d, "s2", 320, 362, "482113", "70", "h")}`,
        lines: [
          { say: "Every drawer has a number. In every drawer lies the secret of one person.", gap: 0.5 },
          { say: "What happens if you say the wrong number?", gap: 1, do: (s) => { s.hide("tt", "s1"); s.show("s2", "d70"); s.cam(350, 220, 1.15); } },
        ] },
      { name: "The strange report", draw: (d) => `${d.room("#d9c3ae", "#b39a86", { sky: "#3b4a7a" })}<path d="M320 0V40" stroke="#444" stroke-width="3"/><path d="M290 62Q320 26 350 62Z" fill="#7a4b2a"/><circle cx="320" cy="66" r="9" fill="#ffe9a8"/>
          <rect x="222" y="90" width="106" height="236" rx="4" fill="#6b4a36"/>${d.g("wife", 275, 250, `<path d="M-40 76V20Q-38 -14 -14 -20Q-30 -34 -26 -62Q-22 -92 2 -90Q30 -90 28 -58Q28 -34 14 -20Q40 -12 42 20V76Z" fill="#2c2630" opacity=".75"/><path d="M-36 34Q0 14 38 34M-30 22Q4 44 34 20" stroke="#c9b8c9" stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"/>`, { c: "h" })}
          ${d.who("teacher", 130, 262, 1.25)}${d.table()}${d.cups(250)}
          ${d.laptop("lap", 470, 258, d.g("rep", 0, 0, d.text(0, -30, "Your report", { size: 20, w: 800, fill: "#fff" })) + d.g("preg", 0, 0, `<rect x="-94" y="-12" width="188" height="44" rx="8" fill="#ffd54a"/>${d.text(0, 17, "12 weeks pregnant", { size: 19, w: 800 })}`, { c: "h" }), { s: 1.2 })}`,
        lines: [
          { say: "A music teacher of seventy-one had a blood test. He opens his report.", cap: "A music teacher of 71 had a blood test. He opens his report.", gap: 0.5 },
          { by: "teacher", say: "It says that I'm twelve weeks pregnant.", cap: "It says that I'm 12 weeks pregnant.", gap: 0.8, do: (s) => { s.show("preg"); s.cam(440, 250, 1.4); } },
          { by: "teacher", say: "My wife read it too. She has questions.", gap: 1, do: (s) => { s.hide("rep", "preg"); s.cam(200, 220, 1.45); s.show("wife"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.tala()}${d.who("sharmistha", 110, 262, 1.25)}${d.who("kalindi", 530, 262, 1.25)}${d.table()}${d.laptop("lap", 320, 300, `<path d="M-50 -14H50M-50 6H34M-50 26H44" stroke="#9fb3c4" stroke-width="7" stroke-linecap="round"/>`, { s: 0.8 })}
          ${d.sign("pw", 225, 150, "✓ Password", { fill: "#c9f2d6", size: 24 })}${d.sign("code", 415, 150, "✓ Code", { fill: "#c9f2d6", size: 24 })}
          ${slip(d, "a", 320, 100, "482113", "07", "h", "#e8862e")}${slip(d, "b", 320, 178, "482113", "70", "h", "#e8862e")}${d.g("why", 222, 280, d.text(0, 0, "?", { size: 52, w: 800, fill: "#a5366f" }), { c: "h" })}`,
        lines: [
          { by: "sharmistha", say: "We ask for a password. We send a code to his phone. He was signed in as himself!", gap: 0.6, do: (s) => { s.show("pw", "code"); s.cam(); } },
          { by: "kalindi", say: "May I see the paper slip, please?", gap: 0.6, do: (s) => { s.hide("pw", "code"); s.show("a"); } },
          { say: "In his dark kitchen, he had swapped two numbers.", gap: 0.8, do: (s) => { s.show("b"); s.cam(320, 140, 1.3); } },
          { say: "The system knew exactly who he was. So why did it show him this?", gap: 1, do: (s) => { s.show("why"); s.cam(200, 230, 1.3); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, d.sign("only", 396, 90, "Only yours", { fill: "#c9f2d6", size: 20 })),
        lines: [
          { say: "A patient signs in. Then the list shows only his own reports.", gap: 0.5, do: (s) => { s.send(WHERE.slice(0, 3), { t: "teacher", wait: 300 }); s.show("only"); } },
          { say: "He taps on one, and the report comes. That looks safe.", gap: 0.6, do: (s) => { s.on("rep", "hot"); s.send([WHERE[2], WHERE[3]], { t: "07", ms: 1300 }); } },
          { say: "Then the lab added a box: open report by number.", gap: 0.8, do: (s) => { s.off("rep", "hot"); s.show("num"); s.send([WHERE[1], [396, 246], WHERE[3]], { t: "70", wait: 900 }); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.tala()}${d.g("four", 0, 0, d.who("somnath", 92, 262, 1.1) + d.who("padmaja", 244, 262, 1.1) + d.who("sharmistha", 396, 262, 1.1) + d.who("kalindi", 548, 262, 1.1))}
          ${d.g("alone", 0, 0, d.who("damayanti", 320, 262, 1.4), { c: "h" })}${d.table()}${d.cups(160, 458)}
          ${d.g("sw", 244, 348, `<rect x="-50" y="-22" width="100" height="44" rx="10" fill="#56657a"/><rect x="-34" y="-9" width="68" height="18" rx="9" fill="#cfd8e2"/><circle cx="20" cy="0" r="15" fill="#e8a33d"/>`, { c: "h" })}
          ${card(d, "c1", 160, "Patient 1")}${card(d, "c2", 480, "Patient 2")}${d.g("doc", 480, 84, `<rect x="-26" y="-30" width="52" height="64" rx="4" fill="#ffd54a" stroke="#8a5a35" stroke-width="2"/><path d="M-16 -14H16M-16 0H16M-16 14H8" stroke="#8a5a35" stroke-width="4"/>`, { c: "h slow" })}`,
        lines: [
          { by: "somnath", say: "Somebody very clever has broken our secret codes!", gap: 0.6, do: (s) => s.look("somnath", 1.5) },
          { by: "padmaja", say: "Or the new page memory mixes up patients. I'd love to switch it off.", gap: 0.6, do: (s) => { s.look("padmaja", 1.3); s.show("sw"); } },
          { by: "kalindi", say: "I tried it, with permission and two invented patients. I'm patient one.", gap: 0.5, do: (s) => { s.cam(); s.hide("sw"); s.show("c1", "c2", "doc"); } },
          { by: "kalindi", say: "I asked for the report of patient two. I got it. Very quickly!", gap: 0.8, do: (s) => s.move("doc", -320, 0) },
          { by: "damayanti", say: "So it knew who. But did it ask whose?", gap: 1, do: (s) => { s.hide("four", "c1", "c2", "doc"); s.show("alone"); s.cam(320, 220, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 45, "11:45, and 9,400 reports will be opened today"),
        lines: [
          { say: "Now you. Some of today's reports are urgent. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Save the logs, add an owner check to the routes that open a report, and release it today" },
            { l: "B", t: "Change all report numbers to long random ones that nobody can guess" },
            { l: "C", t: "Take the whole website offline, until every route has been tested" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The hole is small and known. Two hours of work close it, and patients still get their results.",
            B: "It takes days, and the door stays open. Numbers travel in links and mails. A is better: check the owner, and the number may be known.",
            C: "It's safe for the data, but hard for the patients. A is better: you can close one door, and keep the house open." } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d, ["67", "68", "85", "86"])}<rect width="640" height="400" fill="url(#fl-room)"/><path d="M0 344H640V400H0Z" fill="#dcc095"/>${d.g("night", 0, 0, `<rect width="640" height="400" fill="#101a44" opacity=".55"/>`, { c: "h" })}
          ${open(d, "d07", "07")}${open(d, "d70", "70")}${open(d, "d08", "08")}${open(d, "d09", "09")}${open(d, "d10", "10")}${open(d, "d71", "71")}
          ${d.g("him", 0, 0, d.who("teacher", 130, 264, 1.2) + badge(d))}${d.g("tick", 204, 290, `<circle r="18" fill="#35c46a"/><path d="M-9 0l6 7l12 -13" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.visitor("v", 330, 270, 1.15)}<g transform="translate(470 320)"><rect x="-110" y="-16" width="220" height="90" rx="8" fill="#8a5a35"/><rect x="-118" y="-28" width="236" height="18" rx="6" fill="#c99a63"/>${d.text(0, 30, "The desk", { size: 22, w: 800, fill: "#fff" })}</g>
          ${d.rule("It knew who was asking.", "It never asked: is this yours?")}`,
        lines: [
          { say: "Here's the cause. The desk checks the badge, and then opens any drawer.", gap: 0.7, do: (s) => { s.show("tick"); s.show("d07", "d70"); } },
          { by: "ratnakar", say: "One night, an account counted through nineteen hundred numbers. Nobody noticed.", cap: "One night, an account counted through 1,900 numbers. Nobody noticed.", gap: 0.8, do: (s) => { s.hide("him", "tick", "d07", "d70"); s.show("night", "v"); s.show("d07", "d08", "d09", "d10", "d70", "d71"); } },
          { say: "It knew who was asking. It never asked: is this yours?", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ pat: [1, 2, "Patient"], sig: [2, 2, "Sign-in"], own: [3, 2, "Is it yours?", "", { fill: "#ffd54a" }], rep: [4, 2, "Reports"], db: [4, 3, "Database", "", { drum: true }] }, ["pat>sig", "sig>own", "own>rep", "rep>db"],
          `${d.g("lock", 470, 252, `<path d="M-9 -6v-8a9 9 0 0 1 18 0v8" stroke="#ffd54a" stroke-width="5" fill="none"/><rect x="-15" y="-7" width="30" height="24" rx="5" fill="#ffd54a"/>`, { c: "h" })}${d.sign("again", 340, 260, "Asks again", { size: 20 })}${d.visitor("v", 62, 290, 0.8)}${d.sign("stop", 396, 90, "Stopped after 10", { fill: "#ffb3b5", size: 20 })}${d.then("Before: 1,712", "Now: 0", 360)}${d.sign("price", 320, 355, "The price: 640 calls in one week", { fill: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Now every way to a report goes through one question: is it yours?", gap: 0.6, do: (s) => { s.on("own", "hot"); s.send([WHERE[0], WHERE[1], WHERE[2]], { t: "70", stop: true }); s.send(WHERE, { t: "07", wait: 3800 }); } },
          { say: "The database asks the same question again. Two locks are better than one.", gap: 0.6, do: (s) => { s.off("own", "hot"); s.show("lock", "again"); } },
          { say: "And who asks for ten strange reports is stopped.", cap: "And who asks for 10 strange reports is stopped.", gap: 0.6, do: (s) => { s.hide("again"); s.show("v", "stop"); [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].forEach((k) => s.send([[80, 270], [396, 158]], { t: "•", wait: k * 220, stop: true })); } },
          { say: "Openings without a reason: before, seventeen hundred and twelve. Now, zero.", cap: "Openings without a reason: before, 1,712. Now, 0.", gap: 0.8, do: (s) => { s.hide("stop", "v"); s.show("before", "after"); } },
          { say: "The price: families must ask for permission again. Many called, and some were angry.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["Signed in isn't", "the same as allowed."], "This flask had a number, too.", "Test with two people.", `${d.g("note", 108, 170, `<rect x="-88" y="-22" width="176" height="44" rx="6" fill="#fff" stroke="#d9c9a0" stroke-width="2"/>${d.text(0, 6, "Lemon tea. Too sweet.", { size: 15, w: 700 })}`, { c: "h slow" })}${flask(d)}`),
        lines: [
          { by: "damayanti", say: "Signed in isn't the same as allowed.", gap: 0.7, do: (s) => s.show("l1") },
          { by: "kalindi", say: "Test with two people. With one, you never see this hole.", gap: 0.7, do: (s) => s.show("l3") },
          { by: "trivikram", say: "This flask had a number, too. Nobody asked whose. So it got a blood sugar report!", gap: 0.8, do: (s) => { s.show("l2", "note"); s.move("note", 0, -100); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.05) },
        ] },
    ],
  };
})();
