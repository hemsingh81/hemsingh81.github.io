/* The film of chapter 14 of The AI Chronicles: one guard, nine languages */
(() => {
  const T = window.LabFilm.people({ charulata: ["w54", "Charulata, a student", { style: "plait", hair: "#1d1716", cloth: "#e0b12e", skin: "#bd8050", bindi: true }] });
  const book = (d, id, x, y, s = 1, inner = "", c = "") => d.g(id, x, y, `<rect x="-124" y="-74" width="248" height="148" rx="10" fill="#7a4b2a"/><rect x="-112" y="-64" width="108" height="128" rx="3" fill="#fffdf6"/><rect x="4" y="-64" width="108" height="128" rx="3" fill="#fffdf6"/><path d="M0 -70V70" stroke="#5a3418" stroke-width="5"/>${inner}`, { s, c });
  const sys = (d, extra = "", o = {}) => d.system({ student: [1, 2, "Student", "", o], guards: [2, 2, "Guards", "", o], search: [3, 2, "Search", "", o], saarthi: [4, 2, "Saarthi", "", o], last: [4, 3, "Last guard", "", o] }, ["student>guards", "guards>search", "search>saarthi", "saarthi>last"], extra);
  const tag = (svg, t, id) => svg.replace(`class="">${t}<`, `data-id="${id}" class="">${t}<`);
  const lamps = (d) => [0, 1, 2].map((k) => d.g("g" + k, 204 + k * 40, 112, `<circle r="12" fill="#35c46a"/><circle r="18" fill="#35c46a" opacity=".3"/>`, { c: "h" })).join("");
  const msg = (d, k) => d.g("m" + k, 0, -58 + k * 46, `<rect x="-43" y="-13" width="86" height="21" rx="5" fill="#cdeed6"/>${d.text(0, 1, "kya yeh normal hai?", { size: 8.6 })}${d.g("x" + k, 14, 17, `<rect x="-27" y="-8" width="54" height="15" rx="4" fill="#8d97a3"/>${d.text(0, 3.5, "Blocked", { size: 9, w: 800, fill: "#fff" })}`, { c: "h" })}`, { c: "h" });

  window.LabFilm.films["aic-c14"] = { title: "One guard, nine languages", cast: { ...T },
    scenes: [
      { name: "The visitor desk", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<path d="M26 250h34l-5 44h-24z" fill="#a6583c"/><g fill="#4f7a55"><ellipse cx="34" cy="228" rx="10" ry="30" transform="rotate(-24 34 228)"/><ellipse cx="54" cy="226" rx="10" ry="32" transform="rotate(20 54 226)"/><ellipse cx="44" cy="216" rx="9" ry="34"/></g>
          ${d.title("One guard,", "nine languages", 62).replace(/#fff"/, '#1f3044"').replace('#ffd54a"', '#8c3b2e"')}
          ${[232, 340, 448, 556].map((x, k) => `<rect x="${x - 46}" y="286" width="92" height="14" rx="4" fill="#8a5a35"/><rect x="${x - 38}" y="300" width="76" height="70" fill="#a8743f"/><path d="M${x} 286V262" stroke="#59616d" stroke-width="4"/>${d.lamp("d" + k, x, 256)}`).join("")}
          ${d.who("fufa", 120, 304, 1.15)}
          ${d.sign("desk", 340, 180, "Phoopha Ji: yes. Fufa-ji: no.", { fill: "#fff1cf" })}
          ${book(d, "book", 420, 150, 1.25, ["Fufaji", "Foofa ji", "Phupha-ji"].map((n, k) => d.text(-58, -26 + k * 32, n, { size: 18, w: 700 })).join("") + d.text(58, -8, "11", { size: 36, w: 800, fill: "#8c3b2e" }) + d.text(58, 24, "spellings", { size: 17 }), "h")}`,
        lines: [
          { say: "A man wants to visit an office. The computer says that he doesn't exist." },
          { by: "fufa", say: "I am Fufa-ji. Everybody knows me!", gap: 0.6, do: (s) => { s.hide("t1", "t2"); s.show("desk"); s.cam(250, 230, 1.2); } },
          { say: "His name has eleven spellings. The system knows one.", cap: "His name has 11 spellings. The system knows one.", gap: 0.8, do: (s) => { s.cam(); s.hide("desk"); s.show("book"); } },
        ] },
      { name: "The student", draw: (d) => `<rect width="640" height="400" fill="#cfe7f2"/><path d="M0 270H640V400H0Z" fill="#d9c49a"/><circle cx="590" cy="50" r="30" fill="#ffe39a"/><rect x="50" y="130" width="26" height="160" fill="#7a4b2a"/><g fill="#5e9a62"><circle cx="62" cy="96" r="56"/><circle cx="20" cy="134" r="38"/><circle cx="110" cy="132" r="42"/></g>
          <rect x="100" y="238" width="190" height="16" rx="5" fill="#8a5a35"/><rect x="236" y="220" width="36" height="68" rx="12" fill="#7d5a94"/>${d.who("charulata", 190, 262, 1.25)}<rect x="96" y="326" width="198" height="18" rx="5" fill="#a8743f"/><path d="M112 344V382M278 344V382" stroke="#7a4b2a" stroke-width="10"/>
          ${d.g("hand", 232, 308, `<rect x="-13" y="-22" width="26" height="42" rx="5" fill="#23282f"/><rect x="-9" y="-17" width="18" height="31" rx="2" fill="#cfe7ff"/><circle cy="18" r="11" fill="#bd8050"/>`)}
          ${d.phone("ph", 460, 200, `${msg(d, 0)}${msg(d, 1)}${msg(d, 2)}${d.g("eng", 0, 0, `<rect x="-43" y="-74" width="86" height="150" rx="5" fill="#fff"/>${["Some pain can", "be expected.", "However, if it", "persists or", "intensifies,", "consult a", "practitioner."].map((l, k) => d.text(0, -52 + k * 20, l, { size: 11 })).join("")}`, { c: "h" })}`, { s: 1.9, c: "h" })}`,
        lines: [
          { say: "The same morning, forty colleges open a health line for students. This is Charulata.", cap: "The same morning, 40 colleges open a health line for students. This is Charulata.", do: (s) => s.look("charulata", 1.25) },
          { by: "charulata", say: "I asked if my pain is normal. In Hindi, with English letters, like I always type.", do: (s) => { s.cam(); s.show("ph", "m0"); } },
          { say: "Blocked. She changes two spellings. Blocked again.", gap: 0.8, do: (s) => { s.show("x0", "m1", "x1", "m2", "x2"); s.cam(440, 200, 1.1); } },
          { by: "charulata", say: "In English, it answers. But I understand only half of it.", gap: 0.8, do: (s) => { s.cam(); s.hide("m0", "m1", "m2"); s.show("eng"); s.on("charulata", "hop"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<rect x="60" y="28" width="520" height="324" rx="14" fill="#1f3044" stroke="#59616d" stroke-width="8"/>${d.text(320, 76, "Honest questions blocked", { size: 28, w: 800, fill: "#fff" })}
          ${d.num("n1", 250, 172, "1.75%", "blocked, target 2%")}${d.lamp("lp", 414, 172, true, 24)}
          ${d.g("her", 0, 0, d.who("charulata", 484, 300, 0.85) + d.text(408, 290, "?", { size: 56, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Yet the light was green for months. Under two percent blocked. That's the target.", cap: "Yet the light was green for months. Under 2% blocked. That's the target.", do: (s) => { s.show("n1"); } },
          { say: "Nobody changed the guard. So why does it say no to her, three times?", gap: 1, do: (s) => s.show("her") },
        ] },
      { name: "How the line works", draw: (d) => sys(d, `${lamps(d)}
          ${d.g("tbar", 60, 320, `<rect x="0" y="0" width="420" height="36" rx="8" fill="#ffd54a"/>${d.text(210, 25, "Guards 4.3 s", { size: 20, w: 800 })}<rect x="426" y="0" width="88" height="36" rx="8" fill="#8fc1ff"/>${d.text(470, -12, "The rest 0.9 s", { size: 18, w: 700, fill: "#fff" })}${d.text(0, -12, "First word: 5.2 s", { size: 20, w: 800, fill: "#fff", a: "start" })}`, { c: "h" })}`, { c: "h" }),
        lines: [
          { say: "Three guards check the question, one after the other.", do: (s) => { s.show("student", "guards"); s.go("student", "guards", { t: "question" }); s.show("g0", "g1", "g2"); } },
          { say: "Then Saarthi writes. And a last guard waits for the whole answer.", do: (s) => { s.show("search", "saarthi", "last"); s.go("saarthi", "last", { t: "answer", wait: 900 }); } },
          { say: "The first word comes after five seconds. The guards take four of them.", cap: "The first word comes after 5.2 seconds. The guards take 4.3 of them.", gap: 0.8, do: (s) => s.show("tbar") },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf"), ["vaidehi", "sahadev", "sulochana", "abhimanyu"], { extra: `${book(d, "flat", 320, 366, 0.42)}
          ${d.g("medal", 268, 298, `<path d="M-8 -20L0 -4L8 -20" stroke="#c23b3b" stroke-width="6" fill="none"/><circle cy="6" r="13" fill="#f1cf6a" stroke="#b8902e" stroke-width="3"/>`, { c: "h" })}
          ${book(d, "held", 510, 306, 0.5, "", "h")}
          ${d.sign("board", 250, 66, "14 spellings, 2 known", { fill: "#fff1cf", size: 24 })}` }),
        lines: [
          { by: "vaidehi", say: "It's the first day of a new toy. Perhaps students play jokes?", do: (s) => s.look("vaidehi", 1.3) },
          { by: "sahadev", say: "My guard was the best student in the class!", gap: 0.7, do: (s) => { s.look("sahadev", 1.35); s.show("medal"); } },
          { by: "sulochana", say: "On whose exam?", gap: 0.9, do: (s) => { s.hide("medal"); s.look("sulochana", 1.35); } },
          { by: "abhimanyu", say: "One Fufa-ji, eleven spellings. And one health word, fourteen spellings. The guard has seen two.", cap: "One Fufa-ji, 11 spellings. And one health word, 14 spellings. The guard has seen 2.", gap: 0.8, do: (s) => { s.cam(); s.hide("flat"); s.show("held", "board"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 45, "11:45, and students are typing now"),
        lines: [
          { say: "Now you. Honest questions are blocked, all day long. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Raise the threshold for everybody, so that less is blocked" },
            { l: "B", t: "Translate every message into English first" },
            { l: "C", t: "Measure each group, and let people read the unclear messages today" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Fewer blocks, yes. But the guard then misses much more real harm, for everybody. C is better: measure each group, and let people look.",
            B: "It makes a slow line slower. And the translator meets the same strange spellings. C is better: measure each group, and let people look.",
            C: "Good choice! No student is lost today. And every message that people read becomes a lesson for the guard." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}
          ${Array.from({ length: 10 }, (_, k) => `<rect x="${38 + k * 62}" y="166" width="6" height="34" fill="#59616d" transform="translate(3 6)"/>${d.lamp("s" + k, 44 + k * 62, 160, true, 19).replace("#35c46a", k === 6 ? "#f08c2e" : "#35c46a")}`).join("")}
          ${d.g("avg", 320, 160, `<rect x="-308" y="-50" width="616" height="100" rx="50" fill="#35c46a"/>${d.text(0, 14, "Average", { size: 40, w: 800, fill: "#fff" })}`)}
          ${d.bars("b", 90, 244, 420, [["Hindi in English letters: 6%", 6, "", "#f08c2e"], ["Everybody else: 1%", 1, "", "#5fb37c"]], { ink: "#22303c" })}
          ${d.g("crowd", 0, 160, Array.from({ length: 24 }, (_, k) => { const x = 316 + (k % 8) * 26, y = 110 + Math.floor(k / 8) * 26; return `<circle cx="${x}" cy="${y - 10}" r="6" fill="#c2702a"/><path d="M${x - 8} ${y + 10}Q${x} ${y - 12} ${x + 8} ${y + 10}Z" fill="#c2702a"/>`; }).join(""), { c: "h slow" })}
          ${d.g("avg2", 320, 56, `<rect x="-150" y="-36" width="300" height="72" rx="36" fill="#f08c2e"/>${d.text(0, 11, "Average 3.25%", { size: 30, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.rule("An average hides people.", "Give every group its own light.")}`,
        lines: [
          { say: "One average stands before ten groups. Take it away, and look." , gap: 0.8},
          { say: "Hindi in English letters: six percent blocked. Everybody else: one percent.", cap: "Hindi in English letters: 6% blocked. Everybody else: 1%.", gap: 0.6, do: (s) => { s.move("avg", 0, -108, 0.55); s.show("b"); } },
          { say: "Today many of these students came together. Only then did the average turn red.", do: (s) => { s.hide("b", "avg"); s.show("crowd", "avg2"); s.move("crowd", 0, 0); } },
          { say: "An average hides people. Give every group its own light.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => tag(sys(d, `${d.wire("wc", 244, 186, 244, 218, "h")}${d.node("ng", 244, 158, "New guards", { fill: "#ffd54a", w: 146, c: "h" })}${d.node("care", 244, 246, "Careful guard", { fill: "#ffd54a", w: 156, c: "h" })}${lamps(d)}
          ${d.g("pile", 244, 40, [0, 1, 2, 3].map((k) => `<rect x="${-34 + k * 8}" y="${-20 - k * 4}" width="46" height="30" rx="3" fill="#fffdf6" stroke="#9fb3c4" stroke-width="2"/>`).join("") + d.text(74, 0, "6,000", { size: 26, w: 800, fill: "#fff" }), { c: "h" })}${d.then("Before: 5.2 s, 6% blocked", "Now: 1.35 s, 1.2% blocked", 340)}`), "Guards", "gl"),
        lines: [
          { by: "sahadev", say: "My guard went back to school. Six thousand lessons, in the way women really type.", cap: "My guard went back to school. 6,000 lessons, in the way women really type.", do: (s) => { s.hide("gl"); s.show("ng", "pile"); s.move("pile", 0, 50); } },
          { say: "Now the guards work side by side. The answer is checked sentence by sentence.", do: (s) => { s.hide("pile"); s.show("g0", "g1", "g2"); ["g0", "g1", "g2"].forEach((g) => s.on(g, "hop")); s.send([[548, 158], [548, 246], [92, 158]], { t: "sentence 1", wait: 700, ms: 1400 }); } },
          { say: "The first word comes after one point three five seconds. Her group's blocks fall to one point two percent.", cap: "The first word comes after 1.35 seconds. Her group's blocks fall to 1.2%.", gap: 0.6, do: (s) => { ["g0", "g1", "g2"].forEach((g) => s.off(g, "hop")); s.show("before", "after"); } },
          { say: "The price: a second, careful guard must read eight of a hundred messages.", cap: "The price: a second, careful guard must read 8 of 100 messages.", gap: 0.8, do: (s) => { s.show("wc", "care"); s.go("guards", "care", { t: "unclear", wait: 500 }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Who stands behind", "the average?"], "Measure the whole wait.", "One person, 11 spellings", `
          ${d.g("guest", 0, 0, d.who("fufa", 78, 190, 0.85) + `<g transform="translate(160 176) rotate(6)"><rect x="-30" y="-38" width="60" height="76" rx="4" fill="#fffdf6" stroke="#b8902e" stroke-width="4"/><path d="M-18 -18h36M-18 -6h36M-18 6h24" stroke="#9fb3c4" stroke-width="3"/><circle cx="10" cy="22" r="8" fill="#c23b3b"/></g>`, { c: "h" })}
          ${book(d, "book", 108, 284, 0.68, "")}${d.g("label", 108, 284, `<rect x="-78" y="-28" width="156" height="56" rx="6" fill="#fff" stroke="#8a5a35" stroke-width="2"/>${d.text(0, -5, "One person,", { size: 17, w: 800 })}${d.text(0, 18, "many spellings", { size: 17, w: 800 })}`)}`),
        lines: [
          { by: "sulochana", say: "Always ask who is standing behind the average.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And measure how long the user really waits.", do: (s) => s.show("l2") },
          { by: "fufa", say: "And write my name correctly. All eleven times!", gap: 0.9, do: (s) => s.show("l3", "guest") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
