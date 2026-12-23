/* The film of Scale Chronicles 5.1: the bank that prints money */
(() => {
  const T = window.LabFilm.team;
  const safe = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-36" y="-62" width="72" height="60" rx="8" fill="#c9a24a"/><rect x="-36" y="-62" width="72" height="60" rx="8" fill="url(#fl-down)"/><rect x="-28" y="-54" width="56" height="44" rx="4" fill="none" stroke="#8c6a22" stroke-width="3"/><circle cx="-8" cy="-32" r="11" fill="#f1d98c" stroke="#7a5a18" stroke-width="3"/><path d="M-8 -32v-8M14 -40v18" stroke="#7a5a18" stroke-width="4" stroke-linecap="round"/><path d="M-26 -2v6M26 -2v6" stroke="#7a5a18" stroke-width="8"/>`, { c });
  const why = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const room = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const note = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-32" y="-17" width="64" height="34" rx="4" fill="#9fd09a" stroke="#4f7a55" stroke-width="2"/><circle r="10" fill="none" stroke="#4f7a55" stroke-width="2"/><path d="M-24 -9v18M24 -9v18" stroke="#4f7a55" stroke-width="2"/></g>`;
  const sheet = (d, id, x, y, label) => d.g(id, x, y, `<rect x="-55" y="-40" width="110" height="80" rx="5" fill="#fffdf6" stroke="#c9b48c" stroke-width="2"/>${d.text(0, -14, label, { size: 17, w: 800 })}<path d="M-40 4h80M-40 16h66M-40 28h74" stroke="#9fb3c4" stroke-width="4"/>`);
  const bag = `<path d="M-8 -34h16l-4 8c14 6 20 18 18 30c-2 10 -42 10 -44 0c-2 -12 4 -24 18 -30z" fill="#c9a24a" stroke="#7a5a18" stroke-width="2"/><text y="-2" font-size="17" font-weight="800" text-anchor="middle" fill="#4a3608">₹</text>`;
  const crate = (d, x, y, label) => `<rect x="${x - 62}" y="${y - 84}" width="124" height="84" rx="6" fill="#b5834a"/><path d="M${x - 62} ${y - 56}h124M${x - 62} ${y - 28}h124" stroke="#8a5f30" stroke-width="3"/><rect x="${x - 50}" y="${y - 58}" width="100" height="32" rx="6" fill="#fff3d6"/>${d.text(x, y - 36, label, { size: 19, w: 800 })}`;
  const ticket = (d, id, x, y) => d.g(id, x, y, `<rect x="-36" y="-17" width="72" height="34" rx="5" fill="#ffd54a" stroke="#a87c12" stroke-width="2"/>${d.text(0, 6, "No. 7", { size: 17, w: 800 })}`, { c: "h" });

  window.LabFilm.films["sc-s5-c1"] = { title: "The bank that prints money", cast: { ...T },
    scenes: [
      { name: "The wallet", draw: (d) => `<rect width="640" height="400" fill="#3d3566"/><path d="M0 190H640V400H0Z" fill="#8a5a78"/>
          ${[[0, 188, 110], [106, 214, 100], [208, 176, 90], [400, 200, 90], [490, 170, 150]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${330 - y}" fill="#2b2550"/>${[0, 1].map((r) => [0, 1].map((k) => `<rect x="${x + 16 + k * 34}" y="${y + 16 + r * 36}" width="15" height="18" rx="2" fill="#ffd98a"/>`).join("")).join("")}`).join("")}
          <path d="M0 330H640V400H0Z" fill="#4a4258"/><path d="M0 366h640" stroke="#fff5" stroke-width="4" stroke-dasharray="30 24"/>
          <g transform="translate(124 340)"><circle cx="-44" cy="14" r="20" fill="#222" stroke="#aab" stroke-width="5"/><circle cx="44" cy="14" r="20" fill="#222" stroke="#aab" stroke-width="5"/><path d="M-50 4C-46 -30 -10 -24 0 -4H24L36 -44h16M30 -30C54 -22 62 -2 64 8" stroke="#3fb3a0" stroke-width="11" fill="none" stroke-linecap="round"/><rect x="-70" y="-62" width="54" height="44" rx="6" fill="#f2c237"/><path d="M-70 -48h54" stroke="#b8891a" stroke-width="3"/></g>
          ${d.phone("ph", 322, 260, `<circle cy="-18" r="28" fill="#f2c237" stroke="#a87c12" stroke-width="4"/>${d.text(0, -8, "₹", { size: 28, w: 800, fill: "#6b4d08" })}${d.text(0, 46, "Kosh", { size: 25, w: 800 })}`, { s: 1.12 })}
          <path d="M486 330V230" stroke="#6b4a32" stroke-width="12"/><circle cx="486" cy="228" r="34" fill="#4f7a55"/><circle cx="462" cy="246" r="22" fill="#5c8a62"/><path d="M570 330V190q0 -14 18 -14" stroke="#c9cbd6" stroke-width="6" fill="none"/><circle cx="592" cy="182" r="12" fill="#ffe9a8"/><circle cx="592" cy="182" r="28" fill="#ffe9a833"/>
          ${d.title("The bank that", "prints money", 68)}`,
        lines: [ { say: "Kosh is a small wallet app for delivery riders. One Friday evening, some of their money disappears.", gap: 0.8 } ] },
      { name: "Saturday morning", draw: (d) => `${room(d)}
          ${d.who("jaya", 130, 262, 1.3)}${d.who("padma", 510, 262, 1.3)}${d.table()}
          ${d.laptop("lap", 120, 340, "", { s: 0.5 })}${d.g("safewrap", 530, 364, safe(d, "safe", 0, 0))}
          ${d.g("our", 250, 68, sheet(d, "ourin", 0, 0, "Our book"), { c: "h" })}${d.g("bank", 390, 68, sheet(d, "bankin", 0, 0, "The bank"), { c: "h" })}
          ${d.g("card", 320, 192, d.num("cardin", 0, 0, "₹1,89,200", "missing in our book", { c: "" }), { s: 0.85, c: "h" })}`,
        lines: [
          { say: "On Saturday, Seema compares two numbers. They should be exactly the same.", do: (s) => { s.cam(280, 180, 1.03); s.show("our", "bank"); } },
          { by: "jaya", say: "The bank has almost two lakh rupees more than our book.", cap: "The bank has ₹1,89,200 more than our book.", do: (s) => { s.cam(); s.show("card"); } },
          { by: "jaya", say: "The bank statement doesn't lie. It just arrives late.", gap: 0.8, do: (s) => { s.hide("card"); s.move("bankin", 0, 0, 1.12); s.cam(250, 180, 1.05); } },
          { by: "padma", say: "Whose money is it, and where is it right now?", gap: 0.8, do: (s) => { s.cam(400, 180, 1.05); s.on("safe", "hop"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}<path d="M0 340H640V400H0Z" fill="#b89a75"/>
          ${d.node("srv", 160, 196, "Server", { w: 170, h: 100, icon: "🖥️" })}
          ${d.g("busy", 160, 290, `<rect x="-85" y="-12" width="170" height="24" rx="12" fill="#fff"/><rect x="-85" y="-12" width="32" height="24" rx="12" fill="#35c46a"/>${d.text(0, 40, "18% busy", { size: 22, w: 800 })}`, { c: "h" })}
          <g transform="translate(460 300)"><path d="M-80 -66L-60 -124H60L80 -66Z" fill="#a8743f"/><path d="M-66 -70L-50 -114H50L66 -70Z" fill="#7a5230"/><rect x="-80" y="-66" width="160" height="76" rx="6" fill="#b5834a"/><rect x="-66" y="-58" width="132" height="18" rx="4" fill="#4a2f18"/><circle cy="-14" r="9" fill="#f0c75e"/></g>
          ${d.g("q", 460, 248, d.text(0, 0, "?", { size: 52, w: 800, fill: "#7a3558" }), { c: "h" })}`,
        lines: [
          { say: "On Friday, all the lamps were green. The server was only eighteen percent busy.", cap: "On Friday, all the lamps were green. The server was only 18% busy.", do: (s) => s.show("busy") },
          { say: "Everything looked healthy. So where did the money go?", gap: 1, do: (s) => { s.cam(360, 215, 1.07); s.show("q"); s.move("q", 0, -70); } },
        ] },
      { name: "How a transfer works", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱", { c: "h" }], kosh: [2.5, 2, "Kosh", "", { c: "h" }], book: [4, 2, "Book", "📒", { c: "h" }], text: [2.5, 3.6, "Text message", "", { c: "h" }] }, ["phone>kosh", "kosh>book", "kosh>text"]),
        lines: [
          { say: "A rider sends four thousand five hundred rupees. First, Kosh takes them from the sender.", cap: "A rider sends ₹4,500. First, Kosh takes them from the sender.", do: (s) => { s.show("phone", "kosh", "book"); s.go("kosh", "book", { t: "minus 4,500", wait: 900 }); } },
          { say: "Then it sends a text message, and waits for the answer.", do: (s) => { s.show("text"); s.go("kosh", "text", { t: "hello", wait: 500 }); s.go("text", "kosh", { t: "hello", wait: 2400, ms: 2200 }); } },
          { say: "Only then does the receiver get the money.", do: (s) => s.go("kosh", "book", { t: "plus 4,500", fill: "#c9f2d6" }) },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, d.g("notes", 396, 90, note(-58, 6, -14) + note(6, -24, 8) + note(54, 14, -6), { c: "h" })), ["arvind", "jaya", "vimala", "subhash"], { tea: false, extra: `
          ${d.laptop("lap", 96, 346, d.text(0, -10, "45 given back", { size: 27, w: 800, fill: "#fff" }) + d.text(0, 36, "✓", { size: 44, w: 800, fill: "#6fe39a" }), { s: 0.64, c: "h" })}
          ${d.sign("much", 244, 352, ["18,400", "too much"], { fill: "#fffdf6", size: 19 })}
          ${d.g("logs", 396, 356, `<rect x="-70" y="-22" width="140" height="44" fill="#fffdf6" stroke="#c9b48c" stroke-width="2"/><rect x="-80" y="-26" width="12" height="52" rx="6" fill="#d9c090"/><rect x="68" y="-26" width="12" height="52" rx="6" fill="#d9c090"/>${d.text(0, 6, "Friday's logs", { size: 17, w: 800 })}`, { c: "h" })}
          ${why(d, "book", 548, 354, "", "h")}${d.g("pen", 596, 330, `<path d="M0 0l20 -30" stroke="#22303c" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}` }),
        lines: [
          { by: "arvind", say: "Forty-five transfers stopped in the middle. I gave everything back. It's one UPDATE!", cap: "45 transfers stopped in the middle. I gave everything back. It's one UPDATE!", do: (s) => { s.look("arvind", 1.12); s.show("lap"); } },
          { by: "jaya", say: "And now our book has eighteen thousand rupees too much.", cap: "And now our book has ₹18,400 too much.", gap: 0.8, do: (s) => { s.hide("lap"); s.look("jaya", 1.12); s.show("much"); } },
          { by: "vimala", say: "Congratulations. We've invented a bank that prints money.", gap: 0.8, do: (s) => { s.look("vimala", 1.1); s.show("notes"); s.move("notes", 0, -12); } },
          { by: "subhash", say: "Is that bad?", gap: 0.8, do: (s) => { s.look("subhash", 1.2); s.show("book", "pen"); s.move("pen", -26, 6); } },
          { by: "vimala", say: "Which of those transfers really lost money? The balances can't tell us.", gap: 0.8, do: (s) => { s.hide("notes", "much", "pen"); s.look("vimala", 1.12); s.show("logs"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 35, "Sunday 8:35, and nobody trusts the book"),
        lines: [
          { say: "Now you. The book is wrong for the second day. What do you do?", ask: [{ l: "A", t: "Take the extra money out with one more quick fix" }, { l: "B", t: "Rebuild every account from Friday's backup and the logs" }, { l: "C", t: "Wait a week, maybe the two numbers meet again" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Yesterday's quick fix made this problem. And the sum doesn't show whose money it is. B is better: rebuild every account from the logs.",
            B: { say: "Good choice! It takes fourteen hours. But then you know whose money it is.", cap: "Good choice! It takes 14 hours. But then you know whose money it is." },
            C: "Money doesn't repair itself, and riders are waiting for it. B is better: rebuild every account from the logs." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9dcc8"/><path d="M160 250H480V400H160Z" fill="#4a3a44"/><path d="M0 250H170V400H0ZM470 250H640V400H470Z" fill="#a8855f"/>
          <rect x="160" y="250" width="320" height="12" fill="#b5834a"/><path d="M${Array.from({ length: 11 }, (_, k) => 180 + k * 28).join(" 250v12M")} 250v12" stroke="#7a5230" stroke-width="3"/>
          ${crate(d, 78, 250, "Sender")}${crate(d, 562, 250, "Receiver")}
          <g transform="translate(350 250)"><path d="M-24 0q0 -26 24 -26t24 26z" fill="#2f7f7c"/><path d="M-22 -30q22 -18 44 0" stroke="#22303c" stroke-width="9" fill="none" stroke-linecap="round"/><circle cy="-10" r="7" fill="#fff"/></g>
          ${d.g("worker", 190, 250, `<path d="M-10 -26L-15 0M10 -26L15 0" stroke="#3d4a5c" stroke-width="8" stroke-linecap="round"/><path d="M-20 -24q0 -40 20 -40t20 40z" fill="#56657a"/><circle cy="-78" r="15" fill="#c9a98a"/>`)}
          ${d.g("bag", 214, 224, bag)}
          ${d.sign("c11", 320, 100, "11 seconds and more", { size: 23 })}${d.sign("c30", 320, 100, "30 seconds", { fill: "#ffd54a", size: 26 })}
          ${d.g("pile", 232, 376, [[-30, 0], [10, 2], [-10, -26]].map(([x, y]) => `<g transform="translate(${x} ${y})">${bag}</g>`).join(""), { c: "h" })}
          ${d.g("n39", 372, 336, d.num("n39in", 0, 0, "39", "fell down", { c: "" }), { c: "h" })}
          ${d.sign("six", 562, 136, "6 arrived", { size: 21 })}
          ${d.rule("Take and give in one step.", "All of it, or nothing.")}`,
        lines: [
          { say: "On Friday, a text message took eleven seconds. Some took much longer, and the worker waited.", cap: "On Friday, a text message took 11 seconds. Some took much longer, and the worker waited.", do: (s) => { s.move("worker", 82, 0); s.move("bag", 82, 0); s.show("c11"); } },
          { say: "After thirty silent seconds, a safety rule stops the worker. And the money falls.", cap: "After 30 silent seconds, a safety rule stops the worker. And the money falls.", gap: 0.8, do: (s) => { s.hide("c11"); s.show("c30"); s.hide("worker"); s.move("bag", 64, 140); } },
          { say: "That happened thirty-nine times. Six others had already arrived, but Vikram paid them back too.", cap: "That happened 39 times. 6 others had already arrived, but Vikram paid them back too.", do: (s) => { s.hide("c30", "bag"); s.show("pile", "n39", "six"); } },
          { say: "Take and give in one step. All of it, or nothing.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱"], kosh: [2, 2, "Kosh"], book: [3, 2, "Book", "📒"], text: [4, 2, "Text message"] }, ["phone>kosh", "kosh>book", "book>text"], `
          ${ticket(d, "t1", 92, 232)}${ticket(d, "t2", 92, 276)}
          ${d.g("price", 320, 334, `<rect x="-170" y="-28" width="340" height="56" rx="12" fill="#fff"/>${d.text(-22, 7, "The price: 2 signatures", { size: 20, w: 800 })}<path d="M122 14l16 -28M142 14l16 -28" stroke="#3b6ea5" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.then("Friday: 45 stopped", "Test: 0 of 10,000", 340)}`),
        lines: [
          { say: "Now Kosh takes and gives in one single step. The text message goes out later.", do: (s) => { s.go("kosh", "book", { t: "minus and plus", fill: "#c9f2d6" }); s.go("book", "text", { t: "hello", wait: 2200 }); } },
          { say: "The phone gives every transfer a number. If it comes twice, it counts once.", do: (s) => { s.show("t1", "t2"); s.move("t1", 152, 0); s.move("t2", 152, 0); s.hide("t2"); } },
          { say: "The price: nobody may change a balance by hand. Every correction needs two signatures.", do: (s) => { s.hide("t1", "t2"); s.show("price"); } },
          { say: "In the test, workers stop again and again. Ten thousand transfers, and none is cut in half.", cap: "In the test, workers stop again and again. 10,000 transfers, and none is cut in half.", do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "What we learned", draw: (d) => d.lesson("What we learned", ["Money is never created or destroyed.", "Only misplaced."], "A green lamp doesn't say the money is right.", "A bank that prints money is bad.", `
          <path d="M40 330v44M168 330v44" stroke="#7a5230" stroke-width="10"/>
          <g transform="translate(104 272)"><path d="M-88 -52Q-44 -64 0 -52Q44 -64 88 -52V58Q44 46 0 58Q-44 46 -88 58Z" fill="#fffdf6" stroke="#8c3f4a" stroke-width="6"/>${d.text(0, -30, "Why Book", { size: 18, w: 800, fill: "#8c3f4a" })}
            ${d.g("page9", 0, 0, `${["A bank that", "prints money", "is bad"].map((l, k) => d.text(0, -6 + k * 19, l, { size: 17, w: 800 })).join("")}<path d="M-50 38h100M-50 44h100" stroke="#c8243b" stroke-width="2.5"/>`, { c: "h" })}</g>
          ${d.g("fly", 90, 140, note(0, 0, -10))}${d.g("green", 172, 176, `<circle r="13" fill="#35c46a"/><circle r="22" fill="#35c46a33"/>`, { c: "h" })}`),
        lines: [
          { by: "vimala", say: "Money is never created or destroyed. Only misplaced.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "And a green lamp doesn't say that the money is right.", do: (s) => s.show("l2", "green") },
          { by: "subhash", say: "Page nine of my book: a bank that prints money is bad.", cap: "Page 9 of my book: a bank that prints money is bad.", gap: 0.8, do: (s) => { s.show("l3", "page9"); s.move("fly", 14, 120, 0.3); s.hide("fly"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(330, 200, 1.04) },
        ] },
    ] };
})();
