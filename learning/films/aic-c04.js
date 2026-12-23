/* The film of Chapter 4 of AI Chronicles: the bot that scored 96 */
(() => {
  const T = window.LabFilm.people({ bot: ["m2", "Dabba Dost, the old bot", { style: "short" }] });
  const INK = "#22303c";
  const wall = (d) => d.room("#e3ebe6", "#b9c9bf");
  const waves = `<circle r="13" fill="#3b7d8c"/><path d="M-26 -22Q-36 0 -26 22M26 -22Q36 0 26 22M-35 -32Q-49 0 -35 32M35 -32Q49 0 35 32" stroke="#3b7d8c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const flower = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f29a2e"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="#ffc94a"/>`;
  const garland = Array.from({ length: 13 }, (_, k) => flower(-108 + k * 18, Math.round(-68 + 30 * Math.sin((k / 12) * Math.PI)))).join("");
  const frame = (d, x, y, s, inner) => d.g("frame", x, y, `<rect x="-112" y="-78" width="224" height="156" rx="8" fill="#c99a3a"/><rect x="-100" y="-66" width="200" height="132" rx="4" fill="#fffaf0" stroke="#8a6a24" stroke-width="3"/>${inner}${garland}`, { s });
  const mark = (d) => `${d.text(0, 16, "96 / 100", { size: 36, w: 800 })}${d.text(0, 50, "PASS", { size: 24, w: 800, fill: "#2f8f5b" })}`;
  const dabba = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -44C-30 -62 30 -62 30 -44" fill="none" stroke="#8d98a5" stroke-width="5"/><rect x="-34" y="-44" width="68" height="46" rx="10" fill="#c5cdd6"/><path d="M-34 -28H34M-34 -13H34" stroke="#8d98a5" stroke-width="3"/><rect x="-28" y="-40" width="9" height="38" rx="4" fill="#fff" opacity=".5"/></g>`;
  const paper = (d, id, x, y, head, w = 150, c = "h") => d.g(id, x, y, `<rect x="${-w / 2}" y="-36" width="${w}" height="72" rx="6" fill="#fffdf6" stroke="#5c7a6b" stroke-width="3"/>${d.text(0, -8, head, { size: 18, w: 800 })}<path d="M${-w / 2 + 16} 8h${w - 32}M${-w / 2 + 16} 22h${w - 52}" stroke="#9fb3c4" stroke-width="3"/>`, { c });
  const tick = (id, d, x, y) => d.g(id, x, y, `<rect x="-14" y="-14" width="28" height="28" rx="6" fill="#3f9b6a"/><path d="M-7 0l5 6l10 -11" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "slow" });

  window.LabFilm.films["aic-c04"] = { title: "The bot that scored 96", cast: { ...T },
    scenes: [
      { name: "The gold frame", draw: (d) => `${wall(d)}
          ${d.text(250, 40, "The bot", { size: 30, w: 800, id: "h1" })}${d.text(250, 74, "that scored 96", { size: 30, w: 800, fill: "#8a5a12", id: "h2" })}
          ${frame(d, 320, 170, 1, mark(d))}
          ${d.g("tri", 0, 0, `${d.who("trilok", 100, 262, 1.2)}`, { c: "h slow" })}
          ${d.g("sul", 0, 0, `${d.who("sulochana", 540, 262, 1.2)}`, { c: "h slow" })}
          ${d.table(326)}${dabba(250, 342, 0.9)}${dabba(320, 344)}${dabba(390, 342, 0.9)}
          ${d.g("phones", 92, 350, [-44, 0, 44].map((x) => `<rect x="${x - 15}" y="-24" width="30" height="50" rx="6" fill="#23282f"/><rect x="${x - 11}" y="-18" width="22" height="36" rx="3" fill="#eef4fa"/>`).join(""), { c: "h" })}
          ${d.g("flower", 420, 118, flower(0, 0, 13), { c: "slow" })}
          ${d.bubble("lunch", 140, 120, "Lunch is a meal…", { fill: "#fff1cf" })}`,
        lines: [
          { say: "This bot has ninety-six marks out of a hundred. And its customers are angry.", cap: "This bot has 96 marks out of 100. And its customers are angry.", gap: 0.6, do: (s) => s.cam(320, 200, 1.02) },
          { by: "trilok", say: "We cook ninety-six thousand lunches a day. Our bot answers the customers.", cap: "We cook 96,000 lunches a day. Our bot answers the customers.", do: (s) => { s.hide("h1", "h2"); s.show("tri", "sul", "phones"); s.cam(220, 240, 1.25); } },
          { by: "trilok", say: "One man asked where his lunch is. The bot explained what lunch is!", gap: 0.8, do: (s) => { s.show("lunch"); s.cam(220, 210, 1.3); } },
          { by: "sulochana", say: "You framed the marks, Trilok. May I see the questions?", gap: 0.8, do: (s) => { s.hide("lunch"); s.cam(430, 210, 1.3); s.move("flower", 34, 14); } },
        ] },
      { name: "The fasting day", draw: (d) => `${d.room("#f4ead6", "#cfb795", { sky: "#ffe2b8" })}
          ${d.person("granny", 520, 262, { style: "knot", hair: "#d9d9d9", cloth: "#7b5a8a", shawl: "#e6d6ae", bindi: true, skin: "#b87a4a", s: 1.15 })}
          ${d.table(326)}
          ${d.g("box", 300, 362, `<ellipse cx="0" cy="-32" rx="86" ry="20" fill="#e6ebf0"/><path d="M-86 -32V4C-86 30 86 30 86 4V-32C86 -6 -86 -6 -86 -32Z" fill="#b9c3cd"/><ellipse cx="0" cy="-32" rx="72" ry="14" fill="#e8c982"/><ellipse cx="-26" cy="-33" rx="22" ry="8" fill="#fbf6ea"/><ellipse cx="28" cy="-31" rx="24" ry="8" fill="#d9a03f"/>`)}
          ${d.g("lid", 300, 320, `<ellipse rx="92" ry="21" fill="#cdd5de" stroke="#8d98a5" stroke-width="3"/><ellipse cy="-6" rx="16" ry="6" fill="#8d98a5"/>`, { c: "slow" })}
          ${d.g("puri", 300, 302, `<ellipse rx="34" ry="15" fill="#e6a548" stroke="#a86a1e" stroke-width="3"/><ellipse cx="-8" cy="-4" rx="12" ry="5" fill="#f4c77a"/>`, { c: "h slow" })}
          ${d.g("lamp", 438, 342, `<path d="M-22 0Q0 22 22 0Z" fill="#b8673a"/><path d="M0 -30Q10 -12 0 -2Q-10 -12 0 -30Z" fill="#ffb53d"/><circle cy="-14" r="24" fill="#ffd54a" opacity=".25"/>`, { c: "h" })}
          ${d.phone("bot", 120, 222, waves, { s: 0.85, c: "h" })}
          ${d.bubble("ask", 476, 108, "Okay for my fast?", { fill: "#fff1cf" })}${d.bubble("yes", 150, 108, "Yes!", { fill: "#e1ecfb", w: 90 })}
          ${d.sign("wheat", 300, 250, "Wheat", { size: 24, ink: "#7a3b10" })}
          ${d.num("n212", 300, 80, "212", "wrong answers")}`,
        lines: [
          { say: "Then comes a holy day. Many people fast, and eat no wheat.", do: (s) => { s.show("lamp"); s.cam(320, 300, 1.35); } },
          { say: "A customer asks: is my meal okay for my fast?", gap: 0.8, do: (s) => { s.cam(420, 200, 1.2); s.show("ask"); } },
          { by: "bot", say: "Yes! Our fasting meal has no grain!", gap: 0.8, do: (s) => { s.cam(); s.show("bot", "yes"); } },
          { say: "But there's wheat in the box. Two hundred and twelve people got this wrong yes.", cap: "But there's wheat in the box. 212 people got this wrong yes.", gap: 0.9, do: (s) => { s.hide("ask", "yes"); s.move("lid", -150, 8); s.show("puri", "wheat", "n212"); s.move("puri", 0, -16, 1.15); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${frame(d, 170, 156, 0.95, mark(d))}
          ${d.g("sheet", 468, 160, `<rect x="-96" y="-80" width="192" height="160" rx="8" fill="#fffdf6" stroke="#5c7a6b" stroke-width="3"/>${d.text(0, -40, "Exam today", { size: 24, w: 800 })}${d.text(0, 34, "96", { size: 62, w: 800, fill: "#2f8f5b" })}`, { c: "h" })}
          ${d.g("stars", 170, 300, `<rect x="-124" y="-44" width="248" height="88" rx="14" fill="#fffdf6"/>${d.text(0, -12, "★★☆☆☆", { size: 30, fill: "#d9912b" })}${d.text(0, 26, "Customers: 2.1 of 5", { size: 19, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "They run the exam again. Ninety-six! So why is the bot wrong today?", cap: "They run the exam again. 96! So why is the bot wrong today?", gap: 1, do: (s) => { s.show("sheet", "stars"); s.cam(320, 210, 1.08); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ cust: [1, 3, "Customer", "👤", { c: "h" }], bot: [2.5, 3, "Bot", "🤖", { c: "h" }], ans: [4, 3, "Answer", "💬", { c: "h" }], prompt: [2.5, 2, "Long prompt", "📄", { c: "h", w: 176 }], exam: [2.5, 4, "Exam", "📝", { c: "h" }] },
          ["cust>bot", "bot>ans", "prompt>bot", "exam>bot"], d.sign("q100", 470, 334, "100 questions", { size: 20 })),
        lines: [
          { say: "The bot reads a long text with rules and sample questions. Then it answers.", do: (s) => { s.show("cust", "prompt", "bot", "ans"); s.go("cust", "bot", { t: "My lunch?", wait: 900 }); s.go("bot", "ans", { t: "My lunch?", wait: 2300 }); } },
          { say: "Before each change, a hundred exam questions check it.", cap: "Before each change, 100 exam questions check it.", gap: 0.6, do: (s) => { s.show("exam", "q100"); s.go("exam", "bot", { t: "Question 17", wait: 500 }); s.go("bot", "exam", { t: "96", fill: "#c9f2d6", wait: 2100 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(wall(d), ["trilok", "sahadev", "sulochana", "abhimanyu"], { extra: `
          ${d.g("exam", 396, 350, `<rect x="-58" y="-24" width="116" height="64" rx="5" fill="#fffdf6" stroke="#5c7a6b" stroke-width="2"/>${[0, 1, 2, 3, 4].map((k) => `<path d="M-44 ${-12 + k * 11}h88" stroke="${k === 1 || k === 3 ? "#f2c230" : "#9fb3c4"}" stroke-width="${k === 1 || k === 3 ? 7 : 3}"/>`).join("")}`, { c: "h" })}
          ${d.sign("two", 396, 92, "Only 2 questions", { size: 22 })}${d.sign("today", 470, 92, ["lunch: yes", "today's lunch: no"], { size: 20 })}` }),
        lines: [
          { by: "trilok", say: "You moved my bot yesterday. You broke it!", do: (s) => s.look("trilok", 1.3) },
          { by: "sahadev", say: "It's a steady student. Ask anything from the paper, and it answers.", do: (s) => s.look("sahadev", 1.3) },
          { by: "sulochana", say: "I have the paper now. Only two questions are about food rules.", cap: "I have the paper now. Only 2 questions are about food rules.", gap: 0.8, do: (s) => { s.cam(396, 230, 1.25); s.show("exam", "two"); } },
          { by: "abhimanyu", say: "So it learned the word lunch. But not today's lunch!", gap: 0.8, do: (s) => { s.hide("two"); s.show("today"); s.cam(470, 210, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 25, "11:25, and lunch begins in an hour"),
        lines: [
          { say: "Now you. The wrong answers still go out. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send food questions to people, and read 50 real chats" },
            { l: "B", t: "Teach the bot the fasting questions, and run the exam again" },
            { l: "C", t: "Undo yesterday's move" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The danger stops in minutes. And real chats show what customers really ask.",
            B: "The marks go up. But the bot still can't see today's menu. A is better: people answer, and you read real chats.",
            C: "It's the same bot, so it gives the same wrong yes. A is better: people answer, and you read real chats." } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}
          ${frame(d, 80, 90, 0.5, d.text(0, 16, "96", { size: 52, w: 800 }))}
          ${d.g("exam", 210, 222, `<rect x="-120" y="-116" width="240" height="248" rx="10" fill="#fffdf6" stroke="#5c7a6b" stroke-width="3"/>${d.text(0, -82, "Exam", { size: 26, w: 800 })}${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M-96 ${-56 + k * 28}h192" stroke="#9fb3c4" stroke-width="6"/>`).join("")}`)}
          ${d.g("prompt", 520, 222, `<rect x="-92" y="-104" width="184" height="208" rx="8" fill="#e9f0fb" opacity=".88" stroke="#4a6da8" stroke-width="3"/>${d.text(0, 86, "Bot's text", { size: 22, w: 800 })}`, { c: "h slow" })}
          ${d.g("same", 210, 222, `<path d="M-96 -56h192M-96 0h192M-96 56h192" stroke="#f2c230" stroke-width="12" stroke-linecap="round"/>`, { c: "h" })}
          ${d.bars("bars", 362, 150, 240, [["In the exam", 62, "62%", "#f2bd6b"], ["Real customers", 12, "12%", "#7fc8b0"]], { ink: INK })}
          ${d.sign("s38", 470, 190, "38 the same", { size: 28 })}
          ${d.g("ticks", 0, 0, Array.from({ length: 14 }, (_, k) => tick("k" + k, d, 372 + (k % 7) * 36, 160 + Math.floor(k / 7) * 44)).join(""), { c: "h" })}
          ${d.sign("old", 480, 280, "14 old answers", { size: 24 })}
          ${d.g("dust", 0, 0, Array.from({ length: 14 }, (_, k) => `<rect x="${358 + (k % 7) * 36}" y="${146 + Math.floor(k / 7) * 44}" width="28" height="28" rx="6" fill="#a9b0ae"/>`).join(""), { c: "h slow" })}
          ${d.rule("Wrong questions, empty marks.", "Look at the exam first.")}`,
        lines: [
          { say: "Sixty-two questions were about plans and prices. Few customers ask about those.", cap: "62 of 100 questions were about plans and prices. Only 12% of customers ask about those.", gap: 0.6, do: (s) => s.show("bars") },
          { say: "Thirty-eight questions stood in the bot's own text, with the answers.", cap: "38 questions stood in the bot's own text, with the answers.", gap: 0.8, do: (s) => { s.hide("bars"); s.show("prompt"); s.move("prompt", -310, 0); s.show("same", "s38"); } },
          { say: "And fourteen right answers were old. The bot got marks for being wrong.", cap: "And 14 \"right\" answers were old. The bot got marks for being wrong.", gap: 0.8, do: (s) => { s.hide("s38", "same", "prompt"); s.show("ticks", "old", "dust"); } },
          { say: "A high mark proves nothing, if the questions are wrong. Look at the exam first.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ cust: [1, 3, "Customer", "👤"], bot: [2.5, 3, "Bot", "🤖"], ans: [4, 3, "Answer", "💬"], menu: [2.5, 2, "Today's menu", "📋", { w: 184 }], exam: [2.5, 4, "Exam", "📝", { fill: "#ffd54a" }] },
          ["cust>bot", "bot>ans", "menu>bot", "exam>bot"], `${d.sign("q400", 500, 334, "400 real questions", { size: 20 })}
          ${d.g("lock", 232, 334, `<path d="M-9 -4V-13a9 9 0 0 1 18 0V-4" fill="none" stroke="#e8eef7" stroke-width="5"/><rect x="-15" y="-6" width="30" height="24" rx="5" fill="#e8eef7"/>`, { c: "h" })}
          ${d.g("res", 0, 0, `${d.grid()}${d.bars("bars", 100, 90, 420, [["Old bot, true mark", 63, "63%", "#f2bd6b"], ["New bot", 90, "90%", "#7fc8b0"]], { c: "" })}`, { c: "h" })}
          ${d.sign("six", 320, 270, "Price: 6 weeks", { size: 28 })}${d.sign("month", 320, 340, "40 new questions a month", { size: 24 })}`),
        lines: [
          { say: "The new exam has four hundred real questions. The bot's builder never sees them.", cap: "The new exam has 400 real questions. The bot's builder never sees them.", gap: 0.6, do: (s) => { s.show("q400", "lock"); s.send([[92, 246], [320, 334]], { t: "Where is it?", fill: "#fff1cf", wait: 300, ms: 1300 }); s.send([[548, 246], [320, 334]], { t: "Fast food?", fill: "#fff1cf", wait: 1300, ms: 1300 }); } },
          { say: "And the new bot looks at today's menu, before it speaks.", gap: 0.6, do: (s) => { s.go("menu", "bot", { t: "Wheat today" }); s.go("bot", "ans", { t: "No, sorry", fill: "#c9f2d6", wait: 1700 }); } },
          { say: "The old bot's true mark was sixty-three. The new one gets ninety.", cap: "The old bot's true mark was 63%. The new one gets 90%.", gap: 0.8, do: (s) => { s.hide("q400", "lock", "cust", "bot", "ans", "menu", "exam"); s.show("res"); } },
          { say: "The price: six weeks. And experts must keep the exam fresh, every month.", cap: "The price: 6 weeks. And experts must keep the exam fresh, every month.", gap: 0.8, do: (s) => s.show("six", "month") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Test what real people ask.", "Never show the student the paper.", "Check the exam too.", `
          ${frame(d, 104, 190, 0.75, `<rect x="-56" y="-44" width="112" height="100" rx="4" fill="#fff" stroke="#9fb3c4" stroke-width="3"/><path d="M-40 -24h80M-40 -6h80M-40 12h80M-40 30h60" stroke="#9fb3c4" stroke-width="5"/><path d="M-48 -36L48 48M48 -36L-48 48" stroke="#c4574a" stroke-width="9" stroke-linecap="round"/>`)}
          ${d.g("m82", 104, 292, `<rect x="-38" y="-26" width="76" height="50" rx="12" fill="#fff"/>${d.text(0, 11, "82", { size: 32, w: 800 })}`, { c: "h" })}
          ${d.g("fall", 168, 172, flower(0, 0, 13), { c: "slow" })}`),
        lines: [
          { by: "sulochana", say: "Test what real people ask.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "madhavan", say: "Never show the student the paper.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "In the old exam, the better bot gets only eighty-two. Nobody buys a frame.", cap: "In the old exam, the better bot gets only 82. Nobody buys a frame.", gap: 0.8, do: (s) => { s.show("l3", "m82"); s.move("fall", 6, 140); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
