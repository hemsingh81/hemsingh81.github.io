/* The film of Chapter 5 of The Architecture Atlas: the lemon on the bill */
(() => {
  const T = window.LabFilm.team;
  // The lucky lemon with seven green chillies, hanging from 0 0
  const lemon = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M0 0V100" stroke="#8a5a35" stroke-width="4"/>
    <ellipse cy="52" rx="34" ry="28" fill="#f0d445"/><path d="M-34 52l-8 0M34 52l8 0" stroke="#d9b92e" stroke-width="7" stroke-linecap="round"/><ellipse cx="-12" cy="42" rx="10" ry="6" fill="#fbeb8f"/>
    ${[-54, -36, -18, 0, 18, 36, 54].map((a) => `<path transform="translate(0 94) rotate(${a})" d="M-5 0Q-9 34 3 52Q12 30 6 0Z" fill="#4f9a4a" stroke="#356f37" stroke-width="2"/>`).join("")}<circle cy="96" r="9" fill="#8a5a35"/>`, { s, c });
  const bill = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-86 0H86V250l-17 -12l-17 12l-17 -12l-18 12l-17 -12l-17 12l-17 -12l-17 12l-17 -12l-17 12z" fill="#fffdf6" stroke="#0002" stroke-width="2"/>
    ${["Milk", "Soap", "Rice"].map((t, k) => d.text(-66, 46 + k * 38, t, { size: 24, a: "start" }) + `<path d="M22 ${40 + k * 38}h44" stroke="#8fa3b8" stroke-width="5" stroke-linecap="round"/>`).join("")}<path d="M-66 142h132" stroke="#22303c" stroke-width="3"/>${d.text(-66, 174, "Total", { size: 25, w: 800, a: "start" })}
    <ellipse cy="208" rx="17" ry="13" fill="#f0d445"/><path d="M-6 219l-4 12M0 221v12M6 219l4 12" stroke="#4f9a4a" stroke-width="4" stroke-linecap="round"/>`, { c });
  const shop = (d) => `<rect width="640" height="400" fill="#e9d3b0"/><path d="M0 326H640V400H0Z" fill="#b98a5c"/>`;
  const gun = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="-8" width="56" height="16" rx="7" fill="#4cc3b0"/><rect x="6" y="-22" width="26" height="14" rx="7" fill="#ff8fc4"/><path d="M0 4l8 24h12l-4 -22z" fill="#ffb13d"/><rect x="50" y="-4" width="12" height="8" fill="#ffb13d"/></g>`;
  const bowls = (x) => [["#e8707a", 0], ["#f0c14a", 62], ["#6cc28a", 124]].map(([c, k]) => `<path d="M${x + k - 26} 326a26 24 0 0 0 52 0z" fill="#8a5a35" transform="translate(0 0)"/><path d="M${x + k - 24} 327q24 -42 48 0z" fill="${c}"/>`).join("");
  const plug = (d, id, x, y, label, o = {}) => d.node(id, x, y, label, o);
  const clk = (d, id, x, y) => d.g(id, x, y, `<circle r="17" fill="#fffaf0" stroke="#ffd54a" stroke-width="5"/><path data-id="${id}-hand" d="M0 0V-10M0 0L7 4" stroke="#22303c" stroke-width="3" stroke-linecap="round"/>`, { c: "h" });
  const flow = (d, tax = true) => `${d.wire("w1", 120, 150, 180, 150)}${d.wire("w2", 290, 150, 324, 150)}${d.wire("w3", 474, 150, 496, 150)}
    ${d.node("core", 68, 150, "Core", { w: 104 })}${plug(d, "lem", 235, 150, "Lemon", { icon: "🍋", w: 112 })}${plug(d, "rules", 399, 150, "State rules", { w: 150 })}${d.node("print", 556, 150, "Printer", { w: 118 })}
    ${tax ? `<path d="M290 230H640" stroke="#ffffff80" stroke-width="3" stroke-dasharray="10 9"/>${d.wire("w4", 440, 176, 530, 286)}${d.node("tax", 540, 312, "Tax server", { w: 140 })}` : ""}`;

  window.LabFilm.films["atl-c05"] = { title: "The lemon on the bill", cast: { ...T },
    scenes: [
      { name: "The lucky lemon", draw: (d) => `<rect width="640" height="400" fill="#f4d9ae"/><path d="M0 344H640V400H0Z" fill="#b98a5c"/>
          <rect x="120" y="66" width="250" height="278" fill="#7a5a3c"/><rect x="134" y="80" width="222" height="264" fill="#f9e9c4"/>
          <path d="M104 40H386V74Q368 96 351 74Q333 96 315 74Q298 96 280 74Q262 96 245 74Q227 96 210 74Q192 96 174 74Q157 96 139 74Q122 96 104 74Z" fill="#d9705a"/>
          <path d="M146 250H344" stroke="#8a5a35" stroke-width="8"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="${156 + k * 37}" y="${206 + (k % 2) * 6}" width="27" height="${40 - (k % 2) * 6}" rx="6" fill="${["#7fa7a0", "#d9b45c", "#a88ab5", "#c98a5a", "#5f8fb0"][k]}"/>`).join("")}
          ${lemon(d, "lm", 245, 86, 1, "slow2")}
          ${d.g("tt", 505, 150, `${d.text(0, 0, "The lemon", { size: 34, w: 800 })}${d.text(0, 44, "on the bill", { size: 34, w: 800, fill: "#b8502f" })}`)}
          ${bill(d, "bl", 505, 66, "h")}`,
        lines: [
          { say: "A lemon with seven chillies keeps bad luck away. Many shops have one.", cap: "A lemon with 7 chillies keeps bad luck away. Many shops have one.", gap: 0.6 },
          { say: "This one is also on the bill.", gap: 0.8, do: (s) => { s.hide("tt"); s.show("bl"); } },
        ] },
      { name: "Sixty-four guests", draw: (d) => `${d.naksha()}${d.who("mrinalini", 78, 262, 1.15)}${d.who("nachiket", 226, 262, 1.15)}${d.who("dhananjay", 570, 262, 1.15)}${d.table()}
          ${d.laptop("lap", 402, 252, `${d.g("onbill", 0, 0, `<rect x="-46" y="-54" width="92" height="104" rx="4" fill="#fffdf6"/><path d="M-32 -34h64M-32 -18h64M-32 -2h44" stroke="#8fa3b8" stroke-width="4"/><ellipse cy="26" rx="17" ry="13" fill="#f0d445"/>`, { c: "h" })}${d.g("wait", 0, 4, d.text(0, 0, "Total …", { size: 30, w: 800, fill: "#fff" }), { c: "h" })}${d.g("ready", 0, 4, d.text(0, 0, "Total: ready", { size: 27, w: 800, fill: "#7df0a8" }), { c: "h" })}`, { s: 0.85 })}
          ${lemon(d, "lm", 154, 270, 0.5)}
          ${d.sign("many", 320, 96, "9,000 shops", { size: 28 })}
          ${d.g("tag", 170, 366, `<path d="M-84 -20H76a8 8 0 0 1 8 8V12a8 8 0 0 1 -8 8H-84l-18 -20z" fill="#ffd54a"/>${d.text(-4, 7, "2 seconds. Who?", { size: 19, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "Mrinalini's software prints the bills in nine thousand shops.", cap: "Mrinalini's software prints the bills in 9,000 shops.", gap: 0.4, do: (s) => { s.show("many"); s.cam(230, 210, 1.25); } },
          { by: "mrinalini", say: "We let others add small parts, called plug-ins. A shopkeeper's nephew wrote the lemon.", gap: 0.5, do: (s) => { s.hide("many"); s.cam(300, 240, 1.15); s.show("onbill"); } },
          { by: "nachiket", say: "Let's make everything a plug-in. Even the total!", gap: 0.7, do: (s) => s.look("nachiket", 1.35) },
          { say: "She presses the button. One second. Two. Then the total appears.", gap: 0.5, do: (s) => { s.hide("onbill", "ready"); s.show("wait"); s.cam(380, 240, 1.45); setTimeout(() => { s.hide("wait"); s.show("ready"); }, 2600); } },
          { by: "mrinalini", say: "It does that sometimes. It's thinking.", gap: 0.8, do: (s) => { s.hide("wait"); s.show("ready", "tag"); s.cam(270, 250, 1.2); } },
        ] },
      { name: "The long wait", draw: (d) => `${shop(d)}
          <path d="M16 40H232V68Q214 90 196 68Q178 90 160 68Q142 90 124 68Q106 90 88 68Q70 90 52 68Q34 90 16 68Z" fill="#d9705a"/>
          ${d.who("sudhir", 66, 232, 1)}<path d="M0 270H214V400H0Z" fill="#a8743f"/><g transform="translate(0 -56)">${bowls(40)}</g>
          ${d.g("comp", 176, 244, `<rect x="-36" y="-44" width="72" height="52" rx="7" fill="#39434f"/><path d="M-22 -22q8 7 16 0M6 -22q8 7 16 0" stroke="#7df0a8" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="-10" y="8" width="20" height="18" fill="#39434f"/>`)}
          ${d.who("vimala", 300, 262, 1)}${d.who("ira", 410, 290, 0.8)}${d.who("arvind", 510, 262, 1)}${d.who("sunaina", 604, 262, 1)}${gun(424, 338)}
          ${d.num("secs", 390, 88, "84", "seconds for each bill")}
          ${d.sign("forty", 410, 112, "40 minutes", { size: 28 })}
          ${d.sign("busy", 176, 148, "6% busy", { size: 24, fill: "#22303c", ink: "#7df0a8" })}
          ${d.g("zz", 214, 188, d.text(0, 0, "z z", { size: 26, w: 800 }), { c: "h" })}`,
        lines: [
          { say: "It's the Friday before Holi. In one state, every bill needs eighty-four seconds.", cap: "It's the Friday before Holi. In one state, every bill needs 84 seconds.", gap: 0.5, do: (s) => s.show("secs") },
          { say: "One girl waits forty minutes for a water gun.", cap: "One girl waits 40 minutes for a water gun.", gap: 0.7, do: (s) => { s.hide("secs"); s.show("forty"); s.cam(330, 240, 1.3); } },
          { say: "Nobody changed anything today. The computers are nearly asleep. So what's slow?", gap: 1, do: (s) => { s.hide("forty"); s.cam(220, 210, 1.3); s.show("busy", "zz"); s.on("comp", "hop"); } },
        ] },
      { name: "How a bill is made", draw: (d) => `${d.grid()}${flow(d)}${d.text(320, 64, "How a bill is made", { size: 28, w: 800, fill: "#fff" })}`,
        lines: [
          { say: "The core adds up the bill. Then it calls each plug-in, one by one.", gap: 0.4, do: (s) => s.send([[68, 150], [235, 150]], { t: "bill", fill: "#fffdf6", wait: 600, ms: 1600 }) },
          { say: "First the lemon, then the rules of the state.", gap: 0.4, do: (s) => s.send([[235, 150], [399, 150]], { t: "bill", fill: "#fffdf6", ms: 1700 }) },
          { say: "This plug-in asks a server if its tax list is new.", gap: 0.6, do: (s) => s.send([[399, 150], [540, 312]], { t: "new?", fill: "#ffe9a8", wait: 400, ms: 1800 }) },
        ] },
      { name: "The team talks", draw: (d) => `${d.naksha()}
          ${d.who("nachiket", 72, 262, 1)}${d.who("tukaram", 196, 262, 1)}${d.who("dhananjay", 444, 262, 1)}${d.who("gargi", 568, 262, 1)}${d.table()}${d.cups(122, 500)}
          ${d.phone("ph", 320, 230, `${d.who("mrinalini", 0, -6, 0.66)}${d.g("done", 0, 44, `<rect x="-46" y="-22" width="92" height="52" rx="6" fill="#fffdf6" stroke="#8fa3b8"/>${d.text(0, -2, "lucky-", { size: 16, w: 800 })}${d.text(0, 20, "lemon: done", { size: 14.6, w: 800 })}`, { c: "h" })}`, { s: 1.05 })}
          ${d.sign("same", 320, 62, "84, 84, 84, 84", { fill: "#22303c", ink: "#ffd54a", size: 27 })}`,
        lines: [
          { by: "mrinalini", say: "The last line in our log says: lucky lemon, done.", gap: 0.5, do: (s) => { s.cam(320, 230, 1.4); s.show("done"); } },
          { by: "nachiket", say: "It's the lemon!", gap: 0.7, do: (s) => { s.look("nachiket", 1.4); s.on("nachiket", "hop"); } },
          { by: "mrinalini", say: "Forty shops took it out. They're still slow.", cap: "40 shops took it out. They're still slow.", gap: 0.6, do: (s) => { s.off("nachiket", "hop"); s.cam(320, 230, 1.4); } },
          { by: "tukaram", say: "You removed the lemon? In this week?", gap: 0.8, do: (s) => s.look("tukaram", 1.45) },
          { by: "dhananjay", say: "Always eighty-four seconds. A busy computer isn't that exact. Somebody is waiting.", cap: "Always 84 seconds. A busy computer isn't that exact. Somebody is waiting.", gap: 0.7, do: (s) => { s.cam(); s.show("same"); } },
          { by: "gargi", say: "And what does the core do while it waits?", gap: 1, do: (s) => { s.hide("same"); s.look("gargi", 1.4); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 40, "18:40, and the shops close at 22:00"),
        lines: [
          { say: "Now you. The queues reach the street. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Switch the state plug-in off by remote settings, and use the simple tax table in the core" },
            { l: "B", t: "Build a new core with a time limit, and send it to all 9,000 computers tonight" },
            { l: "C", t: "Find the owner of the silent server, and let shops write bills by hand" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The switch exists, and you can undo it. A few bills get a wrong rate, and you can correct them next week.",
            B: "It's right for next month. But tonight, one mistake would slow down every shop. A is better: one switch, in one state.",
            C: "Do look for him. But his server isn't in your hands. A is better: one switch, in one state." } },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}${flow(d)}
          ${d.g("off", 540, 312, `<rect x="-70" y="-27" width="140" height="54" rx="12" fill="#8b929c"/>${d.text(0, 7, "Tax server", { size: 18.5, w: 700, fill: "#2b3038" })}<circle cx="66" cy="-23" r="8" fill="#4d5661"/>`, { c: "h" })}
          ${d.g("bill", 399, 104, `<rect x="-30" y="-17" width="60" height="34" rx="8" fill="#fffdf6"/>${d.text(0, 7, "bill", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.sign("sum", 200, 260, "4 x 21 = 84 seconds", { size: 25, fill: "#22303c", ink: "#ffd54a" })}
          ${d.g("smile", 235, 92, `<circle r="24" fill="#f0d445"/><circle cx="-8" cy="-5" r="3" fill="#22303c"/><circle cx="8" cy="-5" r="3" fill="#22303c"/><path d="M-9 6q9 9 18 0" stroke="#22303c" stroke-width="3" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.rule("A guest may be late.", "Dinner isn't.")}`,
        lines: [
          { say: "Here's the cause. Somebody switched off the old tax server.", gap: 0.5, do: (s) => { s.cam(470, 260, 1.3); s.hide("tax"); s.show("off"); } },
          { say: "The plug-in asks four times, and hears nothing. So the bill waits too.", cap: "The plug-in asks 4 times, and hears nothing. So the bill waits too.", gap: 0.7, do: (s) => { s.cam(); s.show("bill", "sum"); [0, 900, 1800, 2700].forEach((w) => s.send([[399, 150], [500, 275]], { t: "new?", fill: "#ffe9a8", wait: w, stop: true })); } },
          { say: "The lemon was only the last one that finished its work.", gap: 0.7, do: (s) => { s.hide("sum"); s.show("smile"); } },
          { say: "A guest may be late. Dinner isn't.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.g("wall", 155, 0, `<rect x="-11" y="70" width="22" height="230" rx="11" fill="#e9d3b0"/>${d.text(0, 56, "Wall", { size: 20, w: 800, fill: "#e9d3b0" })}`, { c: "h" })}
          ${d.wire("w1", 120, 150, 180, 150)}${d.wire("w2", 290, 150, 324, 150)}${d.wire("w3", 474, 150, 496, 150)}
          ${d.node("core", 68, 150, "Core", { w: 104 })}${d.node("lem", 235, 150, "Lemon", { icon: "🍋", w: 112 })}${d.node("rules", 399, 150, "State rules", { w: 150 })}${d.node("print", 556, 150, "Printer", { w: 118 })}
          ${d.g("pale", 399, 150, `<rect x="-78" y="-30" width="160" height="60" rx="12" fill="#6b7788"/>${d.text(0, 7, "off", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${clk(d, "c1", 235, 98)}${clk(d, "c2", 399, 98)}
          ${d.g("dots", 399, 205, [-30, 0, 30].map((x) => `<circle cx="${x}" r="10" fill="#ff8f8f"/>`).join(""), { c: "h" })}
          ${d.then("Before: 84 seconds", "Now: 0.3 seconds", 345)}
          ${d.sign("price", 320, 345, ["The price: memory,", "and 6 days"], { size: 23 })}`,
        lines: [
          { say: "Now plug-ins live outside the core. Each one gets a time limit.", gap: 0.4, do: (s) => s.show("wall", "c1", "c2") },
          { say: "No answer? Then the core uses its own simple one, and goes on.", gap: 0.5, do: (s) => { s.on("c2", "hot"); s.send([[68, 150], [399, 150]], { t: "bill", fill: "#fffdf6", ms: 1500 }); s.send([[68, 180], [68, 250], [556, 250], [556, 180]], { t: "own answer", fill: "#c9f2d6", wait: 2000, ms: 2200 }); } },
          { say: "After three failures, a plug-in is switched off by itself.", cap: "After 3 failures, a plug-in is switched off by itself.", gap: 0.5, do: (s) => { s.off("c2", "hot"); s.show("dots"); setTimeout(() => { s.hide("rules"); s.show("pale"); }, 1600); } },
          { say: "Before, a silent plug-in cost eighty-four seconds. Now it's less than one.", cap: "Before: 84 seconds. Now: 0.3 at most.", gap: 0.8, do: (s) => { s.hide("dots", "rules"); s.show("pale", "before", "after"); } },
          { say: "The price: old shop computers need more memory. And new plug-ins wait six days.", cap: "The price: old shop computers need more memory. And new plug-ins wait 6 days.", gap: 0.7, do: (s) => { s.hide("before", "after", "rules"); s.show("pale", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", "Plan for the silent guest.", "A time limit, and your own answer.", "And keep the lemon.",
          `${lemon(d, "lm", 62, 80, 1.05, "slow2")}${d.sign("tl", 122, 280, ["Time", "limits"], { c: "", size: 24 })}`),
        lines: [
          { by: "gargi", say: "Other people's code will fail one day. Plan for it.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So give each guest a clock, and have your own answer ready.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "mrinalini", say: "The sign protects us. But I'm not taking down the lemon!", gap: 0.8, do: (s) => { s.show("l3"); s.on("lm", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("lm", "shake"); s.cam(); } },
        ] },
    ] };
})();
