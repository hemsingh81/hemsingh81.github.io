/* The film of the flash sale case: ten thousand pairs, five million people, and the hoodies that don't exist */
(() => {
  // new people go through LabFilm.people, so d.who and d.talk can draw them
  const T = window.LabFilm.people({
    tanvi: ["w5", "Tanvi, database engineer", { style: "plait", glasses: true, bindi: true, hair: "#1f1b1a", cloth: "#2f8f6b", skin: "#bd8050" }],
    nikhil: ["m8", "Nikhil, keeps the site running", { style: "short", hair: "#1f1b1a", beard: "#2a211d", cloth: "#2f5d8c", skin: "#a96b3d" }],
  });
  T.nikhil.color = "#a8dfff";
  const room = (d, extra = "") => d.room("#e4e8f0", "#b6c0d2", { extra });
  const BODY = "M-12 12Q-30 16 -36 40L-42 86L-28 90L-24 58V104H24V58L28 90L42 86L36 40Q30 16 12 12Q0 26 -12 12Z";
  const hanger = `<path d="M0 8V0q0-8 7-6M-30 20L0 8L30 20" stroke="#5a6472" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  const hoodie = (col) => `${hanger}<path d="${BODY}" fill="${col}"/><path d="${BODY}" fill="url(#fl-cloth)"/><path d="M-12 12Q0 44 12 12M-14 74h28l6 18h-40z" stroke="#0004" stroke-width="2.5" fill="none"/>`;
  const ghost = `${hanger}<path d="${BODY}" fill="#ffffff55" stroke="#46586a" stroke-width="3" stroke-dasharray="6 6"/>`;
  const rail = (x1, x2, y) => `<path d="M${x1} ${y}H${x2}M${x1 + 8} ${y}V330M${x2 - 8} ${y}V330" stroke="#7d8898" stroke-width="7" stroke-linecap="round"/>`;
  const shoe = `<path d="M-52 10V-18Q-38 -26 -28 -12Q-16 -2 -2 -18L28 -2Q56 2 56 14V18H-52Z" fill="#e2703a"/><path d="M-52 14H57V22Q57 28 50 28H-46Q-52 28 -52 22Z" fill="#fffdf6" stroke="#0003"/><path d="M-4 -12l12 6M6 -16l12 9" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M-40 4Q-10 14 30 6" stroke="#fff8" stroke-width="4" fill="none"/>`;
  const shoebox = (d, label = "") => `<rect x="-52" y="-40" width="104" height="44" rx="4" fill="#c48d4c"/><rect x="-57" y="-50" width="114" height="14" rx="4" fill="#d8a566"/>${label ? d.text(0, -10, label, { size: 17, w: 800, fill: "#3a2b08" }) : ""}`;
  const tiny = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-10 30Q-10 4 0 4Q10 4 10 30Z" fill="${["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94"][k % 4]}"/><circle cy="-5" r="8" fill="#b97a4b"/><path d="M-8 -7Q0 -18 8 -7Z" fill="#1f1b1a"/><rect x="4" y="7" width="8" height="13" rx="2" fill="#cfe6ff"/></g>`;
  const server = `<rect x="-24" y="-26" width="48" height="26" rx="4" fill="#46586a"/><path d="M-16 -17h22M-16 -9h22" stroke="#2c3947" stroke-width="3"/><circle cx="14" cy="-13" r="3.500" fill="#7df0a8"/>`;
  const envelope = `<rect x="-34" y="-22" width="68" height="44" rx="5" fill="#fffdf6" stroke="#46586a" stroke-width="2.500"/><path d="M-32 -19L0 6L32 -19" stroke="#46586a" stroke-width="2.500" fill="none"/>`;
  const phoneOld = (d, l1, l2) => `<rect x="-52" y="-62" width="104" height="124" rx="14" fill="#4d5661"/><rect x="-43" y="-50" width="86" height="76" rx="5" fill="#eef4fa"/>${d.text(0, -18, l1, { size: 19, w: 800 })}${d.text(0, 8, l2, { size: 19, w: 800 })}<g fill="#cfd6df">${[-26, 0, 26].map((x) => `<circle cx="${x}" cy="44" r="7"/>`).join("")}</g>`;

  window.LabFilm.films["sd-case-flash-sale"] = { title: "Ten thousand pairs, five million people", cast: { ...T },
    scenes: [
      { name: "One pair", draw: (d) => `<rect width="640" height="400" fill="#1c2140"/><path d="M0 250C90 130 190 96 320 100C450 96 560 140 640 230V400H0Z" fill="#283266"/>
          ${Array.from({ length: 300 }, (_, k) => { const x = (k * 151) % 636 + 2, top = 108 + Math.pow((x - 320) / 320, 2) * 120, y = top + (k * 67) % (330 - top); return `<rect x="${x}" y="${Math.round(y)}" width="4" height="7" rx="1.500" fill="${["#cfe6ff", "#ffe9b0", "#a9ecc4"][k % 3]}" opacity="${0.45 + (k % 5) * 0.1}"/>`; }).join("")}
          <path d="M0 340H640V400H0Z" fill="#141833"/><ellipse cx="320" cy="338" rx="120" ry="24" fill="#ffd98a" fill-opacity=".3"/><path d="M252 300H388L374 344H266Z" fill="#8c97a6"/><ellipse cx="320" cy="300" rx="68" ry="12" fill="#dfe8f5"/>
          ${d.g("one", 320, 254, shoe, { s: 1.55 })}
          ${d.num("n", 320, 66, "500", "people for one pair", { c: "" })}`,
        lines: [{ say: "One pair of shoes. And for each pair, five hundred people.", cap: "One pair of shoes. And for each pair, 500 people.", gap: 0.8 }] },
      { name: "The empty hangers", draw: (d) => `${room(d)}
          ${d.g("clock", 204, 58, `${d.clockFace(0, 0, 32, "#46586a", 0).replace('class="hands"', 'class="nohands" transform="rotate(60)"')}${d.text(0, 56, "09:10", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("screen", 330, 70, `<rect x="-90" y="-52" width="180" height="104" rx="8" fill="#20303f" stroke="#46586a" stroke-width="6"/><path d="M-76 32L-28 26L-6 -26H76" stroke="#ff9f7a" stroke-width="5" fill="none" stroke-linejoin="round"/>${d.text(34, 6, "18:00:04", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${rail(172, 476, 150)}${[224, 291, 358].map((x, k) => d.g("h" + k, x, 154, hoodie(["#7d5a94", "#2f7f7c", "#a6583c"][k]))).join("")}${d.g("empty", 434, 154, hanger)}${d.g("ghost", 434, 154, ghost, { c: "h" })}
          ${d.who("ira", 86, 262, 1.2)}${d.who("tanvi", 556, 262, 1.2)}${d.table()}${d.cups(150, 470)}
          ${d.sign("over", 300, 352, "837 of 800", { fill: "#fff1cf", size: 30 })}`,
        lines: [
          { say: "It's Monday morning. Ira talks about last month's sale of hoodies.", do: (s) => { s.show("clock"); s.cam(300, 200, 1.08); } },
          { by: "ira", say: "We had eight hundred hoodies. We sold eight hundred and thirty-seven.", cap: "We had 800 hoodies. We sold 837.", gap: 0.8, do: (s) => { s.cam(300, 230, 1.08); s.show("over"); } },
          { by: "tanvi", say: "I wrote to thirty-seven people. Dear customer, your hoodie doesn't exist.", cap: "I wrote to 37 people. “Dear customer, your hoodie doesn't exist.”", gap: 0.9, do: (s) => { s.hide("over", "empty"); s.cam(370, 220, 1.15); s.show("ghost"); s.on("ghost", "shake"); } },
          { say: "And the site stopped, four seconds after the start.", cap: "And the site stopped, 4 seconds after the start.", do: (s) => { s.off("ghost", "shake"); s.cam(330, 180, 1.06); s.show("screen"); } },
        ] },
      { name: "The big news", draw: (d) => `${room(d, `<path d="M376 116H484" stroke="#7d8898" stroke-width="7" stroke-linecap="round"/>`)}${d.g("ghost", 430, 120, ghost)}
          ${d.who("ishaan", 106, 262, 1.25, { c: "h" })}${d.who("ira", 544, 262, 1.25)}${d.table()}
          ${d.g("sneak", 270, 340, shoe)}${d.g("sbox", 270, 366, shoebox(d), { c: "h" })}
          ${d.num("pairs", 270, 96, "10,000", "pairs, in 3 weeks")}`,
        lines: [
          { by: "ishaan", say: "I've signed something bigger! Ten thousand pairs of sneakers. In three weeks!", cap: "I've signed something bigger! 10,000 pairs of sneakers. In 3 weeks!", gap: 0.8, do: (s) => { s.show("ishaan", "sbox", "pairs"); s.move("sneak", 0, -116, 1.3); s.cam(); } },
          { say: "Ten thousand orders are easy. So why did only eight hundred hoodies stop the site?", cap: "10,000 orders are easy. So why did only 800 hoodies stop the site?", gap: 1, do: (s) => { s.hide("pairs"); s.cam(400, 180, 1.2); s.on("ghost", "shake"); } },
        ] },
      { name: "How the sale works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 172, 140, 260, 140, "h")}${d.wire("w2", 400, 140, 482, 140, "h")}${d.wire("w3", 330, 168, 330, 282, "h")}
          ${d.node("shoppers", 100, 140, "Shoppers", { icon: "📱", w: 144, c: "h" })}${d.node("shop", 330, 140, "Shop", { icon: "🛍️", w: 134, c: "h" })}${d.node("stock", 550, 140, "Stock", { icon: "👟", w: 134, c: "h" })}${d.node("pay", 330, 310, "Payment", { icon: "💳", w: 144, c: "h" })}
          ${d.sign("six", 330, 62, "18:00", { fill: "#ffd54a", size: 26 })}`,
        lines: [
          { say: "At six in the evening, the Buy button opens.", do: (s) => { s.show("shoppers", "w1", "shop", "six"); } },
          { say: "The shop checks the stock. Then it takes one away, and asks for the money.", do: (s) => { s.show("w2", "stock", "w3", "pay"); s.send([[330, 140], [550, 140]], { t: "one left?", wait: 500, ms: 900 }); s.send([[330, 140], [550, 140]], { t: "minus 1", fill: "#ffc1b8", wait: 2000, ms: 900 }); s.send([[330, 140], [330, 310]], { t: "pay", fill: "#c9f2d6", wait: 3500, ms: 900 }); } },
          { say: "When the page is slow, people press again. And again.", gap: 0.7, do: (s) => { [0, 800, 1400, 1850, 2200, 2500, 2750, 2950].forEach((w) => s.send([[100, 140], [330, 140]], { t: "Buy", wait: w })); s.on("shop", "hot"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["ishaan", "nikhil", "ira", "tanvi"], { tea: false, extra: `
          ${d.g("sbox", 168, 368, shoebox(d))}
          ${d.g("servers", 320, 356, `${[[-52, 0], [0, 0], [52, 0], [-26, -28], [26, -28], [0, -56]].map(([x, y]) => `<g transform="translate(${x} ${y})">${server}</g>`).join("")}`, { c: "h" })}
          ${d.g("bars", 48, 2, `<rect x="100" y="6" width="440" height="134" rx="14" fill="#fffdf6"/>${d.bars("in", 124, 30, 390, [["Pairs", 10000, "10,000", "#e2703a"], ["People", 5000000, "5 million", "#8fc1ff"]], { c: "", ink: "#22303c" })}`, { s: 0.85, c: "h" })}
          ${d.sign("slow", 472, 356, "Please be slow", { size: 20 })}
          ${d.g("wall", 320, 66, `<rect x="-132" y="-66" width="264" height="128" rx="10" fill="#dbe9f7" stroke="#46586a" stroke-width="7"/>${d.person("kid", -62, 22, { style: "curly", cloth: "#c23b3b", s: 0.55 })}<g transform="translate(14 -10) scale(.55)">${phoneOld(d, "", "")}</g>${d.text(46, 40, "Kunal, Pune", { size: 18, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "ishaan", say: "Let's just buy more servers!", do: (s) => { s.cam(300, 240, 1.08); s.show("servers"); } },
          { by: "nikhil", say: "For five million people in one second? Your sneaker money would be gone.", cap: "For 5 million people in one second? Your sneaker money would be gone.", gap: 0.9, do: (s) => { s.hide("servers"); s.cam(); s.show("bars"); } },
          { by: "tanvi", say: "We could ask everybody to please be slow.", gap: 0.8, do: (s) => { s.hide("bars"); s.show("slow"); s.cam(380, 240, 1.12); } },
          { by: "ira", say: "Think of a teenager with a slow phone. How does he get the same chance?", gap: 0.9, do: (s) => { s.hide("slow"); s.cam(); s.show("wall"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 10, "Monday, 09:10. Three weeks to the sale"),
        lines: [
          { say: "Now you. Five million people want to be first. Who may go in?", cap: "Now you. 5 million people want to be first. Who may go in?", gap: 0.2, ask: [
            { l: "A", t: "The first to press Buy at 18:00" },
            { l: "B", t: "Everybody who joins before 18:00 gets a random place" },
            { l: "C", t: "A queue, in the order in which people join" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then fast networks and robots win, and everybody clicks in the same moment. B is better: draw lots, so nobody needs to hurry.",
            B: "Good choice! A slow phone has the same chance as a fast one. And there's no reason to run.",
            C: { say: "It sounds fair. But then everybody runs at a quarter to six, when the queue opens. B is better: draw lots, so nobody needs to hurry.", cap: "It sounds fair. But then everybody runs at 17:45, when the queue opens. B is better: draw lots, so nobody needs to hurry." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#cfd8e8"/><path d="M0 330H640V400H0Z" fill="#98a4b8"/>
          ${d.g("shopb", 420, 0, `<rect x="-184" y="60" width="388" height="270" fill="#e9dccb"/><path d="M-196 66L-168 30H188L216 66Z" fill="#a6583c"/><rect x="-168" y="190" width="54" height="140" rx="4" fill="#5a3f33"/><circle cx="-124" cy="262" r="4" fill="#f1cf6a"/><rect x="-96" y="86" width="284" height="220" rx="8" fill="#fff8e8" stroke="#7a4b2a" stroke-width="7"/>`)}
          <path d="M360 126H500" stroke="#7d8898" stroke-width="6" stroke-linecap="round"/>
          ${d.g("ghost", 468, 130, ghost, { c: "h" })}${d.g("real", 430, 130, `${hoodie("#2f7f7c")}<g data-id="tag"><rect x="-34" y="62" width="68" height="28" rx="6" fill="#ffd54a"/>${d.text(0, 82, "1 left", { size: 18, w: 800 })}</g>`)}
          ${d.g("env", 468, 262, envelope, { c: "h" })}
          ${d.who("kumud", 364, 270, 0.72, { c: "h" })}${d.who("subhash", 558, 270, 0.72, { c: "h" })}
          ${d.bubble("say1", 372, 152, "1 left!")}${d.bubble("say2", 548, 152, "1 left!")}
          ${d.g("crowd", 0, 0, Array.from({ length: 24 }, (_, k) => tiny(22 + (k % 6) * 30 + (k % 2) * 6, 250 + Math.floor(k / 6) * 28, k + Math.floor(k / 6))).join(""), { c: "slow" })}
          ${d.rule("Speed shouldn't win.", "Check and take in one step.")}`,
        lines: [
          { say: "Everybody ran to one door, in the same second. The shop couldn't move.", do: (s) => { s.move("crowd", 90, 0); s.move("shopb", 8, 0); } },
          { by: "tanvi", say: "And inside, two people read one left at the same time.", cap: "And inside, two people read “one left” at the same time.", gap: 0.7, do: (s) => { s.cam(450, 210, 1.4); s.show("kumud", "subhash", "say1", "say2"); } },
          { by: "tanvi", say: "Both bought it. One got a hoodie. The other got my letter.", gap: 0.9, do: (s) => { s.hide("say1", "say2", "tag"); s.move("real", -66, 0); s.show("ghost", "env"); } },
          { say: "Speed shouldn't win. Check and take must be one step.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 154, 140, 180, 140)}${d.wire("w2", 354, 140, 376, 140)}${d.wire("w3", 436, 168, 436, 252)}
          ${d.node("shoppers", 82, 140, "Shoppers", { icon: "📱", w: 144 })}${d.node("wait", 267, 140, "Waiting room", { icon: "🎫", w: 174, fill: "#ffd54a", c: "h" })}${d.node("shop", 436, 140, "Shop", { icon: "🛍️", w: 120 })}${d.node("pay", 436, 280, "Payment", { icon: "💳", w: 140 })}
          ${d.g("stock", 570, 140, `<rect x="-60" y="-82" width="120" height="180" rx="10" fill="#a8743f"/><g stroke="#f1cf6a" stroke-width="4" fill="none" stroke-linecap="round">${[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => `<path d="M${-34 + c * 34} ${-62 + r * 42}v10q0 7 8 3"/>`).join("")).join("")}</g>${d.text(0, -94, "Stock", { size: 20, w: 800, fill: "#fff" })}`)}
          ${[[536, 118], [570, 160], [604, 202]].map(([x, y], k) => d.g("bx" + k, x, y, `<rect x="-14" y="-10" width="28" height="18" rx="3" fill="#c48d4c"/><rect x="-16" y="-13" width="32" height="7" rx="2" fill="#e8bb7c"/>`)).join("")}
          ${[0, 1, 2].map((k) => d.g("hand" + k, 500 - k * 6, 146 + k * 44, `<path d="M-30 6H-6" stroke="#b97a4b" stroke-width="12" stroke-linecap="round"/><circle cx="2" cy="4" r="10" fill="#b97a4b"/>`, { c: "h" })).join("")}
          ${d.g("tickets", 267, 92, [-60, -20, 20, 60].map((x, k) => `<g transform="translate(${x} ${(k % 2) * -14}) rotate(${k * 9 - 14})"><rect x="-19" y="-11" width="38" height="22" rx="4" fill="#fff1cf"/><path d="M-11 -3h22M-11 4h14" stroke="#b0812f" stroke-width="2.500"/></g>`).join(""), { c: "h" })}
          ${d.bubble("lot", 267, 48, "0.0021", { fill: "#fff1cf" })}
          ${d.g("old", 90, 300, phoneOld(d, "", ""), { c: "h" })}${d.g("turn", 90, 288, `${d.text(0, -10, "Your", { size: 19, w: 800 })}${d.text(0, 16, "turn!", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.sign("hooks", 570, 268, "10,000 hooks", { size: 17 })}
          ${d.sign("pause", 570, 140, "Pause", { fill: "#fff1cf", size: 26 })}
          ${d.then("Before: 837 sold, 800 there", "Now: 10,000 hooks, 10,000 pairs", 366)}`,
        lines: [
          { say: "First there's a waiting room. Everybody gets a secret random number, and waits calmly.", do: (s) => { s.show("wait", "tickets", "lot"); [0, 500, 1000, 1500].forEach((w) => s.send([[82, 140], [267, 120]], { t: "ticket", fill: "#fff1cf", wait: w })); } },
          { say: "Two thousand people a second may go on to the shop.", cap: "2,000 people a second may go on to the shop.", do: (s) => { s.hide("lot"); s.send([[267, 140], [436, 140]], { t: "2,000 a second", fill: "#c9f2d6", wait: 500, ms: 1800 }); s.on("shop", "hot"); } },
          { say: "Kunal's turn comes after six seconds. His slow phone doesn't matter.", cap: "Kunal's turn comes after 6 seconds. His slow phone doesn't matter.", gap: 0.7, do: (s) => { s.off("shop", "hot"); s.show("old", "turn"); s.send([[90, 240], [436, 140]], { t: "0.0021", fill: "#fff1cf", wait: 1200, ms: 1600 }); } },
          { say: "And each pair has its own hook. One hand takes one pair, in one step.", do: (s) => { s.hide("tickets", "shoppers", "old", "turn"); s.cam(520, 160, 1.25); s.show("hooks", "hand0", "hand1", "hand2"); s.move("bx0", -20, 30); s.move("bx1", -40, 32); s.move("bx2", -60, 34); } },
          { say: "No free hook means sold out. So nobody can buy a pair that isn't there.", gap: 0.8, do: (s) => { s.cam(); s.show("shoppers", "before", "after"); } },
          { say: "The price: if the database stops, the sale must pause. Correct is more important than quick.", gap: 0.7, do: (s) => { s.hide("before", "after", "hooks", "hand0", "hand1", "hand2"); s.show("pause"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Let people wait calmly,", "and draw lots."], "Give each thing its own hook.", "Check and take in one step.", `
          ${rail(20, 188, 130)}${d.g("real", 70, 134, hoodie("#2f7f7c"))}${d.g("hang", 142, 134, hanger)}${d.g("ghost", 142, 134, ghost)}
          ${d.sign("sold", 142, 270, "Sold out", { fill: "#fff1cf", size: 19 })}`),
        lines: [
          { by: "ira", say: "Let people wait calmly, and draw lots.", do: (s) => s.show("l1") },
          { by: "tanvi", say: "Give each thing its own hook.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And the hoodie that doesn't exist? It's sold out now.", gap: 0.9, do: (s) => { s.hide("ghost"); s.on("hang", "shake"); s.show("sold"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => { s.cam(); s.off("hang", "shake"); } },
        ] },
    ] };
})();
