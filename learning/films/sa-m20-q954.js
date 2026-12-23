/* The film of question 954 of the solution architect bank: the fan that still turns */
(() => {
  const T = window.LabFilm.team;

  // The interview room: the same in every interview film
  const plant = `<g transform="translate(52 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const iroom = (d, more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(128, 548)}${more}`;
  const hand = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="10" fill="#b67a4c"/>`;
  const stick = `<path d="M0 0V34" stroke="#7a4b2a" stroke-width="7" stroke-linecap="round"/>`;
  const shut = `<path d="M-7 4L-9 -52H9L7 4Z" fill="#d9a441"/><path d="M0 2V-52" stroke="#8a5b23" stroke-width="2"/>${stick}${hand(0, 24)}`;
  const open = `<path d="M0 6L-52 -32A64 64 0 0 1 52 -32Z" fill="#e8b255"/><path d="M0 6L-38 -46M0 6L-14 -57M0 6L14 -57M0 6L38 -46" stroke="#8a5b23" stroke-width="2.5"/><path d="M-52 -32A64 64 0 0 1 52 -32" stroke="#c2452f" stroke-width="7" fill="none"/>${stick}${hand(0, 24)}`;

  // The ceiling fan. spin "hands" turns very slowly, "sweep go" turns well
  const ceiling = (x, y, spin = "hands", s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -44V-4" stroke="#4d4a55" stroke-width="7"/><g transform="scale(1 .34)"><g class="${spin}" style="--d:0s">${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M-10 -16L-24 -116Q0 -134 24 -116L10 -16Z" fill="#f4ead6" stroke="#8a7a62" stroke-width="3"/>`).join("")}</g></g><ellipse rx="24" ry="14" fill="#6b6672"/></g>`;
  const living = () => `<rect width="640" height="400" fill="#96684a"/><path d="M0 290H640V400H0Z" fill="#b98a62"/><rect x="24" y="108" width="100" height="120" fill="#ffe3a0"/><circle cx="56" cy="142" r="18" fill="#ffb13d"/><path d="M20 104H74Q60 170 30 232H20ZM128 104H102Q108 170 126 232H128Z" fill="#c2603f"/><path d="M16 104H132" stroke="#5f3820" stroke-width="7"/>`;
  const paperN = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-24" y="-17" width="48" height="34" rx="2" fill="#fffdf6"/><path d="M-17 -8h34M-17 0h34M-17 8h22" stroke="#9aa0a8" stroke-width="3"/></g>`;
  const family = (d, news = true) => `<rect x="150" y="262" width="340" height="80" rx="22" fill="#4a6f68"/>${d.person("f1", 214, 306, { style: "knot", hair: "#8d8681", bindi: true, cloth: "#7d3c98", skin: "#b57748", s: 0.85 })}${d.person("f2", 320, 306, { style: "short", moustache: "#241a18", cloth: "#c8912f", skin: "#a96b3d", s: 0.85 })}${d.person("f3", 426, 306, { style: "plait", bindi: true, cloth: "#3f74a8", skin: "#bd8050", s: 0.85 })}<rect x="140" y="322" width="360" height="60" rx="18" fill="#3b5c56"/>${news ? d.g("news", 0, 0, paperN(258, 306, -18) + paperN(364, 308, 14) + paperN(470, 304, -12)) : ""}`;

  const drumBox = (fill) => ({ drum: true, w: 116, fill });
  const bank = (d, extra) => d.system({ cust: [1, 2, "Customers", "", { w: 118 }], door: [2, 2, "Front door", "", { w: 118 }], r1: [3, 2, "Region 1", "", { w: 112 }], s1: [4, 2, "Storage 1", "", drumBox("#dfe8f5")], r2: [3, 4, "Region 2", "", { w: 112, fill: "#aab6c6" }], s2: [4, 4, "Storage 2", "", drumBox("#aab6c6")] }, ["cust>door", "door>r1", "r1>s1", "door>r2", "r2>s2"], extra);
  const step = (d, id, k, t, fill) => d.g(id, 527, 280 - k * 62, `<rect x="-98" y="-22" width="196" height="44" rx="8" fill="${fill}"/>${d.text(0, 7, t, { size: 18, w: 800 })}`, { c: "h" });

  window.LabFilm.films["sa-m20-q954"] = { title: "The fan that still turns", cast: { ...T },
    scenes: [
      { name: "A hot day", draw: (d) => `${living()}
          ${d.title("The fan that", "still turns", 46)}
          ${ceiling(320, 168)}
          ${family(d)}
          ${d.bubble("turns", 478, 186, "It still turns!", { fill: "#fff1cf" })}`,
        lines: [
          { say: "It's very hot. The ceiling fan turns, but very, very slowly.", gap: 0.4, do: (s) => s.on("news", "shake") },
          { say: "Should we call the electrician? No, no. It still turns!", gap: 0.8, do: (s) => { s.off("news", "shake"); s.show("turns"); s.cam(380, 0, 1.12); } },
        ] },
      { name: "The interview", draw: (d) => iroom(d, `
          ${d.g("paper", 320, 108, `<rect x="-86" y="-44" width="172" height="88" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, -8, "Slower: 40%", { size: 22, w: 800, fill: "#b5473a" })}${d.text(0, 26, "Down: nothing", { size: 20, w: 700 })}`, { c: "h" })}
          ${d.g("shut", 508, 302, shut)}${d.g("open", 508, 302, open, { c: "h" })}`),
        lines: [
          { by: "madhavi", say: "A bank's payments are forty percent slower. But nothing is down, and nobody acts. What's missing?", cap: "A bank's payments are 40% slower. But nothing is down, and nobody acts. What's missing?", gap: 0.8, do: (s) => s.show("paper") },
          { by: "tanay", say: "I know this fan! It turned slowly all summer.", gap: 0.6, do: (s) => { s.cam(440, 250, 1.35); s.hide("paper", "shut"); s.show("open"); } },
        ] },
      { name: "The long call", draw: (d) => `${d.room("#e6d8c0", "#c4ad8c")}
          <path d="M40 152H170" stroke="#8a5a35" stroke-width="8"/><g transform="translate(78 108)"><rect width="30" height="42" rx="3" fill="#a83c32"/><path d="M6 8h18M6 16h18" stroke="#ffd54a" stroke-width="3"/></g>
          ${d.who("chitralekha", 320, 262, 1.3)}${d.table()}${d.cups(540)}
          <g transform="translate(398 318) rotate(12)"><rect x="-17" y="-32" width="34" height="62" rx="7" fill="#23282f"/><rect x="-13" y="-25" width="26" height="46" rx="3" fill="#8fd0ee"/></g>${hand(396, 344)}
          ${d.sign("fail", 320, 62, ["3 of 100 storage", "calls fail"], { size: 22, fill: "#fff1cf" })}
          ${d.g("open", 134, 318, `<path d="M-92 -52Q-46 -66 0 -52V42Q-46 28 -92 42ZM0 -52Q46 -66 92 -52V42Q46 28 0 42Z" fill="#fffdf6" stroke="#a83c32" stroke-width="6"/>${d.text(46, -10, "Region", { size: 20, w: 800 })}${d.text(46, 16, "lost", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.bubble("move", 484, 242, "Move or stay?", { fill: "#dff5e3" })}
          ${d.g("clock", 556, 172, `<circle r="36" fill="#fffaf0" stroke="#7a4b2a" stroke-width="6"/><g class="sweep go"><path d="M0 0V-26" stroke="#333" stroke-width="4" stroke-linecap="round"/></g><path d="M0 0L14 8" stroke="#333" stroke-width="5" stroke-linecap="round"/><circle r="3" fill="#c0392b"/>`)}
          ${d.sign("fifty", 512, 94, "50 minutes", { size: 24, fill: "#22303c", ink: "#ffd54a" })}`,
        lines: [
          { say: "Now we're inside his answer. The payments are slow, and three of one hundred storage calls fail.", cap: "Now we're inside his answer. The payments are slow, and 3 of 100 storage calls fail.", gap: 0.4, do: (s) => s.show("fail") },
          { by: "chitralekha", say: "So I open our emergency book. It has one page: \"Region lost\".", gap: 0.6, do: (s) => { s.hide("fail"); s.show("open"); s.cam(250, 260, 1.2); } },
          { by: "chitralekha", say: "But our region isn't lost. It's just very tired.", gap: 0.7, do: (s) => { s.cam(330, 240, 1.12); s.show("move"); } },
          { say: "And so everybody talks, for fifty minutes.", cap: "And so everybody talks, for 50 minutes.", gap: 0.9, do: (s) => { s.cam(); s.show("fifty"); } },
        ] },
      { name: "How the bank works", draw: (d) => bank(d, `
          ${d.bubble("up", 320, 96, "Are you up?", { fill: "#fff1cf" })}
          ${d.bubble("yes", 412, 216, "yes…", { fill: "#dff5e3", w: 90 })}
          ${d.g("three", 0, 0, [0, 1, 2].map((k) => `${d.person("c" + k, 60 + k * 76, 352, { style: ["short", "bun", "side"][k], cloth: ["#a6583c", "#4f7a55", "#7d5a94"][k], skin: ["#b97a4b", "#c58a5a", "#94592f"][k], s: 0.52 })}<g transform="translate(${88 + k * 76} 358)"><rect x="-10" y="-18" width="20" height="34" rx="4" fill="#23282f"/><rect x="-7" y="-14" width="14" height="24" rx="2" fill="#8fd0ee"/></g>`).join(""), { c: "h" })}`),
        lines: [
          { say: "A payment comes to the front door, and goes to region one.", gap: 0.4, do: (s) => s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "pay", fill: "#c9f2d6", ms: 900 }) },
          { say: "Region two has a copy, and waits. The door asks all the time: are you up?", gap: 0.4, do: (s) => { s.show("up"); s.send([[244, 158], [396, 158]], { t: "up?", fill: "#ffd54a", ms: 1300 }); } },
          { say: "Region one says yes, every time. So why do the customers wait?", gap: 0.9, do: (s) => { s.hide("up"); s.show("yes", "three"); s.send([[396, 158], [244, 158]], { t: "yes…", fill: "#c9f2d6", ms: 2600 }); } },
        ] },
      { name: "Rohan thinks", draw: (d) => iroom(d, `
          ${d.g("open", 508, 302, open)}
          ${d.g("sand", 320, 318, `<path d="M-24 -44H24M-24 34H24" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/><path d="M-18 -40Q-18 -14 -3 -5Q-18 4 -18 30H18Q18 4 3 -5Q18 -14 18 -40Z" fill="#dff0f6" stroke="#8aa6b3" stroke-width="2.5"/><path d="M-10 -22H10L1 -7H-1ZM-15 28Q0 2 15 28Z" fill="#e0a93a"/>`, { c: "h" })}
          ${d.sign("number", 220, 362, "A number", { size: 22, fill: "#ffd54a" })}${d.sign("name", 420, 362, "A name", { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { by: "tanay", say: "Then I'd wait. Perhaps it gets better alone?", gap: 0.6, do: (s) => { s.cam(440, 250, 1.3); s.move("open", -16, -10, 1.05); } },
          { by: "madhavi", say: "Perhaps. Who says when the waiting ends?", gap: 0.8, do: (s) => { s.cam(250, 245, 1.3); s.show("sand"); } },
          { by: "tanay", say: "Nobody. We need a number, and a name. Before the hot day!", gap: 0.8, do: (s) => { s.cam(320, 250, 1.15); s.show("number", "name"); } },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#2a2350"/>${ceiling(320, 112, "hands", 1.1)}${d.sign("big", 320, 264, ["50 minutes of talk,", "and region 1 still answers"], { size: 30, fill: "#fffaf0", c: "" })}`,
        lines: [
          { say: "Now you. Region one is slow, but it still answers. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Wait until region one is really down, as the book says" },
            { l: "B", t: "Take small steps now: fewer repeats, then a tenth of the traffic to region two" },
            { l: "C", t: "Force everything to region two at once" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then the easy moment is gone. While it still answers, you can move without losing data. B is better: small steps now.",
            B: "Good choice! You see quickly if it helps, and you can always go back.",
            C: "That's fast. But a forced move can lose payment data, and you don't need it yet. B is better: small steps now." } },
        ] },
      { name: "The cause", draw: (d) => `${living()}
          ${ceiling(250, 116)}
          ${family(d, false)}
          ${d.g("turn", 506, 130, `<rect x="-90" y="-62" width="180" height="116" rx="10" fill="#fffdf6"/>${d.text(0, -24, "Does it turn?", { size: 21, w: 800 })}${d.text(0, 26, "✓ Yes", { size: 34, w: 800, fill: "#2f7d57" })}`)}
          ${d.g("two", 506, 130, `<rect x="-90" y="-62" width="180" height="116" rx="10" fill="#fffdf6"/>${[["Up", -28], ["Down", 20]].map(([t, y]) => `<rect x="-58" y="${y - 16}" width="30" height="30" rx="5" fill="none" stroke="#22303c" stroke-width="3"/>${d.text(-12, y + 7, t, { size: 24, w: 800, a: "start" })}`).join("")}<path d="M-53 -29l9 10l17 -23" stroke="#2f7d57" stroke-width="7" fill="none"/>`, { c: "h" })}
          ${d.sign("upsign", 250, 184, "Up", { size: 28, fill: "#7df0a8" })}
          <g fill="#8fd0ee">${[[176, 252], [356, 254], [462, 250]].map(([x, y]) => `<path d="M${x} ${y}q10 14 0 18q-10 -4 0 -18Z"/>`).join("")}</g>
          ${d.rule("Slow can also be broken.", "Agree early on a number and a name.")}`,
        lines: [
          { say: "Here's the cause. The check knows only two answers: up, or down.", gap: 0.5, do: (s) => { s.hide("turn"); s.show("two"); } },
          { say: "A slow yes is also a yes. And the book had no step for it.", gap: 0.7, do: (s) => { s.show("upsign"); s.cam(330, 220, 1.12); } },
          { say: "Slow can also be broken. Agree early on a number and a name.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w0", 130, 150, 144, 150)}${d.wire("w1", 250, 130, 292, 100)}${d.wire("w2", 250, 170, 292, 200)}
          ${d.g("p10", 0, 0, `<path d="M248 172L292 203" stroke="#ffd54a" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}${d.g("p50", 0, 0, `<path d="M248 172L292 203" stroke="#ffd54a" stroke-width="11" stroke-linecap="round"/>`, { c: "h" })}${d.g("p100", 0, 0, `<path d="M248 172L292 203" stroke="#ffd54a" stroke-width="18" stroke-linecap="round"/>`, { c: "h" })}
          ${d.node("cust", 72, 150, "Customers", { w: 116 })}${d.node("door", 198, 150, "Front door", { w: 108 })}${d.node("r1", 346, 90, "Region 1", { w: 110 })}${d.node("r2", 346, 212, "Region 2", { w: 110 })}
          <path d="M424 58V312M630 58V312" stroke="#c98a5a" stroke-width="7" stroke-linecap="round"/>${[0, 1, 2, 3].map((k) => `<path d="M424 ${304 - k * 62}H630" stroke="#c98a5a" stroke-width="6"/>`).join("")}
          ${step(d, "s1", 0, "1  Do less", "#7df0a8")}${step(d, "s2", 1, "2  Move slowly", "#ffd54a")}${step(d, "s3", 2, "3  Move, lose nothing", "#ffc98f")}${step(d, "s4", 3, "4  Force", "#ff9f8f")}
          ${d.sign("share", 200, 280, "10% → 50% → 100%", { size: 22 })}
          ${d.bars("cmp", 40, 282, 350, [["Before", 50, "50 min talk", "#ff9f8f"], ["Now", 10, "10 min limit", "#7df0a8"]])}
          ${d.sign("price", 210, 330, ["The price:", "double the machines"], { size: 24, fill: "#fff1cf" })}`,
        lines: [
          { by: "chitralekha", say: "Our book has a ladder now. Step one: less extra work, and no endless repeats.", gap: 0.4, do: (s) => s.show("s1") },
          { by: "chitralekha", say: "Then ten percent go to region two, then half, then all.", cap: "Then 10% go to region two, then 50%, then 100%.", gap: 0.4, do: (s) => { s.show("s2", "share", "p10"); setTimeout(() => s.show("p50"), 1500); setTimeout(() => s.show("p100"), 3000); } },
          { say: "Next comes the move without loss. The forced move is only the last step.", gap: 0.4, do: (s) => { s.show("p50", "p100"); s.hide("share"); s.show("s3", "s4"); } },
          { say: "Before: fifty minutes of talk. Now, after ten minutes, the first step starts by itself.", cap: "Before: 50 minutes of talk. Now, after 10 minutes, the first step starts by itself.", gap: 0.6, do: (s) => { s.show("cmp"); s.on("s1", "hop"); } },
          { say: "The price: a full second copy, and sometimes a move for a short trouble.", gap: 0.8, do: (s) => { s.off("s1", "hop"); s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "In one minute", draw: (d) => d.lesson("Say it in one minute", ["I ask what customers feel,", "and not only: are you up?"], "One number, one person to stop it,", "and we climb step by step.", `
          ${d.g("slow", 0, 0, ceiling(105, 128, "hands", 0.66))}${d.g("good", 0, 0, ceiling(105, 128, "sweep go", 0.66), { c: "h" })}
          <g stroke="#a8743f" stroke-width="7" stroke-linecap="round" fill="none"><path d="M58 316L94 176L132 316"/><path d="M84 218H104M74 252H115M66 286H123"/></g>
          ${d.g("n1", 60, 296, paperN(0, 0, -14), { c: "slow" })}${d.g("n2", 156, 300, paperN(0, 0, 16), { c: "slow" })}`),
        lines: [
          { by: "tanay", say: "I ask what customers feel, and not only: are you up?", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "One number starts it, one person can stop it, and we climb step by step.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And the fan? Somebody called the electrician. The newspapers fly!", gap: 0.8, do: (s) => { s.hide("slow"); s.show("good"); s.move("n1", -8, -240); s.move("n2", 24, -210); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
