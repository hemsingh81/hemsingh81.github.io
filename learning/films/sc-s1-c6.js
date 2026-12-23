/* The film of Chapter 6 of The Scale Chronicles: the back door */
(() => {
  const T = window.LabFilm.team;
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const pot = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-36 -20H36L26 36H-26Z" fill="#c2673f"/><rect x="-42" y="-30" width="84" height="14" rx="5" fill="#a8532f"/><path d="M0 -30V-86" stroke="#4f7a55" stroke-width="6"/>${[[-18, -50], [16, -56], [-12, -70], [14, -76], [0, -90], [-26, -38], [26, -40]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="15" ry="9" fill="#5f9a62"/>`).join("")}</g>`;
  const key = (x, y) => `<g transform="translate(${x} ${y})"><circle r="10" fill="none" stroke="#c9942e" stroke-width="6"/><path d="M10 0H44M34 0v11M43 0v11" stroke="#c9942e" stroke-width="6"/></g>`;
  const lockPic = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-12 0V-12a12 12 0 0 1 24 0V0" stroke="#8a909c" stroke-width="6" fill="none"/><rect x="-20" y="-2" width="40" height="32" rx="6" fill="#dfe4ee"/><circle cy="12" r="5" fill="#35c46a"/></g>`;
  const door = (x, y, w, h, c = "#7a4b2a") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${c}" stroke="#5a351c" stroke-width="5"/>`;
  const stole = (x, y, c) => `<rect x="${x}" y="${y}" width="44" height="26" rx="5" fill="${c}"/><path d="M${x + 4} ${y + 13}l9 -7l9 7l9 -7l9 7" stroke="#fbf3e2" stroke-width="3" fill="none"/>`;
  const weaver = (d, x, y) => `<g>${d.person("kan", x, y, { style: "knot", hair: "#4a4240", cloth: "#94485f", shawl: "#f0c75e", bindi: true, s: 1.2 })}</g>`;
  const red = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-40" y="0" width="80" height="30" rx="6" fill="#46586a"/><path d="M-26 0a26 22 0 0 1 52 0Z" fill="#c9423a"/></g>`;
  const cup = (x, y) => `<path d="M${x} ${y}h24l-3 28h-18z" fill="#fff" stroke="#c9b99a"/><path d="M${x + 3} ${y + 8}h18l-1 7h-16z" fill="#a85f2c"/>`;
  const lights = [[240, 50], [300, 84], [360, 46], [420, 82]];
  const book = (d, n, c = "") => `<rect x="-90" y="-64" width="180" height="128" rx="8" fill="#35617f"/><rect x="-80" y="-56" width="160" height="112" rx="4" fill="#fffdf6"/>${d.text(0, -26, "Stock book", { size: 20, w: 800 })}`;

  window.LabFilm.films["sc-s1-c6"] = { title: "The back door", cast: { ...T },
    scenes: [
      { name: "The key", draw: (d) => `<rect width="640" height="400" fill="#cfe4ee"/><path d="M0 320H640V400H0Z" fill="#b8967a"/>
          <rect x="60" y="120" width="420" height="210" fill="#f1d9bd"/><path d="M40 126L270 40L500 126Z" fill="#c2784a"/>
          ${door(130, 190, 100, 140)}${lockPic(206, 250)}${door(420, 232, 58, 98, "#8a6a4a")}
          ${pot(545, 310)}${key(556, 340)}`,
        lines: [
          { say: "The front door has a clever new lock. And under the tulsi pot, there's still a key.", gap: 0.8, do: (s) => s.cam(380, 260, 1.25) },
        ] },
      { name: "The red key", draw: (d) => `${wall(d)}${d.wallClock(70, 62, 10, 58)}
          <rect x="200" y="14" width="260" height="108" rx="10" fill="#22344f"/>${d.g("t", 0, 0, d.text(330, 76, "Test: one region off", { size: 22, w: 800, fill: "#fff" }))}
          ${d.g("map", 0, 0, lights.map(([x, y], k) => d.g("m" + k, x, y, `<circle r="11" fill="#ffd54a"/>`)).join(""), { c: "h" })}
          ${d.g("dots", 0, 0, [0, 1, 2].map((k) => d.g("d" + k, 240, 50, `<circle r="5" fill="#a9ecc4"/>`, { c: "slow" })).join(""), { c: "h" })}
          ${d.g("bars", 0, -8, `<g transform="translate(40 4) scale(.86)"><rect x="112" y="10" width="420" height="152" rx="14" fill="#2a3b52"/>${d.text(132, 40, "Sold", { size: 19, a: "start", fill: "#fff" })}<rect x="132" y="50" width="300" height="28" rx="8" fill="#ffd54a"/>${d.text(444, 72, "702", { size: 24, w: 800, a: "start", fill: "#fff" })}${d.text(132, 108, "On the shelf", { size: 19, a: "start", fill: "#fff" })}<rect x="132" y="118" width="273" height="28" rx="8" fill="#8fc1ff"/>${d.text(417, 140, "640", { size: 24, w: 800, a: "start", fill: "#fff" })}</g>`, { c: "h" })}
          ${d.g("late", 70, 62, d.wallClock(0, 0, 11, 42), { c: "h" })}
          ${d.who("shyam", 120, 262, 1.2)}${d.who("bhavani", 320, 262, 1.2)}${d.who("ajay", 520, 262, 1.2)}${d.table()}${red(330, 340)}
          <rect x="494" y="336" width="62" height="44" rx="4" fill="#fffdf6" stroke="#35617f" stroke-width="3"/>${cup(228, 340)}
          ${d.g("hand", 120, 344, `<path d="M-20 -22L0 2" stroke="#2f7f7c" stroke-width="18" stroke-linecap="round"/><circle cy="6" r="13" fill="#b97a4b"/>`, { c: "h slow" })}
          ${d.g("hb", 330, 298, `<path d="M38 -16L6 0" stroke="#7c7a3e" stroke-width="18" stroke-linecap="round"/><circle cy="3" r="13" fill="#b97a4b"/>`, { c: "h slow" })}`,
        lines: [
          { say: "It's a normal Thursday. The team will switch off a whole region, on purpose.", gap: 0.5, do: (s) => s.cam(330, 130, 1.25) },
          { by: "bhavani", say: "Shyam, please sit on your hands. If anything goes wrong, I press this key.", gap: 0.8, do: (s) => s.cam(320, 290, 1.4) },
          { by: "shyam", say: "I'm sitting on them. They're already asleep.", gap: 0.8, do: (s) => s.cam(150, 230, 1.5) },
          { say: "The region goes off. The other regions take over, and buyers notice nothing.", gap: 0.6, do: (s) => { s.cam(); s.hide("t"); s.show("map", "dots"); s.hide("m0"); [[1, 60, 34], [2, 120, -4], [3, 180, 32]].forEach(([n, x, y], k) => s.move("d" + k, x, y)); } },
          { say: "But at eleven forty-two, an alarm comes. Seven hundred and two stoles are sold. Only six hundred and forty exist.", cap: "But at 11:42, an alarm comes. 702 stoles are sold. Only 640 exist.", gap: 0.8, do: (s) => { s.hide("map", "dots"); s.show("late", "bars"); } },
          { by: "shyam", say: "Is this part of the test?", gap: 0.8, do: (s) => { s.hide("bars"); s.show("hand"); s.move("hand", 14, -6); s.cam(200, 260, 1.4); } },
          { by: "bhavani", say: "It is now.", gap: 1, do: (s) => { s.hide("hand"); s.show("hb"); s.move("hb", 0, 8); s.cam(330, 280, 1.5); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          <path d="M340 150H620M340 230H620M340 310H620" stroke="#8a5a35" stroke-width="12"/><path d="M346 90V340M614 90V340" stroke="#8a5a35" stroke-width="10"/>${[0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => stole(362 + k * 62, 118 + r * 80, ["#94485f", "#35617f", "#b0812f", "#2f7f7c"][(k + r) % 4])).join("")).join("")}
          ${weaver(d, 280, 262)}${d.g("point", 300, 250, `<path d="M0 40L52 6" stroke="#94485f" stroke-width="18" stroke-linecap="round"/><circle cx="56" cy="3" r="11" fill="#b97a4b"/>`, { c: "h slow" })}
          ${d.sign("shelf", 480, 62, "640", { size: 36 })}
          ${d.g("book", 116, 210, book(d) + d.g("num", 0, 22, d.text(0, 0, "1,140 ✓", { size: 32, w: 800, fill: "#2f8f6b" }), { c: "h" }))}
          ${d.g("q", 208, 110, d.text(0, 0, "?", { size: 76, w: 800, fill: "#8a5a35" }), { c: "h" })}`,
        lines: [
          { say: "Kanchana counted the stoles herself this morning. There are six hundred and forty.", cap: "Kanchana counted the stoles herself this morning. There are 640.", gap: 0.6, do: (s) => { s.show("point", "shelf"); s.move("point", 20, -8); } },
          { say: "The stock book says one thousand one hundred and forty. With a green tick! Who wrote that?", cap: "The stock book says 1,140. With a green tick! Who wrote that?", gap: 1, do: (s) => { s.hide("point"); s.show("num", "q"); } },
        ] },
      { name: "How the stock works", draw: (d) => d.system({ shop: [1, 2, "Shop", "🛍️", { c: "h" }], guard: [2, 2, "Stock guard", "💂", { c: "h", w: 160 }], book: [4, 2, "Stock book", "📒", { c: "h", w: 150 }] }, ["shop>guard", "guard>book"],
          `${d.g("loop", 548, 100, `<path d="M-18 12A22 22 0 1 1 18 12" stroke="#ffd54a" stroke-width="6" fill="none"/><path d="M10 6l8 10l8 -12z" fill="#ffd54a"/>`, { c: "h" })}${d.g("ok", 548, 232, d.text(0, 0, "✓", { size: 46, w: 800, fill: "#a9ecc4" }), { c: "h" })}`),
        lines: [
          { say: "Every sale and every new pair goes through the stock guard.", gap: 0.5, do: (s) => { s.show("shop", "guard"); s.go("shop", "guard", { t: "sold: 1", wait: 600 }); } },
          { say: "Only then does the guard write it in the stock book.", gap: 0.5, do: (s) => { s.show("book"); s.go("guard", "book", { t: "minus 1", wait: 500 }); } },
          { say: "And the book checks its own sums every few seconds.", gap: 0.8, do: (s) => { s.show("loop", "ok"); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${wall(d)}${d.who("shyam", 92, 262, 1.1)}${d.who("ajay", 244, 262, 1.1)}${d.who("prabhu", 396, 262, 1.1)}${d.who("bhavani", 548, 262, 1.1)}${d.table()}${red(320, 356)}
          ${d.laptop("lap", 450, 336, d.text(0, 8, "Leaders: 1", { size: 30, w: 800, fill: "#a9ecc4" }), { s: 0.7, c: "h" })}
          ${d.g("pg", 505, 334, `<rect x="-76" y="-30" width="152" height="60" rx="5" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 8, "Stoles: 640 ✓", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("nb", 196, 336, `<rect x="-90" y="-30" width="180" height="60" rx="5" fill="#fffdf6" stroke="#35617f" stroke-width="3"/>${d.text(0, 8, "The old bridge?", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [
          { by: "prabhu", say: "My leader number works. I checked twice.", gap: 0.8, do: (s) => { s.show("lap"); s.cam(420, 260, 1.4); } },
          { by: "shyam", say: "Did Kanchana type a wrong number?", gap: 0.6, do: (s) => { s.hide("lap"); s.cam(170, 220, 1.3); } },
          { by: "bhavani", say: "No. Her file is right. Our machine read it wrong.", gap: 0.8, do: (s) => { s.show("pg"); s.cam(470, 250, 1.3); } },
          { by: "ajay", say: "There's an old helper on my list. I wanted to ask after the test.", gap: 0.8, do: (s) => { s.hide("pg"); s.show("nb"); s.cam(240, 260, 1.4); } },
          { by: "prabhu", say: "Then here's the real question. Who is allowed to write in the book?", gap: 1, do: (s) => { s.hide("nb"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 42, "11:42, and stoles are still being sold"),
        lines: [
          { say: "Now you. The book is green, but the shelf says no. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Press the red key, and stop selling these products" },
            { l: "B", t: "Correct the numbers quickly by hand" },
            { l: "C", t: "Go on, because the book is green" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! Thirty-seven products stop for about forty minutes. The region comes back, and nobody else buys a stole that doesn't exist.", cap: "Good choice! 37 products stop for about 40 minutes. The region comes back, and nobody else buys a stole that doesn't exist." },
            B: "Then one more person writes in the book. And you still don't know the cause. A is better: stop first, and then look calmly.",
            C: "The book only agrees with itself. The shelf knows the truth. A is better: stop first, and then look calmly." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#cfe4ee"/><path d="M20 90L320 14L620 90Z" fill="#c2784a"/><rect x="40" y="90" width="560" height="260" fill="#f1d9bd"/><path d="M0 350H640V400H0Z" fill="#b8967a"/>
          ${door(60, 180, 100, 170)}${lockPic(132, 260)}${d.text(110, 164, "Stock guard", { size: 20, w: 800 })}
          <rect x="220" y="290" width="180" height="16" rx="5" fill="#a8743f"/><path d="M234 306V350M386 306V350" stroke="#8a5a35" stroke-width="10"/>
          ${d.g("book", 310, 228, book(d))}${d.g("n640", 310, 250, d.text(0, 0, "640", { size: 36, w: 800 }))}${d.g("n1140", 310, 250, d.text(0, 0, "1,140", { size: 36, w: 800, fill: "#b0503a" }), { c: "h" })}
          ${door(460, 180, 110, 170, "#4a3524")}${pot(605, 340, 0.75)}
          ${d.g("temp", 515, 148, `<rect x="-60" y="-20" width="120" height="38" rx="4" fill="#f2df9a"/>${d.text(0, 6, "Temporary", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("bridge", 515, 306, `<rect x="-52" y="-28" width="104" height="56" rx="8" fill="#dfe8f5"/>${d.text(0, -2, "Old", { size: 18, w: 800 })}${d.text(0, 20, "bridge", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("notes", 0, 0, [0, 1, 2].map((k) => `<g data-id="n${k}">` + `<rect x="${478 + k * 26}" y="${196 + k * 18}" width="30" height="30" rx="3" fill="#ffd98a"/></g>`).join(""), { c: "h" })}
          ${d.g("files", 0, 0, [0, 1, 2].map((k) => d.g("f" + k, 515, 210 + k * 22, `<rect x="-18" y="-24" width="36" height="46" rx="3" fill="#fff" stroke="#8a9bb0" stroke-width="2"/><path d="M-10 -12H10M-10 -2H10M-10 8H4" stroke="#8a9bb0" stroke-width="3"/>`, { c: "slow" })).join(""), { c: "h" })}
          ${d.g("plus", 310, 130, d.text(0, 0, "+500", { size: 38, w: 800, fill: "#b0503a" }), { c: "h" })}
          ${d.g("key", 560, 362, key(0, 0), { c: "h slow" })}
          ${d.rule("Count all the doors.", "Then keep only one.")}`,
        lines: [
          { say: "Almost two years ago, the team built a small bridge for old files. Only for a short time.", cap: "Almost 2 years ago, the team built a small bridge for old files. Only for a short time.", gap: 0.6, do: (s) => { s.show("temp"); s.cam(340, 230, 1.08); } },
          { say: "Its memory was in the region that they switched off. So it forgot everything.", gap: 0.8, do: (s) => { s.show("bridge", "notes"); setTimeout(() => s.hide("n0", "n1", "n2"), 1500); } },
          { say: "It read three days of files again. Five hundred old stoles were added as new.", cap: "It read 3 days of files again. 500 old stoles were added as new.", gap: 0.8, do: (s) => { s.hide("notes"); s.cam(); s.show("files"); [0, 1, 2].forEach((k) => s.move("f" + k, -265 + k * 60, 126 - k * 22)); s.show("plus", "n1140"); s.hide("n640"); } },
          { say: "And it had a master key. So the guard at the front door never stopped it.", gap: 0.8, do: (s) => { s.hide("files", "plus"); s.show("key"); s.move("key", -130, -70); } },
          { say: "Count all the doors. Then keep only one.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ files: [2, 1, "Weavers' files", "🧵", { w: 180 }], shop: [1, 2, "Shop", "🛍️"], guard: [2, 2, "Stock guard", "💂", { w: 160, fill: "#ffd54a" }], book: [4, 2, "Stock book", "📒", { w: 150 }], count: [4, 3, "Shelf count", "🔢", { w: 160, c: "h" }] }, ["files>guard", "shop>guard", "guard>book", "book>count"], `
          ${d.sign("only", 250, 262, "Others only read", { size: 20 })}
          ${d.sign("price", 270, 334, ["The price:", "a person looks"], { size: 20 })}
          ${d.then("Before: 212 orders too many", "Now: 0 orders too many", 374)}`),
        lines: [
          { say: "Kanchana still sends her file. But now it goes through the guard, like everything else.", gap: 0.6, do: (s) => { s.send([[244, 70], [244, 158], [548, 158]], { t: "640", ms: 2000, wait: 500 }); } },
          { say: "All others may only read. And every minute, the book is compared with the real shelf.", cap: "All others may only read. And every 60 seconds, the book is compared with the shelf.", gap: 0.8, do: (s) => { s.show("only", "count"); s.send([[620, 60], [470, 140]], { t: "write", stop: true, wait: 500 }); } },
          { say: "The price: if the numbers don't match, a person must look.", gap: 0.8, do: (s) => { s.hide("only"); s.show("price"); } },
          { say: "In March, they switch off the region again. Every stole that's sold exists.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["The dangerous door is the one", "that everybody forgot."], "So let one place write.", "And compare it with the real shelf.", `
          <rect x="30" y="140" width="150" height="180" fill="#f1d9bd" stroke="#c9a17e" stroke-width="4"/>${[[52, 170], [150, 160], [66, 215], [158, 225], [46, 262], [106, 158]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#e98b6a"/><circle cx="${x}" cy="${y}" r="4" fill="#f2c86b"/>`).join("")}
          ${d.g("note", 104, 322, `<rect x="-78" y="-18" width="156" height="36" rx="4" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 6, "Ask Bhavani", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("pot", 104, 282, pot(0, 0), { c: "slow" })}`),
        lines: [
          { by: "prabhu", say: "The dangerous door is the one that everybody forgot.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So let one place write. And compare it with the real shelf.", gap: 1.1, do: (s) => s.show("l2", "l3") },
          { by: "ajay", say: "And the key under the pot?", gap: 1, do: (s) => { s.show("note"); s.move("pot", 0, -52); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
