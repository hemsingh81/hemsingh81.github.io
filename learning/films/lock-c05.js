/* The film of Case 5 of The Security Case Files: the bookshop where a horse blinked */
(() => {
  const T = window.LabFilm.team;
  const BOOK = ["#b5563f", "#3d6f8e", "#4f7a55", "#c9973a", "#7d5a94", "#2f7f7c"];
  const shelves = () => [0, 1, 2, 3].map((r) => `<rect x="14" y="${182 + r * 58}" width="460" height="8" fill="#6b4a36"/>` + Array.from({ length: 22 }, (_, k) => { const h = 34 + ((k * 7 + r * 5) % 13); return `<rect x="${22 + k * 20}" y="${182 + r * 58 - h}" width="17" height="${h}" rx="2" fill="${BOOK[(k + r * 2) % 6]}" opacity=".85"/>`; }).join("")).join("");
  const tag = (d, id, x, t, c = "", fill = "#fffaf0") => d.g(id, x, 262, `<rect x="-34" y="-78" width="68" height="62" rx="4" fill="#3d6f8e"/><rect x="-26" y="-68" width="52" height="8" fill="#ffffff55"/><rect x="-48" y="-12" width="96" height="34" rx="8" fill="${fill}"/>${d.text(0, 12, t, { size: 19, w: 800 })}`, { c });
  const pot = (d, id, x, y, opened = false, s = 1) => d.g(id, x, y, `<path d="M-50 -34H50V14Q50 30 30 30H-30Q-50 30 -50 14Z" fill="#aab6c2"/><path d="M-50 -34H50V14Q50 30 30 30H-30Q-50 30 -50 14Z" fill="url(#fl-cloth)"/><path d="M-64 -22h14M50 -22h14" stroke="#7b8794" stroke-width="9" stroke-linecap="round"/>${opened ? `<ellipse cy="-34" rx="50" ry="11" fill="#b8431f"/><path d="M-22 -50q-12 -16 0 -30M4 -52q-12 -16 0 -30M28 -50q-12 -16 0 -30" stroke="#ffffffcc" stroke-width="5" fill="none" stroke-linecap="round"/>` : `<ellipse cy="-35" rx="54" ry="11" fill="#c8d1da"/><circle cy="-49" r="8" fill="#56657a"/>`}`, { s });
  const horse = (d, id = "") => `<path d="M-30 50Q-34 10 -16 -20L-22 -46L-6 -32Q2 -36 10 -32L22 -48L22 -22Q44 2 46 30Q44 46 28 44Q14 40 8 26Q4 40 6 50Z" fill="#a9693a"/><path d="M-16 -20Q-38 -4 -36 34" stroke="#4a2c18" stroke-width="10" fill="none" stroke-linecap="round"/><ellipse cx="32" cy="34" rx="14" ry="11" fill="#d9a87a"/><circle cx="31" cy="33" r="2.5" fill="#3a2416"/>${d.g("open" + id, 12, -8, `<circle r="7" fill="#fff"/><circle cx="1" r="4" fill="#24140d"/>`)}${d.g("shut" + id, 12, -8, `<path d="M-8 0q8 7 16 0" stroke="#24140d" stroke-width="3.500" fill="none" stroke-linecap="round"/>`, { c: "h" })}`;
  const chilli = `<path d="M-6 -14Q18 -12 14 18Q12 32 -4 40Q6 20 -2 8Q-14 -2 -6 -14Z" fill="#d2342b"/><path d="M-6 -14q-2 -12 8 -14" stroke="#3f7a3a" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  const sys = (d, extra) => d.system({ vis: [1, 2, "Visitors"], web: [2, 2, "Website"], db: [4, 2, "Database", "", { drum: true }], stk: [4, 3, "Stock list"] }, ["vis>web", "web>db", "web>stk"], extra);
  const V = [92, 158], W = [244, 158], D = [548, 158];
  const card = (d, id, x, inner) => d.g(id, x, 160, `<rect x="-86" y="-100" width="172" height="200" rx="14" fill="#fffdf6" stroke="#d9c9a0" stroke-width="3"/>${inner}`);

  window.LabFilm.films["lock-c05"] = {
    title: "The bookshop where a horse blinked",
    cast: { ...T },
    scenes: [
      { name: "The bookshop", draw: (d) => `<rect width="640" height="400" fill="#232747"/>${shelves()}<path d="M560 96V150" stroke="#7a4b2a" stroke-width="5"/><circle cx="560" cy="150" r="62" fill="#ffe9a822"/><path d="M536 152Q560 112 584 152Z" fill="#e8a33d"/>
          <path d="M516 320H616M530 320L522 400M602 320L610 400" stroke="#8a5a35" stroke-width="10" fill="none"/><ellipse cx="566" cy="296" rx="44" ry="24" fill="#c98a4b"/><circle cx="534" cy="286" r="22" fill="#d99a5a"/><path d="M516 274l2 -20l14 12ZM540 265l14 -12l2 22Z" fill="#d99a5a"/><path d="M606 300q16 -8 6 -26" stroke="#c98a4b" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M522 286q6 5 12 0" stroke="#3a2416" stroke-width="3" fill="none"/>
          ${d.g("eye", 546, 285, `<circle r="6" fill="#e9f26a"/><path d="M0 -5V5" stroke="#24140d" stroke-width="3"/>`, { c: "h" })}<path d="M540 285q6 5 12 0" stroke="#3a2416" stroke-width="3" fill="none"/>${d.g("eye2", 546, 285, `<circle r="6" fill="#e9f26a"/><path d="M0 -5V5" stroke="#24140d" stroke-width="3"/>`, { c: "h" })}
          ${d.g("tt", 0, 0, d.text(320, 46, "The bookshop", { size: 40, w: 800, fill: "#fff" }) + d.text(320, 92, "where a horse blinked", { size: 40, w: 800, fill: "#ffd54a" }))}
          ${[0, 1, 2].map((k) => tag(d, "a" + k, 110 + k * 130, "2,150") + tag(d, "b" + k, 110 + k * 130, "1 rupee", "h", "#ffd54a")).join("")}`,
        lines: [
          { say: "Night in an online bookshop. More than a million books, and everybody sleeps.", cap: "Night in an online bookshop. 1.2 million books, and everybody sleeps.", gap: 0.5 },
          { say: "Then, in one second, three hundred and eighteen books cost one rupee.", cap: "Then, in one second, 318 books cost 1 rupee.", gap: 1, do: (s) => { s.hide("a0", "a1", "a2"); s.show("b0", "b1", "b2", "eye2"); } },
        ] },
      { name: "A present?", draw: (d) => `${d.tala()}${d.who("gopinath", 130, 262, 1.3)}${d.who("somnath", 510, 262, 1.3)}${d.table()}${pot(d, "pot", 530, 336)}
          ${d.g("gift", 320, 250, `<rect x="-52" y="-70" width="104" height="132" rx="6" fill="#7a4b2a"/><path d="M-40 -58V50" stroke="#d9b45a" stroke-width="4"/><path d="M-52 4H52M10 -70V62" stroke="#e5484d" stroke-width="10"/><path d="M10 -70q-34 -28 -28 -4q6 12 28 4q34 -28 28 -4q-6 12 -28 4" fill="#e5484d"/><rect x="-48" y="70" width="96" height="32" rx="8" fill="#ffd54a"/>${d.text(0, 93, "1 rupee", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.laptop("lap", 320, 250, `<g transform="translate(-4 4) scale(.95)">${horse(d)}</g>`, { c: "h", glass: "#dbeed8", s: 1.15 })}`,
        lines: [
          { say: "On Monday, the founder calls. Gopinath looks as if he's read all night.", gap: 0.5, do: (s) => s.look("gopinath", 1.5) },
          { by: "gopinath", say: "I sold a signed first edition, for one rupee! My packer asked: is this a present?", gap: 0.7, do: (s) => { s.cam(); s.show("gift"); } },
          { by: "gopinath", say: "And in a review, a horse blinks at my readers.", gap: 0.8, do: (s) => { s.hide("gift", "open"); s.show("lap", "shut"); s.cam(320, 250, 1.35); } },
          { by: "somnath", say: "A genius has your password!", gap: 0.7, do: (s) => { s.hide("lap"); s.look("somnath", 1.5); } },
          { by: "gopinath", say: "Nobody used my password. I was at a wedding.", gap: 0.8, do: (s) => s.look("gopinath", 1.5) },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3d3cf", "#c4a9a1", { sky: "#bfe0f2" })}
          ${card(d, "c1", 122, `<rect x="-38" y="-76" width="76" height="104" rx="5" fill="#3d6f8e"/><rect x="-26" y="-62" width="52" height="10" fill="#ffffff66"/>${d.text(0, 72, "1 rupee", { size: 28, w: 800 })}`)}
          ${card(d, "c2", 320, `<g transform="translate(-6 0) scale(1.25)">${horse(d)}</g>`)}
          ${card(d, "c3", 518, `<rect x="-58" y="-82" width="116" height="164" rx="6" fill="#4f7a55"/>${["4821 0937", "7710 5528", "1093 6642", "8834 2071", "5509 1183"].map((n, k) => d.text(0, -48 + k * 28, n, { size: 19, w: 800, fill: "#fff" })).join("")}`)}
          ${d.sign("who", 320, 350, "Who gave the orders?", { fill: "#ffd54a", size: 28 })}`,
        lines: [
          { say: "Cheap books, a horse, and a book cover that shows secret numbers.", gap: 0.6, do: (s) => { s.move("c1", 0, -6, 1.06); s.move("c2", 0, -6, 1.06); s.move("c3", 0, -6, 1.06); } },
          { say: "No stolen password, and no broken machine. So who gave the orders?", gap: 1, do: (s) => { s.hide("open"); s.show("shut", "who"); } },
        ] },
      { name: "How the shop works", draw: (d) => sys(d, d.sign("one", 244, 310, "1 account, all rights", { fill: "#ffd54a", size: 21 })),
        lines: [
          { say: "Visitors type a name. The website puts it into a question for the database.", gap: 0.5, do: (s) => { s.send([V, W], { t: "name", ms: 1200 }); s.send([W, D], { t: "question", wait: 1900, ms: 1200 }); } },
          { say: "Readers write reviews, and the website shows them to everybody.", gap: 0.5, do: (s) => { s.send([V, W], { t: "review", ms: 1100 }); s.send([W, V], { t: "review", fill: "#c9f2d6", wait: 1800, ms: 1100 }); } },
          { say: "Sellers send a link, and the website fetches the cover picture.", gap: 0.5, do: (s) => { s.send([V, W], { t: "link", ms: 1100 }); s.on("web", "hot"); s.send([W, [548, 246], W], { t: "cover", fill: "#c9e2ff", wait: 1600 }); } },
          { say: "One account does all this. It may change everything.", gap: 0.8, do: (s) => { s.off("web", "hot"); s.show("one"); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.tala()}${d.who("padmaja", 92, 262, 1.1)}${d.who("trivikram", 244, 262, 1.1)}${d.who("kalindi", 396, 262, 1.1)}${d.who("gopinath", 548, 262, 1.1)}${d.table()}${pot(d, "pot", 320, 354, false, 0.8)}
          ${d.sign("board", 320, 70, "318 prices: by the website", { fill: "#ffd54a", size: 24 })}
          ${d.laptop("lap", 320, 72, d.g("field", 0, 0, `<rect x="-82" y="-26" width="164" height="40" rx="8" fill="#fff"/>${d.text(0, 2, "D'Souza", { size: 22, w: 800 })}`) + d.g("err", 0, 38, `<rect x="-60" y="-16" width="120" height="30" rx="7" fill="#ffb3b5"/>${d.text(0, 6, "Error", { size: 19, w: 800 })}`, { c: "h" }), { s: 0.85, c: "h" })}`,
        lines: [
          { by: "padmaja", say: "Friday's update brought new colours. May I delete the colours?", gap: 0.6, do: (s) => s.look("padmaja", 1.4) },
          { by: "trivikram", say: "The website's own account changed the prices.", gap: 0.7, do: (s) => { s.cam(); s.show("board"); } },
          { by: "kalindi", say: "May I search for one author, please? D'Souza.", gap: 0.5, do: (s) => { s.hide("board"); s.show("lap"); } },
          { by: "gopinath", say: "Oh, that never works. It's an old bug.", gap: 0.7, do: (s) => { s.show("err"); s.cam(430, 170, 1.25); } },
          { by: "kalindi", say: "How interesting.", gap: 1, do: (s) => { s.hide("lap"); s.look("kalindi", 1.6); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 10, "11:10, and the shop is open"),
        lines: [
          { say: "Now you. The shop is open, and people search, read and order. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Switch the web firewall to \"block\", with all its rules" },
            { l: "B", t: "Bring back Saturday's database, with all the right prices" },
            { l: "C", t: "Save the logs, close the three features, and take the right to change prices away from the website" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It helps a little, and you'd trust it a lot. The horse is already inside, and Mr D'Souza would be blocked. C is better: close the three features, and take away the right to change prices.",
            B: "The hole stays open, so the prices could change again tonight. You'd also lose a day and a half of orders. C is better: close the three features, and take away the right to change prices.",
            C: { say: "Good choice! It takes forty minutes. After that, nobody can change a price through the website, whatever they type.", cap: "Good choice! It takes 40 minutes. After that, nobody can change a price through the website, whatever they type." } } },
        ] },
      { name: "The cause", draw: (d) => `${d.tala()}${d.g("team", 0, 0, d.who("trivikram", 110, 262, 1.2) + d.who("somnath", 320, 262, 1.2) + d.who("damayanti", 530, 262, 1.2) + d.g("ears", 110, 262, `<g fill="#e5484d" opacity=".8"><circle cx="-39" cy="-82" r="9"/><circle cx="39" cy="-82" r="9"/></g>`, { c: "h" }) + d.table()
            + [185, 320, 455].map((x) => `<ellipse cx="${x}" cy="362" rx="38" ry="10" fill="#fffdf6"/><ellipse cx="${x}" cy="360" rx="22" ry="5" fill="#c9732f"/>`).join("") + pot(d, "pot", 250, 330, true, 0.75)
            + d.g("milk", 90, 346, `<path d="M-16 -26H16L12 24H-12Z" fill="#e8f2f8" opacity=".9"/><path d="M-13 -12H13L11 21H-11Z" fill="#fff"/>`, { c: "h" }))}
          ${d.g("book", 320, 258, `<path d="M-132 -52Q-66 -66 0 -52Q66 -66 132 -52V58Q66 44 0 58Q-66 44 -132 58Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M0 -52V58M-112 -26H-24M-112 -6H-30M-112 14H-40" stroke="#c4ccd3" stroke-width="4"/>${d.text(66, -16, "1 chilli", { size: 22, w: 800 })}${d.g("pen", 66, 20, d.text(0, 0, "Now add 11 more", { size: 16, w: 600, fill: "#7b8794" }) + `<path d="M-60 9q30 6 60 0t58 -2" stroke="#9aa4ae" stroke-width="2" fill="none"/>`, { c: "h" })}`, { c: "h" })}
          ${d.g("flow", 0, 0, d.drum("db", 320, 300, "Database", { w: 160 }), { c: "h" })}
          ${d.g("strip", 320, 130, `<rect x="-290" y="-34" width="290" height="68" fill="#cfe2ff"/><rect x="0" y="-34" width="290" height="68" fill="#eceae4"/>${d.text(-145, 9, "Order from the shop", { size: 26, w: 800 })}<g font-style="italic">${d.text(145, 9, "Text from outside", { size: 26, w: 600, fill: "#59616d" })}</g>`, { c: "h slow" })}
          ${d.rule("Text from outside must stay text.", "Never let it become an order.")}`,
        lines: [
          { say: "Lunch! Somnath has cooked. Trivikram's ears turn red.", gap: 0.7, do: (s) => { s.show("ears", "milk"); s.cam(200, 230, 1.3); } },
          { by: "somnath", say: "Twelve chillies. The book says so!", gap: 0.8, do: (s) => { s.cam(); s.show("book"); } },
          { by: "damayanti", say: "The cook wrote: one chilli. Who wrote the pencil line?", gap: 0.8, do: (s) => { s.show("pen"); s.cam(330, 260, 1.6); } },
          { say: "The shop did the same. It mixed strangers' text into its own orders, and the machine obeyed both.", gap: 0.8, do: (s) => { s.cam(); s.hide("team", "book"); s.show("flow", "strip"); s.move("strip", 0, 90, 0.75); } },
          { say: "Text from outside must stay text. Never let it become an order.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.then("Before: 46 tables", "Now: 0 tables", 355)}${d.sign("price", 320, 355, "The price: no bold letters", { fill: "#ffd54a", size: 23 })}`),
        lines: [
          { say: "Now outside text travels in its own closed box. The database reads it, and never obeys it.", gap: 0.5, do: (s) => s.send([V, W, D], { t: "📦 name", fill: "#e7cc92", wait: 500, ms: 1400 }) },
          { say: "Reviews are only shown as text, and the website fetches from known places only.", gap: 0.6, do: (s) => { s.on("web-stk", "dead"); s.send([W, V], { t: "Aa text", fill: "#fff", wait: 500, ms: 1300 }); } },
          { say: "The search account can't change any table. Before, it was all forty-six.", gap: 0.8, do: (s) => { s.on("db", "hot"); s.show("before", "after"); } },
          { say: "The price: bold letters were gone, and twenty-six sellers complained.", cap: "The price: bold letters were gone, and 26 sellers complained.", gap: 0.8, do: (s) => { s.off("db", "hot"); s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "Ask who wrote it", "Orders and values: apart", "D'Souza: 12 books found", `${d.g("red", 105, 156, chilli, { c: "slow" })}${pot(d, "pot", 105, 288, false, 1.3)}`),
        lines: [
          { by: "damayanti", say: "Read what's on the page. Then ask who wrote it.", gap: 0.7, do: (s) => s.show("l1") },
          { say: "Keep orders and values apart, and give each account few rights.", gap: 0.7, do: (s) => s.show("l2") },
          { say: "Mr D'Souza is found at last. And Somnath cooks with one chilli.", gap: 0.8, do: (s) => { s.show("l3"); s.move("red", 0, 112, 0.8); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.05) },
        ] },
    ],
  };
})();
