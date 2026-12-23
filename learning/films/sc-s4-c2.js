/* The customer who ordered every lunch box */
(() => {
  const T = window.LabFilm.team;
  const bg = (wall, floor) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const tin = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-30" y="-12" width="60" height="24" rx="7" fill="#c3ccd4" stroke="#7d8894" stroke-width="2.5"/><path d="M-30 -4H30" stroke="#7d8894" stroke-width="2.5"/><path d="M-18 4h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`, { c });
  const jalebis = (d, id, x, y, c = "") => d.g(id, x, y, `<ellipse cy="10" rx="42" ry="11" fill="#fffdf6" stroke="#c9bba0" stroke-width="2"/>${[[-20, 4], [2, 6], [22, 3], [-9, -5], [12, -6]].map(([a, b]) => `<path d="M${a} ${b}m-9 0a9 7 0 1 1 9 7a5 4 0 1 1 -4 -6" stroke="#f08a1d" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}`, { c });
  const bell = `<path d="M-26 0C-22 -6 -23 -48 0 -48C23 -48 22 -6 26 0Z" fill="#d6a53c"/><rect x="-31" y="-2" width="62" height="8" rx="4" fill="#b4862a"/><rect x="-5" y="-59" width="10" height="13" rx="3" fill="#7a4b2a"/>`;
  const capman = (d, id, x, y, s, c = "") => d.g(id, x, y, `${d.person(id + "p", 0, 0, { style: "short", hair: "#2a211d", moustache: "#2a211d", cloth: "#e9eef0", skin: "#a96b3d", s })}<path transform="scale(${s})" d="M-27 -82Q-22 -110 2 -108Q26 -106 27 -82Q0 -92 -27 -82Z" fill="#fff" stroke="#b9c2cc" stroke-width="2"/>`, { c });
  const tank = (d, k) => { const x = 110 + k * 140; return `<rect x="${x - 48}" y="150" width="96" height="170" rx="8" fill="#eef7fb" stroke="#7d8894" stroke-width="5"/><rect x="${x - 43}" y="270" width="86" height="45" fill="#8fc8ee"/>${d.g("full" + k, x, 0, `<rect x="-43" y="155" width="86" height="160" fill="#6fb2e0"/>`, { c: "h" })}${d.g("grey" + k, x, 0, `<rect x="-48" y="150" width="96" height="170" rx="8" fill="#8b929b" stroke="#5d656f" stroke-width="5"/><path d="M-20 215l40 40M20 215l-40 40" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}${d.text(x, 354, String(k + 1), { size: 30, w: 800 })}`; };
  const spark = (col) => `<path d="M-30 30L-14 6L0 14L12 -18H32" stroke="${col}" stroke-width="5" fill="none"/>`;

  window.LabFilm.films["sc-s4-c2"] = { title: "The customer who ordered every lunch box", cast: { ...T },
    scenes: [
      { name: "The tower", draw: (d) => `${bg("#f2e6cc", "#cdb08a")}
          ${d.text(196, 62, "The customer who ordered", { size: 28, w: 800, id: "t1" })}${d.text(196, 104, "every lunch box", { size: 34, w: 800, fill: "#b4571d", id: "t2" })}
          <rect x="400" y="312" width="160" height="16" rx="4" fill="#8a5a35"/><path d="M414 328v64M546 328v64" stroke="#7a4b2a" stroke-width="11"/>
          ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => tin(d, "n" + k, 480 + (k % 2) * 4, 299 - k * 26)).join("")}
          ${capman(d, "man", 140, 270, 1.25)}<rect x="0" y="348" width="300" height="52" fill="#cdb08a"/>
          ${tin(d, "a", 214, 318)}${tin(d, "b", 214, 292)}`,
        lines: [
          { say: "One person ordered every lunch box in the city. Now look at the entrance hall.", gap: 0.8, do: (s) => { s.move("a", 269, -253); s.move("b", 276, -253); ["n6", "n7", "n8"].forEach((id, k) => s.move(id, 6 + k * 5, 0)); } },
        ] },
      { name: "The big opening", draw: (d) => `${d.room("#e3d3cf", "#c4a9a1")}
          ${d.sign("c1", 108, 62, "9:14", { size: 30, c: "", fill: "#20303f", ink: "#7df0a8" })}${d.sign("c2", 108, 62, "9:17", { size: 30, fill: "#20303f", ink: "#7df0a8" })}
          ${d.who("shankar", 130, 262, 1.25)}${d.who("naveen", 510, 262, 1.25)}${d.table()}
          ${d.g("bell", 320, 326, bell)}${jalebis(d, "plate", 210, 348)}
          ${d.g("brick", 440, 346, `<rect x="-18" y="-44" width="38" height="70" rx="6" fill="#39434f"/><rect x="-12" y="-37" width="26" height="20" rx="3" fill="#a9d8a0"/><path d="M-8 -6h18M-8 6h18" stroke="#8b97a5" stroke-width="5" stroke-dasharray="4 3"/>`)}
          ${d.g("hold", 190, 270, `<path d="M-10 20L-2 2" stroke="#b97a4b" stroke-width="11" stroke-linecap="round"/><path d="M0 -6m-13 0a13 11 0 1 1 13 11a8 7 0 1 1 -6 -9a4 3 0 1 1 6 3" stroke="#f08a1d" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.num("acc", 312, 76, "180,000", "accounts")}
          ${[0, 1, 2].map((k) => d.g("ph" + k, 230 + k * 90, 80, d.phone("p" + k, 0, 0, `${spark("#2f8f5b")}${d.g("stop" + k, 0, 0, `<rect x="-38" y="-40" width="76" height="86" fill="#eef4fa"/><path d="M-32 20H32" stroke="#8b929b" stroke-width="6"/>`, { c: "h" })}`, { s: 0.62 }), { c: "h" })).join("")}`,
        lines: [
          { say: "Tvara is nine months old. After adverts on television, it has a hundred and eighty thousand accounts.", cap: "Tvara is 9 months old. After adverts on television, it has 180,000 accounts.", gap: 0.4, do: (s) => { s.show("acc"); s.cam(320, 190, 1.1); } },
          { by: "shankar", say: "Thirty seconds to the opening! Who wants a jalebi?", cap: "30 seconds to the opening! Who wants a jalebi?", gap: 0.8, do: (s) => { s.hide("acc"); s.show("hold"); s.cam(230, 190, 1.12); } },
          { say: "The market opens. And at nine seventeen, the prices on most phones stand still.", cap: "The market opens. And at 9:17, the prices on most phones stand still.", gap: 0.6, do: (s) => { s.hide("acc", "c1"); s.show("c2", "ph0", "ph1", "ph2", "stop0", "stop1", "stop2"); s.cam(); } },
          { by: "shankar", say: "Are we down?", gap: 0.8, do: (s) => { s.move("hold", -48, -46); s.cam(280, 190, 1.08); } },
          { by: "naveen", say: "Trading works. Seeing the prices doesn't.", gap: 0.8, do: (s) => s.cam(340, 190, 1.08) },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#e3d3cf", "#c4a9a1")}${[0, 1, 2, 3].map((k) => tank(d, k)).join("")}
          ${d.g("ask", 390, 112, d.text(0, 0, "?", { size: 60, w: 800, fill: "#b4571d" }), { c: "h" })}`,
        lines: [
          { say: "Four machines send out the prices. One fills up with data, and falls over.", cap: "4 machines send out the prices. One fills up with data, and falls over.", gap: 0.5, do: (s) => { s.show("full1"); s.show("grey1"); const g = document.querySelector('.fl-stage [data-id="grey1"]'); if (g) g.style.transitionDelay = "2.5s"; } },
          { say: "Then the next one, and the next. The number of customers is normal. So who fills them?", gap: 1, do: (s) => { s.show("full3", "grey3", "full0", "grey0", "ask"); } },
        ] },
      { name: "How the prices travel", draw: (d) => d.system({ eng: [1, 2, "Engine", "⚙️", { c: "h" }], send: [2.5, 2, "Price sender", "", { c: "h" }], ph: [4, 2, "Phones", "📱", { c: "h" }] }, ["eng>send", "send>ph"]),
        lines: [
          { say: "The engine knows every price. It tells the price sender.", gap: 0.4, do: (s) => { s.show("eng", "send"); s.go("eng", "send", { t: "412", wait: 700 }); } },
          { say: "The price sender pushes each change to every open phone.", gap: 0.5, do: (s) => { s.show("ph"); s.go("send", "ph", { t: "412", wait: 500 }); s.go("send", "ph", { t: "413", wait: 2200 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#e3d3cf", "#c4a9a1"), ["kumud", "hari", "naveen", "sahana"], { tea: false, extra: `
          ${jalebis(d, "plate", 320, 346)}
          ${d.g("lap", 228, 288, d.laptop("l", 0, 0, spark("#7df0a8"), { s: 0.55 }), { c: "h" })}
          ${d.sign("board", 310, 80, "One customer: 1.6 GB", { size: 24, fill: "#20303f", ink: "#ffd54a" })}
          ${d.g("why", 92, 292, `<rect x="-52" y="-48" width="104" height="112" rx="7" fill="#94485f"/><rect x="-42" y="-38" width="84" height="92" rx="3" fill="#fffdf6"/>${d.text(0, -12, "Why Book", { size: 16, w: 800 })}${d.text(0, 30, "all = *", { size: 24, w: 800, fill: "#b4571d" })}`, { c: "h" })}` }),
        lines: [
          { by: "hari", say: "Is it our big trading client? They send almost seven times more today.", cap: "Is it our big trading client? They send almost 7 times more today.", gap: 0.5, do: (s) => { s.show("lap"); s.cam(260, 230, 1.3); } },
          { by: "naveen", say: "No. One home internet line is holding one point six gigabytes of our prices.", cap: "No. One home internet line is holding 1.6 GB of our prices.", gap: 0.6, do: (s) => { s.hide("lap"); s.show("board"); s.cam(330, 190, 1.12); } },
          { by: "kumud", say: "It asked for everything, for all shares. Um, that's my shortcut.", gap: 0.8, do: (s) => { s.hide("board"); s.show("why"); s.cam(150, 250, 1.45); } },
          { by: "hari", say: "Your shortcut did its job. But who says stop, when a reader is slow?", gap: 0.8, do: (s) => s.cam(200, 240, 1.3) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 39, "9:39, and the last machine is filling up"),
        lines: [
          { say: "Now you. One slow reader fills machine after machine. What do you change?", gap: 0.2, ask: [
            { l: "A", t: "Give each machine more memory" },
            { l: "B", t: "Give every reader a small waiting line with a limit" },
            { l: "C", t: "Block this one customer" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The team tried it. The memory filled at the same speed, and the crash only came later. B is better: a limit for every reader.",
            B: "Good choice! When it's full, old prices are thrown away. A slow reader can't hurt the others any more.",
            C: "That helps this morning, and the team did it. Tomorrow another one comes. B is better: a limit for every reader." } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#dfe7ea", "#b9c6cc")}
          ${d.g("wide", 0, 0, `<rect x="245" y="146" width="236" height="52" fill="#9fb3c4" stroke="#5d7185" stroke-width="4"/>`)}${d.g("thin", 0, 0, `<rect x="245" y="166" width="236" height="12" fill="#9fb3c4" stroke="#5d7185" stroke-width="3"/>`, { c: "h" })}
          ${d.node("send", 172, 172, "Price sender", { w: 146 })}
          <g transform="translate(544 190)"><path d="M-66 -40L0 -92L66 -40Z" fill="#a6583c"/><rect x="-60" y="-40" width="120" height="110" fill="#f6e7cf"/><rect x="-42" y="-24" width="84" height="56" rx="5" fill="#20303f"/><path d="M-32 20L-14 0L0 8L30 -14" stroke="#7df0a8" stroke-width="4" fill="none"/><path d="M-20 46h40" stroke="#39434f" stroke-width="7"/></g>
          ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => tin(d, "p" + k, 56, 332 - k * 26, "h")).join("")}
          ${d.sign("in", 266, 84, "In: 9.6 MB", { size: 22 })}${d.sign("out", 446, 84, "Out: 2.5 MB", { size: 22 })}
          ${d.rule("A line without a limit gets full.", "More room only means later.")}`,
        lines: [
          { say: "The customer's little chart program wants every price. Almost ten megabytes, every second.", cap: "The customer's chart program wants every price. Almost 9.6 MB, every second.", gap: 0.5, do: (s) => { s.show("in"); [0, 1, 2, 3, 4, 5].forEach((k) => s.send([[250, 160 + (k % 3) * 12], [478, 160 + (k % 3) * 12]], { fill: "#fffdf6", wait: k * 350 })); } },
          { say: "But the line to the house takes only two and a half.", cap: "But the line to the house takes only 2.5 MB a second.", gap: 0.6, do: (s) => { s.hide("wide"); s.show("thin", "out"); [0, 1].forEach((k) => s.send([[250, 172], [478, 172]], { fill: "#fffdf6", wait: 500 + k * 1200, ms: 1400 })); } },
          { say: "The rest waits in our machine, like lunch boxes in the hall. Until it's full.", gap: 0.8, do: (s) => s.show("p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10", "p11") },
          { say: "A line without a limit always gets full. More room only means later.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ eng: [1, 2, "Engine", "⚙️"], send: [2.5, 2, "Price sender", "", { fill: "#ffd54a" }], ph: [4, 2, "Phones", "📱"], slow: [4, 3.1, "Slow reader", "🐢"] }, ["eng>send", "send>ph", "send>slow"], `
          ${d.g("slots", 0, 0, [0, 1, 2, 3].map((k) => `<rect x="${282 + k * 40}" y="236" width="34" height="42" rx="4" fill="none" stroke="#e8eef7" stroke-width="2.5" stroke-dasharray="5 4"/>`).join(""), { c: "h" })}
          ${[0, 1, 2, 3].map((k) => d.g("o" + k, 299 + k * 40, 257, `<rect x="-13" y="-17" width="26" height="34" rx="3" fill="#d8d2c2"/><path d="M-8 -6h16M-8 4h16" stroke="#8b929b" stroke-width="3"/>`, { c: "h" })).join("")}
          ${d.g("old", 420, 70, d.phone("op", 0, 0, `${d.text(0, -6, "₹412", { size: 30, w: 800, fill: "#8b929b" })}`, { s: 0.62 }), { c: "h" })}
          ${d.sign("age", 540, 70, "3 seconds old", { size: 18 })}
          ${d.then("Before: 3 of 4 machines crash", "Now: 0 crashes", 352)}${d.sign("price", 320, 352, "The price: some changes are skipped", { size: 22 })}`),
        lines: [
          { say: "Now every reader has a short line. If it's full, the old prices go away.", gap: 0.5, do: (s) => { s.show("slots", "o0", "o1", "o2", "o3"); setTimeout(() => s.hide("o0", "o1"), 2600); } },
          { say: "Later, the reader gets one fresh picture of all prices.", gap: 0.5, do: (s) => { s.hide("o0", "o1", "o2", "o3"); s.go("send", "slow", { t: "Fresh", fill: "#c9f2d6", wait: 400, ms: 1700 }); s.on("slow", "hot"); } },
          { say: "In the test, three hundred slow readers come. And no machine falls over.", cap: "In the test, 300 slow readers come. And no machine falls over: 0 crashes.", gap: 0.8, do: (s) => { s.off("slow", "hot"); s.hide("slots"); s.show("before", "after"); } },
          { say: "The price: people don't see every small change. And an old price turns grey.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price", "old", "age"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Every waiting line", "needs a limit."], "Decide early", "what you throw away.", `
          <rect x="30" y="284" width="150" height="14" rx="4" fill="#8a5a35"/><path d="M44 298v30M166 298v30" stroke="#7a4b2a" stroke-width="10"/>
          ${tin(d, "one", 104, 270)}${d.sign("note", 104, 210, "Fresh one at 2", { size: 17, c: "" })}
          ${jalebis(d, "plate", 250, 344, "h")}
          ${d.g("go", 60, 388, `${capman(d, "c", 0, 0, 0.7)}${tin(d, "cb", 36, -10)}`, { c: "h" })}`),
        lines: [
          { by: "hari", say: "Every waiting line needs a limit.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Decide early what you throw away.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "naveen", say: "The paper says: your lunch is late, a fresh one comes at two.", cap: "The paper says: your lunch is late, a fresh one comes at 2 o'clock.", gap: 0.8, do: (s) => { s.on("note", "hop"); s.show("plate", "go"); s.move("go", 380, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("note", "hop"); s.cam(); } },
        ] },
    ] };
})();
