/* The film of Chapter 18 of The Architecture Atlas: the golden scissors that never cut */
(() => {
  const T = window.LabFilm.team;
  const scissors = (d, id, x, y, s = 1, open = 26, c = "") => d.g(id, x, y, [-1, 1].map((k) => `<g transform="rotate(${k * open / 2})"><path d="M-7 8L0 -104L7 8Z" fill="#f2c94c" stroke="#8a6414" stroke-width="2.5"/><path d="M0 6Q${k * 8} 30 ${k * 18} 40" stroke="#c99a2e" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="${k * 26}" cy="58" r="19" fill="none" stroke="#f2c94c" stroke-width="10"/></g>`).join("") + `<circle r="6" fill="#8a6414"/>`, { s, c });
  const shine = (d, id, x, y, c = "h") => d.g(id, x, y, `<g fill="#fff8dc"><path d="M0 -20L5 -5L20 0L5 5L0 20L-5 5L-20 0L-5 -5Z"/><path d="M36 22l3 9l9 3l-9 3l-3 9l-3-9l-9-3l9-3z"/></g>`, { c });
  const box = (d, id, x, y, s = 1) => d.g(id, x, y, `<rect x="-72" y="-34" width="144" height="52" rx="8" fill="#2f3f7a"/><rect x="-72" y="-34" width="144" height="14" rx="7" fill="#46599c"/><rect x="-9" y="-24" width="18" height="16" rx="3" fill="#f2c94c"/>`, { s });
  const ribbon = (x1, x2, y) => `<path d="M${x1} ${y}H${x2}" stroke="#c4414a" stroke-width="20" stroke-linecap="round"/><path d="M${x1} ${y - 4}H${x2}" stroke="#e27078" stroke-width="4"/>`;
  const flowers = (x) => `<path d="M${x} 330V180" stroke="#4f7a55" stroke-width="10"/>${[[0, 180, "#e98ba4"], [-22, 208, "#f2b95a"], [20, 222, "#fff1cf"], [-8, 250, "#e98ba4"], [16, 272, "#f2b95a"]].map(([a, y, f]) => `<circle cx="${x + a}" cy="${y}" r="17" fill="${f}"/><circle cx="${x + a}" cy="${y}" r="6" fill="#a85f2c"/>`).join("")}<path d="M${x - 24} 330h48l-8 44h-32z" fill="#a85f2c"/>`;
  const sheet = (d, id, x, y, t, c = "h") => d.g(id, x, y, `<rect x="-78" y="-34" width="156" height="68" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, 8, t, { size: 23, w: 800 })}`, { c });
  const flag = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V-90" stroke="#5b4a3a" stroke-width="7" stroke-linecap="round"/><path d="M0 -90H66L50 -70L66 -50H0Z" fill="#d2654a"/></g>`;

  window.LabFilm.films["atl-c18"] = { title: "The golden scissors that never cut", cast: { ...T },
    scenes: [
      { name: "The velvet box", draw: (d) => `<rect width="640" height="400" fill="#202b52"/><path d="M250 0H390L520 330H120Z" fill="#fff5d010"/>${d.table(318, "#6b4a30")}
          <path d="M168 210L190 96H450L472 210Z" fill="#46599c"/><path d="M188 200L204 108H436L452 200Z" fill="#7a2f4a"/><rect x="160" y="206" width="320" height="130" rx="16" fill="#2f3f7a"/><rect x="176" y="218" width="288" height="96" rx="12" fill="#7a2f4a"/>
          <g transform="translate(330 266) rotate(-90)">${scissors(d, "sc", 0, 0, 1.25, 24)}</g>
          ${d.title("The golden scissors", "that never cut", 40)}${d.g("cloth", 200, 262, `<path d="M-34 -22Q0 -40 30 -20Q44 8 20 26Q-14 38 -34 16Z" fill="#f3efe4"/><path d="M-20 -8Q4 0 22 -6M-18 12Q0 18 18 10" stroke="#c9c2ae" stroke-width="3" fill="none"/>`, { c: "h slow" })}${shine(d, "sh", 392, 244)}`,
        lines: [
          { say: "These scissors have waited nineteen months for one big day.", cap: "These scissors have waited 19 months for one big day.", gap: 0.5 },
          { say: "On the first of each month, somebody polished them.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.cam(320, 260, 1.2); s.show("cloth"); s.move("cloth", 190, 0); s.show("sh"); } },
        ] },
      { name: "The invitation", draw: (d) => `${d.naksha()}${d.who("lakshmikant", 150, 262, 1.3)}${d.who("dhananjay", 490, 262, 1.3)}${d.table()}${d.cups(250, 560)}${box(d, "vb", 364, 360, 0.8)}
          ${d.g("rib", 320, 345, ribbon(-190, 190, 0), { c: "h" })}${d.g("card", 320, 176, `<rect x="-78" y="-40" width="156" height="80" rx="10" fill="#fffdf6" stroke="#d9a62e" stroke-width="7"/>${d.text(0, 9, "Monday", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.num("n90", 320, 176, "90%", "finished")}${d.num("n0", 320, 176, "0", "students")}${d.sign("yr", 320, 176, "Old portal: from 2009", { size: 20 })}`,
        lines: [
          { say: "Lakshmikant pays scholarships to students. His old portal is from two thousand nine.", cap: "Lakshmikant pays scholarships to students. His old portal is from 2009.", gap: 0.4, do: (s) => { s.cam(280, 200, 1.1); s.show("yr"); } },
          { by: "lakshmikant", say: "You're all invited! On Monday, we open the new one. There'll be a ribbon.", gap: 0.4, do: (s) => { s.hide("yr"); s.cam(); s.show("rib", "card"); } },
          { by: "lakshmikant", say: "It's ninety percent finished. They said so last July, too.", cap: "It's 90% finished. They said so last July, too.", gap: 0.8, do: (s) => { s.hide("card"); s.show("n90"); s.cam(260, 200, 1.2); } },
          { by: "dhananjay", say: "And how many students have used it? Zero?", gap: 0.8, do: (s) => { s.hide("n90"); s.show("n0"); s.cam(400, 200, 1.25); } },
        ] },
      { name: "The big day", draw: (d) => `<rect width="640" height="400" fill="#dfe6dc"/><path d="M0 300H640V400H0Z" fill="#b98a5c"/><path d="M40 30Q320 90 600 30" stroke="#e9a84c" stroke-width="7" fill="none" stroke-dasharray="3 14" stroke-linecap="round"/>
          ${d.g("stage", 0, 0, `${flowers(60)}${flowers(580)}${d.who("lakshmikant", 270, 224, 1.2)}${d.who("tukaram", 460, 224, 1.2)}
            <rect x="80" y="300" width="480" height="100" fill="#8a5a35"/><rect x="80" y="300" width="480" height="10" fill="#a8743f"/>${d.g("whole", 0, 0, ribbon(90, 550, 322))}${d.g("bent", 0, 0, `<path d="M90 322Q240 318 290 356Q340 318 550 322" stroke="#c4414a" stroke-width="20" fill="none" stroke-linecap="round"/>`, { c: "h" })}
            ${d.g("cut", 0, 0, `<path d="M90 322Q200 324 262 388M550 322Q420 324 356 388" stroke="#c4414a" stroke-width="20" fill="none" stroke-linecap="round"/>`, { c: "h" })}
            ${scissors(d, "op", 280, 292, 0.62, 44)}${scissors(d, "shut", 282, 312, 0.62, 2, "h")}
            ${d.g("pliers", 380, 290, `<path d="M-34 -8L6 0L-34 8Z" fill="#8b96a3"/><path d="M4 -2Q26 -18 50 -14M4 2Q26 18 50 14" stroke="#d2654a" stroke-width="9" fill="none" stroke-linecap="round"/><circle r="5" fill="#4d5661"/>`, { c: "h" })}`)}
          ${d.g("girl", 0, 0, `<g transform="translate(110 322)" fill="none" stroke="#3b4652" stroke-width="6"><circle cx="-46" cy="30" r="34"/><circle cx="58" cy="30" r="34"/><path d="M-46 30L-10 -20H36L58 30M-10 -20L12 30L36 -20M-46 30H12M-22 -28h24M36 -20L32 -40h16"/></g>${d.person("st", 230, 300, { style: "plait", cloth: "#fbfbf7", trim: "#3b6ea5", skin: "#b97a4b", s: 1.35 })}${d.phone("ph", 370, 250, `${d.text(0, -8, "Not", { size: 22, w: 800, fill: "#b23a3a" })}${d.text(0, 20, "eligible", { size: 22, w: 800, fill: "#b23a3a" })}`)}`, { c: "h" })}
          ${d.g("many", 0, 0, [[470, 190], [548, 190], [470, 312], [548, 312]].map(([x, y], k) => d.phone("m" + k, x, y, d.text(0, 10, "✕", { size: 34, w: 800, fill: "#b23a3a" }), { s: 0.55 })).join(""), { c: "h" })}
          ${d.g("q", 430, 128, d.text(0, 0, "?", { size: 66, w: 800, fill: "#7a4b2a" }), { c: "h" })}${d.sign("wrong", 270, 56, "2,140 wrong answers", { size: 24, fill: "#fff1cf" })}`,
        lines: [
          { say: "Monday comes. The golden scissors are as sharp as a spoon.", gap: 0.8, do: (s) => { s.hide("op"); s.show("shut", "bent"); s.hide("whole"); s.cam(300, 270, 1.3); s.on("shut", "shake"); } },
          { by: "tukaram", say: "Take my pliers. They work every day.", gap: 0.8, do: (s) => { s.off("shut", "shake"); s.cam(380, 230, 1.2); s.show("pliers"); s.hide("bent"); s.show("cut"); } },
          { say: "The portal opens. All lamps are green. Then a nursing student calls.", gap: 0.4, do: (s) => { s.cam(); s.hide("stage"); s.show("girl"); } },
          { say: "Last year she got the money. So why not today?", gap: 0.8, do: (s) => { s.show("q", "many", "wrong"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ stu: [2.5, 1, "Students", "🎓"], oldr: [1.5, 2, "Old rules"], oldd: [1.5, 3, "Old data", "", { drum: true }], newr: [3.5, 2, "New rules", "", { c: "h" }], newd: [3.5, 3, "New data", "", { drum: true, c: "h" }] }, ["stu>oldr", "oldr>oldd", "newr>newd"],
          `${d.wire("w2", 370, 86, 440, 135, "h")}${d.g("grey", 168, 200, `<rect x="-96" y="-68" width="192" height="150" rx="14" fill="#1d3550b8"/>`, { c: "h" })}${d.g("dust", 472, 210, `<g fill="#d8cbb0">${[[-70, -40], [-46, 20], [60, -36], [70, 44], [-72, 60], [44, 74], [10, -52], [-18, 82]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${3 + (k % 3)}"/>`).join("")}</g>`, { c: "h" })}${d.sign("v", 472, 350, "0 visits", { size: 24, fill: "#fff1cf" })}`),
        lines: [
          { say: "There are two portals. All students used the old one, every day.", gap: 0.4, do: (s) => { s.go("stu", "oldr", { t: "apply" }); s.send([[244, 158], [244, 246]], { t: "apply", wait: 1500, ms: 1100 }); } },
          { say: "Beside it, the new one was built, for thirty-three months. Nobody could use it.", cap: "Beside it, the new one was built, for 33 months. Nobody could use it.", gap: 0.8, do: (s) => { s.show("newr", "newd", "dust", "v"); } },
          { say: "Then, in one weekend, everybody moved at once.", gap: 0.8, do: (s) => { s.hide("dust", "v", "stu-oldr"); s.show("w2", "grey"); s.send([[244, 130], [472, 130]], { t: "Everybody", ms: 1400 }); } },
        ] },
      { name: "Behind the stage", draw: (d) => d.talk(`<rect width="640" height="400" fill="#c9a57a"/><g stroke="#a9835a" stroke-width="3">${[80, 160, 240, 320, 400, 480, 560].map((x) => `<path d="M${x} 0V326"/>`).join("")}</g><path d="M0 24Q160 96 300 30T640 50M40 0Q120 120 40 200" stroke="#3b4652" stroke-width="6" fill="none"/>${flowers(600)}`, ["lakshmikant", "nachiket", "lopamudra", "tukaram"], { extra: `
          ${d.g("half", 300, 338, `<path d="M-52 4Q0 -20 52 6" stroke="#c4414a" stroke-width="18" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("papers", 0, 0, Array.from({ length: 46 }, (_, k) => `<rect x="${48 + (k % 23) * 24}" y="${24 + Math.floor(k / 23) * 32}" width="18" height="25" rx="3" fill="${k < 29 ? "#fffdf6" : "#8f8577"}"/>`).join(""), { c: "h" })}
          ${d.sign("miss", 320, 108, "17 are missing", { size: 24, fill: "#fff1cf" })}` }),
        lines: [
          { by: "nachiket", say: "Let's repair it live. The ribbon is cut!", gap: 0.4, do: (s) => { s.show("half"); s.look("nachiket", 1.3); } },
          { by: "lakshmikant", say: "Or we take four more months, and have a better big day?", gap: 0.4, do: (s) => { s.hide("half"); s.look("lakshmikant", 1.3); } },
          { by: "lopamudra", say: "The old rules changed forty-six times. How many changes arrived here?", cap: "The old rules changed 46 times. How many changes arrived here?", gap: 0.8, do: (s) => { s.cam(); s.show("papers", "miss"); } },
          { by: "tukaram", say: "One question. Can we go back?", gap: 1, do: (s) => { s.hide("papers", "miss"); s.look("tukaram", 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 10, "14:10, and the students are waiting"),
        lines: [
          { say: "Now you. The ribbon lies on the floor. The secretary must speak. What does he say?", gap: 0.2, ask: [
            { l: "A", t: "Go back to the old portal today. Then move one small part, and compare both answers first" },
            { l: "B", t: "Stay on the new portal, and repair the missing rules live" },
            { l: "C", t: "Go back, add ten people and four months, and prepare a second big day" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! Students get right answers after thirty minutes. And the next mistake can only be as small as one part.", cap: "Good choice! Students get right answers after 30 minutes. And the next mistake can only be as small as one part." },
            B: { say: "It sounds brave. But one rule needs twenty-three days there. And you don't know yet what else is missing. A is better: go back today, and move small parts.", cap: "It sounds brave. But one rule needs 23 days there. And you don't know yet what else is missing. A is better: go back today, and move small parts." },
            C: "It feels responsible. But it's the same plan again, and the rules will keep changing. A is better: small parts meet real students early." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#eadfc8"/><path d="M0 300H640V400H0Z" fill="#c9b08a"/><path d="M50 280H560" stroke="#5b4a3a" stroke-width="8" stroke-linecap="round"/>${d.text(290, 334, "33 months", { size: 30, w: 800 })}
          ${d.g("flag", 0, 0, `${flag(550, 280, 1.5)}${d.text(528, 118, "The big day", { size: 24, w: 800 })}`)}
          ${d.g("flags", 0, 0, [70, 150, 230, 310, 390, 470, 550].map((x) => flag(x, 280, 0.65)).join(""), { c: "h" })}
          ${d.g("dot", 70, 262, `<circle r="12" fill="#3b6ea5" stroke="#fff" stroke-width="4"/>`, { c: "h slow" })}
          ${d.sign("check", 250, 90, "Nobody can check", { size: 26, fill: "#fff1cf" })}
          ${d.g("old", 0, 0, [[110, 210], [200, 180], [300, 150], [420, 120], [540, 60]].map(([x, y], k) => `<g transform="translate(${x} ${y}) rotate(${k * 6 - 12})"><rect x="-20" y="-26" width="40" height="52" rx="4" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/><path d="M-12 -12h24M-12 0h24M-12 12h16" stroke="#8a6a3a" stroke-width="3"/></g>`).join(""), { c: "h" })}
          ${d.rule("One big day teaches too late.", "Small days teach early.")}`,
        lines: [
          { say: "Here's the cause. For thirty-three months, no real student tried anything.", cap: "Here's the cause. For 33 months, no real student tried anything.", gap: 0.5, do: (s) => { s.show("dot", "check"); s.move("dot", 440, 0); } },
          { say: "And meanwhile, the old rules kept moving.", gap: 0.6, do: (s) => { s.hide("dot", "check"); s.show("old"); } },
          { say: "One big day teaches you everything too late. Small days teach you early.", gap: 1.1, do: (s) => { s.hide("old", "flag"); s.show("flags", "rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ stu: [2.5, 1, "Students", "🎓"], door: [2.5, 2, "Front door", "🚪", { fill: "#ffd54a" }], olds: [1, 3, "Old portal"], news: [4, 3, "New portal"] }, ["stu>door", "door>olds", "door>news"], `
          ${d.g("block", 548, 312, `<rect x="-76" y="-24" width="152" height="48" rx="8" fill="#c9c3b5" stroke="#8b867a" stroke-width="3"/>${d.text(0, 7, "My status", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.sign("live", 470, 374, "Live after 6 weeks", { size: 20, fill: "#a9ecc4" })}
          ${d.who("maitreyi", 320, 306, 1.05).replace('class="', 'class="h ').replace("<g", '<g')}
          ${d.g("both", 0, 0, `<rect x="126" y="330" width="120" height="48" rx="8" fill="#fffdf6"/>${d.text(186, 361, "Old: yes", { size: 20, w: 800 })}<rect x="394" y="330" width="120" height="48" rx="8" fill="#fffdf6"/>${d.text(454, 361, "New: yes", { size: 20, w: 800 })}<circle cx="546" cy="354" r="22" fill="#35a866"/><path d="M535 354l8 9l15 -18" stroke="#fff" stroke-width="6" fill="none"/>`, { c: "h" })}
          ${d.then("Before: 3.5 hours", "Now: 4 minutes", 370)}
          ${d.sign("price", 320, 366, "The price: two systems for a while", { size: 21, fill: "#ffd1a8" })}`),
        lines: [
          { say: "Now a front door sends each request to the old or the new side.", gap: 0.4, do: (s) => { s.go("door", "olds", { t: "apply" }); s.go("door", "news", { t: "my status?", wait: 900 }); } },
          { say: "The first small part: where's my application? It's live after six weeks.", cap: "The first small part: where's my application? It's live after 6 weeks.", gap: 0.6, do: (s) => { s.show("block", "live"); } },
          { by: "maitreyi", say: "New rules first work beside the old ones. We compare both answers.", gap: 0.5, do: (s) => { s.hide("live", "block"); s.show("maitreyi", "both"); } },
          { say: "And the way back? It took hours. Now it takes four minutes.", cap: "And the way back? It took hours. Now it takes 4 minutes.", gap: 0.6, do: (s) => { s.hide("maitreyi", "both"); s.show("before", "after"); } },
          { say: "The price: for more than a year, two systems cost more than one.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Don't plan one big day.", "Plan the first small one."], "Compare before you trust.", "And try the way back.", `
          <path d="M22 232L34 172H176L188 232Z" fill="#46599c"/><rect x="18" y="230" width="174" height="92" rx="10" fill="#2f3f7a"/><rect x="28" y="238" width="154" height="66" rx="8" fill="#7a2f4a"/>
          <g transform="translate(96 268) rotate(-80) scale(.78)"><path d="M-6 6L-2 -96L4 6ZM6 6L14 -90L-4 6Z" fill="#c3ccd6" stroke="#6c7783" stroke-width="3"/><circle cx="-18" cy="34" r="18" fill="none" stroke="#3f8f8a" stroke-width="11"/><circle cx="24" cy="32" r="18" fill="none" stroke="#3f8f8a" stroke-width="11"/></g>
          <path d="M130 292l44 -8" stroke="#c4414a" stroke-width="14" stroke-linecap="round"/>
          ${d.g("food", 108, 354, `<ellipse rx="62" ry="17" fill="#fff" stroke="#cbd5df" stroke-width="3"/><path d="M-38 2L0 -34L38 2Z" fill="#e9c079"/><path d="M-36 2h72" stroke="#5f9a4c" stroke-width="7" stroke-linecap="round"/><path d="M-34 9h68" stroke="#c98a45" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "gargi", say: "Don't plan one big day. Plan the first small one.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Compare before you trust. And try the way back.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "lakshmikant", say: "At the last opening, nothing happened. I ate a sandwich. It was wonderful!", gap: 0.8, do: (s) => { s.show("food"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
