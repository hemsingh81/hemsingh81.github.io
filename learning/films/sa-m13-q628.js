/* The interview film sa-m13-q628: the token machine that runs out of numbers */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", behind = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${behind}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const slip = (d, t, w = 40, h = 48, size = 20) => `<path d="M${-w / 2} ${-h / 2}H${w / 2}V${h / 2}l${-w / 8} -5l${-w / 8} 5l${-w / 8} -5l${-w / 8} 5l${-w / 8} -5l${-w / 8} 5l${-w / 8} -5l${-w / 8} 5Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(0, size / 3, t, { size, w: 800 })}`;
  // Tanay's paper token from the bank
  const held = (d, x = 424, y = 298, c = "") => d.g("tok", x, y, `${slip(d, "47")}<ellipse cx="14" cy="24" rx="13" ry="10" fill="#b67a4c"/>`, { c: "slow " + c });
  const machine = (d, id, x, y, show, s = 1, c = "", out = "") => d.g(id, x, y, `<rect x="-14" y="66" width="28" height="70" fill="#6b7280"/><rect x="-52" y="130" width="104" height="14" rx="6" fill="#4d5661"/><rect x="-80" y="-80" width="160" height="154" rx="18" fill="#c8574a"/><rect x="-80" y="-80" width="160" height="154" rx="18" fill="url(#fl-down)"/><rect x="-70" y="-62" width="140" height="46" rx="8" fill="#20303f"/>${d.text(0, -33, show, { size: 17, w: 800, fill: "#a9ecc4" })}<circle cy="14" r="17" fill="#ffd54a" stroke="#8a5a35" stroke-width="3"/><rect x="-32" y="48" width="64" height="9" rx="4" fill="#3b1f1b"/>${out}`, { s, c });
  const chair = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-20 -44H20V-6H-20Z" fill="#5f7f9e"/><path d="M-24 -6H24V8H-24Z" fill="#46627d"/><path d="M-18 8V40M18 8V40" stroke="#46586a" stroke-width="6"/></g>`;
  const door = (d) => `<rect x="262" y="34" width="116" height="300" rx="8" fill="#8a5a35"/><path d="M320 40V326" stroke="#5f3b20" stroke-width="4"/><circle cx="306" cy="200" r="6" fill="#f1cf6a"/><circle cx="334" cy="200" r="6" fill="#f1cf6a"/><rect x="274" y="80" width="92" height="38" rx="8" fill="#fffdf6"/>${d.text(320, 106, "Closed", { size: 22, w: 800, fill: "#a0392b" })}${[[286, 188], [352, 196], [306, 236], [338, 270], [290, 278]].map(([x, y], k) => `<g transform="translate(${x} ${y})"><circle r="13" fill="${k % 2 ? "#a9713f" : "#b97a4b"}"/><path d="M-17 54V30Q-17 14 0 14Q17 14 17 30V54Z" fill="${["#5a6fa8", "#c96f4a", "#3f9a68", "#d08a3e", "#7d5a94"][k]}"/></g>`).join("")}`;
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="17" fill="#35c46a" stroke="#fff" stroke-width="3"/><path d="M-8 0l6 7l11 -13" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const column = (d, id, x, label, w, fill, c = "") => d.g(id, x, 180, `<rect x="${-w / 2}" y="-70" width="${w}" height="150" rx="10" fill="${fill}"/>${d.text(0, -44, label, { size: 18, w: 800 })}`, { c });
  const dots = (x, col) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<circle cx="${x - 30 + (k % 3) * 30}" cy="${160 + Math.floor(k / 3) * 30}" r="8" fill="${col}"/>`).join("");

  window.LabFilm.films["sa-m13-q628"] = { title: "The token machine that runs out of numbers", cast: { ...T },
    scenes: [
      { name: "The machine", draw: (d) => `${d.room("#e9ece2", "#cdbfa4", { sky: "", extra: `<rect x="28" y="130" width="100" height="80" rx="6" fill="#f6d9a8" stroke="#7a4b2a" stroke-width="7"/><path d="M128 210L250 400H90L28 210Z" fill="#fff5" />` })}${[0, 1, 2, 3].map((k) => chair(46 + k * 52, 300)).join("")}<g transform="translate(580 330)">${plant.replace('translate(46 300)', "scale(1.1)")}</g>${machine(d, "m", 340, 228, "70 days left", 1.05, "", d.g("out", 0, 52, `<g transform="translate(0 16)">${slip(d, "No.", 46, 34, 16)}</g>`, { c: "slow" }))}${d.text(320, 56, "The token machine", { size: 34, w: 800, fill: "#3b2a1a" })}${d.text(320, 98, "that runs out of numbers", { size: 34, w: 800, fill: "#a04a20" })}`,
        lines: [
          { say: "In seventy days, this machine will say: sorry, no more numbers.", cap: "In 70 days, this machine will say: sorry, no more numbers.", gap: 0.8, do: (s) => { s.move("out", 0, 58); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${held(d)}${d.sign("left", 320, 84, "70 days left", { size: 26, fill: "#ffd54a" })}`),
        lines: [
          { say: "Tanay has an interview. He still holds a token from his bank.", do: (s) => { s.cam(430, 260, 1.3); } },
          { by: "madhavi", say: "A big table of game events runs out of numbers in seventy days.", cap: "A big table of game events runs out of numbers in 70 days.", do: (s) => { s.cam(260, 200, 1.08); s.show("left"); } },
          { by: "madhavi", say: "How do you change that, while the game never stops?", gap: 0.8, do: (s) => { s.cam(); s.move("tok", 0, -22, 1.15); } },
        ] },
      { name: "The game", draw: (d) => `${d.room("#ddd3df", "#b7a3b6", { sky: "#2c3566" })}<g fill="#ffd98a">${[[512, 84], [530, 96], [576, 78], [592, 100], [566, 108], [520, 108]].map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="11"/>`).join("")}</g><g transform="translate(46 326)"><path d="M0 0V-120L34 -150" stroke="#46586a" stroke-width="7" fill="none"/><path d="M18 -166L56 -146L34 -126Z" fill="#e0a93a"/><path d="M40 -140L90 0H0Z" fill="#ffe9a822"/></g>${d.who("chitralekha", 320, 262, 1.3)}${d.table()}${d.laptop("lap", 320, 332, `<path d="M-64 -24h90M-64 2h120M-64 28h70" stroke="#8fc1ff" stroke-width="8" stroke-linecap="round"/>`, { s: 0.6 })}${machine(d, "mc", 140, 224, "1,900,000,000", 0.9, "h")}${d.sign("lastn", 300, 62, "Last number: 2,147,483,647", { size: 21, fill: "#ffd54a" })}${d.g("used", 505, 210, `<rect x="-112" y="-52" width="224" height="112" rx="14" fill="#fff"/>${d.text(0, -24, "Numbers used", { size: 19, w: 800 })}<rect x="-92" y="-10" width="184" height="26" rx="8" fill="#dfe5ee"/><rect x="-92" y="-10" width="163" height="26" rx="8" fill="#e8825a"/>${d.text(0, 45, "3.5 million a day", { size: 18, w: 700 })}`, { c: "h" })}`,
        lines: [
          { say: "Chitralekha looks after a game, and everything is fast." },
          { by: "chitralekha", say: "Every event takes a number, like a token. We're at one point nine billion!", cap: "Every event takes a number, like a token. We're at 1.9 billion!", do: (s) => { s.show("mc"); s.cam(280, 210, 1.1); } },
          { by: "chitralekha", say: "And the last possible number is a little above two point one billion.", cap: "The last possible number is 2,147,483,647.", do: (s) => { s.cam(); s.show("lastn"); } },
          { say: "Every day, about three and a half million numbers go.", cap: "Every day, about 3.5 million numbers go.", gap: 0.8, do: (s) => { s.show("used"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ pl: [1, 2, "Players", "📱"], gm: [2, 2, "Game", "🎮"], ev: [3, 2, "Events table"], ch: [4, 1, "Child tables"], nm: [3, 3.5, "Number machine", "", { w: 172 }] }, ["pl>gm", "gm>ev", "ev>ch", "nm>ev"], `${d.sign("qm", 260, 70, "?", { size: 44, fill: "#ffd54a" })}`),
        lines: [
          { say: "Each event goes into one big table. The machine gives it a number.", do: (s) => { s.go("pl", "gm", { t: "event" }); s.go("gm", "ev", { t: "event", wait: 1400 }); s.go("nm", "ev", { t: "number", wait: 3000 }); s.on("ev", "hot"); } },
          { say: "Other tables write down the same number.", do: (s) => { s.off("ev", "hot"); s.go("ev", "ch", { t: "number", ms: 1600 }); s.on("ch", "hot"); } },
          { say: "The disk has room, and nothing is broken. So why not simply allow bigger numbers?", gap: 0.8, do: (s) => { s.off("ch", "hot"); s.show("qm"); s.on("ev", "hot"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${held(d)}${d.g("roll", 462, 84, `<rect x="-62" y="-46" width="124" height="82" rx="22" fill="#fff"/><path d="M-6 34l4 20l18 -20z" fill="#fff"/><path d="M-26 -26H20V22Q0 14 -26 22Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/><ellipse cx="24" cy="-6" rx="14" ry="22" fill="#e9dcc0" stroke="#8a5a35" stroke-width="3"/><circle cx="24" cy="-6" r="5" fill="#8a5a35"/>`, { c: "h" })}${d.sign("tb", 320, 72, "3 TB", { size: 34, fill: "#ffd54a" })}${d.g("two", 0, 0, `<g transform="translate(266 88) scale(.55)">${machine(d, "a1", 0, 0, "")}</g>${d.text(266, 76, "old", { size: 17, fill: "#a9ecc4" })}<g transform="translate(378 88) scale(.55)">${machine(d, "a2", 0, 0, "")}</g>${d.text(378, 76, "new", { size: 17, fill: "#a9ecc4" })}`, { c: "h" })}`, d.g("door", 0, 0, door(d), { c: "h" })),
        lines: [
          { by: "tanay", say: "One command, at night! It's like a new roll of paper.", gap: 0.8, do: (s) => { s.show("roll"); s.look("tanay", 1.15); } },
          { by: "madhavi", say: "The table has three terabytes. Who waits while every row is written again?", cap: "The table has 3 TB. Who waits while every row is written again?", gap: 0.8, do: (s) => { s.hide("roll"); s.show("tb"); s.cam(260, 200, 1.08); } },
          { by: "tanay", say: "Oh. Everybody! The whole bank stands before a closed door.", gap: 0.8, do: (s) => { s.hide("tb"); s.cam(); s.show("door"); } },
          { by: "tanay", say: "So maybe a second machine, next to the old one?", gap: 0.8, do: (s) => { s.hide("door"); s.show("two"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "70 days left, and the game never stops"),
        lines: [
          { say: "Now you. The numbers end in seventy days. What do you do?", cap: "Now you. The numbers end in 70 days. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Build a wide column beside the old one, fill it slowly, then switch" },
            { l: "B", t: "Change the type of the column with one command tonight" },
            { l: "C", t: "Let the machine continue with negative numbers" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The players play on. Only the switch needs a full lock, for seconds.",
            B: "It's short to write. But the table stays closed until all rows are written again. A is better: nobody waits that long.",
            C: { say: "That gives two billion more numbers. But the order of events breaks. Keep it for an emergency. A is the real repair.", cap: "That gives 2.1 billion more numbers. But the order of events breaks. Keep it for an emergency. A is the real repair." } } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e9ece2", "#cdbfa4", { sky: "" })}<rect x="28" y="120" width="96" height="190" rx="6" fill="#8a5a35"/><rect x="38" y="165" width="76" height="34" rx="6" fill="#fffdf6"/>${d.text(76, 188, "Closed", { size: 19, w: 800, fill: "#a0392b" })}${d.text(385, 140, "Events table", { size: 26, w: 800 })}<path d="M160 290H610V306H160Z" fill="#8a5a35"/>${d.g("narrow", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${170 + k * 54}" y="220" width="38" height="70" rx="4" fill="#d9c7a3" stroke="#8a5a35" stroke-width="3"/>`).join(""))}${[0, 1, 2, 3, 4].map((k) => d.g("w" + k, 212 + k * 88, 255, `<rect x="-40" y="-35" width="80" height="70" rx="5" fill="#b9dba8" stroke="#2f7d57" stroke-width="3"/>`, { c: "h" })).join("")}${d.g("big", 340, 188, slip(d, "number", 72, 46, 17), { c: "slow" })}${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -70, "Don't rebuild the old shelf", { size: 30, w: 800, fill: "#fff" })}${d.text(0, -30, "while people use it.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 36, "Build the new one beside it.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "The boxes for the number are too narrow. Wider boxes mean: write every row again.", gap: 0.4, do: (s) => { s.hide("narrow"); s.show("w0", "w1", "w2", "w3", "w4"); s.move("big", -40, 67); } },
          { say: "Don't rebuild the old shelf while people use it. Build the new one beside it.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ pl: [1, 1, "Players", "📱"], gm: [2, 1, "Game", "🎮"], nm: [2, 4, "Number machine", "", { w: 172 }], ch: [4, 4, "Child tables"] }, ["pl>gm"], `${d.text(430, 90, "Events table", { size: 20, w: 800, fill: "#fff" })}${column(d, "old", 350, "Old column", 130, "#e9d6b4")}${dots(350, "#c8574a")}${column(d, "wide", 510, "Wide column", 150, "#cfe9d3", "h")}${d.g("moved", 0, 0, dots(510, "#2f7d57"), { c: "h" })}${d.who("chitralekha", 74, 290, 0.95)}${tick(d, "t1", 320, 40)}${tick(d, "t2", 320, 306)}${tick(d, "t3", 616, 306)}${d.g("cmp", 0, 0, `<rect x="30" y="100" width="580" height="200" rx="16" fill="#152a40"/>${d.text(60, 144, "In place: closed for 3 TB", { size: 20, a: "start", fill: "#ffc4b8", w: 800 })}<rect x="60" y="160" width="520" height="30" rx="9" fill="#ff8f8f"/>${d.text(60, 238, "Side by side: seconds", { size: 20, a: "start", fill: "#a9ecc4", w: 800 })}<rect x="60" y="254" width="14" height="30" rx="5" fill="#7df0a8"/>`, { c: "h" })}${d.sign("price", 320, 272, "The price: weeks of work", { size: 24, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "First, the programs learn to read big numbers. Then we add the wide column.", do: (s) => { s.show("t1", "wide"); } },
          { by: "chitralekha", say: "New rows fill both. Old rows follow in small groups, with pauses.", do: (s) => { s.send([[350, 190], [510, 190]], { t: "rows", ms: 1500 }); s.send([[350, 220], [510, 220]], { t: "rows", ms: 1500, wait: 2400 }); s.show("moved"); } },
          { by: "chitralekha", say: "The number machine and the child tables need the big type too!", gap: 0.8, do: (s) => { s.show("t2", "t3"); s.on("nm", "hot"); s.on("ch", "hot"); } },
          { say: "Then comes the switch.", do: (s) => { s.off("nm", "hot"); s.off("ch", "hot"); s.hide("chitralekha"); s.show("cmp"); } },
          { say: "The price: weeks of work, and extra work for each new row.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("chitralekha", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", ["A bigger type can rewrite", "the whole table."], "Build beside, fill slowly, switch.", "Check the machine and the child tables", `<g transform="translate(58 66) scale(.42)">${machine(d, "b1", 0, 0, "")}</g><g transform="translate(146 66) scale(.42)">${machine(d, "b2", 0, 0, "")}</g>${d.who("tanay", 100, 264, 1.05)}${d.table(318)}${held(d, 100, 330)}`)}${d.g("last", 408, 200, `<g>${slip(d, "2,147,483,647", 300, 170, 36)}</g>${d.text(0, -46, "Your number", { size: 20, w: 700, fill: "#8a6a3a" })}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A bigger type can mean that the whole table is written again.", do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So build it beside the old one, fill it slowly, and switch in seconds.", do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And don't forget the machine and the child tables. What's your token, Tanay?", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "It's the very last number. Please don't close!", gap: 0.8, do: (s) => { s.hide("l1", "l2", "l3"); s.show("last"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => { s.hide("last"); s.show("l1", "l2", "l3"); } },
        ] },
    ] };
})();
