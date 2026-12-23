/* One interview question as a film: two aunts, one wedding, the same dish (two teams built the same payment service) */
(() => {
  const T = window.LabFilm.people({
    nitin: ["m65", "Sandeep, leader of the commerce team", { style: "side", hair: "#c4c2bf", cloth: "#8a2f45", skin: "#b97a4b" }],
    mohit: ["m58", "Amit, leader of the other team", { style: "short", hair: "#231d1b", beard: "#231d1b", glasses: true, cloth: "#c99a2e", skin: "#c08a5a" }] });
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const iv = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const BLUE = "#3f6fb0", ORANGE = "#e07b2a";
  // The two aunts are only in the picture: the same every time, one blue sari, one orange sari
  const aunt = (d, id, x, y, s, col, c = "") => d.g(id, x, y, d.person(id + "-p", 0, 0, { style: "knot", hair: col === BLUE ? "#4a4441" : "#2a2422", cloth: col, shawl: col === BLUE ? "#8fb7e8" : "#ffc072", bindi: true, skin: col === BLUE ? "#b57748" : "#c58a5a" }), { s, c });
  // A big pot; the lid is its own part, so it can go up. food: what is inside
  const pot = (d, id, x, y, s = 1, food = "#f2c230", c = "") => d.g(id, x, y, `<ellipse cy="46" rx="62" ry="10" fill="#0002"/><path d="M-56 -8Q-64 46 0 46Q64 46 56 -8Z" fill="#8a96a3"/><ellipse cy="-8" rx="56" ry="13" fill="#aab4bf"/><ellipse cy="-8" rx="47" ry="9" fill="${food}"/><path d="M-60 4h-10M60 4h10" stroke="#5c6774" stroke-width="7" stroke-linecap="round"/>${d.g(id + "-lid", 0, 0, `<path d="M-54 -10Q0 -42 54 -10Z" fill="#c6ced6" stroke="#8a96a3" stroke-width="3"/><circle cy="-30" r="8" fill="#5c6774"/>`, { c: "slow" })}`, { s, c });
  const sweets = (x, y) => [[-24, 0], [0, -4], [24, 0], [-12, -12], [12, -12]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="11" fill="#d9577a" stroke="#fff" stroke-width="2"/>`).join("");
  const tent = () => `<rect width="640" height="400" fill="#f4dcc0"/><path d="M0 0H640V64Q600 100 560 64Q520 100 480 64Q440 100 400 64Q360 100 320 64Q280 100 240 64Q200 100 160 64Q120 100 80 64Q40 100 0 64Z" fill="#b0506a"/>${[70, 190, 450, 570].map((x) => `<path d="M${x} 74v34" stroke="#7a4b2a" stroke-width="3"/><circle cx="${x}" cy="122" r="16" fill="#ffd98a" class="fl-lamp"/>`).join("")}${Array.from({ length: 15 }, (_, k) => `<circle cx="${20 + k * 43}" cy="${k % 2 ? 76 : 86}" r="7" fill="${k % 2 ? "#f2a13a" : "#f2c230"}"/>`).join("")}`;
  const spoon = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M0 20V96" stroke="#8a96a3" stroke-width="13" stroke-linecap="round"/><ellipse cy="-16" rx="36" ry="46" fill="#aab4bf" stroke="#6d7885" stroke-width="4"/><ellipse cx="-8" cy="-26" rx="12" ry="18" fill="#fff6"/>`, { s, c });
  const house = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-56 -26L0 -64L56 -26Z" fill="#b0663f"/><rect x="-48" y="-28" width="96" height="62" fill="#fff6e4" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 10, "Payments", { size: 16, w: 800 })}`, { c });
  const small = (d, id, x, y, cloth, c = "") => d.g(id, x, y, d.person(id + "-p", 0, 0, { style: "short", hair: "#2a211d", cloth, s: 0.45 }) + `<path d="M22 6L38 -30" stroke="${cloth}" stroke-width="9" stroke-linecap="round"/><circle cx="38" cy="-32" r="7" fill="#b97a4b"/>`, { c });
  const clockless = (d, id, x, y, t, c = "h") => d.sign(id, x, y, t, { size: 21, c });
  const svc = (h = {}) => ({ callers: [1, 1, "Callers", "👥", h], door: [2, 1, "One door", "🚪", h], a: [3, 1, "Service A", "", h], book: [4, 1, "One book", "", { drum: true, ...h }], b: [3, 3, "Service B"] });
  const rules = (d) => d.g("rules", 92, 268, `<rect x="-64" y="-84" width="128" height="168" rx="6" fill="#fff" stroke="#0002"/><rect x="-64" y="-84" width="128" height="30" rx="6" fill="#3b6ea5"/>${d.text(0, -62, "The rules", { size: 17, w: 800, fill: "#fff" })}${[0, 1, 2, 3, 4].map((k) => `<path d="M-50 ${-34 + k * 24}h58" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`).join("")}${d.g("weights", 0, 0, [3, 2, 3, 1, 2].map((n, k) => Array.from({ length: n }, (_, j) => `<circle cx="${22 + j * 13}" cy="${-34 + k * 24}" r="5" fill="#e8a33d"/>`).join("")).join(""), { c: "h" })}`, { c: "h" });

  window.LabFilm.films["ea-interview-tier3-q43"] = { title: "Two aunts, one wedding, the same dish", cast: { ...T },
    scenes: [
      { name: "The wedding", draw: (d) => `${tent()}${aunt(d, "blue", 150, 262, 1.15, BLUE)}${aunt(d, "orange", 490, 262, 1.15, ORANGE)}${d.table()}
          ${pot(d, "p1", 150, 320, 1.1)}${pot(d, "p2", 490, 320, 1.1)}
          ${d.g("head", 0, 0, `<rect x="50" y="8" width="540" height="108" rx="18" fill="#2a2350e6"/>${d.title("Two aunts, one wedding,", "the same dish", 52)}`)}`,
        lines: [
          { say: "Two aunts cooked for one wedding. Both are very proud. Now they lift the lids.", gap: 0.8, do: (s) => { s.move("p1-lid", -20, -40); s.move("p2-lid", 20, -40); s.on("blue", "hop"); } },
        ] },
      { name: "The question", draw: (d) => iv(d, `${spoon(d, "spoon", 556, 278, 0.9, "slow")}${d.sign("two", 320, 84, "Payments, two times", { size: 23 })}`),
        lines: [
          { by: "madhavi", say: "Two teams have built the same payment service. Both are in use. What do you do?", gap: 0.8, do: (s) => { s.look("madhavi", 1.2); s.show("two"); } },
          { by: "tanay", say: "At our weddings, you eat both. And you say nothing.", gap: 0.8, do: (s) => { s.hide("two"); s.look("tanay", 1.3); s.move("spoon", -86, -82, 1.3); } },
        ] },
      { name: "Two proud leaders", draw: (d) => `${d.room("#e9e4da", "#c2b6a2", { sky: "", extra: `<rect x="250" y="60" width="140" height="190" rx="4" fill="#b98a5c"/><circle cx="372" cy="158" r="6" fill="#f1cf6a"/>` })}
          ${d.who("nitin", 140, 232, 1.15)}${d.who("mohit", 500, 232, 1.15)}
          <g transform="translate(320 318)"><ellipse rx="80" ry="15" fill="#8a5a35"/><path d="M0 8V62" stroke="#7a4b2a" stroke-width="14"/><path d="M-14 -24h20l-3 20h-14zM22 -20h18l-3 18h-12z" fill="#fff"/></g>
          ${house(d, "h1", 140, 330, "slow")}${house(d, "h2", 500, 330)}
          ${d.g("cust", 0, 0, `<rect x="404" y="20" width="220" height="92" rx="16" fill="#fffdf6"/>` + small(d, "c1", 444, 80, "#4f7a55") + small(d, "c2", 510, 80, "#8a5a94") + small(d, "c3", 576, 80, "#3b6ea5"), { c: "h" })}`,
        lines: [
          { say: "Sandeep's team built one. Amit's team built the other.", gap: 0.4, do: (s) => { s.on("nitin", "hop"); s.on("mohit", "hop"); } },
          { by: "nitin", say: "Ours is better. If you choose his, I'll talk to the CEO.", gap: 0.8, do: (s) => { s.off("nitin", "hop"); s.off("mohit", "hop"); s.move("h1", 0, -40); s.on("nitin", "hop"); } },
          { by: "mohit", say: "Our customers pay with ours every day. Shall I send them home?", gap: 0.8, do: (s) => { s.move("h1", 0, 0); s.off("nitin", "hop"); s.show("cust"); s.on("cust", "hop"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ shoppers: [1, 1, "Shoppers", "🛍️", { c: "h" }], a: [2.5, 1, "Service A", "", { c: "h" }], booka: [4, 1, "Book A", "", { drum: true, c: "h" }], merchants: [1, 3, "Merchants", "🏪", { c: "h" }], b: [2.5, 3, "Service B", "", { c: "h" }], bookb: [4, 3, "Book B", "", { drum: true, c: "h" }] }, ["shoppers>a", "a>booka", "merchants>b", "b>bookb"], `
          ${d.g("wall", 320, 158, `<rect x="-300" y="-16" width="600" height="32" rx="4" fill="#b0663f"/>${Array.from({ length: 14 }, (_, k) => `<path d="M${-280 + k * 43} -16v16M${-258 + k * 43} 0v16" stroke="#f4dcc0" stroke-width="2"/>`).join("")}<path d="M-300 0H300" stroke="#f4dcc0" stroke-width="2"/>`, { c: "h" })}
          ${d.g("q", 320, 176, `<circle cy="-18" r="34" fill="#fffdf6"/>${d.text(0, -3, "?", { size: 46, w: 800, fill: "#5a3d8c" })}`, { c: "h" })}`),
        lines: [
          { say: "Two services do the same work. Each one has its own customers, and its own books.", gap: 0.4, do: (s) => { s.show("shoppers", "a", "booka", "merchants", "b", "bookb"); s.send([[92, 70], [320, 70], [548, 70]], { t: "pay", wait: 500 }); s.send([[92, 246], [320, 246], [548, 246]], { t: "pay", wait: 1700 }); } },
          { say: "Both teams did what somebody asked them to do. So how could this happen?", gap: 0.8, do: (s) => { s.show("wall", "q"); } },
        ] },
      { name: "The first idea", draw: (d) => iv(d, `${pot(d, "pa", 420, 318, 0.55)}${pot(d, "pb", 534, 318, 0.55)}${spoon(d, "point", 372, 290, 0.6)}${d.g("laid", 228, 356, `<g transform="rotate(90) scale(.6)">${spoon(d, "laidx", 0, -20)}</g>`, { c: "h" })}
          ${d.g("guest", 0, 0, `<rect x="250" y="6" width="150" height="140" rx="16" fill="#fffdf6"/>${aunt(d, "sad", 325, 80, 0.62, ORANGE)}${pot(d, "closed", 325, 122, 0.5)}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd take the one that's built better, and tell them in a big meeting.", gap: 0.4, do: (s) => { s.look("tanay", 1.3); s.on("point", "shake"); } },
          { by: "madhavi", say: "Better for whom? And how does the other aunt feel, before all the guests?", gap: 0.8, do: (s) => { s.off("point", "shake"); s.cam(300, 180, 1.1); s.show("guest"); } },
          { by: "tanay", say: "Oh dear. I'd go to each aunt alone first.", gap: 0.8, do: (s) => { s.hide("guest"); s.look("tanay", 1.3); s.hide("point"); s.show("laid"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "Monday, 10:00. Both leaders are waiting"),
        lines: [
          { say: "Now you. How do you begin?", gap: 0.2, ask: [
            { l: "A", t: "Compare both services now, and let the better one win" },
            { l: "B", t: "Talk to each leader alone, and agree on the rules first" },
            { l: "C", t: "Ask both teams to defend their work in one big meeting" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then everybody finds rules that help his own service. B is better: agree the rules before you compare.",
            B: "Good choice! Nobody knows the winner yet. So both can say yes to fair rules.",
            C: "Then it's about pride, and people take sides. B is better: talk to each one alone, and agree the rules." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f1e2c8"/><path d="M0 300H640V400H0Z" fill="#b98a5c"/>
          ${aunt(d, "blue", 110, 240, 1.05, BLUE)}${aunt(d, "orange", 530, 240, 1.05, ORANGE)}
          ${[110, 530].map((x) => `<rect x="${x - 90}" y="300" width="180" height="90" rx="8" fill="#8a96a3"/><circle cx="${x - 40}" cy="350" r="10" fill="#333"/><circle cx="${x + 40}" cy="350" r="10" fill="#333"/>`).join("")}
          ${pot(d, "p1", 110, 272, 0.75)}${pot(d, "p2", 530, 272, 0.75)}
          <rect x="296" y="120" width="48" height="280" fill="#d9b48f"/>
          ${d.g("list", 320, 150, `<rect x="-106" y="-74" width="212" height="148" rx="8" fill="#fff" stroke="#8a5a35" stroke-width="5"/>${d.text(0, -44, "Who cooks what?", { size: 20, w: 800 })}<path d="M-80 -18H80M-80 10H80M-80 38H80" stroke="#c9d4dd" stroke-width="3"/>`)}
          ${d.g("steam", 0, 0, [182, 458].map((x) => `<path d="M${x - 16} 262q-12 -18 0 -32t0 -30M${x + 16} 262q-12 -18 0 -32t0 -30" stroke="#b9a58a" stroke-width="5" fill="none" stroke-linecap="round"/>`).join(""), { c: "h" })}
          ${d.sign("same", 320, 270, "Same dish", { fill: "#fff1cf", size: 26 })}
          ${d.rule("The teams didn't fail.", "The list was missing.")}`,
        lines: [
          { say: "Look at the kitchen. There's a wall, and an empty list.", gap: 0.4, do: (s) => { s.cam(320, 190, 1.2); s.on("blue", "hop"); s.on("orange", "hop"); } },
          { say: "Nobody could see that two people were cooking the same dish.", gap: 0.4, do: (s) => { s.off("blue", "hop"); s.off("orange", "hop"); s.cam(); s.move("p1-lid", -16, -30); s.move("p2-lid", 16, -30); s.show("steam", "same"); } },
          { say: "The teams didn't fail. The list was missing.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(svc(), ["callers>door", "door>a", "a>book", "door>b"], `
          ${rules(d)}
          ${d.g("cal", 224, 268, `<rect x="-50" y="-46" width="100" height="92" rx="8" fill="#fff"/><rect x="-50" y="-46" width="100" height="22" rx="8" fill="#c0392b"/>${Array.from({ length: 12 }, (_, k) => `<rect x="${-40 + (k % 4) * 22}" y="${-14 + Math.floor(k / 4) * 18}" width="14" height="11" rx="2" fill="${k === 6 ? "#e8a33d" : "#dfe6ee"}"/>`).join("")}<circle cx="11" cy="9" r="13" fill="none" stroke="#c0392b" stroke-width="3"/>`, { c: "h" })}
          ${d.g("groups", 0, 0, [0, 1, 2].map((k) => d.g("g" + k, 366 + k * 30, 298, `<circle cy="-10" r="9" fill="#b97a4b"/><path d="M-13 18Q-13 0 0 0Q13 0 13 18Z" fill="${["#4f7a55", "#8a5a94", "#e8a33d"][k]}"/>`, { c: "slow" })).join(""), { c: "h" })}
          ${d.g("pale", 396, 246, `<rect x="-64" y="-28" width="128" height="55" rx="12" fill="#1d3550c4"/>`, { c: "h" })}
          ${d.then("Before: 2", "In the end: 1", 142)}
          ${d.sign("price", 180, 366, "The price: letting go", { fill: "#fff1cf", size: 20 })}
          ${d.who("mohit", 552, 318, 0.9)}${d.g("lead", 0, 0, d.who("nitin", 388, 354, 0.8), { c: "h" })}${house(d, "model", 552, 366)}
          ${d.g("hand", 0, 0, `<path d="M420 366Q455 386 488 362" stroke="#8a2f45" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="492" cy="359" r="11" fill="#b97a4b"/>`, { c: "h" })}
          ${d.sign("fraud", 190, 366, "New: fraud protection", { fill: "#d7f2dc", size: 20 })}`),
        lines: [
          { say: "Five rules, with points for each. The technology chief decides, on a fixed day.", gap: 0.4, do: (s) => { s.show("rules", "weights", "cal"); } },
          { say: "Then there's one door for all. Customers move from B to A, group by group.", gap: 0.4, do: (s) => { s.show("groups"); s.send([[92, 70], [244, 70]], { t: "pay", wait: 300 }); [0, 1, 2].forEach((k) => s.move("g" + k, 14, -186)); s.show("pale"); } },
          { say: "Before, there were two services. In the end, there's one.", cap: "Before: 2 services. In the end: 1.", gap: 0.8, do: (s) => { s.hide("groups"); s.show("before", "after"); } },
          { say: "The price: the move takes time, and Amit's team gives up its own work.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); s.on("mohit", "hop"); } },
          { by: "mohit", say: "But we lead the move. And then we build the protection against fraud.", gap: 0.8, do: (s) => { s.hide("price", "model"); s.off("mohit", "hop"); s.show("lead", "hand", "fraud"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Rules first, then compare", "A new job that matters", "Who builds what?", `
          ${d.g("pots", 0, 0, `${pot(d, "l1p", 62, 300, 0.7)}${pot(d, "l2p", 152, 300, 0.7)}`)}
          ${d.g("next", 0, 0, `${aunt(d, "la", 62, 220, 0.62, BLUE)}${aunt(d, "lo", 152, 220, 0.62, ORANGE)}${pot(d, "n1", 62, 300, 0.7)}${d.g("sw", 152, 300, `<ellipse cy="24" rx="44" ry="10" fill="#aab4bf"/>${sweets(0, 20)}`)}${d.g("clap", 62, 252, `<circle cx="-7" r="8" fill="#b57748"/><circle cx="7" r="8" fill="#b57748"/><path d="M-20 -16l-8 -8M20 -16l8 -8M0 -20v-10" stroke="#e8a33d" stroke-width="4" stroke-linecap="round"/>`)}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Agree the rules first, and compare later.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Give the other team a new job that matters.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And keep a list of who builds what.", gap: 0.8, do: (s) => { s.show("l3"); } },
          { say: "At the next wedding, one aunt makes the dessert. And everybody's glad.", gap: 0.8, do: (s) => { s.hide("pots"); s.show("next"); s.on("clap", "hop"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.off("clap", "hop"); } },
        ] },
    ] };
})();
