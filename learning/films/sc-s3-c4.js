/* The film of case 4, season 3 of the Security Case Files: the guard who didn't know yet */
(() => {
  const T = window.LabFilm.team;
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const wear = (d, id, x, y, s, extra, c = "") => duck(d, id, x, y, s, c).replace("</g></g>", extra + "</g></g>");
  const paperCap = `<path d="M-8 -94L20 -126L46 -94Z" fill="#fffdf6" stroke="#8793a0" stroke-width="3" stroke-linejoin="round"/>`;
  // The friendly older guard, the same in every picture: khaki, grey moustache, a thick book
  const guard = (d, id, x, y, s = 1, book = true) => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "cap", hair: "#b9b4ae", moustache: "#c9c4be", cloth: "#a2925c", trim: "#6f6238", skin: "#a96b3d" })}${book ? `<path d="M-46 26H46V70H-46Z" fill="#7a3b2a"/><path d="M-40 30H40V64H-40Z" fill="#fff6e0"/><path d="M0 30V64M-32 40h24M-32 50h24M8 40h24M8 50h24" stroke="#9a8a6a" stroke-width="2.5"/><circle cx="-46" cy="52" r="9" fill="#a96b3d"/><circle cx="46" cy="52" r="9" fill="#a96b3d"/>` : ""}`, { s });
  const board = (d, id, x, y, days, c = "") => d.g(id, x, y, `<rect x="-100" y="-38" width="200" height="76" rx="7" fill="#fdfefe" stroke="#8d99a6" stroke-width="6"/>${d.text(0, -8, "Fan-out incident:", { size: 19, w: 700 })}${d.text(0, 24, days + " days ago", { size: 24, w: 800, fill: "#b4432f" })}`, { c });
  const office = (d, on) => d.room("#e3d3cf", "#c4a9a1", { extra: `${board(d, "wb", 390, 70, 268)}<rect x="40" y="22" width="170" height="92" rx="8" fill="#23282f"/>${on ? `<rect x="48" y="30" width="154" height="76" rx="3" fill="#5f9e5a"/><ellipse cx="125" cy="72" rx="56" ry="24" fill="#8fbf74"/><path d="M119 58h12v28h-12z" fill="#e6cf98"/><circle cx="152" cy="58" r="5" fill="#fff"/>` : `<rect x="48" y="30" width="154" height="76" rx="3" fill="#3a424c"/>`}` });
  const gate = (x, open) => open ? `<g stroke="#46586a" stroke-width="7" fill="none"><path d="M${x} 130V322M${x + 14} 140V312M${x + 26} 148V304"/></g>` : `<g stroke="#46586a" stroke-width="7" fill="none"><path d="M${x} 140V322M${x + 24} 140V322M${x + 48} 140V322M${x + 72} 140V322M${x} 170H${x + 72}M${x} 290H${x + 72}"/></g>`;
  const dusk = () => `<rect width="640" height="400" fill="#4a4672"/><path d="M0 200H640V400H0Z" fill="#8a6a86"/><path d="M0 322H640V400H0Z" fill="#6f5648"/>`;
  const car = (d, x, y) => `<g transform="translate(${x} ${y})"><path d="M-34 0V-14Q-28 -16 -20 -30H14Q24 -16 34 -14V0Z" fill="#ffd54a"/><circle cx="-18" cy="0" r="9" fill="#23282f"/><circle cx="18" cy="0" r="9" fill="#23282f"/></g>`;
  const lorry = (d, label) => `<rect x="0" y="-74" width="270" height="66" rx="8" fill="#5b86a8"/><path d="M276 -8V-58H310Q332 -40 332 -28V-8Z" fill="#46688a"/><rect x="288" y="-50" width="22" height="18" rx="3" fill="#cfe8f5"/>${[30, 70, 230, 306].map((k) => `<circle cx="${k}" cy="-4" r="14" fill="#23282f"/>`).join("")}${d.text(135, -32, label, { size: 26, w: 800, fill: "#fff" })}`;
  const bub = (y, x = -36) => `<rect x="${x}" y="${y}" width="62" height="20" rx="10" fill="#aab2bb"/>`;
  const boxes = (d, list) => list.map((a) => d.node(...a)).join("");

  window.LabFilm.films["sc-s3-c4"] = { title: "The guard who didn't know yet", cast: { ...T },
    scenes: [
      { name: "The gate", draw: (d) => `${dusk()}<path d="M0 170H640V322H0Z" fill="#c9a98a" opacity=".55"/>${gate(468, false)}<circle cx="430" cy="160" r="40" fill="#ffe9b0" opacity=".25"/><path d="M430 322V160" stroke="#33302c" stroke-width="6"/><circle cx="430" cy="160" r="12" fill="#ffe9b0"/>
          <path d="M112 240V322M208 240V322M112 290H208" stroke="#7a4b2a" stroke-width="9"/>${guard(d, "g", 160, 262, 1.05)}${d.title("The guard", "who didn't know yet", 56)}`,
        lines: [ { say: "This guard is very friendly. He only has one problem: his book comes late.", gap: 0.8 } ] },
      { name: "One tap", draw: (d) => `<rect width="640" height="400" fill="#d9c2b0"/><path d="M0 320H640V400H0Z" fill="#a8825f"/><path d="M58 320V150" stroke="#5f4a3a" stroke-width="5"/><path d="M30 150H86L74 112H42Z" fill="#ffd98a"/><ellipse cx="300" cy="350" rx="22" ry="9" fill="#a4483c"/><ellipse cx="350" cy="362" rx="22" ry="9" fill="#a4483c"/>
          <path d="M92 400C92 300 130 262 186 262C242 262 280 300 280 400Z" fill="#e8b53d"/><rect x="171" y="232" width="30" height="40" fill="#b97a4b"/><circle cx="186" cy="206" r="48" fill="#241a18"/><path d="M186 232C200 270 172 300 188 330C198 352 186 368 190 384" stroke="#241a18" stroke-width="22" fill="none" stroke-linecap="round"/><path d="M178 266l18 8M176 296l18 8M180 326l18 8M180 356l18 8" stroke="#fff3" stroke-width="3"/>
          ${d.phone("ph", 450, 200, `${bub(-70)}${bub(-44)}${d.g("btn", 0, 24, `<rect x="-40" y="-18" width="80" height="36" rx="9" fill="#c0503c"/>${d.text(0, 7, "Block", { size: 20, w: 800, fill: "#fff" })}`)}${d.g("done", 0, 8, `<circle cx="-32" cy="0" r="9" fill="#2f9e5b"/><path d="M-36 0l3 3l6 -7" stroke="#fff" stroke-width="2.5" fill="none"/>${d.text(10, 6, "Blocked", { size: 16, w: 800 })}`, { c: "h" })}${d.g("again", 0, 0, bub(36), { c: "h" })}`, { s: 1.8 })}`,
        lines: [
          { say: "A young dancer gets ugly messages tonight. So she taps \"Block\".", gap: 0.5, do: (s) => s.cam(400, 205, 1.12) },
          { say: "The app says \"Blocked\". But the same person writes again.", gap: 0.8, do: (s) => { s.hide("btn"); s.show("done", "again"); } },
        ] },
      { name: "One tap", draw: (d) => `${office(d, false)}<rect x="250" y="122" width="140" height="278" fill="#7a4b2a"/><rect x="262" y="134" width="116" height="266" fill="#f4e4c8"/>${d.who("gauravi", 320, 262, 1.15)}${d.g("pg", 320, 340, `<rect x="-58" y="-28" width="116" height="62" rx="5" fill="#fff" stroke="#0003" stroke-width="2"/>${d.text(0, 10, "46 blocks", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [ { by: "gauravi", say: "She has blocked forty-six people. And they still reach her.", cap: "She has blocked 46 people. And they still reach her.", gap: 0.8, do: (s) => { s.show("pg"); s.cam(320, 215, 1.08); } } ] },
      { name: "The puzzle", draw: (d) => `${office(d, true)}${d.who("keerthi", 180, 262, 1.25)}${d.table()}${d.cups(80)}${wear(d, "duck", 525, 368, 0.75, paperCap)}
          ${d.sign("ok", 385, 190, "Block saved: 6 ms", { size: 20 })}
          ${d.g("gp", 385, 205, `<rect x="-95" y="-55" width="190" height="110" rx="12" fill="#fffdf6" stroke="#0002" stroke-width="2"/><circle cx="-62" cy="-14" r="14" fill="#2f9e5b"/><path d="M-69 -14l5 5l10 -11" stroke="#fff" stroke-width="3.5" fill="none"/>${d.text(-55, 30, "Saved", { size: 20, w: 800 })}<path d="M14 40V-30M76 40V-30" stroke="#7a4b2a" stroke-width="7"/><path d="M18 -20L40 -34V26L18 36ZM72 -20L52 -34V26L72 36Z" fill="#b98a5c"/>`, { c: "h" })}`,
        lines: [
          { by: "keerthi", say: "The button works. Every block is saved in six milliseconds.", cap: "The button works. Every block is saved in 6 ms.", gap: 0.5, do: (s) => { s.cam(300, 215, 1.1); s.show("ok"); } },
          { say: "The block is saved. So why does nobody follow it?", gap: 1, do: (s) => { s.hide("ok"); s.show("gp"); s.cam(340, 215, 1.1); } },
        ] },
      { name: "How a block travels", draw: (d) => `${d.system({ ph: [1, 1, "Phone", "📱", { c: "h" }], list: [2, 1, "Block list", "", { drum: true, c: "h" }], lane: [3, 1, "Lane 17", "", { c: "h" }], rep: [4, 1, "Replies", "", { c: "h" }], msg: [4, 2, "Messages", "", { c: "h" }] }, ["ph>list", "list>lane", "lane>rep", "lane>msg"])}
          ${d.g("road", 300, 295, `<rect x="-175" y="-46" width="350" height="92" rx="14" fill="#56657a"/><path d="M-160 26H160" stroke="#fff" stroke-width="4" stroke-dasharray="18 12"/>${car(d, -100, 6)}${car(d, 0, 6)}${car(d, 100, 6)}`, { c: "h" })}
          ${d.sign("l48", 300, 215, "48 lanes", { fill: "#ffd54a", size: 22 })}`,
        lines: [
          { say: "You tap, and the block goes on a list.", gap: 0.4, do: (s) => { s.show("ph", "list"); s.go("ph", "list", { t: "block", wait: 600 }); } },
          { say: "Then a message drives to all the parts that must know it.", gap: 0.4, do: (s) => { s.show("lane", "rep", "msg"); s.go("list", "lane", { t: "block", wait: 500 }); s.go("lane", "rep", { t: "block", wait: 1900 }); s.go("lane", "msg", { t: "block", wait: 1900 }); } },
          { say: "There are forty-eight lanes. In each lane, everybody drives one behind the other.", cap: "There are 48 lanes. In each lane, everybody drives one behind the other.", gap: 0.5, do: (s) => { s.show("road", "l48"); s.cam(320, 220, 1.08); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(office(d, false), ["kishore", "lalita", "gauravi", "ramesh"], { tea: false, extra: `
          ${d.g("lap", 92, 362, `<rect x="-66" y="-28" width="132" height="54" rx="7" fill="#39434f"/><rect x="-60" y="-22" width="120" height="42" rx="3" fill="#20303f"/>${d.text(0, 4, "Trends: stuck", { size: 16, fill: "#ffc4b8" })}`, { c: "h" })}
          ${d.g("pg", 396, 362, `<rect x="-56" y="-27" width="112" height="56" rx="5" fill="#fff"/>${d.text(0, 7, "46 blocks", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("nap", 244, 362, `<rect x="-60" y="-30" width="120" height="62" rx="4" fill="#fffaf0"/><path d="M-48 -18H48M-48 -6H48M-48 6H48M-48 18H48" stroke="#b9c3cc" stroke-width="3"/><path d="M-48 6H48" stroke="#c0503c" stroke-width="10"/>`, { c: "h" })}
          ${d.g("note", 615, 168, d.text(0, 0, "♪", { size: 34, fill: "#5b4aa0" }))}` })}`,
        lines: [
          { by: "kishore", say: "Is it the list of trends? That alarm is the loudest.", gap: 0.5, do: (s) => { s.show("lap"); s.cam(296, 215, 1.08); } },
          { by: "gauravi", say: "That's a number. This is a person. Who else uses the road of the blocks?", gap: 0.8, do: (s) => { s.hide("lap"); s.show("pg"); s.cam(330, 215, 1.08); } },
          { by: "lalita", say: "Our big cleaning job. It removes three million fake fans from a cricketer.", cap: "Our big cleaning job. It removes 3.1 million fake fans from a cricketer.", gap: 0.5, do: (s) => { s.show("nap"); s.cam(310, 215, 1.08); } },
          { by: "ramesh", say: "All in one lane? And we all said yes to that.", gap: 0.8, do: (s) => { s.cam(344, 215, 1.08); s.hide("note"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 20, "21:20, and she is still reading"),
        lines: [
          { say: "Now you. The blocks are stuck behind the cleaning job. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Stop the cleaning, and look at the block list before every reply" },
            { l: "B", t: "Send more drivers into the full lane" },
            { l: "C", t: "Repair the trends first" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The cleaning can wait until tomorrow. Ten minutes later, a new block works at once.",
            B: "Each lane has room for only one driver. All the others would stand beside it. A is better: stop the cleaning, and ask the list itself.",
            C: "The trends look a little old. That hurts nobody. A is better: stop the cleaning, and ask the list itself." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f2c39a"/><path d="M0 250L110 110L220 240L330 130L470 260L570 150L640 220V400H0Z" fill="#8a7a9a"/><path d="M0 262H640V330H0Z" fill="#56606e"/><path d="M0 330H640V400H0Z" fill="#7a5f4c"/>
          ${d.g("shut", 0, 0, gate(548, false))}${d.g("open", 0, 0, gate(606, true), { c: "h" })}
          ${d.g("car", 40, 312, car(d, 0, 0) + `<rect x="-14" y="-52" width="28" height="19" rx="2" fill="#fff"/><path d="M-14 -52L0 -41L14 -52" stroke="#8793a0" stroke-width="2" fill="none"/>${d.text(0, 34, "Block", { size: 20, w: 800, fill: "#fff" })}`, { c: "slow" })}
          ${d.g("lorry", 90, 312, lorry(d, "Cleaning"), { c: "slow" })}${guard(d, "g", 520, 262, 0.85)}
          ${d.sign("nb", 520, 135, "Not blocked", { size: 22 })}${d.num("n", 230, 100, "41,000", "came through")}`,
        lines: [
          { say: "Here's the road. The lorry isn't bad. But it's very, very long.", gap: 0.4, do: (s) => { s.move("lorry", 40, 0); s.move("car", 40, 0); } },
          { say: "And at the gate, the guard looks into his old book. \"Not blocked\", it says.", gap: 0.8, do: (s) => { s.show("nb", "open"); s.hide("shut"); s.cam(470, 220, 1.3); } },
          { say: "Some blocks needed ten minutes. Forty-one thousand messages came through.", cap: "Up to 10 minutes. About 41,000 messages came through.", gap: 0.8, do: (s) => { s.hide("nb"); s.cam(); s.show("n"); } },
        ] },
      { name: "The cause", draw: (d) => `${office(d, false)}${d.who("kishore", 220, 262, 1.25)}${d.who("gauravi", 430, 262, 1.25)}${d.table()}
          ${d.g("why", 220, 358, `<rect x="-78" y="-26" width="156" height="50" rx="6" fill="#2f5d8c"/>${d.text(0, 6, "The Why Book", { size: 19, w: 800, fill: "#fff" })}`)}
          ${d.rule("A block is a promise.", "It is true from the first second.")}`,
        lines: [
          { by: "kishore", say: "I saw a lane problem. Gauravi saw a person. We needed both.", gap: 0.8, do: (s) => { s.cam(320, 215, 1.08); s.on("gauravi", "hop"); } },
          { say: "A block is a promise. It must be true from the first second.", gap: 1.1, do: (s) => { s.off("gauravi", "hop"); s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}<path data-id="direct" class="h" d="M305 70H492" stroke="#ffd54a" stroke-width="6"/>
          ${boxes(d, [["ph", 92, 70, "Phone", { icon: "📱" }], ["rep", 548, 70, "Replies", {}], ["msg", 548, 158, "Messages", {}]])}${d.drum("list", 244, 70, "Block list")}${d.wire("w1", 154, 70, 182, 70)}${d.wire("w2", 548, 97, 548, 131)}
          ${[["Safety", 250], ["Big jobs", 310]].map(([l, y]) => `<rect x="30" y="${y - 25}" width="400" height="50" rx="10" fill="#56657a"/>${d.text(44, y + 7, l, { size: 19, w: 800, fill: "#fff", a: "start" })}`).join("")}
          ${d.g("lorry", 140, 250, `<g transform="scale(.6)">${lorry(d, "Cleaning")}</g>`, { c: "slow" })}${d.g("car", 160, 260, car(d, 0, 0), { c: "h slow" })}
          ${d.g("c7", 500, 255, `<rect x="-36" y="-42" width="72" height="84" rx="6" fill="#fff"/>${d.text(0, 8, "Copy 7", { size: 17 })}`, { c: "h" })}${d.g("c7g", 500, 255, `<rect x="-36" y="-42" width="72" height="84" rx="6" fill="#8b929b"/>${d.text(0, 8, "Copy 7", { size: 17 })}`, { c: "h" })}
          ${d.g("c8", 586, 255, `<rect x="-36" y="-42" width="72" height="84" rx="6" fill="#fff"/>${d.text(0, 8, "Copy 8", { size: 17 })}<circle cx="30" cy="-36" r="8" fill="#35c46a" stroke="#0f2138" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("price", 270, 165, "The price: 4 ms", { size: 22 })}${d.then("Before: up to 10 minutes", "Test: 0.18 seconds", 372)}`,
        lines: [
          { say: "Now every reply asks the list itself, not an old book.", gap: 0.4, do: (s) => { s.show("direct"); s.go("rep", "list", { t: "blocked?", wait: 400 }); s.go("list", "rep", { t: "Yes", fill: "#c9f2d6", wait: 2200 }); } },
          { say: "Every copy has a number. If the number is old, it may not say yes.", gap: 0.5, do: (s) => { s.show("c7", "c8"); s.hide("c7"); s.show("c7g"); } },
          { say: "And big jobs get their own lane.", gap: 0.5, do: (s) => { s.move("lorry", -20, 60); s.show("car"); s.move("car", 220, 0); } },
          { say: "The price: every reply takes a few milliseconds longer. Gladly.", cap: "The price: every reply takes 4 ms longer. Gladly.", gap: 0.8, do: (s) => s.show("price") },
          { say: "In the test, blocks work everywhere in less than a second.", cap: "In the test, blocks work everywhere in 180 ms.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Safety never waits", "behind a big job."], "Numbers may be late. Promises not.", "Look at the list, every time.", `
          ${d.g("shut", 0, 0, `<g transform="translate(124 101) scale(.7)">${gate(0, false)}</g>`, { c: "h" })}${d.g("open", 0, 0, `<g transform="translate(160 101) scale(.7)">${gate(0, true)}</g>`)}
          <rect x="24" y="84" width="92" height="94" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M38 108h64M38 128h64M38 148h64" stroke="#8793a0" stroke-width="5"/>
          ${guard(d, "g", 92, 278, 0.85, false)}${d.g("arm", 0, 0, `<path d="M62 262Q44 222 56 188" stroke="#a2925c" stroke-width="15" fill="none" stroke-linecap="round"/><circle cx="57" cy="184" r="9" fill="#a96b3d"/>`, { c: "h" })}`),
        lines: [
          { by: "gauravi", say: "Safety never waits behind a big job.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "lalita", say: "And late is fine for numbers, but never for a promise.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "The guard gave his book away. He looks at the wall now.", gap: 0.8, do: (s) => { s.show("l3", "arm", "shut"); s.hide("open"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
