/* Interview film: lights on, nobody home (Azure solutions, question 45) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  const paperFan = `<path d="M0 0L-46 -40Q0 -76 46 -40Z" fill="#f2c46a" stroke="#a8481f" stroke-width="3"/><path d="M0 0L-28 -55M0 0V-58M0 0L28 -55" stroke="#a8481f" stroke-width="2"/><path d="M0 0v20" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/>`;
  const folded = `<path d="M-6 -52L6 -52L2 4H-2Z" fill="#f2c46a" stroke="#a8481f" stroke-width="3"/><path d="M0 4v18" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/>`;
  // ceiling fan, centre 0,0; spin is the speed in seconds for one turn, 0 = still
  const fan = (s = 1, spin = 7) => `<g transform="scale(${s})"><path d="M0 -22V0" stroke="#5b6470" stroke-width="4"/><g transform="scale(1 .45)"><g ${spin ? `class="hands" style="animation-duration:${spin}s"` : ""}>${[0, 120, 240].map((a) => `<rect x="6" y="-7" width="36" height="14" rx="7" fill="#8a6a4a" transform="rotate(${a + 15})"/>`).join("")}</g></g><circle r="7" fill="#5b6470"/></g>`;
  const lampOn = (x, y) => `<g transform="translate(${x} ${y})"><circle cy="-6" r="24" fill="#fff3b0" opacity=".55"/><path d="M-12 -14H12L18 4H-18Z" fill="#e2703a"/><path d="M0 4V24M-10 24H10" stroke="#5b4a3a" stroke-width="4"/></g>`;
  // the big house with six windows; lit: which windows have light
  const house = (lit = [0, 1, 2, 3, 4, 5], spin = 7) => `<path d="M80 120L320 30L560 120Z" fill="#7a4a58"/><rect x="100" y="116" width="440" height="230" fill="#d9bfa0"/>${[0, 1, 2, 3, 4, 5].map((k) => { const x = 130 + (k % 3) * 140, y = 136 + Math.floor(k / 3) * 104, on = lit.includes(k); return `<g transform="translate(${x} ${y})"><rect width="100" height="84" rx="4" fill="${on ? "#ffe79a" : "#4a4a62"}" stroke="#7a4b2a" stroke-width="6"/>${on ? `<g transform="translate(58 24)">${fan(0.8, spin)}</g>${lampOn(20, 56)}` : `<g transform="translate(58 24)" opacity=".5">${fan(0.8, 0)}</g>`}</g>`; }).join("")}`;
  const sky = `<rect width="640" height="400" fill="#3a4170"/><path d="M0 346H640V400H0Z" fill="#35503f"/>`;
  const tag = (d, id, x, y) => d.g(id, x, y, `<rect x="-34" y="-13" width="68" height="26" rx="6" fill="#ffd54a" stroke="#8a6a1a" stroke-width="2"/><circle cx="-22" r="6" fill="#8a5a35"/><path d="M-10 -3h34M-10 5h24" stroke="#7a5a10" stroke-width="3"/>`, { c: "h" });
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 5l9 -10" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" });
  const coin = `<circle r="11" fill="#ffd54a" stroke="#a87a1a" stroke-width="3"/>`;

  window.LabFilm.films["azs-interview-tier3-q45"] = { title: "The lights are on and nobody's home", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The empty rooms", draw: (d) => `${sky}<g transform="translate(0 40)">${house()}</g>${d.title("The lights are on", "and nobody's home", 42)}`,
        lines: [ { say: "Six rooms. Six fans. Six lamps. And nobody's home.", gap: 0.8, do: (s) => { s.cam(260, 240, 1.001); s.cam(); } } ] },
      { name: "The question", draw: (d) => `${room(d)}${d.g("pfan", 410, 318, paperFan)}${d.sign("bill", 320, 52, "Bill: +70%", { size: 28 })}${d.sign("goal", 320, 102, "Goal: -40%", { size: 22, fill: "#cdeed8" })}`,
        lines: [
          { by: "madhavi", say: "The cloud bill grew by seventy percent in a year. Cut it by forty, and break no promise to customers.", cap: "The cloud bill grew by 70% in a year. Cut it by 40%, and break no promise to customers.", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("bill", "goal"); } },
          { by: "tanay", say: "My father can do that. He walks behind us and switches off lights.", gap: 0.8, do: (s) => { s.hide("bill", "goal"); s.cam(420, 240, 1.35); s.on("pfan", "shake"); } },
        ] },
      { name: "The bill", draw: (d) => `${d.room("#efe6d8", "#c8b49a", { sky: null, extra: `<rect x="40" y="36" width="112" height="100" rx="6" fill="#e8a37a" stroke="#7a4b2a" stroke-width="7"/><path d="M96 36v100M40 86h112" stroke="#7a4b2a" stroke-width="4"/>` })}
          ${d.who("chitralekha", 260, 262, 1.25)}${d.table()}${d.cups(130)}
          ${d.g("roll", 372, 252, `<rect x="-36" y="-12" width="72" height="24" rx="12" fill="#fffdf6" stroke="#b9a88a" stroke-width="3"/>`)}
          ${d.g("paper", 372, 262, `<path d="M-32 0H32V128H-32Z" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/>${Array.from({ length: 9 }, (_, k) => `<path d="M-22 ${14 + k * 13}h${28 + (k % 3) * 8}" stroke="#9fb3c4" stroke-width="4"/>`).join("")}`, { c: "h" })}
          ${d.g("item", 500, 232, `<rect x="-100" y="-44" width="200" height="88" rx="8" fill="#fffdf6" stroke="#a8481f" stroke-width="3"/>${d.text(0, -8, "Machine 7", { size: 26, w: 800 })}${d.text(0, 28, "owner: ?", { size: 26, w: 800, fill: "#a8481f" })}`, { c: "h" })}`,
        lines: [
          { say: "Chitralekha looks after the systems. Today she reads the bill. It's a long one.", gap: 0.5, do: (s) => { s.cam(300, 250, 1.2); s.show("paper"); } },
          { by: "chitralekha", say: "Everything runs well. The customers are happy. But what do we pay for here?", gap: 0.8, do: (s) => { s.cam(360, 220, 1.12); s.show("item"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.grid()}
          ${d.wire("w1", 190, 110, 250, 110, "h")}${d.wire("w2", 390, 110, 450, 110, "h")}${d.wire("w3", 320, 137, 320, 203, "h")}
          ${d.node("cus", 120, 110, "Customers", { w: 140 })}${d.node("shop", 320, 110, "Shop", { w: 140, c: "h" })}${d.node("db", 520, 110, "Database", { w: 140, c: "h", drum: true })}${d.node("logs", 320, 230, "Logs", { w: 140, c: "h" })}${d.node("test", 120, 260, "Test machines", { w: 160, c: "h" })}
          ${d.g("folk", 120, 344, d.person("f1", -34, 0, { s: 0.45, cloth: "#c8912f" }) + d.person("f2", 34, 0, { s: 0.45, cloth: "#4f7a55", style: "bob" }), { c: "h" })}
          ${d.g("jar", 540, 310, `<path d="M-44 -50H44V36Q44 50 30 50H-30Q-44 50 -44 36Z" fill="#cfe8ef55" stroke="#e8eef7" stroke-width="4"/><rect x="-36" y="-62" width="72" height="14" rx="5" fill="#8a5f35"/>${d.text(0, -10, "The bill", { size: 20, fill: "#fff" })}${[[-22, 34], [2, 36], [24, 32], [-10, 16], [14, 14]].map(([x, y]) => `<g transform="translate(${x} ${y})">${coin}</g>`).join("")}`, { c: "h" })}
          ${d.g("q", 540, 212, d.text(0, 12, "?", { size: 50, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Customers use the shop. The shop uses a database, and writes a diary, the logs.", do: (s) => { s.show("shop", "w1", "db", "w2", "logs", "w3"); s.send([[120, 110], [320, 110], [520, 110]], { t: "order", wait: 300, ms: 1100 }); s.send([[320, 110], [320, 230]], { t: "note", fill: "#c9f2d6", wait: 2800, ms: 1100 }); } },
          { say: "And the teams have their own machines, to try new things.", gap: 0.5, do: (s) => s.show("test", "folk") },
          { say: "Every box has a good reason. So where does all the money go?", gap: 0.8, do: (s) => { s.show("jar", "q"); [[120, 110], [320, 110], [520, 110], [320, 230], [120, 260]].forEach((p, k) => s.send([p, [540, 300]], { t: "₹", wait: k * 250, ms: 1400 })); } },
        ] },
      { name: "The first idea", draw: (d) => `${room(d)}${d.g("pfan", 322, 356, `<g transform="rotate(76)">${paperFan}</g>`)}
          ${d.sign("three", 320, 64, "3 years, lower price", { size: 24 })}
          ${d.g("empty", 320, 112, `<rect x="-62" y="-50" width="124" height="96" rx="6" fill="#ffe79a" stroke="#7a4b2a" stroke-width="7"/><g transform="translate(0 -14)">${fan(1.1, 6)}</g>${lampOn(-36, 18)}`, { c: "h" })}
          ${d.g("fold", 404, 310, folded, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "We promise to stay for three years, and get a lower price!", do: (s) => { s.cam(390, 200, 1.12); s.show("three"); } },
          { by: "madhavi", say: "For which rooms? Also for the empty ones?", gap: 0.8, do: (s) => { s.hide("three"); s.cam(260, 190, 1.12); s.show("empty"); } },
          { by: "tanay", say: "Hm. Then I'd pay three years for a fan that nobody needs.", gap: 0.8, do: (s) => { s.cam(390, 220, 1.12); s.hide("pfan"); s.show("fold"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "Monday, 09:00. The bill must go down"),
        lines: [
          { say: "Now you. Where do you start?", gap: 0.2, ask: [
            { l: "A", t: "Show each cost and its owner, then stop the waste first" },
            { l: "B", t: "Switch off the second site, because it's big" },
            { l: "C", t: "Sign for three years in the first week" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! It's safe, and nobody misses an empty room. The long promises come later, for the right sizes.",
            B: "That's quick money. But if the first site stops, the customers wait. A is better: stop the waste first.",
            C: "You'd get a good price for the wrong sizes. A is better: look first, and sign later." } },
        ] },
      { name: "The cause", draw: (d) => `${sky}<rect x="0" y="0" width="640" height="400" fill="#10142c" opacity=".45"/>${house()}
          <g transform="translate(596 250)"><rect x="-34" y="-62" width="68" height="124" rx="8" fill="#c9ced8"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${k % 2 ? 6 : -24}" y="${-50 + Math.floor(k / 2) * 36}" width="18" height="26" rx="4" fill="#5b6470"/>`).join("")}</g>
          ${d.g("owner", 180, 232, `<rect x="-50" y="-18" width="100" height="32" rx="4" fill="#fffdf6" stroke="#a8481f" stroke-width="2"/>${d.text(0, 5, "Owner: ?", { size: 18, w: 800, fill: "#a8481f" })}`, { c: "h" })}
          ${d.g("huge", 320, 200, `<rect x="-130" y="-124" width="260" height="248" rx="14" fill="#ffe79a" stroke="#7a4b2a" stroke-width="8"/><g transform="translate(0 -52)">${fan(2.6, 6)}</g><path d="M-18 80H18L12 112H-12Z" fill="#b5704a"/><path d="M0 80V62" stroke="#4f7a55" stroke-width="4"/><circle cy="56" r="9" fill="#e5708a"/>`, { c: "h" })}
          ${d.rule("First make the cost visible.", "Then switch off the empty rooms.")}`,
        lines: [
          { say: "At night, the test machines run for nobody. Some machines have no owner any more.", gap: 0.6, do: (s) => { s.cam(200, 190, 1.7); s.show("owner"); } },
          { say: "Other machines are far too big. Nobody did anything wrong. Nobody saw the bill!", gap: 0.8, do: (s) => { s.hide("owner"); s.cam(); s.show("huge"); } },
          { say: "First make the cost visible. Then switch off the empty rooms.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.g("sys", 0, 0, `${d.wire("w1", 190, 100, 250, 100)}${d.wire("w2", 390, 100, 450, 100)}${d.wire("w3", 320, 127, 320, 213)}`)}
          ${d.node("cus", 120, 100, "Customers", { w: 140 })}${d.node("shop", 320, 100, "Shop", { w: 140 })}${d.node("db", 520, 100, "Database", { w: 140 })}${d.node("logs", 320, 240, "Logs", { w: 140 })}
          ${d.g("testbox", 520, 240, `<rect x="-80" y="-27" width="160" height="54" rx="12" fill="#f4f7fb"/>${d.text(0, 7, "Test machines", { size: 18.5, w: 700 })}`)}
          ${d.g("dark", 520, 240, `<rect x="-80" y="-27" width="160" height="54" rx="12" fill="#4a5268"/>${d.text(0, 7, "Test machines", { size: 18.5, w: 700, fill: "#dfe5f0" })}<circle cx="98" cy="-20" r="20" fill="#ffe9b0"/><circle cx="90" cy="-26" r="17" fill="#22364f"/>`, { c: "h" })}
          ${tag(d, "g0", 120, 146)}${tag(d, "g1", 320, 146)}${tag(d, "g2", 520, 146)}${tag(d, "g3", 320, 286)}${tag(d, "g4", 520, 286)}
          ${d.g("paper", 470, 190, `<rect x="-44" y="-20" width="88" height="40" rx="4" fill="#fffdf6"/>${d.text(0, 7, "Signed", { size: 19, w: 800, fill: "#2f7d57" })}`, { c: "h slow" })}
          ${tick(d, "k1", 196, 72)}${tick(d, "k2", 396, 72)}
          ${d.sign("quick", 320, 350, "Still quick? Next step.", { size: 22 })}
          ${d.who("chitralekha", 60, 290, 0.8)}
          ${d.bars("bars", 140, 130, 340, [["This quarter", 25, "25%", "#ffd166"], ["Next quarter", 40, "40%", "#a9ecc4"]])}
          ${d.g("cal", 320, 180, `<rect x="-120" y="-100" width="240" height="200" rx="14" fill="#fffdf6"/><rect x="-120" y="-100" width="240" height="46" rx="14" fill="#c96f4a"/>${d.text(0, -69, "Numbers", { size: 24, fill: "#fff" })}${Array.from({ length: 28 }, (_, k) => `<rect x="${-105 + (k % 7) * 31}" y="${-40 + Math.floor(k / 7) * 32}" width="24" height="24" rx="4" fill="${k < 19 ? "#8fc1ff" : "#e8eef2"}"/>`).join("")}`, { c: "h" })}
          ${d.sign("weeks", 320, 340, "The price: some weeks", { size: 22 })}`,
        lines: [
          { by: "chitralekha", say: "Now every box has a name on it. And at night, the test machines sleep.", gap: 0.6, do: (s) => { s.show("g0", "g1", "g2", "g3", "g4"); s.hide("testbox"); s.show("dark"); } },
          { say: "Then smaller machines, and at last the long promises, for what's really used.", gap: 0.6, do: (s) => { s.move("shop", 0, 0, 0.8); s.show("paper"); s.move("paper", -50, -30); } },
          { by: "chitralekha", say: "After each step, I check: is the shop still quick? Only then comes the next one.", gap: 0.6, do: (s) => { s.hide("paper"); s.show("k1", "k2", "quick"); } },
          { say: "Safe is twenty-five percent this quarter, and forty by the next.", cap: "Safe is 25% this quarter, and 40% by the next.", gap: 0.6, do: (s) => { s.hide("sys", "cus", "shop", "db", "logs", "dark", "g0", "g1", "g2", "g3", "g4", "k1", "k2", "quick"); s.show("bars"); } },
          { say: "The price is patience. You need weeks of numbers to find the right size.", gap: 0.8, do: (s) => { s.hide("bars"); s.show("cal", "weeks"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Each team sees its bill", "Waste first, promises last", "Customers feel nothing", `
          <g transform="translate(8 162) scale(.34)">${house([1, 3], 0)}</g>
          ${d.g("fans", 8, 162, `<g transform="scale(.34)"><g transform="translate(328 160)">${fan(0.8, 5)}</g><g transform="translate(188 264)">${fan(0.8, 9)}</g></g>`)}
          <rect x="55" y="98" width="100" height="78" rx="6" fill="#ffe79a" stroke="#7a4b2a" stroke-width="6"/>${d.g("slowfan", 105, 130, fan(1.1, 3))}${d.g("stop", 105, 130, fan(1.1, 0), { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Show each team its own bill, every week.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Cut the waste first, and sign long promises last.", do: (s) => s.show("l2") },
          { by: "madhavi", say: "And no cut goes live if it hurts the customers.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "And the fan in the empty room? It has a holiday now.", gap: 0.8, do: (s) => { s.hide("slowfan"); s.show("stop"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.on("stop", "hop") },
        ] },
    ] };
})();
