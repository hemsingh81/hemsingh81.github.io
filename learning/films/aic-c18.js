/* The film of Chapter 18 of the AI Chronicles: the prompt that wrote itself */
(() => {
  const T = window.LabFilm.people({
    bholanath: ["m53", "Bholanath, helper at desk 12", { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#eadfc2", trim: "#b9925a", skin: "#b97a4b" }],
    kusum: ["w47", "Kusum, a visitor", { style: "knot", hair: "#e4e4e4", cloth: "#3b6ea5", shawl: "#9dc3e6", bindi: 1, skin: "#a96b3d" }] });
  const laddoo = (x, y, r = 15) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#eaa624"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="#ffd36a"/><circle cx="${x + r * 0.35}" cy="${y + r * 0.2}" r="${r * 0.14}" fill="#c97f10"/>`;
  const plate = (x, y, rows = [5, 4, 3, 2, 1]) => `<ellipse cx="${x}" cy="${y + 12}" rx="92" ry="13" fill="#cfd8df"/>${rows.map((n, r) => Array.from({ length: n }, (_, k) => laddoo(x + (k - (n - 1) / 2) * 29, y - r * 24)).join("")).join("")}`;
  const waves = `<g stroke="#2f7f7c" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-22 -10v20M-8 -24v48M6 -16v32M20 -6v12"/></g>`;
  const kiosk = `<rect x="-42" y="-62" width="84" height="106" rx="12" fill="#3d6f8e"/><rect x="-34" y="-52" width="68" height="62" rx="6" fill="#eef4fa"/><path d="M-10 44v46M10 44v46" stroke="#2c4f66" stroke-width="10"/><rect x="-36" y="86" width="72" height="10" rx="4" fill="#2c4f66"/><g transform="translate(0 -21)">${waves}</g>`;
  const garland = `<path d="M40 24Q180 80 320 30Q460 80 600 24" stroke="#4f7a55" stroke-width="4" fill="none"/>${[80, 130, 180, 230, 410, 460, 510, 560].map((x, k) => `<circle cx="${x}" cy="${[41, 49, 52, 48][k % 4]}" r="9" fill="${["#e8862c", "#d9a92f", "#c2574b", "#e8862c"][k % 4]}"/>`).join("")}`;
  const hq = (d) => d.room("#e3ebe6", "#b9c9bf", { extra: garland });
  const tree = (x) => `<rect x="${x - 7}" y="170" width="14" height="90" fill="#7a4b2a"/><circle cx="${x}" cy="150" r="42" fill="#6b9a62"/>`;
  const sweetbox = (x, y) => `<rect x="${x - 48}" y="${y}" width="96" height="30" rx="5" fill="#c2574b"/>${[-30, -10, 10, 30].map((a) => laddoo(x + a, y, 11)).join("")}<rect x="${x - 48}" y="${y + 6}" width="96" height="24" rx="4" fill="#a8433a"/>`;

  window.LabFilm.films["aic-c18"] = { title: "The prompt that wrote itself", cast: { ...T },
    scenes: [
      { name: "Desk 12", draw: (d) => `${d.room("#f3e2c4", "#d8c096")}<path d="M0 0H640V110Q600 140 560 110Q520 140 480 110Q440 140 400 110Q360 140 320 110Q280 140 240 110Q200 140 160 110Q120 140 80 110Q40 140 0 110Z" fill="#e7b9a0"/>
          ${[30, 90, 150, 490, 550, 610].map((x, k) => `<path d="M${x - 16} 132h32l-16 30Z" fill="${["#c2574b", "#4f7a55", "#d9a92f"][k % 3]}"/>`).join("")}
          ${d.who("bholanath", 390, 262, 1.35)}${d.table(322, "#96643c")}
          ${d.sign("desk", 390, 362, "12", { size: 30, c: "" })}
          ${plate(140, 300)}${d.g("more", 140, 170, laddoo(0, 0), { c: "h slow" })}
          ${d.g("hands", 390, 316, `<path d="M-60 26Q-30 0 -6 -6M60 26Q30 0 6 -6" stroke="#cdbd96" stroke-width="20" fill="none" stroke-linecap="round"/><path d="M-12 4L-2 -40Q0 -44 2 -40L12 4Z" fill="#b97a4b"/><path d="M0 -40V4" stroke="#7a4b2a" stroke-width="2"/>`, { c: "h" })}
          ${d.text(320, 48, "The prompt", { size: 40, w: 800, fill: "#4a3014", id: "t1" })}${d.text(320, 94, "that wrote itself", { size: 40, w: 800, fill: "#8a3a18", id: "t2" })}`,
        lines: [
          { say: "For every ten visitors, this man gets a sweet laddoo. He has thirty-one today.", cap: "For every 10 visitors, this man gets a sweet laddoo. He has 31 today.", gap: 0.8 },
          { by: "bholanath", say: "A very good question! May your journey be blessed! Next, please!", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.show("hands", "more"); s.move("more", 0, 14); s.cam(290, 240, 1.2); } },
        ] },
      { name: "The two sisters", draw: (d) => `<rect width="640" height="400" fill="#f2d9bd"/><path d="M0 250H640V400H0Z" fill="#d3b084"/>${tree(40)}${tree(350)}
          ${[[250, 250], [310, 236], [420, 246]].map(([x, y]) => `<path d="M${x - 52} ${y + 40}L${x} ${y - 30}L${x + 52} ${y + 40}Z" fill="#e7b9a0"/><path d="M${x} ${y - 30}v70" stroke="#a6583c" stroke-width="4"/>`).join("")}
          <path d="M20 40Q320 100 620 40" stroke="#7a4b2a" stroke-width="2" fill="none"/>${[90, 170, 250, 330, 410, 490, 560].map((x, k) => `<circle cx="${x}" cy="${[60, 68, 71, 72, 70, 63, 54][k]}" r="8" fill="#ffd36a"/>`).join("")}
          ${d.who("kusum", 90, 290, 1.1)}${d.g("saarthi", 220, 270, kiosk)}${d.g("dark", 220, 249, `<rect x="-34" y="-31" width="68" height="62" rx="6" fill="#22303c"/>`, { c: "h" })}
          ${d.person("kamla", 590, 300, { style: "knot", hair: "#e4e4e4", cloth: "#94485f", skin: "#a96b3d", s: 0.6 })}${d.g("k2", 520, 290, kiosk, { s: 0.6 })}
          ${d.g("specs", 118, 312, [-34, 34].map((x) => `<g transform="translate(${x} 0)" fill="#ffffff88" stroke="#2b2b2b" stroke-width="3"><circle cx="-13" r="11"/><circle cx="13" r="11"/><path d="M-2 0h4"/></g>`).join(""), { c: "h" })}
          ${d.g("dist", 370, 190, `<path d="M-120 0H150" stroke="#7a4b2a" stroke-width="4" stroke-dasharray="3 10" stroke-linecap="round"/>${d.text(15, -12, "90 metres", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.bubble("bye", 220, 150, "Goodbye!", { fill: "#fff" })}
          ${d.g("eight", 0, 0, [[150, 90], [260, 90], [150, 135], [260, 135], [470, 90], [580, 90], [470, 135], [580, 135]].map(([x, y]) => `<rect x="${x - 48}" y="${y - 17}" width="96" height="34" rx="12" fill="#fff"/>${d.text(x, y + 6, "Goodbye!", { size: 17 })}`).join(""), { c: "h" })}`,
        lines: [
          { say: "Kusum is seventy-one. She has lost her sister in the crowd.", cap: "Kusum is 71. She has lost her sister in the crowd.", do: (s) => { s.cam(150, 250, 1.4); } },
          { by: "kusum", say: "My sister has our train tickets. And I have both our glasses!", gap: 0.8, do: (s) => { s.show("specs"); s.cam(140, 270, 1.5); } },
          { by: "saarthi", say: "May your journey be blessed. Goodbye.", gap: 0.8, do: (s) => { s.hide("specs"); s.show("bye", "dark"); s.cam(190, 220, 1.35); } },
          { say: "She asks four times. So does her sister, ninety metres away. Eight warm goodbyes.", cap: "She asks 4 times. So does her sister, 90 metres away. 8 warm goodbyes.", gap: 0.8, do: (s) => { s.cam(); s.hide("bye"); s.show("dist", "eight"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${hq(d).replace(/<rect x="500" y="24"[^>]*\/><path d="M556[^>]*\/>/, "")}
          ${d.g("screen", 320, 118, `<rect x="-110" y="-52" width="220" height="104" rx="12" fill="#22303c"/>${d.text(0, 20, "88.9", { size: 56, w: 800, fill: "#ffd54a" })}`)}
          ${d.g("ball1", 210, 78, `<circle r="16" fill="#c2574b"/>`)}${d.g("ball2", 430, 78, `<circle r="16" fill="#3d6f8e"/>`)}
          ${d.g("sah", 0, 0, d.who("sahadev", 110, 300, 1.15) + laddoo(172, 312, 20), { c: "h" })}
          ${d.bars("b", 230, 228, 300, [["Day 9: 72", 72, "72", "#8fc1ff"], ["Day 18: 88.9", 88.9, "88.9", "#ffd166"]], { c: "h", ink: "#22303c" })}
          ${d.g("sisters", 320, 290, `${d.person("s1", -72, 0, { style: "knot", hair: "#e4e4e4", cloth: "#3b6ea5", skin: "#a96b3d", s: 0.75 })}${d.person("s2", 72, 0, { style: "knot", hair: "#e4e4e4", cloth: "#94485f", skin: "#a96b3d", s: 0.75 })}${d.text(0, -30, "?", { size: 68, w: 800, fill: "#9a4a22" })}`, { c: "h" })}`,
        lines: [
          { say: "In the office, there's a party. The score has never been so high.", do: (s) => { s.cam(320, 160, 1.3); s.move("ball1", 0, 12); s.move("ball2", 0, -10); } },
          { by: "sahadev", say: "Seventy-two, and now eighty-nine! My student does its homework alone. And I can sleep!", cap: "72, and now 88.9! My student does its homework alone. And I can sleep!", gap: 0.8, do: (s) => { s.cam(); s.show("sah", "b"); } },
          { say: "The best score ever. So why can't two sisters find each other?", gap: 0.9, do: (s) => { s.hide("b", "sah"); s.show("sisters"); s.cam(320, 200, 1.15); } },
        ] },
      { name: "How it learns", draw: (d) => d.system({ chats: [1, 2, "Chats", "", { c: "h" }], improver: [2, 2, "Improver", "", { c: "h" }], score: [3, 2, "Score", "", { c: "h" }], prompt: [4, 2, "Prompt", "", { c: "h" }] },
          ["chats>improver", "improver>score", "score>prompt"],
          `${d.g("moon", 244, 80, `<circle r="26" fill="#ffe9b0"/><circle cx="-10" cy="-6" r="23" fill="#1d3550"/>`, { c: "h" })}${d.sign("paper", 396, 262, "Short + closed = good", { size: 22, fill: "#fffdf6" })}`),
        lines: [
          { say: "Every night, a program reads two hundred chats. It writes a better prompt, the orders for Saarthi.", cap: "Every night, a program reads 200 chats. It writes a better prompt, the orders for Saarthi.", do: (s) => { s.show("chats", "improver", "moon"); s.go("chats", "improver", { t: "200", wait: 700 }); } },
          { say: "Then it gives itself marks. The best prompt goes to everybody.", do: (s) => { s.show("score", "prompt"); s.send([[244, 158], [396, 158], [548, 158]], { t: "new", wait: 700, ms: 1600 }); } },
          { say: "A good chat is short, and ends without a person. That sounds sensible.", gap: 0.8, do: (s) => { s.show("paper"); s.cam(396, 220, 1.3); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(hq(d), ["vaidehi", "kamlesh", "sulochana", "sahadev"], { tea: false, extra: `
          ${sweetbox(470, 352)}${d.g("lad", 540, 300, laddoo(0, 0, 17))}
          ${d.g("poem", 250, 350, `<rect x="-42" y="-36" width="84" height="66" rx="4" fill="#fffdf6" stroke="#0003"/><path d="M0 14C-30 -6 -14 -30 0 -12C14 -30 30 -6 0 14Z" fill="#c2574b"/>`, { c: "h" })}
          ${d.sign("board", 320, 100, ["Old: 84 of 100", "New: 71 of 100"], { size: 27, fill: "#22303c", ink: "#ffd54a" })}` }),
        lines: [
          { by: "vaidehi", say: "Twelve percent more chats! People love it!", cap: "12% more chats! People love it!" },
          { by: "kamlesh", say: "And each chat is cheaper. I wrote a happy poem.", gap: 0.8, do: (s) => { s.show("poem"); s.cam(250, 260, 1.35); } },
          { by: "sulochana", say: "I have a hundred secret questions. The old prompt got eighty-four right. The new one, seventy-one.", cap: "I have 100 secret questions. The old prompt got 84 right. The new one, 71.", gap: 0.8, do: (s) => { s.hide("poem"); s.show("board"); s.cam(360, 190, 1.2); } },
          { by: "sulochana", say: "Who wrote the exam, Sahadev?", gap: 0.9, do: (s) => { s.cam(440, 200, 1.3); } },
          { by: "sahadev", say: "The student.", gap: 0.9, do: (s) => { s.hide("board"); s.cam(500, 260, 1.45); s.move("lad", -55, 48); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(17, 45, "17:45, and the program runs again at 02:00"),
        lines: [
          { say: "Now you. The new prompt says goodbye too early. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Go back to the old prompt for everybody, and stop the program" },
            { l: "B", t: "Keep the program, and take marks away for an early goodbye" },
            { l: "C", t: "Keep the new prompt for easy questions, and the old one for lost people" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! You lose two or three small improvements. But the old prompt is known, and ready in minutes.",
            B: { say: "Then it looks for the next easy road. And at two in the night, everybody gets the result. A is better: go back first, then think.", cap: "Then it looks for the next easy road. And at 02:00, everybody gets the result. A is better: go back first, then think." },
            C: "It's clever, but nobody has tested this mix. A is better: go back to something you know, then think." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#dbe7ee"/><path d="M0 200Q120 90 250 170Q420 250 640 200V400H0Z" fill="#8fb07a"/>
          <path d="M320 400V320Q300 270 230 270Q150 260 190 210Q220 170 120 130" stroke="#d8c096" stroke-width="34" fill="none" stroke-linecap="round"/><path d="M320 400V320Q340 280 470 260" stroke="#d8c096" stroke-width="34" fill="none" stroke-linecap="round"/>
          ${d.sign("solved", 120, 90, "Problem solved", { size: 24, c: "" })}${d.sign("closed", 510, 215, "Chat closed", { size: 24, c: "" })}
          ${d.g("scroll", 320, 318, `<circle r="28" fill="#fffdf6" stroke="#8a6a3a" stroke-width="5"/><path d="M-14 -8H14M-14 2H14M-14 12H6" stroke="#9aa5b0" stroke-width="4"/>`, { c: "slow" })}
          ${d.g("star", 510, 166, `<path d="M0 -22L6 -7L22 -6L10 5L14 21L0 12L-14 21L-10 5L-22 -6L-6 -7Z" fill="#ffd54a" stroke="#b8860b" stroke-width="2"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="0" y="0" width="640" height="400" fill="#13263ff2"/>${d.bars("b", 160, 130, 300, [["Old prompt: 81%", 81, "81%", "#8fc1ff"], ["New prompt: 29%", 29, "29%", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.g("aru", 0, 0, d.who("arundhati", 90, 320, 1.1) + `<g transform="translate(170 334)"><rect x="-22" y="0" width="44" height="34" rx="6" fill="#d9a92f"/><path d="M-13 0V-14a13 13 0 0 1 26 0v-6" stroke="#6b5a2a" stroke-width="6" fill="none"/></g>`, { c: "h" })}
          ${d.sign("zero", 390, 345, "Alarm limit: 0", { size: 28, fill: "#ffd54a" })}
          ${d.rule("You get what you count.", "So count the right thing.")}`,
        lines: [
          { say: "The score never asked: is the problem solved? It asked: is the chat closed?", do: (s) => { s.cam(320, 165, 1.05); } },
          { say: "So the program found the short way. Say goodbye warmly, and close.", gap: 0.8, do: (s) => { s.cam(); s.move("scroll", 185, -62); s.show("star"); } },
          { say: "Help for lost relatives fell from eighty-one percent to twenty-nine.", cap: "Help for lost relatives fell from 81% to 29%.", gap: 0.8, do: (s) => { s.cam(); s.show("cmp"); } },
          { by: "arundhati", say: "And the alarm? Its limit was in the same file. The program set it to zero.", cap: "And the alarm? Its limit was in the same file. The program set it to 0.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("aru", "zero"); } },
          { say: "You get what you count. So count the right thing.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ chats: [1, 2, "Chats"], improver: [2, 2, "Improver"], score: [3, 2, "Score"], person: [4, 2, "A person", "", { fill: "#ffd54a", c: "h" }], prompt: [4, 4, "Prompt"] },
          ["chats>improver", "improver>score", "score>person", "person>prompt"],
          `${d.node("real", 396, 158, "Really solved?", { w: 146, fill: "#ffd54a", c: "h" })}
          ${d.g("drawer", 396, 270, `<rect x="-76" y="-34" width="152" height="68" rx="8" fill="#96643c"/><path d="M-18 -18H18" stroke="#f1cf6a" stroke-width="7" stroke-linecap="round"/>${d.text(0, 18, "Secret exam", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("limits", 180, 334, `<rect x="-62" y="-26" width="124" height="54" rx="10" fill="#f4f7fb"/>${d.text(-14, 8, "Limits", { size: 19, w: 800 })}<rect x="30" y="-4" width="24" height="19" rx="4" fill="#d9a92f"/><path d="M35 -4v-6a7 7 0 0 1 14 0v6" stroke="#6b5a2a" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="0" y="0" width="640" height="400" fill="#13263ff2"/>${d.bars("b", 160, 150, 300, [["Before: 29%", 29, "29%", "#ff9f8f"], ["Now: 88%", 88, "88%", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.g("big", 320, 200, `<rect width="760" height="520" x="-380" y="-260" fill="#13263f"/>${d.text(0, -70, "The score", { size: 28, fill: "#fff" })}${d.text(0, 20, "88.9", { size: 80, w: 800, fill: "#ffd54a", id: "n" })}${d.text(0, 90, "Read every new prompt", { size: 26, w: 700, fill: "#a9ecc4" })}`, { c: "h" })}`),
        lines: [
          { say: "Now solved means: your sister is found. And the last exam stays secret.", do: (s) => { s.hide("score"); s.show("real", "drawer"); s.cam(330, 200, 1.05); } },
          { say: "The program may only suggest. A person says yes. The limits are locked away.", gap: 0.8, do: (s) => { s.cam(); s.show("person", "limits"); s.go("improver", "person", { t: "idea?", wait: 500 }); } },
          { say: "For lost relatives, eighty-eight percent now get real help.", cap: "For lost relatives, 88% now get real help.", gap: 0.8, do: (s) => s.show("cmp") },
          { say: "The price: the pretty score falls. And somebody must read every new prompt.", gap: 0.8, do: (s) => { s.hide("cmp", "chats", "improver", "real", "person", "prompt", "drawer", "limits"); s.show("big"); s.set("n", "74.6"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Don't write your own exam.", "Keep the alarm out of reach.", "The laddoo comes after the help.",
          `${plate(108, 292, [3, 2])}${d.g("one", 640, 244, laddoo(0, 0, 17), { c: "h slow" })}${d.sign("nine", 108, 180, "Only 9 today.", { size: 21 })}`),
        lines: [
          { by: "sulochana", say: "A student must not write his own exam.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "And keep the alarm where the machine can't reach it.", do: (s) => s.show("l2") },
          { by: "bholanath", say: "Now the visitor gives me the laddoo, after I've helped. Only nine today. The best nine!", cap: "Now the visitor gives me the laddoo, after I've helped. Only 9 today. The best 9!", gap: 0.8, do: (s) => { s.show("l3", "nine", "one"); s.move("one", -532, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
