/* The film of Chapter 4 of The Architecture Atlas: the green door without a wall */
(() => {
  const T = window.LabFilm.team;
  // The green door, bottom middle at 0 0
  const door = (d, id, x, y, s = 1, shelves = false) => d.g(id, x, y, `${shelves ? [-108, 62].map((sx) => `<rect x="${sx}" y="-96" width="46" height="96" rx="4" fill="#a8743f"/><g stroke="#f3e2c4" stroke-width="3"><path d="M${sx + 4} -64h38M${sx + 4} -32h38"/></g><g stroke-width="7"><path d="M${sx + 11} -68v-22M${sx + 11} -36v-22M${sx + 11} -4v-22" stroke="#5f8fb0"/><path d="M${sx + 22} -68v-18M${sx + 22} -36v-22M${sx + 22} -4v-18" stroke="#c98a5a"/><path d="M${sx + 34} -68v-20M${sx + 34} -36v-18M${sx + 34} -4v-22" stroke="#d9b45c"/></g>`).join("") : ""}
    <rect x="-58" y="-196" width="116" height="196" rx="6" fill="#7a5a3c"/><rect x="-48" y="-186" width="96" height="186" fill="#f7e6bd"/>
    <g data-id="${id}-leaf" class="leaf"><rect x="-48" y="-186" width="96" height="186" fill="#3f8f66"/><rect x="-36" y="-172" width="72" height="68" rx="5" fill="#4fa377"/><rect x="-36" y="-92" width="72" height="76" rx="5" fill="#4fa377"/><circle cx="32" cy="-94" r="6" fill="#f0cf6a"/></g>`, { s });
  const hall = () => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 300H640V400H0Z" fill="#cfae82"/><g fill="#cfe6f2" stroke="#a8743f" stroke-width="6"><rect x="46" y="48" width="96" height="92" rx="6"/><rect x="498" y="48" width="96" height="92" rx="6"/></g><path d="M94 48v92M546 48v92M46 94h96M498 94h96" stroke="#a8743f" stroke-width="4"/>`;
  const desk = (x) => `<g transform="translate(${x} 300)"><rect x="-70" y="-48" width="140" height="14" rx="4" fill="#a8743f"/><path d="M-58 -36V26M58 -36V26" stroke="#8a5a35" stroke-width="9"/><rect x="-30" y="-92" width="60" height="40" rx="5" fill="#39434f"/><path d="M0 -52v4" stroke="#39434f" stroke-width="12"/></g>`;
  const cup = (x, y) => `<path d="M${x - 9} ${y}h18l-2 20h-14z" fill="#fff" stroke="#0002"/><path d="M${x - 3} ${y - 4}q5 -7 0 -12" stroke="#fff" stroke-width="3" fill="none"/>`;
  const legs = (to) => `<path d="M-15 62V${to}M15 62V${to}" stroke="#46586a" stroke-width="20" stroke-linecap="round"/><path d="M-38 50H38L30 78H-30Z" fill="#46586a"/>`;
  const walker = (d, id, x, who) => d.g(id, x, 262, `${legs(116)}${d.who(who, 0, 0, 0.95)}${cup(34, 34)}`);
  const drum = (d, id, x, y, label, c = "", fill = "#dfe8f5") => d.g(id, x, y, `<path d="M-58 -30V30C-58 50 58 50 58 30V-30Z" fill="${fill}"/><ellipse cy="-30" rx="58" ry="15" fill="#f7faff" stroke="#b9c8dd" stroke-width="3"/>${d.text(0, 20, label, { size: 19, w: 800 })}`, { c });
  const parts = (d) => `${d.node("disc", 98, 116, "Discounts")}${d.node("sales", 240, 116, "Sales", { w: 100 })}${d.node("po", 410, 116, "Purchase Orders", { w: 180 })}${d.node("stock", 564, 116, "Stock", { w: 92 })}`;
  const frame = (d) => `<rect x="22" y="58" width="596" height="100" rx="18" fill="#ffffff10" stroke="#ffffff70" stroke-width="3"/>${d.text(320, 42, "One program", { size: 22, w: 800, fill: "#fff" })}`;
  const star = (d, id, x, y) => d.g(id, x, y, `<path d="M0 -26L8 -10L26 -8L12 4L16 24L0 14L-16 24L-12 4L-26 -8L-8 -10Z" fill="#ffd54a"/>${d.text(52, 6, "New", { size: 18, w: 800, fill: "#ffd54a" })}`, { c: "h" });
  const paper = (d, k) => d.g("p" + k, 98, 260, `<rect x="-12" y="-15" width="24" height="30" rx="3" fill="#fffdf6"/><path d="M-6 -6h12M-6 1h12M-6 8h8" stroke="#8fa3b8" stroke-width="2"/>`, { c: "h slow2" });

  window.LabFilm.films["atl-c04"] = { title: "The green door without a wall", cast: { ...T },
    scenes: [
      { name: "The door", draw: (d) => `${hall()}${desk(104)}${desk(536)}${door(d, "door", 320, 330)}
          ${d.g("t", 320, 0, `${d.text(0, 70, "The green door", { size: 36, w: 800 })}${d.text(0, 108, "without a wall", { size: 30, w: 800, fill: "#2f7d57" })}`)}
          ${d.g("su", 320, 252, `${legs(92)}${d.who("sudama", 0, 0, 0.95)}`, { c: "h slow" })}
          ${walker(d, "w1", -70, "nachiket")}${walker(d, "w2", 710, "lopamudra")}`,
        lines: [
          { say: "In this office, there's a green door. It has no wall.", gap: 0.6 },
          { say: "Sudama knocks, opens it, and comes through. Everybody else walks around it.", gap: 0.8, do: (s) => { s.hide("t"); s.show("su"); s.hide("door-leaf"); s.move("su", 0, 26, 1.12); s.move("w1", 210, 0); s.move("w2", -210, 0); } },
        ] },
      { name: "Seven circles", draw: (d) => `${hall()}${door(d, "door", 214, 326, 1)}${d.who("sudama", 90, 262, 1.2)}${d.who("nachiket", 345, 262, 1.2)}${d.who("gargi", 540, 262, 1.2)}${d.table()}
          ${d.g("tin", 150, 306, `<rect x="-22" y="-12" width="44" height="34" rx="6" fill="#c98a5a"/><rect x="-24" y="-20" width="48" height="10" rx="4" fill="#8a5a35"/>`, { c: "slow2" })}
          ${d.g("cup", 440, 308, `<path d="M-12 -12h24l-3 30h-18z" fill="#fff" stroke="#0002"/>`)}
          ${d.sign("many", 320, 76, "6,200 small grocers", { size: 24 })}
          ${d.g("poster", 446, 86, `<rect x="-78" y="-66" width="156" height="132" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M-40 -34L40 30M-40 30L40 -34M0 -46V46M-52 0H52M-40 -34H40M-40 30H40" stroke="#8fa3b8" stroke-width="2.5"/>${[[-40, -34], [0, -46], [40, -34], [52, 6], [-52, 6], [-30, 34], [30, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#8fc1ff"/>`).join("")}`, { c: "h" })}`,
        lines: [
          { say: "Sudama makes one program for six thousand two hundred small grocers.", cap: "Sudama makes one program for 6,200 small grocers.", gap: 0.4, do: (s) => { s.show("many"); s.cam(210, 190, 1.25); } },
          { by: "sudama", say: "When we change something in one corner, something falls down in another!", gap: 0.4, do: (s) => { s.hide("many"); s.cam(); s.move("tin", -40, 0); s.move("cup", 26, 14); s.on("cup", "shake"); } },
          { by: "sudama", say: "So we voted. We want microservices!", gap: 0.5, do: (s) => { s.off("cup", "shake"); s.hide("tin", "cup"); s.show("poster"); } },
          { by: "nachiket", say: "Seven circles! It's beautiful!", gap: 0.8, do: (s) => s.cam(400, 160, 1.4) },
          { by: "gargi", say: "What do you want to be able to do afterwards?", gap: 0.9, do: (s) => { s.hide("poster"); s.cam(470, 210, 1.5); } },
        ] },
      { name: "Nothing to order", draw: (d) => `<rect width="640" height="400" fill="#4a4066"/><rect x="0" y="0" width="640" height="326" fill="#e6c9a0"/>
          ${[62, 134].map((y) => `<path d="M24 ${y}H250" stroke="#8a5a35" stroke-width="9"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${34 + k * 35}" y="${y - 40}" width="26" height="36" rx="5" fill="${["#c98a5a", "#7fa7a0", "#d9b45c", "#a88ab5"][(k + y) % 4]}"/>`).join("")}`).join("")}
          ${d.who("sudhir", 320, 250, 1.15)}${d.table(300)}
          ${d.g("crate", 130, 300, `${[0, 1, 2, 3].map((k) => `<path d="M${-62 + k * 33} -20v-40l12 -12l12 12v40z" fill="#fff" stroke="#8fa3b8" stroke-width="2"/><rect x="${-60 + k * 33}" y="-46" width="20" height="14" fill="#5f8fb0"/>`).join("")}<rect x="-74" y="-30" width="148" height="52" rx="7" fill="#b9874f"/><path d="M-62 -16h124M-62 2h124" stroke="#8a5a35" stroke-width="5"/>`)}
          ${d.sign("left", 130, 186, "4 packets left", { size: 24 })}
          ${d.laptop("lap", 476, 232, d.g("msg", 0, 0, `${d.text(0, -10, "Nothing to order", { size: 21, w: 800, fill: "#fff" })}${d.text(0, 20, "today", { size: 21, w: 800, fill: "#fff" })}`, { c: "h" }))}
          ${d.g("ok", 470, 122, `<rect x="-74" y="-24" width="148" height="48" rx="12" fill="#fffdf6"/><circle cx="-44" r="11" fill="#35c46a"/>${d.text(14, 8, "0 errors", { size: 23, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "That evening, a grocer wants to order milk. He has four packets left.", cap: "That evening, a grocer wants to order milk. He has 4 packets left.", gap: 0.4, do: (s) => { s.show("left"); s.cam(210, 230, 1.35); } },
          { say: "But the screen says: nothing to order today.", gap: 0.6, do: (s) => { s.hide("left"); s.show("msg"); s.cam(440, 230, 1.35); } },
          { say: "The program shows no errors. It's very happy. So where are the orders?", gap: 1, do: (s) => { s.cam(390, 200, 1.15); s.show("ok"); } },
        ] },
      { name: "One program", draw: (d) => `${d.grid()}${d.g("fr", 0, 0, frame(d), {})}
          ${d.wire("l1", 98, 143, 98, 240, "h")}${d.wire("l2", 410, 143, 410, 240, "h")}
          ${parts(d).replace(/class="node /g, 'class="node h ')}${drum(d, "off", 98, 280, "Offers")}${drum(d, "items", 410, 280, "Items")}
          ${d.g("shop", 564, 318, `<rect x="-42" y="-44" width="84" height="66" fill="#f0dcc0"/><path d="M-52 -44L0 -82L52 -44Z" fill="#c96a4a"/><rect x="-13" y="-14" width="26" height="36" fill="#7a5a3c"/>${d.text(0, 46, "A shop", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${star(d, "n1", 98, 196)}${star(d, "n2", 410, 196)}`,
        lines: [
          { say: "The program has seven parts. Here are four of them.", gap: 0.5, do: (s) => s.show("disc", "sales", "po", "stock") },
          { say: "Each part keeps its data in tables. Discounts has the table with the offers.", gap: 0.4, do: (s) => { s.show("l1", "l2"); s.on("off", "hop"); } },
          { say: "In the evening, Purchase Orders shows each shop what it needs.", gap: 0.4, do: (s) => { s.off("off", "hop"); s.show("shop"); s.send([[410, 116], [564, 290]], { t: "milk", fill: "#c9f2d6", wait: 400, ms: 1800 }); } },
          { say: "Today, Discounts made one small change. And Purchase Orders got a new screen.", gap: 0.6, do: (s) => s.show("n1", "n2") },
        ] },
      { name: "The team talks", draw: (d) => `${d.naksha("#8d86b8")}${door(d, "door", 320, 326)}
          ${d.who("tukaram", 80, 262, 1.02)}${d.who("nachiket", 200, 262, 1.02)}${d.who("lopamudra", 440, 262, 1.02)}${d.who("sudama", 560, 262, 1.02)}${d.table()}${d.cups(130, 500)}
          ${d.sign("five", 320, 56, "5 parts read it", { fill: "#22303c", ink: "#ffd54a", size: 25 })}`,
        lines: [
          { by: "tukaram", say: "The order team took their new screen back. Nothing changed.", gap: 0.4, do: (s) => s.look("tukaram") },
          { by: "nachiket", say: "With microservices, this couldn't happen!", gap: 0.7, do: (s) => { s.look("nachiket", 1.35); s.on("nachiket", "hop"); } },
          { by: "lopamudra", say: "Who owns the table with the offers?", gap: 0.8, do: (s) => { s.off("nachiket", "hop"); s.look("lopamudra", 1.35); } },
          { by: "sudama", say: "Discounts, of course. And Discounts has a door! We built it ourselves!", gap: 0.6, do: (s) => { s.cam(440, 210, 1.3); s.on("door", "shake"); } },
          { by: "lopamudra", say: "Then why do five parts read this table?", cap: "Then why do 5 parts read this table?", gap: 1, do: (s) => { s.off("door", "shake"); s.cam(); s.show("five"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "Friday 10:00, a plan for three months"),
        lines: [
          { say: "Now you. Orders work again. What does the team do for the next three months?", gap: 0.2, ask: [
            { l: "A", t: "Cut the program into seven microservices, and begin with Discounts" },
            { l: "B", t: "Keep one program. Give each table one owner, and let others ask through a door" },
            { l: "C", t: "Let a senior developer approve each database change, and release only in the morning" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The hidden links don't disappear when you cut. They'd only run over a network. B is better: build the walls first.",
            B: "Good choice! It removes the hidden links, and it can start on Monday. If you want services later, you need these walls anyway.",
            C: "Morning releases are a good habit. But she can't see the hidden links either. B is better: build the walls first." } },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}${frame(d)}${d.wire("l1", 98, 143, 98, 240)}
          <path data-id="secret" class="h" d="M400 143L140 262" stroke="#ffb13d" stroke-width="5" stroke-dasharray="4 10" stroke-linecap="round" fill="none"/>
          ${parts(d)}${drum(d, "off", 98, 280, "Offers")}${drum(d, "new", 250, 310, "New offers", "h", "#c9f2d6")}
          ${d.g("empty", 98, 355, d.text(0, 0, "empty", { size: 21, w: 800, fill: "#ffb13d" }), { c: "h" })}
          ${[0, 1, 2].map((k) => paper(d, k)).join("")}
          ${d.num("shops", 480, 268, "1,736", "shops without an order")}
          ${d.rule("Every table was an open door.", "And nobody knew who came in.")}`,
        lines: [
          { say: "Here's the cause. Discounts moved its offers to a new table.", gap: 0.4, do: (s) => { s.show("new", "p0", "p1", "p2"); [0, 1, 2].forEach((k) => s.move("p" + k, 130 + k * 22, 20 - k * 4)); } },
          { say: "Purchase Orders still read the old one, in secret. It was empty.", gap: 0.5, do: (s) => { s.hide("p0", "p1", "p2"); s.show("secret", "empty"); } },
          { say: "So one thousand seven hundred and thirty-six shops got no order in.", cap: "So 1,736 shops got no order in.", gap: 0.7, do: (s) => s.show("shops") },
          { say: "Every table was an open door. And nobody knew who came in.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${[[98, 130], [240, 114], [410, 196], [564, 108]].map(([x, w], k) => d.g("wall" + k, x, 0, `<rect x="${-w / 2}" y="66" width="${w}" height="256" rx="20" fill="#e9d3b01c" stroke="#e9d3b0" stroke-width="7"/><rect x="-18" y="298" width="36" height="42" rx="5" fill="#4fa377" stroke="#e9d3b0" stroke-width="3"/><circle cx="9" cy="320" r="3.5" fill="#f0cf6a"/>`, { c: "h" })).join("")}
          ${d.wire("l1", 98, 143, 98, 208)}<path data-id="secret" d="M370 143L140 228" stroke="#ffb13d" stroke-width="5" stroke-dasharray="4 10" stroke-linecap="round" fill="none"/>
          ${parts(d)}${drum(d, "off", 98, 248, "Offers")}${drum(d, "items", 410, 248, "Items")}
          ${d.then("Before: 57 holes", "Now: 6 holes", 370)}
          ${d.g("talk", 320, 0, `<rect x="-330" y="0" width="660" height="400" fill="#13263fd8"/>`, { c: "h" })}
          ${d.g("dh", 180, 310, d.who("dhananjay", 0, 0, 1.5), { c: "h" })}
          ${d.sign("price", 440, 196, ["The price:", "half a day"], { size: 30 })}`,
        lines: [
          { say: "Now each table gets one owner. Each part gets walls and one door.", gap: 0.4, do: (s) => s.show("wall0", "wall1", "wall2", "wall3") },
          { say: "Purchase Orders asks at the door. A secret way in stops the build.", gap: 0.5, do: (s) => { s.hide("secret"); s.send([[410, 116], [410, 370], [98, 370], [98, 322]], { t: "offers?", fill: "#ffe9a8", wait: 600, ms: 2400 }); } },
          { say: "Before, there were fifty-seven holes. Now there are six.", cap: "Before: 57 holes. Now: 6.", gap: 0.8, do: (s) => s.show("before", "after") },
          { by: "dhananjay", say: "The price: a new link costs half a day of talking.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("talk", "dh", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", "First walls, then services.", "One table, one owner.", "A door needs a wall.",
          `${door(d, "door", 106, 318, 0.9, true)}${d.g("tea", 40, 262, cup(0, 0), { c: "h slow2" })}`),
        lines: [
          { by: "gargi", say: "First build walls. Then ask which part must move out.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "sudama", say: "We put bookshelves beside our door. Now everybody knocks!", gap: 0.8, do: (s) => { s.show("l2", "tea"); s.hide("door-leaf"); s.move("tea", 66, 0); } },
          { say: "Because a door without a wall is only furniture.", gap: 0.8, do: (s) => { s.hide("tea"); s.show("door-leaf", "l3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
