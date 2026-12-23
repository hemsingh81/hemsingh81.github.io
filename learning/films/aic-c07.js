/* The film of Chapter 7 of the AI Chronicles: the helpline that learned by heart */
(() => {
  const T = window.LabFilm.people({ sukhiya: ["w12", "Sukhiya, a farmer", { style: "long", hair: "#2a211d", cloth: "#b0612f", skin: "#94592f", bindi: true }] });
  const room = (d, extra = "") => d.room("#e3ebe6", "#b9c9bf", { extra });
  const cal = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<rect x="-96" y="-106" width="200" height="220" rx="8" fill="#0003"/><rect x="-100" y="-110" width="200" height="220" rx="8" fill="#fffdf6"/>
    <circle cx="-40" cy="-118" r="5" fill="#7a4b2a"/><circle cx="40" cy="-118" r="5" fill="#7a4b2a"/>${d.text(0, -76, "March", { size: 30, w: 800, fill: "#a8433a" })}
    <rect x="-86" y="-62" width="172" height="98" rx="4" fill="#f4b266"/><circle cx="42" cy="-20" r="22" fill="#ffe0a0"/><path d="M-86 14Q0 -6 86 14V36H-86Z" fill="#8a7a3a"/>
    <path d="M-48 -26h32v18h30v22h-62z" fill="#c23b32"/><path d="M-44 -22h22v13h-22z" fill="#cfe8ef"/><path d="M6 -8v-16" stroke="#444" stroke-width="5"/><circle cx="-36" cy="16" r="17" fill="#333"/><circle cx="-36" cy="16" r="7" fill="#ccc"/><circle cx="10" cy="22" r="11" fill="#333"/><circle cx="10" cy="22" r="4" fill="#ccc"/>
    ${Array.from({ length: 21 }, (_, k) => `<rect x="${-82 + (k % 7) * 25}" y="${48 + Math.floor(k / 7) * 19}" width="15" height="11" rx="2" fill="#d9d3c4"/>`).join("")}`, { s, c });
  const paper = (d, id, x, y, top, big, c = "h", col = "#3b6ea5") => d.g(id, x, y, `<rect x="-62" y="-52" width="130" height="108" rx="6" fill="#0002"/><rect x="-65" y="-56" width="130" height="108" rx="6" fill="#fff"/><rect x="-65" y="-56" width="130" height="30" rx="6" fill="${col}"/>${d.text(0, -35, top, { size: 17, w: 800, fill: "#fff" })}${d.text(0, 18, big, { size: 25, w: 800 })}`, { c });
  const shelf = (d, x, y) => d.g("shelf", x, y, `<path d="M-80 0H80M-80 70H80" stroke="#8a5a35" stroke-width="9"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-72 + k * 25}" y="${-52 + (k % 2) * 6}" width="19" height="${48 - (k % 2) * 6}" rx="2" fill="${["#fff", "#f3e7c8", "#dbe8f4"][k % 3]}" stroke="#0003"/><rect x="${-72 + (5 - k) * 25}" y="22" width="19" height="44" rx="2" fill="${["#fff", "#f3e7c8", "#dbe8f4"][(k + 1) % 3]}" stroke="#0003"/>`).join("")}`);
  const field = () => `<rect width="640" height="400" fill="#f6dfae"/><circle cx="560" cy="180" r="34" fill="#ffd27a"/><path d="M0 220Q320 196 640 220V400H0Z" fill="#8fae5a"/><path d="M0 300H640V400H0Z" fill="#7c9a48"/>
    <g stroke="#d9b85a" stroke-width="4" stroke-linecap="round">${Array.from({ length: 46 }, (_, k) => `<path d="M${8 + k * 14} ${262 + (k * 7) % 26}v-22"/><path d="M${14 + k * 14} ${382 + (k * 5) % 14}v-26"/>`).join("")}</g>`;
  const scarf = (svg) => svg.replace('<g class="smile">', '<path d="M-38 -48C-52 -132 52 -132 38 -48L30 -40C40 -84 24 -98 0 -98C-24 -98 -40 -84 -30 -40Z" fill="#3f8a55"/><path d="M-26 -108Q0 -120 26 -108" stroke="#8fd1a0" stroke-width="3" fill="none"/><path d="M-19 -52q-4 3 -6 7M19 -52q4 3 6 7" stroke="#3a140870" stroke-width="2" fill="none"/><g class="smile">');
  const waves = `<g stroke="#2f7f7c" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-22 -10v20M-8 -24v48M6 -16v32M20 -6v12"/></g>`;
  const bag = (d, x) => `<path d="M${x - 30} -68Q${x} -82 ${x + 30} -68L${x + 34} 0H${x - 34}Z" fill="#c99a5b"/><path d="M${x - 24} -68Q${x} -58 ${x + 24} -68" stroke="#7a4b2a" stroke-width="4" fill="none"/>${d.text(x, -24, "Feed", { size: 17, w: 800 })}`;

  window.LabFilm.films["aic-c07"] = { title: "The helpline that learned by heart", cast: { ...T },
    scenes: [
      { name: "The calendar", draw: (d) => `${room(d, `<path d="M0 306H190V322H0ZM30 322h14v78h-14zM150 322h14v78h-14z" fill="#8a5a35"/><path d="M62 272h38l-5 34H67z" fill="#fff"/><path d="M100 280q18 2 0 18" stroke="#fff" stroke-width="5" fill="none"/>`)}
          ${shelf(d, 544, 250)}${cal(d, "cal", 320, 262, 1)}
          ${d.text(320, 56, "The helpline that", { size: 40, w: 800, fill: "#1f3a4d", id: "t1" })}${d.text(320, 102, "learned by heart", { size: 40, w: 800, fill: "#9a4a22", id: "t2" })}`,
        lines: [{ say: "This calendar is beautiful. It's also two years old. Remember it, please.", gap: 0.8 }] },
      { name: "The farmer", draw: (d) => `${field()}
          ${scarf(d.who("sukhiya", 150, 300, 1.3))}${d.g("ear", 196, 214, `<rect x="-11" y="-24" width="22" height="46" rx="6" fill="#23282f"/>`)}
          ${d.g("cart", 500, 338, `<path d="M-90 0H86L98 -26" stroke="#7a4b2a" stroke-width="10" fill="none"/>${bag(d, -40)}${d.g("bag2", 40, 0, bag(d, 0))}<circle cx="-46" cy="18" r="17" fill="none" stroke="#4a3426" stroke-width="7"/><circle cx="46" cy="18" r="17" fill="none" stroke="#4a3426" stroke-width="7"/>`)}
          ${d.g("pale", 540, 302, `<rect x="-36" y="-42" width="72" height="80" rx="12" fill="#f6efdcbb"/>`, { c: "h" })}
          ${d.phone("saarthi", 345, 182, waves, { s: 0.85, c: "h" })}${d.bubble("says", 345, 66, "Latest sheet: 6 units")}
          ${paper(d, "w14", 505, 160, "W-14", "4 units")}`,
        lines: [
          { say: "Sukhiya grows wheat. She asks the farm helpline how much feed her field needs.", do: (s) => s.cam(150, 240, 1.7) },
          { by: "saarthi", say: "According to the latest sheet, give six units.", cap: "According to the latest sheet, give 6 units.", do: (s) => { s.cam(); s.show("saarthi", "says"); } },
          { by: "sukhiya", say: "It sounds so sure! It even knows the sheet by name.", gap: 0.8, do: (s) => { s.hide("saarthi", "says"); s.cam(180, 225, 1.5); } },
          { say: "But the latest sheet says four. She has bought too much.", cap: "The latest sheet says 4. She has bought too much.", gap: 0.8, do: (s) => { s.cam(320, 200, 1.05); s.show("w14", "pale"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${cal(d, "cal", 112, 216, 0.82)}
          ${paper(d, "old", 262, 236, "Old sheet", "6 units", "", "#8d8681")}${paper(d, "new", 374, 186, "New sheet", "4 units")}
          ${d.sign("days", 316, 312, "9 days", { size: 28, fill: "#ffd54a" })}
          ${d.num("num", 520, 200, "92%", "every night", { c: "h" })}${d.lamp("lamp", 566, 156)}`,
        lines: [
          { say: "The sheet changed nine days ago. The helpline still says the old number.", cap: "The sheet changed 9 days ago. The helpline still says the old number.", do: (s) => { s.hide("num", "lamp"); s.show("new", "days"); s.cam(320, 220, 1.2); } },
          { say: "And each night, a test gives it ninety-two percent. Everything is green. So why is it wrong?", cap: "And each night, a test gives it 92%. Everything is green. So why is it wrong?", gap: 0.8, do: (s) => { s.cam(); s.show("num", "lamp"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ sheets: [1, 2, "Sheets", "📄", { c: "h" }], training: [2, 2, "Training", "", { c: "h" }], model: [3, 2, "Model", "", { c: "h" }], farmer: [4, 2, "Farmer", "", { c: "h" }], test: [3, 4, "Test", "", { c: "h" }] },
          ["sheets>training", "training>model", "model>farmer", "model>test"],
          `${d.g("cup", 92, 254, `<rect x="-34" y="-40" width="68" height="84" rx="6" fill="#a8743f"/><path d="M0 -40V44" stroke="#5f3820" stroke-width="3"/><circle cx="-8" cy="4" r="4" fill="#ffd54a"/><circle cx="8" cy="4" r="4" fill="#ffd54a"/>`, { c: "h" })}
          ${d.sign("dec1", 516, 334, "December", { size: 18, fill: "#fff3c9" })}${d.sign("dec2", 396, 100, "December", { size: 18, fill: "#fff3c9" })}`),
        lines: [
          { say: "There are four hundred and twelve advice sheets. In December, the team trained a model with them.", cap: "There are 412 advice sheets. In December, the team trained a model with them.", do: (s) => { s.show("sheets", "training", "model"); s.send([[92, 158], [244, 158], [396, 158]], { t: "412", wait: 900 }); } },
          { say: "Now it knows them by heart. It answers without opening a sheet.", do: (s) => { s.show("farmer", "cup"); s.go("model", "farmer", { t: "6 units", wait: 700 }); } },
          { say: "The answers for the test were written in December too.", do: (s) => { s.show("test", "dec1", "dec2"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["sahadev", "abhimanyu", "madhavan", "sulochana", "savitri"], { tea: false, extra: `
          ${cal(d, "wcal", 556, 84, 0.56)}
          ${d.g("book", 72, 312, `<rect x="-32" y="-40" width="64" height="76" rx="5" fill="#7b2d52"/><path d="M0 -22l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#f1cf6a"/>`)}
          ${d.g("pile", 72, 352, [0, 1, 2, 3, 4].map((k) => `<rect x="${-44 + (k % 2) * 6}" y="${-k * 17}" width="84" height="15" rx="3" fill="${["#7b2d52", "#3d6f8e", "#4f7a55", "#b0812f", "#7d5a94"][k]}"/>`).join(""), { c: "h" })}
          ${d.sign("hand", 540, 324, "W-14: 4 units", { size: 17, c: "h" })}
          ${d.sign("board", 340, 96, ["Test answers:", "December"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}
          ${d.g("two", 320, 350, [-58, 58].map((x) => `<rect x="${x - 52}" y="-24" width="104" height="48" rx="6" fill="#7b2d52"/><rect x="${x - 46}" y="-18" width="92" height="36" rx="3" fill="#fff3c9"/>${d.text(x, 6, "December", { size: 17, w: 800 })}`).join(""), { c: "h" })}` }),
        lines: [
          { by: "sahadev", say: "Impossible! That sheet is one of its best chapters.", do: (s) => s.look("sahadev", 1.5) },
          { by: "savitri", say: "It says \"latest sheet\". I have the latest sheet in my hand!", do: (s) => { s.show("hand"); s.cam(500, 230, 1.45); } },
          { by: "sahadev", say: "Then we train it again tonight. My student works hard.", do: (s) => { s.hide("book"); s.show("pile"); s.look("sahadev", 1.5); } },
          { by: "abhimanyu", say: "But who wrote the right answers for the test?", gap: 0.8, do: (s) => { s.hide("pile"); s.look("abhimanyu", 1.5); } },
          { by: "sulochana", say: "We did. From the sheets. In December. Oh.", gap: 0.8, do: (s) => { s.show("board"); s.cam(410, 180, 1.3); } },
          { by: "madhavan", say: "So the student and the examiner have the same old book.", gap: 0.8, do: (s) => { s.hide("board", "hand"); s.show("two"); s.cam(320, 260, 1.45); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 55, "11:55, and farmers are still calling"),
        lines: [
          { say: "Now you. The phone rings again, and it may be the next wrong number. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Train the model again tonight with the new sheet" },
            { l: "B", t: "Stop all answers about amounts, and send those questions to field officers" },
            { l: "C", t: "Add one line to the prompt: \"The amount is now 4 units\"" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "Farmers hear the old number until tomorrow. And later, nine of forty answers mixed old and new. B is better: stop the amounts first.", cap: "Farmers hear the old number until tomorrow. And later, 9 of 40 answers mixed old and new. B is better: stop the amounts first." },
            B: "Good choice! The officers get more calls. But from this minute, nobody buys the wrong bags.",
            C: { say: "It helps with this sheet. But thirty-four sheets have changed, and you know only one. B is better: stop the amounts first.", cap: "It helps with this sheet. But 34 sheets have changed, and you know only one. B is better: stop the amounts first." } } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}
          ${d.g("jar", 160, 230, `<rect x="-92" y="-104" width="184" height="212" rx="34" fill="#d6eef4" stroke="#7fa9b8" stroke-width="5"/><rect x="-66" y="-130" width="132" height="30" rx="9" fill="#7a4b2a"/>
            ${Array.from({ length: 24 }, (_, k) => `<rect x="${-74 + (k % 6) * 26}" y="${-10 + Math.floor(k / 6) * 26 + (k % 3) * 3}" width="20" height="24" rx="2" fill="#fffdf6" stroke="#9fb3c4"/>`).join("")}${d.text(0, -62, "Model", { size: 30, w: 800 })}${d.text(0, -30, "December", { size: 22, w: 800, fill: "#9a4a22" })}`)}
          ${shelf(d, 520, 230)}
          ${d.g("hand", 440, 190, `<path d="M6 34L80 60" stroke="#b97a4b" stroke-width="22" stroke-linecap="round"/><rect x="-48" y="-30" width="96" height="62" rx="5" fill="#fff" stroke="#3b6ea5" stroke-width="3"/>${d.text(0, 7, "4 units", { size: 22, w: 800 })}<circle cx="14" cy="36" r="15" fill="#b97a4b"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="276" y="140" width="344" height="170" rx="16" fill="#22303c"/>${d.bars("b", 296, 176, 220, [["Changed sheets: 8%", 8, "8%", "#8fc1ff"], ["Questions about them: 31%", 31, "31%", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.rule("Training gives habits.", "Facts belong on the shelf.")}`,
        lines: [
          { say: "Here's the cause. The model keeps December inside, and nobody can change one page.", do: (s) => { s.cam(280, 210, 1.2); s.show("hand"); s.move("hand", -130, 0); } },
          { say: "Only thirty-four sheets changed. But almost a third of all questions are about them.", cap: "Only 34 of 412 sheets changed. But 31% of the questions are about them.", gap: 0.8, do: (s) => { s.cam(); s.hide("hand", "shelf"); s.move("jar", -28, 0, 0.82); s.show("cmp"); } },
          { say: "Training gives habits. Facts belong on the shelf.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ farmer: [1, 2, "Farmer"], search: [2, 2, "Search"], model: [3, 2, "Model"], check: [4, 2, "Check"], sheets: [2, 1, "Sheets", "📄"], phone: [3, 3, "Phone", "📱"] },
          ["farmer>search", "search>model", "model>check", "sheets>search", "check>phone"],
          `${d.g("tick", 604, 124, `<circle r="17" fill="#35c46a"/><path d="M-8 0l6 7 11 -13" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.g("hat", 548, 262, `<path d="M-34 6C-34 -34 34 -34 34 6Z" fill="#c9b37a"/><rect x="-44" y="4" width="88" height="11" rx="5" fill="#a8925a"/><circle cy="-12" r="7" fill="#f1cf6a"/>${d.text(0, 42, "Officer", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263f"/>${d.bars("b", 90, 92, 440, [["Before: 65%", 65, "65%", "#ff9f8f"], ["Now: 95%", 95, "95%", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 290, "4.32 rupees, not 4.00", { size: 28, fill: "#ffd54a" })}`),
        lines: [
          { say: "Now the helpline looks at the shelf for each question. The model only reads and answers.", do: (s) => { s.go("farmer", "search", { t: "How much?" }); s.send([[244, 70], [244, 158], [396, 158]], { t: "4 units", fill: "#c9f2d6", wait: 1800, ms: 1200 }); s.on("sheets", "hot"); } },
          { say: "Then code checks the number and the source. If something is wrong, an officer answers.", do: (s) => { s.off("sheets", "hot"); s.go("model", "check", { t: "4 units" }); s.show("tick", "hat"); } },
          { say: "Before, sixty-five percent of the answers were right. Now it's ninety-five.", cap: "Before, 65% of the answers were right. Now it's 95%.", gap: 0.8, do: (s) => { s.hide("farmer", "search", "model", "check", "sheets", "phone", "tick", "hat"); s.show("cmp"); } },
          { say: "The price: each question costs a little more, and the answer comes a little later.", do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "The model lived in December.", "How often does this fact change?", "Beautiful. Wrong year.",
          `${cal(d, "cal", 105, 196, 0.8)}${d.sign("hw", 105, 320, ["Beautiful.", "Wrong year."], { size: 19, fill: "#fff3c9", ink: "#2b4a8a" })}`),
        lines: [
          { by: "sahadev", say: "My student was honest. He only lived in December.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "madhavan", say: "So ask of each fact: how often does it change?", gap: 0.6, do: (s) => s.show("l2") },
          { by: "savitri", say: "And I'll keep my calendar. Beautiful. Wrong year.", gap: 0.8, do: (s) => s.show("l3", "hw") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
