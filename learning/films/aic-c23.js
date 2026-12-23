/* The film of Chapter 23 of the AI Chronicles: a real page, but not his page */
(() => {
  const T = window.LabFilm.people({
    bhagirath: ["m57", "Bhagirath, a retired bus conductor", { style: "short", hair: "#8d8681", moustache: "#8d8681", cloth: "#9a8a52", trim: "#d9cc99", skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const hall = () => `<rect width="640" height="400" fill="#4a3526"/>${[40, 100, 160, 220].map((y) => `<path d="M0 ${y}H640" stroke="#7a5536" stroke-width="7"/>${Array.from({ length: 36 }, (_, k) => `<rect x="${k * 18 + 2}" y="${y - 40 + (k % 3) * 5}" width="13" height="${36 - (k % 3) * 5}" fill="${["#8f6a45", "#a9804f", "#6f5138", "#b0946a"][(k + y / 20) % 4 | 0]}"/>`).join("")}`).join("")}<rect width="640" height="70" fill="#20150f99"/><rect x="262" y="24" width="116" height="186" rx="56" fill="#f6e3b0"/><path d="M320 24V210M262 110H378" stroke="#7a5536" stroke-width="6"/><path d="M262 210L140 400H500L378 210Z" fill="#fff2c022"/><path d="M0 320H640V400H0Z" fill="#8a6441"/>`;
  const cat = (d, id, x, y, s = 1) => d.g(id, x, y, `<ellipse cx="0" cy="-22" rx="56" ry="30" fill="#e8933d"/><path d="M-20 -48q6 14 0 26M2 -52q6 14 0 28M24 -48q6 14 0 26" stroke="#c46f22" stroke-width="6" fill="none"/><path d="M52 -16Q70 6 30 6" stroke="#e8933d" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="-44" cy="-22" r="26" fill="#f0a24e"/><path d="M-66 -34L-62 -58L-46 -46ZM-40 -46L-24 -58L-22 -32Z" fill="#f0a24e"/><path d="M-56 -22q5 5 10 0M-40 -22q5 5 10 0" stroke="#4a2c17" stroke-width="3" fill="none"/>${d.g("eye" + id, -35, -22, `<circle r="6" fill="#fff"/><circle r="3" fill="#2a1d10"/>`, { c: "h" })}<path d="M-46 -12q3 4 6 0" stroke="#4a2c17" stroke-width="2" fill="none"/>`, { s });
  const table = (y) => `<rect x="190" y="${y}" width="260" height="16" rx="5" fill="#a8743f"/><path d="M210 ${y + 16}V400M430 ${y + 16}V400" stroke="#8a5f37" stroke-width="12"/>`;
  const screen = (d, x, y, s = 1) => d.laptop("saarthi", x, y, `<g stroke="#7fe0d8" stroke-width="6" fill="none" stroke-linecap="round"><path d="M-36 -8v16M-18 -22v44M0 -14v28M18 -28v56M36 -8v16"/></g>`, { s });
  const cup = `<path d="M-24 -46H24Q22 -10 0 -6Q-22 -10 -24 -46Z" fill="#cfd6de" stroke="#8d99a6" stroke-width="3"/><path d="M-24 -38q-18 2 -8 18l10 2M24 -38q18 2 8 18l-10 2" stroke="#8d99a6" stroke-width="4" fill="none"/><path d="M0 -6V8M-18 12H18" stroke="#8d99a6" stroke-width="7" stroke-linecap="round"/>`;
  const tablePaper = `<rect x="-36" y="-44" width="72" height="88" rx="4" fill="#fffdf6" stroke="#b9a87a" stroke-width="2"/><path d="M-28 -22H28M-28 -2H28M-28 18H28M-4 -34V32" stroke="#9a8f74" stroke-width="3"/>`;
  const flow = (d, pieces) => d.system({ notices: [1, 2, "Notices", "", { c: "h" }], cut: [2, 2, "Cut", "✂️", { c: "h" }], pieces: [3, 2, pieces[0], "", pieces[1]], search: [3, 4, "Search", "🔍", { c: "h" }], saarthi: [4, 4, "Saarthi", "", { c: "h" }] },
    ["notices>cut", "cut>pieces", "pieces>search", "search>saarthi"]);

  window.LabFilm.films["aic-c23"] = { title: "A real page, but not his page", cast: { ...T },
    scenes: [
      { name: "The reading room", draw: (d) => `${hall()}${table(318)}
          ${d.g("files", 320, 318, `<rect x="-90" y="-16" width="180" height="16" fill="#d9c89a"/><rect x="-80" y="-30" width="160" height="14" fill="#c2574b"/>`)}${cat(d, "cat", 326, 288, 1.3)}
          ${d.sign("name", 500, 292, "Chapati", { size: 22, fill: "#fff6df" })}
          ${d.text(150, 100, "A real page,", { size: 36, w: 800, fill: "#fff", id: "t1" })}${d.text(490, 100, "not his page", { size: 36, w: 800, fill: "#ffd54a", id: "t2" })}`,
        lines: [
          { say: "Eleven million pages live in this house. They're about houses, taxes and land. And one cat always sleeps on the page that you need.", cap: "11 million pages live in this house: houses, taxes and land. And one cat always sleeps on the page that you need.", gap: 0.8, do: (s) => { s.show("name"); s.move("cat", 0, -5, 1.04); } },
        ] },
      { name: "The race", draw: (d) => `${hall()}${d.who("purushottam", 140, 262, 1.25)}${d.who("vaidehi", 830, 262, 1.2)}${d.table()}
          ${screen(d, 420, 246)}${d.g("cup", 290, 314, cup)}
          ${d.g("glass", 420, 236, `<circle r="20" fill="#20303f" stroke="#ffd54a" stroke-width="6"/><path d="M14 14L30 30" stroke="#ffd54a" stroke-width="8" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="90" y="40" width="460" height="200" rx="18" fill="#13263ff5"/>${d.bars("b", 130, 90, 370, [["Purushottam: 30 min", 1800, "30 min", "#8fc1ff"], ["Saarthi: 20 s", 20, "20 s", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.g("card", 140, 200, `<rect x="-42" y="-28" width="84" height="56" rx="6" fill="#fffdf6" stroke="#8a6a3a"/><circle r="18" fill="none" stroke="#3b5ea5" stroke-width="4"/><circle r="8" fill="#3b5ea5"/>`, { c: "h" })}`,
        lines: [
          { say: "Today there's a race. The old record keeper walks. Saarthi, the new assistant, searches.", do: (s) => { s.show("glass"); s.move("purushottam", -55, 0); } },
          { say: "Five questions. He needs thirty minutes, and Saarthi needs twenty seconds!", cap: "Five questions. He needs 30 minutes, and Saarthi needs 20 seconds!", gap: 0.8, do: (s) => { s.hide("glass"); s.show("cmp"); } },
          { by: "vaidehi", say: "Ninety times faster! Here's your cup!", cap: "90 times faster! Here's your cup!", gap: 0.8, do: (s) => { s.hide("cmp"); s.move("vaidehi", -260, 0); s.move("cup", 55, 0, 1.2); s.cam(); } },
          { by: "purushottam", say: "A paper without a stamp is only a rumour.", gap: 0.9, do: (s) => { s.move("purushottam", 40, 0); s.show("card"); s.move("card", 205, 66, 0.6); s.cam(260, 230, 1.15); } },
        ] },
      { name: "The wrong number", draw: (d) => `${room(d)}${d.who("bhagirath", 150, 262, 1.3)}${d.table()}
          ${screen(d, 490, 246)}
          ${d.g("bag", 62, 318, `<path d="M-30 -20H30L36 22H-36Z" fill="#8a5a33"/><path d="M-18 -20q18 -18 36 0" stroke="#5f3a1f" stroke-width="5" fill="none"/>`)}
          ${d.sign("ward", 180, 60, "Ward 12, year 2001", { size: 24, fill: "#fff6df" })}
          ${d.bubble("rate", 490, 144, "₹6", { fill: "#fff", w: 90 })}
          ${d.g("pg", 320, 180, `<rect x="-66" y="-84" width="132" height="168" rx="6" fill="#fffdf6" stroke="#b9a87a" stroke-width="2"/><path d="M-50 -60H50M-50 -40H30M-50 20H50M-50 50H50M0 6V66" stroke="#9a8f74" stroke-width="3"/>${d.g("six", 0, -8, `<rect x="-30" y="-20" width="60" height="34" rx="8" fill="#ffd54a00"/>${d.text(0, 6, "₹6", { size: 24, w: 800 })}`)}${d.g("glow", 0, -8, `<rect x="-30" y="-20" width="60" height="34" rx="8" fill="none" stroke="#e8a33d" stroke-width="5"/>`, { c: "h" })}`, { c: "h" })}
          ${[0, 1, 2, 3, 4, 5].map((k) => d.g("co" + k, 230 + k * 24, 348, `<circle r="11" fill="#eaa624" stroke="#a9741a" stroke-width="2"/>`, { c: "h" })).join("")}`,
        lines: [
          { say: "Later, Bhagirath asks about an old tax for his house in Ward Twelve.", cap: "Later, Bhagirath asks about an old tax for his house in Ward 12.", do: (s) => s.show("ward") },
          { by: "saarthi", say: "The rate was six rupees for each square foot.", cap: "The rate was ₹6 for each square foot.", do: (s) => { s.hide("ward"); s.show("rate", "pg"); s.cam(420, 200, 1.15); } },
          { by: "bhagirath", say: "Here's the exact money. I borrowed a part of it from my neighbour.", gap: 0.8, do: (s) => { s.show("co0", "co1", "co2", "co3", "co4", "co5"); s.cam(230, 250, 1.35); } },
          { say: "Saarthi even shows him the page. The page is real. The six is really on it. But the old record keeper only shakes his head. Why?", cap: "Saarthi shows him the page. It's real, and the 6 is on it. But the old record keeper only shakes his head. Why?", gap: 1, do: (s) => { s.hide("rate"); s.show("glow"); s.cam(320, 185, 1.6); } },
        ] },
      { name: "How the search works", draw: (d) => flow(d, ["Pieces", { c: "h" }]),
        lines: [
          { say: "A program cuts all old notices into small pieces.", do: (s) => { s.show("notices", "cut", "pieces"); s.send([[92, 158], [244, 158]], { t: "a long notice", fill: "#fff6df", wait: 700, ms: 1200 }); [0, 500, 1000].forEach((w) => s.send([[244, 158], [396, 158]], { t: "piece", fill: "#fff6df", wait: 2300 + w })); } },
          { say: "The search finds five pieces that look right. Saarthi reads them, and answers.", cap: "The search finds 5 pieces that look right. Saarthi reads them, and answers.", gap: 0.8, do: (s) => { s.show("search", "saarthi"); s.send([[396, 158], [396, 334], [548, 334]], { t: "5 pieces", wait: 900, ms: 1200 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["vaidehi", "sahadev", "abhimanyu", "purushottam"], { tea: false, extra: `
          ${d.g("file", 320, 368, `<rect x="-62" y="-6" width="124" height="14" fill="#c2574b"/>`)}${cat(d, "cat", 325, 362, 0.75)}
          ${d.g("big", 320, -110, `<rect x="-80" y="-56" width="160" height="112" rx="14" fill="#8fa6c4"/><rect x="-66" y="-42" width="132" height="26" rx="8" fill="#eef4fb"/><circle cx="-40" cy="20" r="11" fill="#7df0a8"/>${d.text(20, 27, "Bigger", { size: 22, w: 800 })}`)}
          ${d.g("paper", 500, 318, tablePaper, { c: "h" })}${d.g("zoom", 320, 100, `<g transform="scale(1.9)">${tablePaper}</g>`, { c: "h" })}
          ${d.g("back", 500, 318, `<rect x="-36" y="-44" width="72" height="88" rx="4" fill="#f4ecd6" stroke="#b9a87a" stroke-width="2"/>`, { c: "h" })}` }),
        lines: [
          { by: "vaidehi", say: "Can we take a bigger model? Tonight?", do: (s) => { s.move("big", 0, 412); s.cam(220, 200, 1.2); } },
          { by: "sahadev", say: "It copied the number perfectly. It's a very careful student!", gap: 0.8, do: (s) => { s.hide("big"); s.look("sahadev", 1.35); } },
          { by: "purushottam", say: "It's a true page. It isn't his page.", gap: 0.8, do: (s) => { s.show("paper"); s.cam(480, 250, 1.35); } },
          { by: "abhimanyu", say: "How do you see that, sir? There's no ward on it.", gap: 0.7, do: (s) => { s.show("zoom"); s.cam(); } },
          { by: "purushottam", say: "Exactly.", gap: 1, do: (s) => { s.hide("zoom", "paper"); s.show("back", "eyecat"); s.cam(430, 270, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 30, "16:30, and the counter closes at 20:00"),
        lines: [
          { say: "Now you. One answer in five shows the wrong ward or year. What do you do tonight?", gap: 0.2, ask: [
            { l: "A", t: "Change to a bigger and cleverer model" },
            { l: "B", t: "Give Saarthi 40 pieces, not 5" },
            { l: "C", t: "Search only in the right ward and year, and ask when they're missing" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "Only two more answers of two hundred are right. It can't read a label that isn't there. C is better: search only the right ward.", cap: "Only 2 more answers of 200 are right. It can't read a label that isn't there. C is better: search only the right ward." },
            B: "Now it gets a pile of tables that all look the same. C is better: search only the right ward.",
            C: "Good choice! The office has an old card list with every ward. It takes one evening." } },
        ] },
      { name: "The cause", draw: (d) => {
        const lines = (y, n) => Array.from({ length: n }, (_, k) => `<path d="M-100 ${y + k * 16}H${80 - (k % 3) * 20}" stroke="#b0a78e" stroke-width="5" stroke-linecap="round"/>`).join("");
        const slip = (h) => `<rect x="-124" y="${-h / 2}" width="248" height="${h}" rx="6" fill="#fffdf6" stroke="#b9a87a" stroke-width="2"/>`;
        const grid = `<path d="M-90 -20H90M-90 6H90M-90 32H90M-30 -28V40M30 -28V40" stroke="#6f6650" stroke-width="4"/>`;
        return `${room(d)}
          ${d.g("mid", 320, 196, `${slip(116)}${lines(-30, 5)}`)}
          ${d.g("head", 320, 92, `${slip(70)}${d.text(0, 8, "Ward 12, 1998 to 2004", { size: 21, w: 800 })}`)}
          ${d.g("tab", 320, 300, `${slip(90)}${grid}`)}
          ${d.g("hi", 320, 92, `<rect x="-130" y="-42" width="260" height="84" rx="10" fill="none" stroke="#e8a33d" stroke-width="6"/>`, { c: "h" })}
          ${d.g("hi2", 320, 300, `<rect x="-130" y="-52" width="260" height="104" rx="10" fill="none" stroke="#e8a33d" stroke-width="6"/>`, { c: "h" })}
          ${d.g("cuts", 0, 0, `<path d="M170 132H470M170 258H470" stroke="#c0503c" stroke-width="5" stroke-dasharray="12 9"/>`, { c: "h" })}
          ${d.g("many", 0, 0, [...[0, 1, 2, 3].flatMap((r) => [50, 126, 514, 590].map((x) => [x, 52 + r * 88])), ...[232, 320, 408].flatMap((x) => [[x, 118], [x, 206]])].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-32" y="-34" width="64" height="68" rx="5" fill="#fffdf6" stroke="#b9a87a"/><path d="M-22 6H22M-22 18H22M0 0V26" stroke="#9a8f74" stroke-width="3"/>${d.text(0, -7, "?", { size: 24, w: 800, fill: "#9a4a22" })}</g>`).join(""), { c: "h" })}
          ${d.rule("Every piece must know its home.", "If you cut it, label it.")}`; },
        lines: [
          { say: "The ward stands at the top. The numbers stand at the bottom.", do: (s) => s.show("hi", "hi2") },
          { say: "Then the program cut between them. The numbers lost their ward.", gap: 0.8, do: (s) => { s.hide("hi", "hi2"); s.show("cuts"); s.move("head", -150, -14); s.move("mid", -150, 0); s.move("tab", 160, -30); } },
          { say: "Now four hundred and thirty-two tables look nearly the same. And nobody knows whose they are.", cap: "Now 432 tables look nearly the same. And nobody knows whose they are.", gap: 0.8, do: (s) => { s.hide("cuts", "head", "mid", "tab"); s.show("many"); } },
          { say: "A piece of text must know its home. If you cut it, label it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${flow(d, ["With stamp", { fill: "#ffd54a" }]).replace(/class="node h"/g, 'class="node "').replace(/class="wire h"/g, 'class="wire "')}
          ${d.g("slip", 320, 240, `<rect x="-150" y="-52" width="300" height="104" rx="8" fill="#fffdf6"/><path d="M-120 -30H120M-120 30H120M0 -38V40" stroke="#b0a78e" stroke-width="4"/>`, { c: "h" })}
          ${d.g("stamp", 320, 70, `<g transform="rotate(-4)"><rect x="-140" y="-26" width="280" height="52" rx="8" fill="#eef4ffee" stroke="#3b5ea5" stroke-width="5"/>${d.text(0, 8, "Ward 12, 1998 to 2004", { size: 21, w: 800, fill: "#2f4f94" })}</g>`, { c: "h" })}
          ${d.bubble("which", 540, 276, "Which ward?", { fill: "#fff" })}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 90, 420, [["Before: 71%", 71, "71%", "#ff9f8f"], ["Now: 94%", 94, "94%", "#7df0a8"]], { c: "" })}<rect x="220" y="260" width="200" height="56" rx="12" fill="#ffd54a"/>${d.text(320, 297, "₹4, not ₹6", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.sign("price", 320, 80, "₹3.51, not ₹2.94", { size: 30, fill: "#ffd54a" })}`,
        lines: [
          { say: "Now every piece gets a stamp: its ward and its years.", gap: 0.8, do: (s) => { s.show("slip", "stamp"); s.move("stamp", 0, 170); } },
          { by: "saarthi", say: "Which ward is your house in?", gap: 0.8, do: (s) => { s.hide("slip", "stamp"); s.show("which"); s.send([[548, 334], [396, 334]], { t: "12", fill: "#c9f2d6", wait: 1400, ms: 1100 }); } },
          { say: "Right answers rise from seventy-one percent to ninety-four. And Bhagirath pays four rupees, not six.", cap: "Right answers rise from 71% to 94%. And Bhagirath pays ₹4, not ₹6.", gap: 0.8, do: (s) => { s.hide("which", "notices", "cut", "pieces", "search", "saarthi"); s.show("cmp"); } },
          { say: "The price: a new index, and each question costs a little more.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Similar isn't the same as right.", "Label every piece. Ask back.", " ", `
          <g transform="translate(150 316) scale(1.2)">${cup}</g>${cat(d, "cat", 82, 318, 0.95)}<ellipse cx="150" cy="262" rx="26" ry="6" fill="#fff"/>
          ${d.g("ok", 408, 262, `<g transform="rotate(-5)"><rect x="-104" y="-24" width="208" height="48" rx="8" fill="none" stroke="#2f4f94" stroke-width="5"/>${d.text(0, 10, "APPROVED", { size: 28, w: 800, fill: "#2f4f94" })}</g>`, { c: "h" })}`),
        lines: [
          { by: "sulochana", say: "Similar isn't the same as right.", gap: 0.7, do: (s) => s.show("l1") },
          { by: "abhimanyu", say: "Label every piece, and ask when something is missing.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "purushottam", say: "Approved. With a stamp.", gap: 0.8, do: (s) => s.show("ok", "eyecat") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
