/* The film of Chapter 2 of The Scale Chronicles: the replica remembers */
(() => {
  const T = window.LabFilm.people({ buyer: ["w52", "A young sneaker fan", { style: "bob", hair: "#211a1c", cloth: "#c99a2e", bindi: true, skin: "#bd8050" }] });
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const box = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-30" y="-20" width="60" height="42" rx="5" fill="#d2774f"/><rect x="-34" y="-26" width="68" height="14" rx="4" fill="#e99b6a"/><path d="M0 -26V22" stroke="#fbf3e2" stroke-width="7"/></g>`;
  const shoe = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-70 20C-72 -10 -66 -34 -52 -36C-40 -22 -22 -20 -8 -30C12 -8 40 -4 62 2C78 8 80 20 76 28H-70Z" fill="#35617f"/><path d="M-60 -8l14 12l14 -12l14 12l14 -12l14 12l14 -8l14 12" stroke="#f2c86b" stroke-width="6" fill="none"/><path d="M-72 26H78Q78 42 62 42H-58Q-72 42 -72 26Z" fill="#fbf3e2"/></g>`;
  const gate = (d) => `<rect width="640" height="400" fill="#f1d9bd"/><path d="M0 300H640V400H0Z" fill="#c9a17e"/><path d="M90 320V120Q320 0 550 120V320" stroke="#8a5a35" stroke-width="18" fill="none"/>
    ${Array.from({ length: 17 }, (_, k) => { const t = k / 16, x = 90 + 460 * t, y = 124 - 4 * t * (1 - t) * 116; return `<circle cx="${x}" cy="${y}" r="12" fill="${k % 2 ? "#e9932f" : "#f2bd3b"}"/>`; }).join("")}`;
  const aunt = (d, x, y) => `${d.person("aunt", x, y, { style: "knot", hair: "#4a4240", cloth: "#94485f", shawl: "#f0c75e", bindi: true, s: 0.95 })}`;
  const list = (d) => `<path d="M262 318V260M378 318V260" stroke="#7a4b2a" stroke-width="9"/><rect x="232" y="254" width="176" height="14" rx="4" fill="#8a5a35"/>${d.g("list", 320, 190, `<rect x="-66" y="-66" width="132" height="128" rx="5" fill="#fffdf6" stroke="#8a6a3a" stroke-width="3"/>${d.text(0, -40, "Guest list", { size: 21, w: 800 })}${[-20, -2, 16].map((y) => `<path d="M-48 ${y}H48" stroke="#b9a88a" stroke-width="5"/>`).join("")}<g transform="translate(0 40) rotate(-9)"><rect x="-58" y="-14" width="116" height="26" rx="4" fill="#fffdf6" stroke="#b0503a" stroke-width="3"/>${d.text(0, 6, "Photocopy", { size: 17, w: 800, fill: "#b0503a" })}</g>`)}`;
  const room = (d, extra) => wall(d, extra);
  const cup = (x, y) => `<path d="M${x} ${y}h24l-3 28h-18z" fill="#fff"/><path d="M${x + 3} ${y + 8}h18l-1 7h-16z" fill="#a85f2c"/>`;
  const four = (d) => `${d.who("shyam", 92, 262, 1.1)}${d.who("ajay", 244, 262, 1.1)}${d.who("prabhu", 396, 262, 1.1)}${d.who("bhavani", 548, 262, 1.1)}${d.table()}`;
  const paper = (d, id, x, y, head, c = "") => d.g(id, x, y, `<rect x="-90" y="-112" width="180" height="224" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/>${d.text(0, -82, head, { size: 22, w: 800 })}${[-54, -20, 48, 80].map((y) => `<path d="M-66 ${y}H${y % 4 ? 40 : 62}" stroke="#c9b99a" stroke-width="8"/>`).join("")}`, { c });

  window.LabFilm.films["sc-s1-c2"] = { title: "The replica remembers", cast: { ...T },
    scenes: [
      { name: "The photocopy", draw: (d) => `${gate(d)}${aunt(d, 500, 230)}${d.g("sweets", 0, 0, box(465, 312, 1.1) + box(540, 312, 1.1))}${list(d)}`,
        lines: [
          { say: "A list can be honest, neat, and eleven seconds old. That's enough for trouble.", cap: "A list can be honest, neat, and 11 seconds old. That's enough for trouble.", gap: 0.8, do: (s) => s.cam(350, 210, 1.15) },
        ] },
      { name: "Two minutes to noon", draw: (d) => `${room(d)}${d.wallClock(70, 66, 11, 58)}
          <rect x="190" y="14" width="260" height="104" rx="10" fill="#39434f"/><rect x="198" y="22" width="244" height="88" rx="5" fill="#20303f"/>
          ${d.g("tv1", 0, 0, `${d.text(320, 56, "Varun's shoes:", { size: 24, w: 700, fill: "#fff" })}${d.text(320, 96, "12:00", { size: 34, w: 800, fill: "#a9ecc4" })}`)}${d.g("tv2", 0, 0, d.text(320, 78, "Sold out", { size: 36, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.g("team", 0, 0, d.who("shyam", 120, 262, 1.2) + d.who("prabhu", 320, 262, 1.2) + d.who("bhavani", 520, 262, 1.2) + d.table() + cup(568, 326))}
          ${d.g("pair", 148, 72, shoe(0, 0, 0.45), { c: "h" })}${d.sign("one", 320, 362, "One pair per person", { size: 26 })}
          ${d.g("kit", 0, 0, `${wall(d)}${d.who("buyer", 220, 262, 1.4)}${d.table()}<rect x="56" y="270" width="56" height="56" rx="8" fill="#b7633f"/><path d="M66 270v-14h36v14" stroke="#7a4b2a" stroke-width="6" fill="none"/>${d.phone("ph", 450, 228, `${d.text(0, -16, "My orders:", { size: 17, w: 800 })}${d.text(0, 20, "none", { size: 30, w: 800, fill: "#b0503a" })}`, { s: 1.15 })}`, { c: "h" })}`,
        lines: [
          { say: "A famous cricketer sells his shoes at Haat today. There are two thousand pairs.", cap: "A famous cricketer sells his shoes at Haat today. There are 2,000 pairs.", gap: 0.4, do: (s) => { s.cam(300, 120, 1.15); s.show("pair"); } },
          { say: "The rule is simple. One pair per person.", gap: 0.5, do: (s) => { s.cam(); s.show("one"); } },
          { by: "shyam", say: "I'm not nervous. I'm only sitting very still.", gap: 0.8, do: (s) => { s.hide("one"); s.cam(170, 262, 1.7); } },
          { say: "At noon, forty-two thousand people come. After ninety-four seconds, everything is sold.", cap: "At noon, 42,000 people come. After 94 seconds, everything is sold.", gap: 0.8, do: (s) => { s.cam(); s.hide("tv1", "pair"); s.show("tv2"); } },
          { by: "buyer", say: "I've paid. But it says I have no orders! So I'll try again.", gap: 0.8, do: (s) => { s.show("kit"); s.hide("team", "tv2"); s.cam(330, 220, 1.1); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          <rect x="60" y="44" width="260" height="316" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/>${d.g("mark", 0, 0, `<rect x="76" y="118" width="228" height="30" rx="8" fill="#ffe89a"/><rect x="76" y="182" width="228" height="30" rx="8" fill="#ffe89a"/>`, { c: "h" })}
          ${d.text(190, 82, "Orders", { size: 26, w: 800 })}${["Rohit K.", "Meera S.", "Anil P.", "Meera S.", "Kavita N.", "Mohan D."].map((n, k) => d.text(100, 108 + k * 32 + 0, n, { size: 20, a: "start" })).join("")}
          ${d.num("n304", 480, 110, "304", "orders too many")}
          ${d.g("sh", 530, 322, d.who("shyam", 0, 0, 1.2) + `<rect x="30" y="-78" width="24" height="44" rx="6" fill="#23282f"/>`, { c: "h" })}
          ${d.g("slip", 110, 322, `<rect x="-80" y="-26" width="160" height="52" rx="8" fill="#eaf6ee" stroke="#2f8f6b" stroke-width="3"/>${d.text(-18, 7, "Payment", { size: 20, w: 800 })}${d.text(52, 9, "✓", { size: 30, w: 800, fill: "#2f8f6b" })}`, { c: "h slow" })}
          ${d.g("q", 390, 232, d.text(0, 0, "?", { size: 90, w: 800, fill: "#8a5a35" }), { c: "h" })}`,
        lines: [
          { say: "Later, the sheet shows some names twice. Three hundred and four orders are too many.", cap: "Later, the sheet shows some names twice. 304 orders are too many.", gap: 0.8, do: (s) => { s.show("mark", "n304"); } },
          { by: "shyam", say: "Is the payment company broken?", gap: 0.6, do: (s) => s.show("sh") },
          { say: "No. Every payment was correct. So why did people order twice?", gap: 1, do: (s) => { s.show("slip", "q"); s.move("slip", 80, 0); } },
        ] },
      { name: "How the shop works", draw: (d) => d.system({ buyers: [1, 2, "Buyers", "🧑", { c: "h" }], shop: [2, 2, "Shop", "🛍️", { c: "h" }], main: [4, 2, "Main database", "", { drum: true, w: 160, c: "h" }], copy: [4, 4, "Copy", "", { drum: true, c: "h" }] }, ["buyers>shop", "shop>main", "main>copy", "shop>copy"],
          d.sign("sec", 455, 246, "under 1 second", { size: 20, c: "h" })),
        lines: [
          { say: "A buyer orders. The shop writes the order into the main database.", gap: 0.5, do: (s) => { s.show("buyers", "shop", "main"); s.go("buyers", "main", { t: "order", ms: 1800, wait: 600 }); } },
          { say: "Reading makes a lot of work. So a copy of the database answers all the questions.", gap: 0.5, do: (s) => { s.show("copy"); s.go("shop", "copy", { t: "my orders?", wait: 1200 }); } },
          { say: "Every new order travels to the copy too. Normally, that takes less than a second.", gap: 0.5, do: (s) => { s.show("sec"); s.go("main", "copy", { t: "order", wait: 500 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${wall(d)}${four(d)}
          ${d.phone("sph", 92, 344, "", { s: 0.45, c: "h" })}
          ${d.g("bub", 0, 0, [[60, 118], [150, 84], [44, 60], [172, 126]].map(([x, y], k) => d.g("u" + k, x, y, `<rect x="-30" y="-18" width="60" height="34" rx="12" fill="#dff5e3" stroke="#2f8f6b" stroke-width="2"/><path d="M-10 16l-6 10l18 -10z" fill="#dff5e3"/>${d.text(0, 5, "Varun", { size: 16, w: 700 })}`, { c: "slow" })).join(""), { c: "h" })}
          ${d.g("laps", 0, 0, [92, 244, 396, 548].map((x) => d.laptop("l" + x, x, 352, "", { s: 0.45 })).join(""), { c: "h" })}
          ${d.g("clk", 510, 346, `<rect x="-112" y="-48" width="224" height="96" rx="10" fill="#39434f"/><rect x="-104" y="-40" width="208" height="80" rx="5" fill="#eef4fa"/>${d.wallClock(-50, -8, 12, 5, 0.75)}${d.wallClock(50, -8, 12, 4, 0.75)}${d.text(-50, 34, "Now", { size: 16, w: 800 })}${d.text(50, 34, "Copy", { size: 16, w: 800 })}`, { c: "h" })}`,
        lines: [
          { by: "ajay", say: "But why would anyone order twice on purpose?", gap: 0.8 },
          { by: "prabhu", say: "They didn't. We told them that they had not ordered.", gap: 0.8 },
          { by: "shyam", say: "Varun's manager says that Varun reads every message about him.", gap: 0.8, do: (s) => { s.show("sph", "bub"); s.cam(200, 190, 1.12); } },
          { by: "prabhu", say: "Tell him four engineers are reading them too.", gap: 0.8, do: (s) => { s.hide("sph"); s.show("laps"); s.cam(); [[32, 230], [94, 264], [352, 288], [376, 222]].forEach(([dx, dy], k) => s.move("u" + k, dx, dy)); } },
          { by: "bhavani", say: "The copy isn't broken. It shows the past. How old is its answer?", gap: 1, do: (s) => { s.hide("bub", "laps"); s.show("clk"); s.cam(470, 260, 1.4); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 5, "12:05, and buyers still see old answers"),
        lines: [
          { say: "Now you. The copy is eleven seconds behind. What do you do?", cap: "Now you. The copy is 11 seconds behind. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Every save waits until the copy has it too" },
            { l: "B", t: "The code checks a second time before it saves" },
            { l: "C", t: "Important questions go to the main database" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then every order gets slower, and if the copy stops, the shop stops. C is better: ask the main database when the answer must be right.",
            B: "Two taps at the same moment can both see \"no order\". C is better: ask the main database when the answer must be right.",
            C: { say: "Good choice! It costs the main database about nine percent of its power. And buyers see their orders at once.", cap: "Good choice! It costs the main database about 9% of its power. And buyers see their orders at once." } } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}<path d="M0 320H640V400H0Z" fill="#a8743f"/>
          ${paper(d, "main", 130, 196, "Main list")}${paper(d, "copy", 420, 196, "Copy")}
          ${d.g("clk", 420, 46, d.wallClock(0, 0, 12, 4, 1.1), { c: "" })}
          ${d.g("r1", 130, 208, `<rect x="-78" y="-20" width="156" height="36" rx="6" fill="#ffe89a"/>${d.text(0, 6, "Order: paid", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("r2", 420, 208, `<rect x="-78" y="-20" width="156" height="36" rx="6" fill="none" stroke="#8a6a3a" stroke-width="3" stroke-dasharray="6 6"/>`, { c: "h" })}
          ${d.g("queue", 0, 0, [0, 1, 2, 3, 4].map((k) => d.g("s" + k, 610, 110 + k * 44, `<rect x="-24" y="-17" width="48" height="34" rx="6" fill="#dbe7ee" stroke="#35617f" stroke-width="2"/>${d.text(0, 8, "?", { size: 22, w: 800 })}`, { c: "slow" })).join(""), { c: "h" })}
          ${d.g("pile", 0, 0, [0, 1, 2, 3].map((k) => `<rect x="${245 + k * 2}" y="${296 - k * 13}" width="58" height="16" rx="3" fill="#ffe3b8" stroke="#a96b22" stroke-width="2"/>`).join(""), { c: "h" })}
          ${d.g("ask", 130, 360, `<rect x="-84" y="-22" width="168" height="44" rx="10" fill="#fff"/>${d.text(0, 7, "Bought already?", { size: 19, w: 800 })}`, { c: "h slow" })}
          ${d.g("no", 420, 208, d.text(0, 8, "No", { size: 26, w: 800, fill: "#b0503a" }), { c: "h" })}
          ${d.g("b2", 0, 0, box(540, 362, 0.9) + box(605, 362, 0.9), { c: "h" })}
          ${d.g("prab", 0, 0, d.who("prabhu", 278, 290, 1), { c: "h" })}
          ${d.rule("A copy shows the past.", "Ask the main list when it matters.")}`,
        lines: [
          { say: "The copy had to answer eighteen thousand questions every second. So it had no time to learn.", cap: "The copy had to answer 18,000 questions a second. So it had no time to learn.", gap: 0.8, do: (s) => { s.show("queue", "pile"); [0, 1, 2, 3, 4].forEach((k) => s.move("s" + k, -74, 0)); } },
          { say: "The buyer's order was in the main list. The copy didn't know it yet.", gap: 0.8, do: (s) => { s.hide("queue", "pile"); s.show("r1", "r2"); } },
          { say: "So the shop asked the copy: did she buy already? The copy said no.", gap: 0.8, do: (s) => { s.show("ask"); s.move("ask", 290, 0); s.show("no", "b2"); } },
          { by: "prabhu", say: "The copy didn't lie. It told the truth about eleven seconds ago.", cap: "The copy didn't lie. It told the truth about 11 seconds ago.", gap: 0.8, do: (s) => { s.hide("ask", "b2", "main", "r1"); s.show("prab"); s.on("clk", "hot"); s.cam(360, 180, 1.2); } },
          { say: "A copy shows the past. Ask the main list when it matters.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ buyers: [1, 2, "Buyers", "🧑"], shop: [2, 2, "Shop", "🛍️"], main: [4, 2, "Main database", "", { drum: true, w: 160, fill: "#ffd54a" }], copy: [4, 4, "Copy", "", { drum: true }] }, ["buyers>shop", "shop>main", "main>copy", "shop>copy"], `
          ${d.sign("one", 530, 238, "One person, one pair", { size: 16 })}
          ${d.wire("pr", 388, 70, 500, 140, "h")}${d.sign("price", 300, 62, "The price: more work here", { size: 20 })}
          ${d.g("tab", 420, 330, `<rect x="-42" y="-30" width="84" height="60" rx="5" fill="#fffdf6"/><path d="M-42 -10H42M-42 10H42M-14 -30V30" stroke="#8a9bb0" stroke-width="2"/>`, { c: "h" })}
          ${d.then("Before: 304 double orders", "Now: 0 double orders", 56)}`),
        lines: [
          { say: "Now important questions go to the main database. Product pages may still use the copy.", gap: 0.5, do: (s) => { s.go("shop", "main", { t: "my orders?" }); s.go("shop", "copy", { t: "product page", wait: 1800 }); } },
          { say: "And the database itself allows only one pair per person. A second try is refused.", gap: 0.8, do: (s) => { s.show("one"); s.send([[244, 158], [480, 158]], { t: "order", stop: true, wait: 700 }); } },
          { say: "The price: the main database works more, and there's one more table to look after.", gap: 0.8, do: (s) => { s.show("pr", "price", "tab"); } },
          { say: "In the big test, two thousand pairs go to two thousand different people.", cap: "In the big test, 2,000 pairs go to 2,000 different people.", gap: 0.8, do: (s) => { s.hide("price", "pr", "tab"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "A copy is always a little old.", "Choose which answers must be right.", "Let the database guard the rule.", `
          <path d="M22 318V130Q104 60 186 130V318" stroke="#8a5a35" stroke-width="12" fill="none"/>${[[22, 130], [58, 100], [104, 92], [150, 100], [186, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#e9932f"/>`).join("")}
          ${aunt(d, 104, 232)}${d.g("sw1", 62, 326, box(0, 0, 0.9))}${d.g("sw2", 148, 326, box(0, 0, 0.9), { c: "slow" })}`),
        lines: [
          { by: "prabhu", say: "A copy is always a little old.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So choose which answers must be right. And let the database guard the rule.", gap: 1.1, do: (s) => s.show("l2", "l3") },
          { by: "ajay", say: "And the aunt? Does she give the second box back?", gap: 1, do: (s) => { s.on("aunt", "talk"); s.move("sw2", -44, -66); s.hide("sw2"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
