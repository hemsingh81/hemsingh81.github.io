/* The film of Chapter 17 of The Architecture Atlas: nine polite helpers and one small fee */
(() => {
  const T = window.LabFilm.team;
  const paper = (d, x, y, t, w = 160, size = 17) => `<rect x="${x - w / 2}" y="${y - 26}" width="${w}" height="52" rx="4" fill="#fffdf6" stroke="#d8c9a8" stroke-width="2"/>${d.text(x, y + 6, t, { size, w: 800, fill: "#8a3b30" })}`;
  const stamp = (d, id, x, y) => d.g(id, x, y, `<path d="M-30 0H30V-12H12L8 -30Q18 -46 0 -50Q-18 -46 -8 -30L-12 -12H-30Z" fill="#8a5a33"/><rect x="-32" y="0" width="64" height="9" rx="3" fill="#8a3b30"/>`, { c: "h" });
  const tag = (d, id, x, y, W, t, fill = "#fffdf6", c = "h", size = 19) => d.g(id, x, y, `<rect x="${-W / 2}" y="-20" width="${W}" height="40" rx="10" fill="${fill}"/>${d.text(0, 7, t, { size, w: 800 })}`, { c });
  const office = () => `<rect width="640" height="400" fill="#e3ebe6"/><path d="M0 250H640V400H0Z" fill="#b9c9bf"/><rect x="34" y="34" width="120" height="100" rx="6" fill="#fdf0c8" stroke="#7a4b2a" stroke-width="7"/><path d="M94 34v100M34 84h120" stroke="#7a4b2a" stroke-width="4"/>`;
  const plant = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 -30Q-34 -54 -22 -82Q0 -68 0 -30Q4 -72 24 -90Q36 -60 0 -30Q26 -46 40 -40Q30 -24 0 -30" fill="#5f9a6a"/><path d="M-18 -30H18L12 0H-12Z" fill="#c0775a"/></g>`;
  const mother = (d, x, y, s) => d.person("mother", x, y, { style: "long", hair: "#2b211e", bindi: true, cloth: "#8d5a7a", shawl: "#4f9a6a", skin: "#b97a4b", s });
  const girl = (d, x, y, s) => `${d.person("girl", x, y, { style: "plait", hair: "#1f1b1a", cloth: "#f0c75e", skin: "#bd8052", s })}<path transform="translate(${x} ${y}) scale(${-s} ${s})" d="M31 -72C44 -54 40 -34 36 -20C32 -4 38 8 34 26" stroke="#1f1b1a" stroke-width="12" fill="none" stroke-linecap="round"/>`;
  const lamps = (d) => Array.from({ length: 9 }, (_, k) => d.g("lp" + k, Math.round(44 * Math.sin(k * 0.698)), Math.round(-1 - 44 * Math.cos(k * 0.698)), `<circle r="10" fill="${["#ffd98a", "#9fd3a8", "#a9cdf0", "#f0b5a0", "#cdb8ea"][k % 5]}"/>`, { c: "h" })).join("");
  const WHO = ["nachiket", "dhananjay", "lopamudra", "gargi"];
  const wall = (x, y) => `<rect x="${x - 80}" y="${y}" width="160" height="110" fill="#fff6" stroke="#0002" stroke-width="3" stroke-dasharray="8 6"/><circle cx="${x}" cy="${y - 10}" r="5" fill="#59707e"/>`;

  window.LabFilm.films["atl-c17"] = { title: "Nine polite helpers and one small fee", cast: { ...T },
    scenes: [
      { name: "The question", draw: (d) => `${office()}${plant(236, 278)}
          ${mother(d, 130, 268, 1.2)}${girl(d, 270, 308, 0.82)}
          <path d="M0 320H640V400H0Z" fill="#a8743f"/><path d="M0 320H640V330H0Z" fill="#fff3"/>
          ${d.laptop("scr", 486, 252, lamps(d), { s: 1.05 })}
          ${d.g("tt", 0, 0, d.text(390, 60, "Nine polite helpers", { size: 36, w: 800, fill: "#22403a" }) + d.text(390, 104, "and one small fee", { size: 36, w: 800, fill: "#a5452f" }))}`,
        lines: [
          { say: "One letter in a girl's name is wrong. What does it cost to correct it?", gap: 0.8 },
          { say: "Nine clever helpers begin to discuss. Politely.", gap: 0.8, do: (s) => { s.hide("tt"); s.cam(480, 230, 1.6); s.show(...Array.from({ length: 9 }, (_, k) => "lp" + k)); } },
        ] },
      { name: "The two stamps", draw: (d) => d.talk(d.naksha(), ["shakuntala", "nachiket"], { tea: false, extra: `
          <rect x="294" y="262" width="52" height="34" rx="4" fill="none"/><g transform="translate(62 362)"><rect x="-34" y="-28" width="68" height="44" rx="5" fill="#7a4b2a"/><path d="M-34 -12H34" stroke="#5a371f" stroke-width="4"/></g>
          ${d.g("p4", 0, 0, paper(d, 232, 356, "SEE COUNTER 4"), { c: "h" })}${stamp(d, "s4", 232, 306)}
          ${d.g("p1", 0, 0, paper(d, 408, 356, "SEE COUNTER 1"), { c: "h" })}${stamp(d, "s1", 408, 306)}` }),
        lines: [
          { say: "Shakuntala worked behind counter four for twenty-six years.", cap: "Shakuntala worked behind counter 4 for 26 years.", gap: 0.4, do: (s) => s.look("shakuntala", 1.35) },
          { by: "shakuntala", say: "Counter one had this stamp.", gap: 0.5, do: (s) => { s.cam(); s.show("s4", "p4"); } },
          { by: "shakuntala", say: "And I had this one.", gap: 0.5, do: (s) => s.show("s1", "p1") },
          { by: "shakuntala", say: "Now I've seen it again. Inside a computer!", gap: 0.8, do: (s) => { s.hide("s4", "p4", "s1", "p1"); s.look("shakuntala", 1.55); } },
        ] },
      { name: "The puzzle", draw: (d) => `${office()}
          ${mother(d, 100, 268, 1.05)}
          ${d.person("man", 244, 268, { style: "cap", hair: "#2b211e", moustache: "#2b211e", cloth: "#5a7d9a", skin: "#a8673f", s: 1.05 })}
          ${d.person("elder", 388, 268, { style: "knot", hair: "#d9dbe0", glasses: true, bindi: true, cloth: "#9a5a4a", shawl: "#e8dcc0", s: 1.05 })}
          <path d="M0 326H640V400H0Z" fill="#a8743f"/><path d="M0 326H640V336H0Z" fill="#fff3"/>
          ${d.g("front", 560, 270, `<rect x="-58" y="-44" width="116" height="84" rx="8" fill="#39434f"/><rect x="-50" y="-36" width="100" height="68" fill="#bfe0f2"/><path d="M-36 -18h70M-36 -2h50M-36 14h62" stroke="#59707e" stroke-width="5"/><path d="M-10 40h20v18h-20z" fill="#39434f"/>`)}
          ${d.g("back", 560, 270, `<rect x="-58" y="-44" width="116" height="84" rx="8" fill="#59636f"/><circle cy="-2" r="10" fill="#7d8894"/><path d="M-10 40h20v18h-20z" fill="#39434f"/>`, { c: "h" })}
          ${d.g("papers", 0, 0, [100, 244, 388].map((x) => `<rect x="${x - 44}" y="306" width="88" height="62" rx="4" fill="#fffdf6" stroke="#d8c9a8" stroke-width="2"/>`).join(""))}
          ${[[100, "₹20"], [244, "₹10"], [388, "₹50"]].map(([x, t], k) => d.g("a" + k, 0, 0, d.text(x, 347, t, { size: 28, w: 800 }), { c: "h" })).join("")}
          ${d.bubble("q1", 112, 128, "One wrong letter", { fill: "#fff" })}${d.bubble("q2", 250, 82, "One wrong letter", { fill: "#fff" })}${d.bubble("q3", 388, 128, "One wrong letter", { fill: "#fff" })}
          ${d.g("why", 244, 94, d.text(0, 0, "?", { size: 66, w: 800, fill: "#a5452f" }), { c: "h" })}`,
        lines: [
          { say: "On Wednesday, three people ask the same question, one after the other.", gap: 0.4, do: (s) => s.show("q1", "q2", "q3") },
          { say: "The answers: twenty rupees. Ten rupees. Fifty rupees.", cap: "The answers: 20 rupees. 10 rupees. 50 rupees.", gap: 0.8, do: (s) => { s.hide("q1", "q2", "q3"); s.show("a0", "a1", "a2"); } },
          { say: "They compare their papers. The clerk quietly turns the screen away. So who's right?", gap: 1, do: (s) => { s.hide("front"); s.show("back", "why"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ q: [1, 2.5, "Question", "❓"], law: [2, 1.6, "Law reader"], forms: [3, 1.6, "Forms expert"], fees: [2.5, 3.2, "Fees expert"], ans: [4, 2.5, "Answer", "📄"] }, [], `
          ${d.text(320, 62, "9 agents", { size: 24, w: 800, fill: "#ffd54a" })}
          ${d.sign("calls", 320, 352, "41 calls, 70 seconds", { size: 21 })}`, `${d.grid()}<rect x="168" y="34" width="304" height="274" rx="18" fill="#ffffff12" stroke="#ffffff55" stroke-width="3" stroke-dasharray="9 7"/>`),
        lines: [
          { say: "A question goes to nine AI agents. Each one asks a model, and then another agent.", gap: 0.4, do: (s) => { s.go("q", "law", { t: "one letter" }); s.go("law", "fees", { t: "one letter", wait: 1700 }); } },
          { say: "The law reader says: ask the forms expert. The forms expert says: ask the law reader.", gap: 0.8, do: (s) => { [0, 3000].forEach((w) => { s.go("law", "forms", { t: "ask him", wait: w, ms: 1300 }); s.go("forms", "law", { t: "ask her", wait: w + 1500, ms: 1300 }); }); } },
          { say: "Forty-one model calls and seventy seconds later, there's an answer.", cap: "41 model calls and 70 seconds later, there's an answer.", gap: 0.6, do: (s) => { s.show("calls"); s.go("fees", "ans", { t: "₹20?", fill: "#ffd54a", ms: 1800 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.naksha(), WHO, { extra: `
          ${d.g("tags", 244, 112, `<path d="M-108 -14Q0 8 108 -14" stroke="#7a4b2a" stroke-width="3" fill="none"/>${Array.from({ length: 10 }, (_, k) => `<g transform="translate(${-90 + k * 20} ${-8 + 8 * Math.sin((k / 9) * 3.14)})"><path d="M-7 8L0 0L7 8V30H-7Z" fill="#f0c75e"/><circle cy="9" r="2.5" fill="#7a4b2a"/></g>`).join("")}`, { c: "h" })}
          ${d.page("march", 396, 68, [], { s: 0.8, head: "Fees, March", c: "h" })}${d.g("line", 396, 80, `<path d="M-46 20L46 -28" stroke="#c4483a" stroke-width="7" stroke-linecap="round"/><path d="M-36 -10h60M-36 6h72M-36 22h50" stroke="#aab4c0" stroke-width="5"/>`, { c: "h" })}
          ${d.g("alone", 0, 0, `${d.naksha()}${wall(430, 148)}${d.who("shakuntala", 190, 262, 1.3)}${d.table()}`, { c: "h" })}` }),
        lines: [
          { by: "nachiket", say: "Nine agents! I love it. Can we give them a boss?", gap: 0.6, do: (s) => s.look("nachiket", 1.3) },
          { by: "dhananjay", say: "That would be number ten. Each one has a price tag.", gap: 0.8, do: (s) => { s.look("dhananjay", 1.3); s.show("tags"); } },
          { by: "lopamudra", say: "The fees expert knows the fees from March. They changed in July.", gap: 0.5, do: (s) => { s.hide("tags"); s.cam(396, 174, 1.15); s.show("march", "line"); } },
          { by: "gargi", say: "Shakuntala, how did you know it was twenty?", gap: 0.8, do: (s) => { s.hide("march", "line"); s.look("gargi", 1.35); } },
          { by: "shakuntala", say: "There was a table on the wall. With a date. We took it down.", gap: 1, do: (s) => { s.cam(); s.hide(...WHO); s.show("alone"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 30, "Friday 14:30, and on Monday 14,000 questions come"),
        lines: [
          { say: "Now you. On Monday, the line of people is there again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Add a tenth agent, a boss who reads all opinions and has the final word" },
            { l: "B", t: "Move all nine to the biggest model, and make them less random" },
            { l: "C", t: "Take the 12 most common questions out, and answer them with fixed steps and a table" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The boss doesn't know the fee either. It can only choose what sounds best. C is better: a table with a date knows the fee.",
            B: "The answers get a bit better, and cost much more. The July fee is still missing. C is better: write the known steps down, and use the table.",
            C: "Good choice! Clerks have known these steps for years. And they're most of the day's questions." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9dcc3"/><path d="M0 330H640V400H0Z" fill="#c8a273"/>${wall(130, 80)}
          ${d.g("loose", 0, 0, [[330, 66, "₹10", -10], [430, 110, "₹20", 8], [540, 60, "₹50", 12], [350, 170, "₹20", 6], [530, 164, "₹10", -8]].map(([x, y, t, a]) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x - 34}" y="${y - 40}" width="68" height="80" rx="5" fill="#fffdf6" stroke="#d8c9a8" stroke-width="2"/>${d.text(x, y + 9, t, { size: 25, w: 800 })}</g>`).join(""))}
          ${d.g("src", 0, 0, `<path d="M340 204L150 294M430 152L320 294M524 200L490 294" stroke="#8a6a3a" stroke-width="3" stroke-dasharray="7 6"/>${[[150, "Old paper"], [320, "New paper"], [490, "Prompt"]].map(([x, t]) => `<rect x="${x - 70}" y="294" width="140" height="42" rx="10" fill="#fffdf6"/>${d.text(x, 322, t, { size: 21, w: 800 })}`).join("")}`, { c: "h" })}
          ${d.g("mai", 0, 0, `${d.who("maitreyi", 530, 308, 1.05)}${Array.from({ length: 20 }, (_, k) => `<rect x="${230 + (k % 5) * 44}" y="${96 + Math.floor(k / 5) * 44}" width="36" height="36" rx="8" fill="${k < 9 ? "#6fbf87" : "#a9adb3"}"/>`).join("")}`, { c: "h" })}
          ${d.rule("The steps were always known.", "Nobody had written them down.")}`,
        lines: [
          { say: "Here's the cause. The fee lived in many places: old papers, new papers, and somebody's prompt.", gap: 0.6, do: (s) => s.show("src") },
          { by: "maitreyi", say: "I asked twenty times. Fee and papers were right nine times.", cap: "I asked 20 times. Fee and papers were right 9 times.", gap: 0.8, do: (s) => { s.hide("src", "loose"); s.show("mai"); } },
          { say: "The steps were always known. Nobody had written them down.", gap: 1.1, do: (s) => { s.hide("mai"); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ q: [1, 1.3, "Question", "❓"], rd: [2.5, 1.3, "Reader", "🔎"], rt: [4, 1.3, "Rule table", "📅"], wr: [4, 3, "Writer", "✍️"], ck: [2.5, 3, "Code check", "✅"], ans: [1, 3, "Answer", "📄"] }, ["q>rd", "rd>rt", "rt>wr", "wr>ck", "ck>ans"], `
          ${d.g("yt", 548, 96, `<rect x="-71" y="-27" width="142" height="54" rx="12" fill="#ffd54a" opacity=".3"/>`, { c: "h" })}
          ${d.sign("fee", 475, 168, "₹20, from 1 July", { size: 19 })}
          ${d.then("Before: 70 seconds", "Now: 4 seconds", 344)}
          ${d.g("agent", 130, 346, `<circle r="18" fill="#ffd98a" class="fl-lamp"/><g stroke="#e8dcc0" stroke-width="5" stroke-linecap="round"><path d="M-42 -16V30M-25 8V30M25 8V30M42 -16V30M-42 16H42"/></g>`, { c: "h" })}${d.sign("only", 300, 350, "Strange cases only", { size: 20 })}
          ${d.sign("cost", 320, 350, "The price: a table needs care", { size: 20 })}`),
        lines: [
          { say: "Now a small model only reads the question. A table with dates knows the fee.", gap: 0.5, do: (s) => { s.go("q", "rd", { t: "one letter" }); s.go("rd", "rt", { t: "one letter", wait: 1400 }); s.show("yt", "fee"); } },
          { say: "A model writes it kindly, and code checks the numbers.", gap: 0.5, do: (s) => { s.go("rt", "wr", { t: "₹20" }); s.go("wr", "ck", { t: "₹20", wait: 1300 }); s.go("ck", "ans", { t: "₹20", fill: "#c9f2d6", wait: 2600 }); } },
          { say: "From seventy seconds to four. And twenty times, the same answer.", cap: "From 70 seconds to 4. And 20 times, the same answer.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "One agent stays, for strange cases, with firm limits.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("agent", "only"); } },
          { say: "The price: two clerks must read the new orders every Tuesday.", gap: 0.6, do: (s) => { s.hide("agent", "only"); s.show("cost"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["If you can write the steps", "down, write them down."], "Models write. Rules decide. Code checks.", "Nobody goes to counter four any more.", `
          <rect x="30" y="90" width="140" height="96" rx="4" fill="#fffdf6" stroke="#7a4b2a" stroke-width="5"/><path d="M30 122H170M30 154H170M100 90V186" stroke="#c4b28c" stroke-width="3"/><circle cx="100" cy="80" r="5" fill="#59707e"/>
          ${stamp(d, "st", 100, 244).replace('class="h"', 'class=""')}
          ${paper(d, 104, 282, "SEE COUNTER 4")}${d.g("cross", 104, 282, `<path d="M-70 8L70 -10" stroke="#4a5563" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("tea", 110, 352, `<path d="M-24 -26H24L18 16H-18Z" fill="#fff" stroke="#c0a070" stroke-width="3"/><path d="M-19 -14H19L16 0H-16Z" fill="#a85f2c"/><path d="M24 -18q18 2 -3 22" stroke="#c0a070" stroke-width="5" fill="none"/><path d="M-8 -34q-8 -10 0 -18M8 -34q-8 -10 0 -18" stroke="#b9a98a" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "gargi", say: "If you can write the steps down, write them down.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Models read and write. Rules decide. Code checks.", gap: 0.8, do: (s) => s.show("l2") },
          { by: "shakuntala", say: "And nobody goes to counter four any more. Finally, tea!", gap: 0.8, do: (s) => { s.show("l3", "cross", "tea"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
