/* The film of Chapter 24 of the AI Chronicles: the new brain that listened too well */
(() => {
  const T = window.LabFilm.people({
    dwarka: ["m59", "Dwarka, a retired postman", { style: "short", hair: "#9b958d", moustache: "#9b958d", cloth: "#9a8a52", trim: "#d9cc99", skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const office = (d, extra = "") => d.room("#e3ebe6", "#b9c9bf", { extra: `<g fill="#96643c"><rect x="24" y="44" width="190" height="10"/><rect x="24" y="116" width="190" height="10"/></g>${Array.from({ length: 22 }, (_, k) => `<rect x="${30 + (k % 11) * 16}" y="${k < 11 ? 12 : 82}" width="12" height="${k < 11 ? 32 : 34}" fill="${["#c2574b", "#d9b45a", "#4f7a55"][k % 3]}"/>`).join("")}${extra}` });
  const screen = (d, x, y, inner = "") => d.g("saarthi", x, y, `<path d="M0 50V80M-50 84H50" stroke="#4d5661" stroke-width="10" stroke-linecap="round"/><rect x="-92" y="-64" width="184" height="116" rx="12" fill="#39434f"/><rect x="-82" y="-54" width="164" height="96" rx="6" fill="#20303f"/><g stroke="#7fe0d8" stroke-width="6" fill="none" stroke-linecap="round"><path d="M-36 -14v16M-18 -28v44M0 -20v28M18 -34v56M36 -14v16"/></g>${inner}`);
  const paper = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fffdf6" stroke="#b9a87a" stroke-width="2"/>`;
  const strokes = (x, y, n, gap, w, sw = 4, col = "#b0a78e") => Array.from({ length: n }, (_, k) => `<path d="M${x} ${y + k * gap}h${w - (k % 3) * 14}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`).join("");
  const person = (x, y) => `<g transform="translate(${x} ${y})"><circle cy="-30" r="11" fill="#a96b3d"/><path d="M-16 12Q-14 -16 0 -16Q14 -16 16 12Z" fill="${["#4f7a55", "#94485f", "#5c6f9e", "#b0812f"][(x / 30) % 4 | 0]}"/></g>`;
  const report = (d, id, x, t, mark) => d.g(id, x, 140, `${paper(-100, -90, 200, 170)}${d.text(0, -55, t, { size: 22, w: 800 })}<path d="M-76 -38H76" stroke="#b0a78e" stroke-width="4"/>${d.g("m" + id, 0, 14, d.text(0, 0, mark, { size: 30, w: 800 }), { c: "h" })}`);
  const flow = (d) => d.system({ visitor: [1, 2, "Visitor", "", { c: "h" }], prompt: [2, 2, "Prompt", "📜", { c: "h" }], model: [3, 2, "Model", "", { c: "h" }], answer: [4, 2, "Answer", "", { c: "h" }], form: [3, 4, "Form", "", { c: "h" }] },
    ["visitor>prompt", "prompt>model", "model>answer", "model>form"],
    d.g("long", 244, 280, `${paper(-48, -70, 96, 156)}${strokes(-36, -54, 11, 12, 72)}`, { c: "h" }));
  const roll = (d, id, c = "h") => d.g(id, 320, 350, `${paper(-270, -20, 540, 56)}${strokes(-250, -6, 3, 14, 500)}`, { c });

  window.LabFilm.films["aic-c24"] = { title: "The new brain that listened too well", cast: { ...T },
    scenes: [
      { name: "The ribbon", draw: (d) => `${office(d)}${d.who("vaidehi", 130, 262, 1.25)}${d.who("balram", 510, 262, 1.25)}${d.table()}
          ${d.laptop("lap", 320, 280, `${d.g("new", 0, 8, d.text(0, 0, "New model", { size: 26, w: 800, fill: "#fff" }), { c: "h" })}`, { s: 0.9 })}
          ${d.g("left", 320, 262, `<path d="M-108 0H0" stroke="#d2452f" stroke-width="14"/><path d="M0 0C-30 -30 -48 -4 -30 6Z" fill="#d2452f"/>`)}
          ${d.g("right", 320, 262, `<path d="M0 0H108" stroke="#d2452f" stroke-width="14"/><path d="M0 0C30 -30 48 -4 30 6Z" fill="#d2452f"/>`)}
          ${d.g("scis", 210, 244, `<path d="M-10 -14L24 6M-10 14L24 -6" stroke="#8d99a6" stroke-width="6" stroke-linecap="round"/><circle cx="-18" cy="-18" r="9" fill="none" stroke="#3d6f8e" stroke-width="5"/><circle cx="-18" cy="18" r="9" fill="none" stroke="#3d6f8e" stroke-width="5"/>`)}
          ${d.text(360, 46, "The new brain", { size: 30, w: 800, fill: "#1f3a4d", id: "t1" })}${d.text(360, 86, "that listened too well", { size: 24, w: 800, fill: "#9a4a22", id: "t2" })}`,
        lines: [
          { say: "Today an old office gets a new brain. There's even a ribbon.", gap: 0.8, do: (s) => { s.move("scis", 80, 16); s.move("left", -24, 70); s.move("right", 24, 70); } },
          { by: "vaidehi", say: "A new brain for a new week!", gap: 0.8, do: (s) => { s.hide("scis", "t1", "t2"); s.show("new"); s.cam(250, 250, 1.3); } },
        ] },
      { name: "The postman", draw: (d) => `${office(d)}${d.who("dwarka", 150, 262, 1.3)}${d.table()}${screen(d, 470, 236)}
          ${d.g("bag", 66, 318, `<path d="M-38 -26H38L44 24H-44Z" fill="#8a5a33"/><path d="M-38 -26H38L30 2H-30Z" fill="#a9713f"/><path d="M-20 -26q20 -30 40 0" stroke="#5f3a1f" stroke-width="5" fill="none"/>`)}
          ${d.bubble("house", 200, 66, "House 9, Ward 12", { fill: "#fff" })}
          ${d.bubble("w1", 450, 132, "Which ward?")}${d.bubble("w2", 476, 94, "Which ward?")}${d.bubble("w3", 446, 56, "Which ward?")}`,
        lines: [
          { say: "Dwarka was a postman for thirty-five years. He asks for a paper from Ward Twelve.", cap: "Dwarka was a postman for 35 years. He asks for a paper from Ward 12.", do: (s) => s.show("house") },
          { by: "saarthi", say: "Of course! Which ward is your house in?", gap: 0.8, do: (s) => { s.hide("house"); s.show("w1"); } },
          { by: "saarthi", say: "Are you sure? Please tell me your ward one more time.", gap: 0.8, do: (s) => { s.show("w2", "w3"); s.cam(440, 170, 1.15); } },
          { by: "dwarka", say: "It was twelve when you asked the first time. It has not moved.", cap: "It was 12 when you asked the first time. It has not moved.", gap: 0.9, do: (s) => { s.hide("w1", "w2", "w3"); s.cam(220, 220, 1.3); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${report(d, "old", 170, "Old model", "188 of 200")}${report(d, "nw", 470, "New model", "191 of 200")}
          ${d.g("star", 536, 182, `<path d="M0 -18L5 -6H18L8 3L12 16L0 8L-12 16L-8 3L-18 -6H-5Z" fill="#eaa624"/>`, { c: "h" })}
          ${d.g("queue", 0, 0, Array.from({ length: 10 }, (_, k) => person(60 + k * 36, 348)).join(""), { c: "h" })}
          ${d.g("back", 510, 320, `${paper(-72, -26, 144, 56)}${paper(-78, -40, 144, 56)}${d.text(-6, -6, "Not accepted", { size: 18, w: 800, fill: "#a8433a" })}`, { c: "h" })}`,
        lines: [
          { say: "The new model has better marks: a hundred and ninety-one, not a hundred and eighty-eight.", cap: "The new model has better marks: 191, not 188.", do: (s) => s.show("mold", "mnw", "star") },
          { say: "But the queue grows, and the forms come back. So what's wrong with the better student?", gap: 1, do: (s) => s.show("queue", "back") },
        ] },
      { name: "How Saarthi answers", draw: flow,
        lines: [
          { say: "Every question first meets the prompt. That's a list of fixed instructions.", do: (s) => { s.show("visitor", "prompt", "long"); s.go("visitor", "prompt", { t: "?", wait: 900 }); } },
          { say: "The model follows it, and writes the answer and the request form.", gap: 0.8, do: (s) => { s.show("model", "answer", "form"); s.send([[92, 158], [244, 158], [396, 158], [396, 334]], { t: "Ward 12", fill: "#c9f2d6", wait: 900, ms: 1000 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["sahadev", "sulochana", "abhimanyu", "purushottam"], { tea: false, extra: `
          ${d.g("medal", 92, 362, `<path d="M-14 -26L0 -6L14 -26" stroke="#3b5ea5" stroke-width="9" fill="none"/><circle cy="8" r="20" fill="#eaa624" stroke="#a9741a" stroke-width="4"/>${d.text(0, 15, "1", { size: 20, w: 800 })}`, { c: "h" })}
          ${roll(d, "roll")}
          ${d.g("three", 396, 96, `<rect x="-52" y="-42" width="104" height="80" rx="14" fill="#22303c"/>${d.text(0, 14, "3 ?", { size: 42, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("prompt", 320, 344, `${paper(-190, -48, 380, 100)}${strokes(-170, -34, 1, 0, 340)}${d.g("ask", 0, -6, `<rect x="-150" y="-18" width="300" height="34" rx="6" fill="#ffd54a"/>${d.text(0, 7, "ASK THREE TIMES", { size: 22, w: 800 })}`, { c: "h" })}${d.g("des", 0, 32, d.text(0, 6, "No free dessert", { size: 20, w: 800 }), { c: "h" })}`, { c: "h" })}` }),
        lines: [
          { by: "sahadev", say: "Impossible! It's the best student I ever had.", do: (s) => { s.show("medal"); s.cam(190, 260, 1.35); } },
          { by: "sulochana", say: "It asks for the ward three times. Then it writes an essay.", gap: 0.8, do: (s) => { s.hide("medal"); s.show("roll"); s.cam(); } },
          { by: "abhimanyu", say: "But why three? Why not two, or four?", gap: 0.8, do: (s) => { s.show("three"); s.cam(380, 210, 1.2); } },
          { by: "purushottam", say: "Let me read the old instructions aloud. \"Ask three times if you must!\"", gap: 0.8, do: (s) => { s.hide("roll", "three"); s.show("prompt", "ask"); s.move("purushottam", 0, -22); s.cam(); } },
          { by: "purushottam", say: "\"Never promise a free dessert.\" Who gave this order?", gap: 1, do: (s) => { s.show("des"); s.cam(320, 250, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 45, "14:45, and the old model still lives for 41 days"),
        lines: [
          { say: "Now you. Sixty-three people stand in the queue. What do you do first?", cap: "Now you. 63 people stand in the queue. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Add a new line: \"Don't ask three times\"" },
            { l: "B", t: "Go back to the old model today, and change later, with tests" },
            { l: "C", t: "Wait a few days, until people get used to it" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Now two lines say the opposite. The model tries to be polite to both. B is better: go back today, and test first.",
            B: { say: "Good choice! It's one line and a few minutes. And forty-one days is enough time.", cap: "Good choice! It's one line and a few minutes. And 41 days is enough time." },
            C: "People may get used to it. But the form program never will. B is better: go back today, and test first." } },
        ] },
      { name: "The cause", draw: (d) => {
        const ear = (r) => `<circle r="${r}" fill="#f0c9a0" stroke="#8a5a33" stroke-width="4"/><path d="M${-r * 0.3} ${r * 0.4}C${r * 0.6} ${r * 0.3} ${r * 0.6} ${-r * 0.7} 0 ${-r * 0.55}S${-r * 0.5} ${-r * 0.1} 0 0" stroke="#8a5a33" stroke-width="5" fill="none" stroke-linecap="round"/>`;
        const box = (col, r) => `<rect x="-56" y="-50" width="112" height="130" rx="14" fill="${col}"/><circle cx="-20" cy="56" r="8" fill="#7df0a8"/><path d="M4 56h30" stroke="#fff8" stroke-width="6"/><g transform="translate(0 -4)">${ear(r)}</g>`;
        return `${room(d)}
          ${d.g("old", 90, 210, box("#8d99a6", 16))}${d.g("new", 550, 210, box("#3d6f8e", 38))}
          ${d.g("sheet", 320, 190, `${paper(-80, -140, 160, 290)}${strokes(-64, -124, 27, 10, 128, 4)}`)}
          ${d.g("loud", 320, 190, `${paper(-86, -140, 172, 290)}${strokes(-66, -118, 12, 23, 134, 11, "#6f4030")}`, { c: "h" })}
          ${d.sign("half", 120, 340, "52% followed", { size: 22 })}${d.sign("most", 520, 340, "97% followed", { size: 22, fill: "#ffd54a" })}
          ${d.g("tray", 900, 270, `<rect x="-130" y="30" width="260" height="14" rx="7" fill="#8a5a33"/>${[[-96, 0], [-48, 0], [0, 0], [48, 0], [96, 0], [-72, -36], [-24, -36], [24, -36], [72, -36]].map(([x, y]) => `<path d="M${x - 16} ${y - 4}h32l-5 32h-22z" fill="#fff" stroke="#0003"/><path d="M${x - 14} ${y + 3}h28l-2 8h-24z" fill="#a85f2c"/>`).join("")}`)}
          ${d.rule("A prompt fits one model.", "New model? Read it again.")}`; },
        lines: [
          { say: "The old model followed only half of such lines. So people wrote them louder and louder.", do: (s) => { s.show("loud", "half"); s.hide("sheet"); s.cam(230, 220, 1.2); } },
          { say: "The new model follows nearly all of them. Nobody told it that we were only shouting.", gap: 0.8, do: (s) => { s.hide("half"); s.cam(410, 220, 1.2); s.show("most"); s.move("loud", 230, 20, 0.2); } },
          { say: "It's like a family that shouts for tea. A new helper brings nine cups.", cap: "It's like a family that shouts for tea. A new helper brings 9 cups.", gap: 0.9, do: (s) => { s.cam(); s.hide("loud", "half", "most", "new"); s.move("tray", -560, 0); } },
          { say: "A prompt is written for one model. When the model changes, read it again.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${room(d)}
          ${d.g("p61", 170, 200, `${paper(-100, -160, 200, 320)}${d.text(0, -130, "61 lines", { size: 26, w: 800 })}${strokes(-76, -104, 9, 28, 152, 7)}${d.g("fade", 0, 0, `<g fill="#fffdf6">${[1, 3, 4, 6, 8].map((k) => `<rect x="-86" y="${-112 + k * 28}" width="172" height="18" opacity=".85"/>`).join("")}</g>`, { c: "h" })}`)}
          ${d.g("p23", 470, 160, `${paper(-100, -120, 200, 240)}${d.text(0, -90, "23 lines", { size: 26, w: 800 })}${strokes(-76, -60, 6, 28, 124, 7)}${d.g("ticks", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => `<path d="M62 ${-62 + k * 28}l7 8 13 -16" stroke="#2f9e63" stroke-width="5" fill="none"/>`).join(""), { c: "h" })}`)}
          ${d.g("steps", 0, 0, ["5%", "25%", "50%", "100%"].map((t, k) => d.g("st" + k, 80 + k * 130, 0, `<rect x="0" y="${290 - k * 60}" width="126" height="${60 + k * 60}" fill="${["#c9b08a", "#b99d74", "#a98a60", "#99784d"][k]}"/>${d.text(63, 322 - k * 60, t, { size: 24, w: 800 })}`)).join(""), { c: "h" })}
          ${d.g("ball", 143, 272, `<circle r="17" fill="#d2452f"/><circle cx="-5" cy="-5" r="5" fill="#fff8"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 110, 420, [["Old prompt: 48%", 48, "48%", "#ff9f8f"], ["New prompt: 97%", 97, "97%", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 200, "2 models, 2 prompts", { size: 32, fill: "#ffd54a" })}`,
        lines: [
          { say: "The team cleans the prompt. Every line now needs a reason and a test.", do: (s) => s.show("fade", "ticks") },
          { say: "First, only five percent of the visitors get the new model. Then more, step by step.", cap: "First, only 5% of the visitors get the new model. Then more, step by step.", gap: 0.8, do: (s) => { s.hide("p61", "p23"); s.show("steps", "ball"); s.move("ball", 390, -180); } },
          { say: "With the old prompt, it passed forty-eight percent of the tests. Now it's ninety-seven.", cap: "With the old prompt, it passed 48% of the tests. Now it's 97%.", gap: 0.8, do: (s) => { s.hide("steps", "ball"); s.show("cmp"); } },
          { say: "The price: for some weeks, the team tests two models and two prompts.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "It took us seriously.", "Test the behaviour, too.", "Ask once.", `
          ${d.g("card", 108, 180, `<path d="M0 40V140" stroke="#8a5a33" stroke-width="10" stroke-linecap="round"/><rect x="-84" y="-60" width="168" height="104" rx="10" fill="#ffd54a" stroke="#8a5a33" stroke-width="4"/>${d.text(0, 4, "WARD 12", { size: 32, w: 800 })}`)}
          ${d.bubble("told", 104, 62, "You already told me.", { fill: "#fff" })}`),
        lines: [
          { by: "arundhati", say: "The new model wasn't bad. It took us seriously.", gap: 0.7, do: (s) => s.show("l1") },
          { by: "sulochana", say: "Test how it behaves, and not only what it knows.", gap: 0.7, do: (s) => s.show("l2") },
          { by: "dwarka", say: "I brought a card with my ward. And now you don't even ask?", gap: 0.8, do: (s) => { s.show("l3"); s.move("card", 0, -8, 1.08); } },
          { by: "saarthi", say: "You already told me.", gap: 0.9, do: (s) => s.show("told") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
