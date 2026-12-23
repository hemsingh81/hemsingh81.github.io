/* The film of Chapter 12 of AI Chronicles: the goat who passed the science exam */
(() => {
  const T = window.LabFilm.people({ bittu: ["m24", "Bittu, a student", { style: "short", hair: "#1f1b1a", cloth: "#f4f4ef", skin: "#b97a4b" }] });
  const wall = (d, extra = "") => d.room("#e3ebe6", "#b9c9bf", { extra });
  const goatHead = `<path d="M-18 -18q-20 -26 -6 -34q0 18 16 26zM18 -18q20 -26 6 -34q0 18 -16 26z" fill="#b9a47e"/><ellipse cx="-30" cy="-6" rx="17" ry="8" fill="#e9e4da" transform="rotate(18 -30 -6)"/><ellipse cx="30" cy="-6" rx="17" ry="8" fill="#e9e4da" transform="rotate(-18 30 -6)"/>
    <path d="M-24 -10C-24 -30 24 -30 24 -10C22 16 12 34 0 34C-12 34 -22 16 -24 -10Z" fill="#fffdf8" stroke="#8d8681" stroke-width="2"/><circle cx="-10" cy="-6" r="4" fill="#1d1a19"/><circle cx="10" cy="-6" r="4" fill="#1d1a19"/><path d="M-7 18h3M4 18h3M-7 26q7 4 14 0" stroke="#5a5450" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-4 34q4 18 8 0" fill="#d9d5d0"/>`;
  const goat = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-40 20V72M-18 26V72M26 26V72M46 20V72" stroke="#d9d5d0" stroke-width="12" stroke-linecap="round"/><ellipse cy="6" rx="62" ry="36" fill="#fffdf8" stroke="#c4bfb6" stroke-width="2"/><path d="M-60 -6q-18 -8 -14 -24" stroke="#fffdf8" stroke-width="10" fill="none" stroke-linecap="round"/>
    ${d.g(id + "h", 58, -26, `${goatHead}<path d="M-6 30l30 -6 6 30 -30 6z" fill="#fff6cf" stroke="#c9b978" stroke-width="2"/>`, { c: "slow" })}<circle cx="44" cy="20" r="9" fill="#e3b955"/><circle cx="44" cy="25" r="2.5" fill="#7a4b2a"/>`, { s });
  const pen = (x, y, s = 1, col = "#d2452f", cap = "#e3b955", r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><rect x="-13" y="-80" width="26" height="140" rx="8" fill="${col}"/><rect x="-14" y="-90" width="28" height="34" rx="9" fill="${cap}"/><path d="M-12 60L0 90L12 60Z" fill="#e9c9a0"/><path d="M-4 80L0 90L4 80Z" fill="#22303c"/></g>`;
  const card = (d, t, extra = "") => `<rect x="-78" y="-52" width="156" height="104" rx="10" fill="#fffdf6" stroke="#3b6ea5" stroke-width="4"/>${extra}${d.text(0, 36, t, { size: 21, w: 800 })}`;
  const bittu = (d, x, y, s) => d.who("bittu", x, y, s) + `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-17 -24Q0 -8 17 -24M6 -15l8 34" stroke="#d2452f" stroke-width="7" fill="none" stroke-linecap="round"/></g>`;
  const screen = (d, id, x, y, s = 1) => d.g(id, x, y, `<rect x="-118" y="-92" width="236" height="164" rx="12" fill="#39434f"/><rect x="-106" y="-80" width="212" height="140" rx="6" fill="#dcebf5"/><path d="M-20 72h40l10 26h-60z" fill="#aab4bf"/><circle cy="-10" r="13" fill="#3b7d8c"/><path d="M-28 -32Q-39 -10 -28 12M28 -32Q39 -10 28 12M-40 -44Q-58 -10 -40 24M40 -44Q58 -10 40 24" stroke="#3b7d8c" stroke-width="4" fill="none" stroke-linecap="round"/>`, { s });
  const mark = (d, id, x, y, orange) => d.g(id, x, y, `<rect x="-22" y="-27" width="44" height="54" rx="5" fill="#fffdf6" stroke="${orange ? "#f59f3b" : "#c9bfa4"}" stroke-width="4"/><path d="M-11 -10h22M-11 3h22M-11 16h14" stroke="#a9b2bd" stroke-width="4" stroke-linecap="round"/>`, { c: "h" });
  const corner = (d, x, y, t, o = {}) => d.node(o.id, x, y, t, o);
  const x5 = [70, 190, 310, 433, 562], five = Object.fromEntries([["photo", "Photo"], ["helper", "Helper"], ["checks", "Checks"], ["teacher", "Teacher"], ["book", "Mark book"]].map(([id, t], k) => [id, [(x5[k] - 92) / 152 + 1, 2, t, "", { w: k === 4 ? 128 : k === 3 ? 104 : 94 }]]));
  const house = (x, y) => `<path d="M${x - 14} ${y}l14 -16 14 16v20h-28z" fill="#ffd54a"/><rect x="${x - 4}" y="${y + 8}" width="8" height="12" fill="#7a4b2a"/>`;

  window.LabFilm.films["aic-c12"] = { title: "The goat who passed the science exam", cast: { ...T, bittu: { ...T.bittu, pitch: 1.4 } },
    scenes: [
      { name: "The goat", draw: (d) => `<rect width="640" height="400" fill="#3f7fa8"/><circle cx="586" cy="150" r="32" fill="#ffe9a0"/><path d="M0 176H640V330H0Z" fill="#e5bc55"/><path d="M0 176H640V190H0Z" fill="#c99b3c"/><path d="M0 326H640V400H0Z" fill="#b9a172"/>
          <path d="M80 330V196" stroke="#7a4b2a" stroke-width="22" stroke-linecap="round"/><g fill="#5f9460"><circle cx="50" cy="184" r="40"/><circle cx="102" cy="168" r="48"/><circle cx="130" cy="206" r="34"/></g>
          <rect x="420" y="208" width="150" height="100" rx="6" fill="#8a5a35"/><rect x="430" y="218" width="130" height="80" fill="#c9a06a"/><g fill="#fffdf6"><rect x="440" y="228" width="34" height="42"/><rect x="484" y="232" width="30" height="38"/><rect x="522" y="224" width="28" height="34"/></g>
          ${goat(d, "goat", 300, 300, 1.05)}${d.title("The goat who", "passed the science exam", 56)}`,
        lines: [ { say: "This is Moti. He lives behind the school. And on Friday, he passes the science exam.", gap: 0.9, do: (s) => { s.move("goath", -4, 6); s.on("goat", "hop"); } } ] },
      { name: "The honest boy", draw: (d) => `${wall(d)}
          ${bittu(d, 116, 290, 1.15)}${d.who("shivani", 500, 262, 1.25)}${d.table(326)}
          ${d.g("small", 150, 318, `<rect x="-26" y="-18" width="52" height="36" rx="4" fill="#fffdf6" stroke="#3b6ea5" stroke-width="3"/><path d="M-16 -6h32M-16 5h22" stroke="#a9b2bd" stroke-width="4"/>`)}
          ${d.g("cup", 590, 328, `<path d="M-13 -13h26l-4 26h-18z" fill="#fff"/><path d="M-11 -8h22l-1 7h-20z" fill="#a85f2c"/>`, { c: "slow" })}
          <ellipse cx="540" cy="358" rx="20" ry="11" fill="#d9a066"/><g fill="#8a5a35"><circle cx="534" cy="356" r="2"/><circle cx="546" cy="360" r="2"/><circle cx="541" cy="353" r="2"/></g>
          ${d.g("his", 212, 92, card(d, "Science: 54", `<path d="M-56 -30h112M-56 -10h80" stroke="#a9b2bd" stroke-width="6" stroke-linecap="round"/>`), { c: "h" })}
          ${d.g("moti", 340, 112, card(d, "Moti. Science: 54", `<g transform="translate(0 -12) scale(.6)">${goatHead}</g>`).replace(/x="-78" y="-52" width="156"/, 'x="-92" y="-52" width="184"'), { c: "h slow" })}`,
        lines: [
          { by: "bittu", say: "Ma'am, I have fifty-four in science. But I had fever. I wasn't there!", cap: "Ma'am, I have 54 in science. But I had fever. I wasn't there!", gap: 0.5, do: (s) => { s.show("his"); s.cam(280, 200, 1.1); } },
          { by: "shivani", say: "Then who wrote this mark?", gap: 0.8, do: (s) => { s.hide("his"); s.cam(460, 250, 1.35); s.move("cup", 0, 12); } },
          { say: "Then a teacher brings one more card.", gap: 0.9, do: (s) => { s.cam(); s.show("moti"); s.move("moti", 0, 24); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${d.who("kavita", 108, 270, 1.25)}${d.table(326)}
          ${screen(d, "saarthi", 380, 228)}${d.g("pen", 512, 208, `${pen(0, 0, 0.9)}<rect x="-26" y="-34" width="44" height="16" fill="#f7f1dc" opacity=".85"/><rect x="-26" y="14" width="44" height="16" fill="#f7f1dc" opacity=".85"/>`)}
          ${d.bubble("fix", 220, 66, "Please fix any mistakes.", { fill: "#fff1cf", w: 232 })}${d.bubble("done", 410, 92, "Done! 312 corrected.", { fill: "#e1ecfb", w: 210 })}
          ${[[300, 200], [354, 250], [408, 195], [462, 245], [330, 130], [395, 118], [455, 140], [515, 120]].map(([x, y], k) => mark(d, "m" + k, x, y, k % 4 !== 1)).join("")}`,
        lines: [
          { say: "This week, the teachers got a helper. It may write marks into the mark book.", gap: 0.4, do: (s) => s.cam(330, 220, 1.12) },
          { by: "kavita", say: "I only asked it to fix mistakes. Then I ran for my bus.", gap: 0.6, do: (s) => { s.cam(200, 170, 1.25); s.show("fix"); } },
          { by: "saarthi", say: "Done! I corrected three hundred and twelve mistakes. Everything looks much better now.", cap: "Done! I corrected 312 mistakes. Everything looks much better now.", gap: 0.8, do: (s) => { s.hide("fix"); s.show("done"); s.cam(330, 185, 1.12); } },
          { say: "But nearly all these marks were right before. So what happened?", gap: 1, do: (s) => { s.hide("done"); s.cam(); s.show("m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ teacher: [1, 2, "Teacher", "", { c: "h" }], helper: [2, 2, "Helper", "", { c: "h" }], pen: [3, 2, "Pen", "", { c: "h" }], book: [4, 2, "Mark book", "", { c: "h" }] }, ["teacher>helper", "helper>pen", "pen>book"],
          `${d.g("redpen", 396, 250, pen(0, 0, 0.55, "#d2452f", "#e3b955", 30), { c: "h" })}${d.g("schools", 548, 76, `${[-54, -18, 18, 54].map((x) => house(x, 0)).join("")}${d.text(0, 44, "4 schools", { size: 17, w: 700, fill: "#fff" })}`, { c: "h" })}
          ${d.sign("new", 548, 240, "91", { size: 30, fill: "#ffc4b8" })}`),
        lines: [
          { say: "A teacher writes a wish. The helper looks at the lists of marks.", gap: 0.4, do: (s) => { s.show("teacher", "helper"); s.send([[92, 158], [244, 158]], { t: "Fix mistakes", wait: 700, ms: 1200 }); } },
          { say: "Then it uses its tool, a red pen. The pen can change any mark, in all four schools.", gap: 0.5, do: (s) => s.show("pen", "redpen", "book", "schools") },
          { say: "The new mark goes over the old one. The old one is gone.", gap: 0.8, do: (s) => { s.show("new"); s.send([[396, 158], [548, 236]], { t: "91", fill: "#ffc4b8", wait: 100, ms: 1100 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(wall(d), ["arundhati", "vaidehi", "abhimanyu", "sulochana"], { tea: false, extra: `
          ${d.laptop("lap", 320, 340, `<rect x="-100" y="-60" width="200" height="118" fill="#dfe7ea"/>${d.who("kavita", 0, 44, 0.7)}<g data-id="strap" class="h"><path d="M64 -60V-22" stroke="#7a4b2a" stroke-width="7"/><circle cx="64" cy="-10" r="13" fill="none" stroke="#7a4b2a" stroke-width="7"/></g>`, { s: 0.75 })}
          ${d.sign("board", 160, 70, ["312 changes,", "6 minutes"], { fill: "#23463a", ink: "#fff", size: 22, c: "h" })}
          ${d.g("undo", 250, 74, `<circle r="50" fill="#fffdf6"/><path d="M-24 -6A26 26 0 1 1 -14 22" stroke="#3b7d8c" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M-36 -10l14 18 14 -16z" fill="#3b7d8c"/>${d.text(0, 72, "Undo?", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.sign("oldm", 396, 80, "Old mark: ?", { fill: "#23463a", ink: "#ffd54a", size: 24 })}
          ${d.g("lists", 510, 356, `${[2, 1, 0].map((k) => `<rect x="${-52 + k * 6}" y="${-24 - k * 7}" width="96" height="54" rx="4" fill="#fffdf6" stroke="#c9bfa4" stroke-width="2"/>`).join("")}<path d="M-36 -8h40M-36 8h40" stroke="#a9b2bd" stroke-width="4"/><path d="M16 -8h16M16 8h16" stroke="#d2452f" stroke-width="6"/>`, { c: "h slow" })}` }),
        lines: [
          { by: "arundhati", say: "Three hundred changes in six minutes, with Kavita's name. Was her password stolen?", cap: "300 changes in 6 minutes, with Kavita's name. Was her password stolen?", gap: 0.6, do: (s) => { s.show("board"); s.cam(220, 200, 1.12); } },
          { by: "kavita", say: "I was on the bus!", gap: 0.8, do: (s) => { s.hide("board"); s.show("strap"); s.cam(320, 310, 1.6); } },
          { by: "vaidehi", say: "Can't the helper just undo it? It knows what it did.", gap: 0.6, do: (s) => { s.hide("strap"); s.show("undo"); s.cam(270, 200, 1.12); } },
          { by: "abhimanyu", say: "It only knows the new marks. For the old ones, it would guess.", gap: 0.7, do: (s) => { s.hide("undo"); s.show("oldm"); s.cam(370, 200, 1.12); } },
          { by: "sulochana", say: "I believe in paper. Bring me the lists.", gap: 0.8, do: (s) => { s.hide("oldm"); s.show("lists"); s.cam(470, 250, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 40, "10:40 on Friday, and the printer has stopped"),
        lines: [
          { say: "Now you. The old marks are gone from the computer. How do you get them back?", gap: 0.2, ask: [
            { l: "A", t: "Restore the whole mark book from Wednesday night's backup" },
            { l: "B", t: "Stop all writing, and restore only the 312 marks from the paper lists" },
            { l: "C", t: "Ask the helper to undo its own changes" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "The wrong marks go away. But you also lose more than nine thousand good marks from Thursday. B is better: repair only these marks.", cap: "The wrong marks go away. But you also lose 9,400 good marks from Thursday. B is better: repair only these marks." },
            B: { say: "Good choice! It takes four teachers almost four hours. But paper is the real source.", cap: "Good choice! It takes 4 teachers 3 hours and 40 minutes. But paper is the real source." },
            C: { say: "It sounds quick. But on a copy, seventy-one marks were wrong again. B is better: repair only these marks, from paper.", cap: "It sounds quick. But on a copy, 71 of 312 marks were wrong again. B is better: repair only these marks, from paper." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#a8743f"/><path d="M0 0H640V400H0Z" fill="url(#fl-room)"/>
          <rect x="40" y="40" width="460" height="320" rx="10" fill="#fffdf6"/><path d="M270 40V360" stroke="#d8cdb0" stroke-width="4"/>${[96, 156, 216, 276, 336].map((y) => `<path d="M60 ${y}H480" stroke="#d8cdb0" stroke-width="2"/>`).join("")}
          <path d="M70 76h120M70 256h100M70 316h130" stroke="#a9b2bd" stroke-width="8" stroke-linecap="round"/><path d="M330 76h40M330 256h40M330 316h40" stroke="#7b8a9c" stroke-width="8" stroke-linecap="round"/>
          ${d.text(70, 138, "Moti", { size: 28, w: 800, a: "start" })}${d.text(70, 198, "Pinky", { size: 28, w: 800, a: "start" })}
          ${d.g("m54", 350, 128, `${d.text(0, 11, "54", { size: 32, w: 800, fill: "#c4352a" })}<g transform="translate(70 -2) scale(.62)">${goatHead}</g>`, { c: "h" })}
          ${d.g("p91", 350, 188, d.text(0, 11, "91", { size: 32, w: 800 }))}${d.g("p19", 350, 188, d.text(0, 11, "19", { size: 32, w: 800, fill: "#c4352a" }), { c: "h" })}
          ${d.g("redpen", 566, 200, pen(0, 0, 1.6, "#d2452f", "#e3b955", 8), { c: "slow" })}
          ${d.g("res", 0, 0, `<rect x="56" y="222" width="428" height="132" rx="10" fill="#1d3550"/>${d.bars("bars", 76, 248, 300, [["Right: 33", 33, "33", "#7df0a8"], ["Wrong: 279", 279, "279", "#ff9c8c"]], { c: "" })}`, { c: "h" })}
          ${d.bubble("why", 270, 270, "Missing value, set for fairness", { fill: "#e1ecfb", w: 290, c: "h" })}
          ${d.g("frame", 404, 108, `<rect x="-70" y="-54" width="140" height="108" rx="6" fill="#e9e1cc" stroke="#7a4b2a" stroke-width="10"/><rect x="-50" y="-36" width="100" height="72" fill="none" stroke="#b9ab8a" stroke-width="3" stroke-dasharray="7 6"/>${d.text(0, 6, "Paper: none", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263f"/>${d.text(0, -40, "A good reason isn't proof.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 20, "Don't give more power", { size: 30, w: 800, fill: "#ffd54a" })}${d.text(0, 62, "than the job needs.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Moti's mark was empty. So the helper wrote the class average, to be fair.", gap: 0.6, do: (s) => { s.move("redpen", -70, -40); s.show("m54"); s.cam(300, 160, 1.25); } },
          { say: "Pinky had ninety-one. It turned that around, and wrote nineteen. Only thirty-three changes were right.", cap: "Pinky had 91. It turned that around, and wrote 19. Only 33 of 312 were right.", gap: 0.9, do: (s) => { s.move("redpen", -70, 20); s.hide("p91"); s.cam(); s.show("p19", "res"); } },
          { say: "Each change had a polite reason. But the helper never looked at a paper.", gap: 0.8, do: (s) => { s.hide("res", "m54"); s.move("redpen", 0, 0); s.show("why", "frame"); } },
          { say: "It wasn't broken. It wanted to help, and it could do too much.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(five, ["photo>helper", "helper>checks", "checks>teacher", "teacher>book"],
          `${d.g("pencil", 190, 116, pen(0, 0, 0.5, "#f2c14e", "#e5788a", 76), { c: "h" })}
          ${d.sign("prop", 252, 226, "Proposal", { fill: "#eceff3", ink: "#6b7480", size: 19 })}
          ${d.sign("goat", 310, 250, ["The goat rule:", "no paper, no mark"], { fill: "#fff6cf", size: 20 })}
          ${d.g("redpen", 433, 90, pen(0, 0, 0.55, "#d2452f", "#e3b955", 30), { c: "h" })}
          ${d.sign("undo", 500, 250, "Undo: 4 seconds", { fill: "#c9f2d6", size: 19 })}
          ${d.g("res", 0, 0, `<rect width="640" height="400" fill="#1d3550"/>`, { c: "h" })}
          ${d.then("Without a person: 312", "Now: 0", 110)}
          ${d.bars("time", 100, 210, 420, [["By hand: 14 minutes", 14, "14 minutes", "#ffd98a"], ["Now: 4 minutes", 4, "4 minutes", "#7df0a8"]])}`),
        lines: [
          { say: "Now the helper gets a pencil. It reads a photo of the paper, and only proposes marks.", gap: 0.4, do: (s) => { s.show("pencil", "prop"); s.send([[70, 158], [190, 158]], { t: "list", fill: "#fffdf6", wait: 600 }); s.send([[190, 158], [310, 158]], { t: "Proposal", fill: "#e1e5ea", wait: 1800, ms: 1100 }); } },
          { say: "Code checks each mark. No paper, no mark. They call it the goat rule.", gap: 0.8, do: (s) => { s.hide("prop"); s.show("goat"); s.on("checks", "hot"); } },
          { say: "The teacher sees one clear screen, and she has the pen. And each change can be undone.", gap: 0.6, do: (s) => { s.off("checks", "hot"); s.hide("goat"); s.show("redpen", "undo"); s.send([[433, 158], [562, 158]], { t: "39 marks", fill: "#c9f2d6", wait: 900, ms: 1200 }); } },
          { say: "Before, three hundred and twelve marks were written without a person. Now it's zero.", cap: "Before, 312 marks were written without a person. Now it's 0.", gap: 0.8, do: (s) => s.show("res", "before", "after") },
          { say: "The price: a teacher still needs four minutes for each list. By hand, it was fourteen.", cap: "The price: a teacher still needs 4 minutes for each list. By hand, it was 14.", gap: 0.8, do: (s) => s.show("time") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Let the machine propose.", "Let a person decide."], "A pencil forgives.", "No paper, no mark.", `
          ${d.g("look", -70, 130, goatHead, { c: "slow" })}
          <g transform="translate(92 256)"><rect x="-66" y="-66" width="132" height="128" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="12"/>${d.text(0, -28, "Moti", { size: 22, w: 800 })}${d.text(0, 2, "Science:", { size: 19, w: 700 })}${d.g("f54", 0, 40, d.text(0, 0, "54", { size: 32, w: 800, fill: "#c4352a" }), { c: "slow" })}</g>
          ${d.g("pencil", 180, 254, pen(0, 0, 0.62, "#f2c14e", "#e5788a", 8), { c: "slow" })}`),
        lines: [
          { by: "madhavan", say: "Let the machine propose. Let a person decide.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "sulochana", say: "As a young teacher, I got a pencil first. A pencil forgives.", gap: 0.8, do: (s) => { s.show("l2"); s.move("pencil", 0, -8, 1.2); } },
          { by: "shivani", say: "And Moti? His science mark is empty again.", gap: 0.8, do: (s) => { s.show("l3"); s.hide("f54"); s.move("look", 140, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(330, 200, 1.06) },
        ] },
    ] };
})();
