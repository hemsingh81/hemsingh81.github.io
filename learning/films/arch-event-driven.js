/* The film of the event-driven talk: the little points that stopped the big sale */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "", o = {}) => d.room("#f0e3dc", "#cfae9f", { ...o, extra });
  const board = `<rect x="126" y="14" width="346" height="100" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;
  const COL = ["#c2572b", "#2a6f97", "#7a3fa0", "#2f8f6b", "#b0812f", "#94485f"];
  const fig = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-15 36Q-15 4 0 4Q15 4 15 36Z" fill="${COL[k % 6]}"/><circle cy="-8" r="10" fill="#b97a4b"/><path d="M-10 -12Q0 -25 10 -12Z" fill="#1f1b1a"/></g>`;
  const star = (x, y, r, fill = "#ffd54a") => `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0 -10L3 -3L10 -3L4 2L6 9L0 5L-6 9L-4 2L-10 -3L-3 -3Z" fill="${fill}" stroke="#a8761f" stroke-width="0.8"/>`;
  const arrow = (x, y) => `<g stroke="#2a6f97" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M${x} ${y}h60M${x + 48} ${y - 10}l14 10l-14 10"/></g>`;
  const slip = (w = 36, h = 44) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="#fffdf6" stroke="#0005"/><path d="M${-w / 2 + 7} ${-h / 6}h${w - 14}M${-w / 2 + 7} ${h / 12}h${w - 14}" stroke="#8793a0" stroke-width="3"/>`;
  const waiter = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-9 26V56M9 26V56" stroke="#2c3440" stroke-width="7" stroke-linecap="round"/><path d="M-18 28Q-20 -8 0 -8Q20 -8 18 28Z" fill="#fffdf6" stroke="#0004"/><path d="M-8 -6L0 4L8 -6Z" fill="#a6583c"/><circle cy="-22" r="13" fill="#b97a4b"/><path d="M-13 -25Q0 -44 13 -25Q0 -31 -13 -25Z" fill="#1f1b1a"/><path d="M14 4L32 0" stroke="#b97a4b" stroke-width="6" stroke-linecap="round"/><g transform="translate(40 -4) scale(.6)">${slip()}</g>`, { s, c });
  const cook = (d, id, x, y) => d.g(id, x, y, `<path d="M-24 46Q-26 -2 0 -2Q26 -2 24 46Z" fill="#fffdf6" stroke="#0004"/><circle cy="-18" r="15" fill="#a96b3d"/><path d="M-15 -28Q-24 -48 -6 -46Q0 -56 8 -46Q24 -48 15 -28Z" fill="#fff" stroke="#0003"/><circle cx="-5" cy="-19" r="2" fill="#2a1b12"/><circle cx="5" cy="-19" r="2" fill="#2a1b12"/><path d="M-6 -11q6 4 12 0" stroke="#6b2a22" stroke-width="2" fill="none"/><path d="M-28 46h56v14h-56z" fill="#46586a"/>`);
  const rail = (y, x1, x2) => `<path d="M${x1} ${y}H${x2}" stroke="#6b7d8f" stroke-width="9" stroke-linecap="round"/>${[0.15, 0.5, 0.85].map((k) => `<rect x="${x1 + (x2 - x1) * k - 6}" y="${y - 2}" width="12" height="16" rx="3" fill="#39434f"/>`).join("")}`;
  const system = (d, c, direct) => `${d.grid()}
    ${d.wire("fc", 122, 90, 188, 90, c)}${d.wire("cp", 312, 90, 418, 90, c)}${d.wire("cb", 250, 117, 250, 183, "h")}${d.wire("bt", 215, 237, 110, 303, "h")}${d.wire("be", 250, 237, 250, 303, "h")}
    ${d.wire("d1", 290, 117, 432, 283, direct)}${d.wire("d2", 312, 100, 500, 205, direct)}${d.wire("bp", 312, 228, 390, 300, "h")}${d.wire("br", 312, 210, 498, 215, "h")}
    ${[["fans", 70, 90, "Fans", "👥", c], ["co", 250, 90, "Checkout", "", c], ["pay", 480, 90, "Payment", "", c], ["board", 250, 210, "Board", "📌", "h"], ["tik", 90, 330, "Tickets", "", "h"], ["mail", 250, 330, "Email", "", "h"], ["pts", 440, 310, "Points", "⭐", direct], ["rep", 560, 220, "Reports", "", direct]].map(([id, x, y, t, icon, h]) => d.node(id, x, y, t, { icon, c: h })).join("")}`;
  const pay = [[70, 90], [250, 90], [480, 90], [250, 90]];

  window.LabFilm.films["arch-event-driven"] = { title: "The little points that stopped the big sale", cast: { ...T },
    scenes: [
      { name: "The star card", draw: (d) => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 310H640V400H0Z" fill="#dcc095"/>
          <path d="M140 56L320 18L500 56Z" fill="#8a4b32"/><rect x="156" y="56" width="328" height="150" fill="#a6583c"/><rect x="196" y="82" width="248" height="86" rx="6" fill="#ffe2a0"/>${d.text(320, 136, "Tickets", { size: 34, w: 800 })}
          ${Array.from({ length: 13 }, (_, k) => fig(32 + k * 48, 356 + (k % 2) * 8, k)).join("")}
          ${d.g("card", 320, 264, `<rect x="-96" y="-40" width="192" height="80" rx="12" fill="#2a6f97" stroke="#fffaf0" stroke-width="4"/>${[-56, 0, 56].map((x) => star(x, 0, 22)).join("")}`)}`,
        lines: [{ say: "Nobody needs points to buy a ticket. But one morning, everybody waited for them.", gap: 0.8 }] },
      { name: "Four minutes past ten", draw: (d) => `${room(d, `<rect x="232" y="128" width="256" height="136" rx="10" fill="#20303f" stroke="#39434f" stroke-width="8"/>
          ${d.g("flat", 0, 0, `<path d="M252 236H372" stroke="#ff9f7a" stroke-width="6" fill="none" stroke-linecap="round"/>`)}
          ${d.g("jump", 0, 0, `<path d="M372 236Q410 232 430 196T468 154" stroke="#ff9f7a" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("clock", 464, 62, `${d.wallClock(0, 0, 10, 4)}${d.text(0, 54, "10:04", { size: 22, w: 800 })}`, { c: "h" })}`)}
          ${d.who("rajendra", 112, 262, 1.15)}${d.table()}${d.cups(520)}
          ${d.g("ph", 200, 296, `<rect x="-17" y="-28" width="34" height="56" rx="7" fill="#23282f"/><rect x="-12" y="-20" width="24" height="39" rx="3" fill="#cfe6ff"/>`)}
          ${d.num("n", 360, 196, "8 seconds", "checkout needs")}
          ${d.bubble("b1", 120, 92, "Did it go through?")}${d.bubble("b2", 120, 34, "Did it go through?")}${d.bubble("b3", 334, 60, "Did it go through?")}`,
        lines: [
          { say: "The Monsoon Beats tour goes on sale at ten. Four minutes later, the line jumps.", do: (s) => { s.show("clock"); setTimeout(() => s.show("jump"), 2200); s.cam(); } },
          { by: "rajendra", say: "Checkout needs eight seconds. And everyone asks me the same question.", cap: "Checkout needs 8 seconds. And everyone asks me the same question.", do: (s) => { s.show("jump", "n"); s.cam(280, 210, 1.15); } },
          { say: "“Did my order go through?” Forty times a minute.", cap: "“Did my order go through?” 40 times a minute.", gap: 0.8, do: (s) => { s.cam(); s.show("b1", "b2", "b3"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          <rect x="70" y="108" width="230" height="140" rx="10" fill="#20303f" stroke="#39434f" stroke-width="8"/>${d.text(185, 186, "Checkout", { size: 32, w: 800, fill: "#fff" })}
          <rect x="446" y="156" width="120" height="96" rx="8" fill="#20303f" stroke="#39434f" stroke-width="7"/>${d.g("star", 506, 188, star(0, 0, 18))}${d.text(506, 236, "Points", { size: 18, w: 700, fill: "#fff" })}
          ${d.sign("s1", 150, 50, "Checkout: no change", { size: 19 })}${d.sign("s2", 376, 50, "Payment: fine", { size: 19 })}
          ${d.who("rajendra", 372, 296, 1.1)}${d.table()}`,
        lines: [
          { say: "Nobody has touched checkout for weeks. The payment works well, too.", do: (s) => s.show("s1", "s2") },
          { by: "rajendra", say: "The points are slow. Why does that make checkout slow?", gap: 0.8, do: (s) => s.cam() },
          { say: "The points are only a small extra. The big checkout waits for them.", gap: 0.8, do: (s) => { s.hide("s1", "s2"); s.cam(440, 210, 1.15); s.on("star", "hop"); } },
        ] },
      { name: "How checkout works", draw: (d) => system(d, "h", "h"),
        lines: [
          { say: "A fan pays. Then checkout has news: there's a new order.", do: (s) => { s.show("fans", "fc", "co", "cp", "pay"); s.send(pay, { t: "pay", wait: 800, ms: 2200 }); } },
          { say: "It puts the news on a board. Tickets and email read it there.", do: (s) => { s.show("board", "cb", "tik", "bt", "mail", "be"); s.send([[250, 90], [250, 210], [90, 330]], { t: "new order", wait: 1000, ms: 1500 }); s.send([[250, 210], [250, 330]], { t: "new order", wait: 2000, ms: 800 }); } },
          { say: "But points and reports were added later, in one afternoon. Checkout calls them itself.", gap: 0.8, do: (s) => { s.show("pts", "d1", "rep", "d2"); s.send([[250, 90], [440, 310]], { t: "new order", wait: 1200, ms: 1200 }); s.send([[250, 90], [560, 220]], { t: "new order", wait: 2600, ms: 1200 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board}
          ${d.g("two", 0, 0, arrow(220, 48) + arrow(220, 82), { c: "h" })}${d.g("more", 0, 0, arrow(330, 48) + arrow(330, 82), { c: "h" })}
          ${d.g("fan", 300, 58, `${fig(-26, -4, 1, 1.3)}<circle cx="34" cy="6" r="22" fill="none" stroke="#c2572b" stroke-width="6" stroke-dasharray="100 40" stroke-linecap="round"/>`, { c: "h" })}`), ["milind", "ganesh", "pournima", "sudhir"],
          { tea: false, extra: `${d.g("pbox", 396, 350, `<rect x="-30" y="-22" width="60" height="44" rx="8" fill="#cfe0f5" stroke="#3b6ea5" stroke-width="3"/>${star(0, 0, 14)}`, { c: "h" })}
          ${d.g("cup", 244, 344, `<path d="M-22 -26h44l-6 50h-32z" fill="#fff" stroke="#0005"/><path d="M-19 -16h38l-2 12h-34z" fill="#a85f2c"/>`)}
          ${d.g("fingers", 140, 268, `<path d="M-6 0L-14 -36M6 0L12 -36" stroke="#c58a5a" stroke-width="9" stroke-linecap="round"/><circle cy="6" r="14" fill="#c58a5a"/>`, { c: "h" })}` }),
        lines: [
          { by: "ganesh", say: "That was me. Two small calls. They took no time at all.", do: (s) => { s.show("two"); s.cam(300, 200, 1.08); } },
          { by: "pournima", say: "Then we give the points a bigger machine?", do: (s) => { s.show("pbox"); s.move("pbox", 0, -12, 1.4); s.cam(340, 220, 1.1); } },
          { by: "milind", say: "And I'd like two more calls. Text messages, and news for the venue!", gap: 0.8, do: (s) => { s.hide("pbox"); s.show("fingers", "more"); s.cam(290, 200, 1.06); } },
          { by: "ganesh", say: "Please, Mohan. Not today.", gap: 0.8, do: (s) => { s.hide("fingers"); s.move("cup", 8, -274, 1.2); s.cam(300, 190, 1.15); } },
          { by: "sudhir", say: "Does the fan have to wait for any of this?", gap: 0.9, do: (s) => { s.hide("two", "more", "cup"); s.show("fan"); s.cam(340, 180, 1.1); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 4, "It was slow at 10:04. The next sale comes soon"),
        lines: [
          { say: "Now you. More fans will come, and more wishes from Mohan. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Give the points service a bigger machine" },
            { l: "B", t: "Take the points out until the sale is over" },
            { l: "C", t: "Announce each order once, and let every helper read it" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That helps the points. But the next slow helper stops checkout again. C is better: checkout stops waiting.",
            B: "Checkout is quick again, but the fans lose their points. C is better: they get both.",
            C: "Good choice! Checkout tells the news once and goes on. Each helper works at its own speed." } },
        ] },
      { name: "The waiter", draw: (d) => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 300H640V400H0Z" fill="#c9a57c"/>
          ${rail(96, 370, 620)}${[420, 500, 580].map((x, k) => cook(d, "c" + k, x, 196)).join("")}<rect x="370" y="256" width="260" height="20" rx="4" fill="#8a929c"/>
          ${d.g("clock", 100, 70, d.wallClock(0, 0, 10, 4), { c: "h" })}
          ${fig(70, 246, 1, 1.5)}${fig(150, 246, 3, 1.5)}<rect x="30" y="282" width="164" height="14" rx="5" fill="#a8743f"/><path d="M112 296v54" stroke="#8a5a35" stroke-width="10"/>
          ${d.g("queue", 0, 0, [0, 1, 2].map((k) => fig(46 + k * 56, 354, k + 2, 1.1)).join(""), { c: "h" })}
          ${waiter(d, "wt", 270, 310, 1.1)}
          ${d.g("clip", 495, 126, slip(34, 40), { c: "h" })}
          ${d.who("sudhir", 586, 390, 0.75, { c: "h" })}
          ${d.rule("Say it once.", "Don't wait for the listeners.")}`,
        lines: [
          { say: "Look at this waiter. He carries the order to every cook, and waits each time.", do: (s) => { s.show("clock"); s.move("wt", 100, 0); setTimeout(() => s.move("wt", 180, 0), 2600); } },
          { say: "That's kind of him. On a quiet day, nobody notices.", do: (s) => { s.move("wt", 180, 0); s.on("c0", "hop"); s.on("c1", "hop"); } },
          { say: "One cook is slow today. So the guests wait, and new guests too.", gap: 0.8, do: (s) => { s.off("c0", "hop"); s.off("c1", "hop"); s.move("wt", 250, 0); s.show("queue"); } },
          { by: "sudhir", say: "Clip it on the rail, my friend, and go back to your guests.", do: (s) => { s.show("sudhir", "clip"); s.hide("queue"); s.move("wt", -40, 0); } },
          { say: "Say it once. Don't wait for those who listen.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${system(d, "", "")}
          ${d.g("row", 345, 330, [0, 1, 2].map((k) => `<g transform="translate(0 ${k * 22 - 8})">${slip(26, 18)}</g>`).join(""), { c: "h" })}
          ${d.g("twice", 540, 310, `${slip(30, 36)}<circle cx="24" cy="0" r="12" fill="#35c46a"/><path d="M19 0l4 4l7 -8" stroke="#fff" stroke-width="3" fill="none"/>`, { c: "h" })}
          ${d.sign("b4", 170, 30, "Before: 8 seconds", { size: 20, fill: "#ffc4b8" })}${d.sign("now", 460, 30, "Now: 0.7 seconds", { size: 20, fill: "#c9f2d6" })}
          ${d.sign("price", 320, 30, "A little late, maybe twice", { size: 20 })}`,
        lines: [
          { say: "The two calls go away. Points and reports now read the board, too.", do: (s) => { ["board", "tik", "mail"].forEach((n) => s.show(n)); s.show("cb", "bt", "be"); setTimeout(() => { s.hide("d1", "d2"); s.show("bp", "br"); }, 900); } },
          { say: "If the points are slow, their news waits. Checkout doesn't.", gap: 0.7, do: (s) => { s.show("board", "tik", "mail", "cb", "bt", "be", "bp", "br"); s.hide("d1", "d2"); s.show("row"); s.send([[250, 210], [345, 320]], { t: "new order", wait: 500, ms: 1200 }); s.send(pay, { t: "pay", wait: 500, ms: 1400 }); } },
          { say: "At the next big sale, eight seconds became less than one.", cap: "At the next big sale, 8 seconds became 0.7 seconds.", gap: 0.8, do: (s) => s.show("b4", "now") },
          { say: "The price: points can come some minutes late. And news can arrive twice, so each helper checks.", do: (s) => { s.hide("b4", "now"); s.show("price", "twice"); s.send([[250, 210], [440, 310]], { t: "new order", wait: 1500, ms: 1200 }); setTimeout(() => s.hide("twice"), 4500); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Nobody must wait for it?", "Announce it"], "New listeners: easy", "Checkout stays quick", `
          ${rail(116, 30, 186)}<g transform="translate(54 150)">${slip(30, 44)}</g>
          ${[0, 1, 2].map((k) => d.g("w" + k, 95 + k * 36, 150, slip(30, 44), { c: "h" })).join("")}
          ${waiter(d, "lw", 90, 252, 1.2)}`),
        lines: [
          { by: "sudhir", say: "Must the customer wait for it? If not, announce it.", do: (s) => s.show("l1") },
          { by: "ganesh", say: "And a new listener needs no change at checkout.", gap: 0.7, do: (s) => s.show("l2") },
          { by: "milind", say: "Wonderful! Then I have three more wishes.", gap: 0.9, do: (s) => { s.show("l3", "w0", "w1", "w2"); s.on("lw", "hop"); } },
          { say: "On the page, two fans want seat F12 at the same moment. And there's only one line 24.", do: (s) => { s.off("lw", "hop"); s.cam(); } },
        ] },
    ] };
})();
