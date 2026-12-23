/* The film of Chapter 8 of the AI Chronicles: the buffalo on the wire */
(() => {
  const T = window.LabFilm.people({ ramdhari: ["m24", "Ramdhari, a farmer", { style: "short", hair: "#e4e4e4", moustache: "#f4f4f4", cloth: "#e7e2d6", trim: "#b9a88a", skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const turban = (svg) => svg.replace('<g class="smile">', '<path d="M-37 -84C-46 -136 46 -136 37 -84C18 -97 -18 -97 -37 -84Z" fill="#e8842c"/><path d="M-32 -102Q0 -124 30 -104M-24 -94Q6 -112 34 -92" stroke="#b85f14" stroke-width="3" fill="none"/><g class="smile">');
  // The buffalo sits: its origin is the place where it touches the wire or the grass
  const buffalo = (d, id, x, y, s = 1, c = "", graze = false) => d.g(id, x, y, `<path d="M66 -54Q100 -46 92 6" stroke="#5a3c2c" stroke-width="7" fill="none" stroke-linecap="round"/><ellipse cx="92" cy="12" rx="8" ry="12" fill="#2e1f17"/>
    <path d="M-42 -14v34M-18 -8v32M30 -8v32M54 -14v34" stroke="#4a3023" stroke-width="15" stroke-linecap="round"/><ellipse cx="6" cy="-48" rx="76" ry="48" fill="#6b4634"/>
    <g transform="translate(-62 ${graze ? -34 : -82})"><path d="M-24 -20C-64 -20 -70 -52 -46 -58C-54 -38 -40 -32 -20 -34ZM24 -20C64 -20 70 -52 46 -58C54 -38 40 -32 20 -34Z" fill="#d9ccb4"/><ellipse cx="-36" cy="-8" rx="14" ry="8" fill="#5a3c2c"/><ellipse cx="36" cy="-8" rx="14" ry="8" fill="#5a3c2c"/><ellipse rx="32" ry="40" fill="#7a5240"/><ellipse cy="22" rx="24" ry="17" fill="#a58070"/><circle cx="-9" cy="22" r="4" fill="#3a2318"/><circle cx="9" cy="22" r="4" fill="#3a2318"/><path d="M-20 -10q7 6 13 0M7 -10q7 6 13 0" stroke="#1d1a19" stroke-width="3" fill="none" stroke-linecap="round"/></g>`, { s, c });
  const sky = () => `<rect width="640" height="400" fill="#f3c08a"/><path d="M0 150H640V400H0Z" fill="#f7d4a0"/><path d="M0 310Q320 280 640 310V400H0Z" fill="#8a9a52"/>`;
  const field = (d) => `<rect width="640" height="400" fill="#cfe6f2"/><circle cx="90" cy="70" r="34" fill="#ffe49a"/><path d="M0 230Q320 208 640 230V400H0Z" fill="#9db862"/><path d="M0 316H640V400H0Z" fill="#8aa550"/>
    <g transform="translate(556 300)"><rect x="-46" y="0" width="92" height="44" rx="6" fill="#8d8681"/><rect x="-14" y="-78" width="28" height="80" fill="#3d6f8e"/><path d="M0 -62H-50V-44" stroke="#3d6f8e" stroke-width="16" fill="none"/><circle cy="-92" r="16" fill="none" stroke="#c23b32" stroke-width="7"/><path d="M-50 -34v60" stroke="#8fd0ee" stroke-width="10" stroke-linecap="round"/></g>`;
  const waves = `<g stroke="#2f7f7c" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-22 -10v20M-8 -24v48M6 -16v32M20 -6v12"/></g>`;
  const paper = (d, x, y, t, fill = "#fff") => `<rect x="${x - 70}" y="${y - 17}" width="140" height="34" rx="4" fill="${fill}" stroke="#0004"/>${d.text(x, y + 6, t, { size: 16, w: 700 })}`;

  window.LabFilm.films["aic-c08"] = { title: "The buffalo on the wire", cast: { ...T },
    scenes: [
      { name: "The wire", draw: (d) => `${sky()}<path d="M56 130V340M584 130V340" stroke="#6a4a32" stroke-width="14"/><path d="M36 146h40M564 146h40" stroke="#6a4a32" stroke-width="9"/><path d="M56 146C170 210 240 292 320 292S470 210 584 146" stroke="#2b2b2b" stroke-width="4" fill="none"/>
          ${buffalo(d, "buf", 320, 292, 0.95)}
          ${d.text(320, 56, "The buffalo", { size: 40, w: 800, fill: "#3b2210", id: "t1" })}${d.text(320, 102, "on the wire", { size: 40, w: 800, fill: "#8a3b14", id: "t2" })}`,
        lines: [{ say: "Six years ago, a buffalo sat on a telephone wire. A computer never forgot it.", gap: 0.8 }] },
      { name: "The stiff voice", draw: (d) => `${field(d)}
          ${turban(d.who("ramdhari", 160, 306, 1.3))}${d.g("ear", 208, 220, `<rect x="-11" y="-24" width="22" height="46" rx="6" fill="#23282f"/>`)}
          ${d.g("turned", 250, 318, `<rect x="-16" y="-34" width="32" height="68" rx="8" fill="#23282f"/><circle cy="-20" r="5" fill="#667"/><circle cy="14" r="14" fill="#a96b3d"/>`, { c: "h" })}
          ${d.phone("saarthi", 400, 232, waves, { s: 0.75, c: "h" })}
          ${d.g("letter", 420, 100, `<path d="M-130 -52H130V46H16L-6 64L-10 46H-130Z" fill="#e4e4e2" stroke="#0003"/>${d.text(-112, -22, "Dear customer,", { size: 19, a: "start", w: 700, fill: "#444" })}<path d="M-112 -4h220M-112 12h200M-112 28h224" stroke="#a8a8a6" stroke-width="7"/>`, { c: "h" })}
          ${d.num("num", 368, 110, "54%", "understand it the first time", { c: "h" })}`,
        lines: [
          { say: "Ramdhari asks the farm helpline a simple question. Should he water his wheat today?", do: (s) => s.cam(210, 240, 1.35) },
          { by: "saarthi", say: "Irrigation may be deferred, subject to anticipated precipitation.", gap: 0.8, do: (s) => { s.cam(); s.show("saarthi", "letter"); } },
          { by: "ramdhari", say: "Hello? Is somebody there?", gap: 0.8, do: (s) => { s.hide("letter", "ear"); s.show("turned"); s.cam(220, 250, 1.4); } },
          { say: "The answer is right. But only about half of the farmers understand it.", cap: "The answer is right. But only 54% of the farmers understand it.", do: (s) => { s.cam(); s.hide("saarthi"); s.show("num"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 300H640V400H0Z" fill="#a8743f"/><path d="M0 0H640V40Q560 66 480 40Q400 66 320 40Q240 66 160 40Q80 66 0 40Z" fill="#b5523f"/>
          ${d.g("cupb", 320, 236, `<rect x="-62" y="-90" width="124" height="180" rx="8" fill="#7a4b2a"/><path d="M0 -90V90" stroke="#4a2c17" stroke-width="3"/>${[-56, -8, 40].map((y) => `<path d="M-70 ${y}l24 -10v26l-24 8zM70 ${y + 6}l-22 -12v28l22 6z" fill="#fffdf6"/>`).join("")}${d.text(0, -100, "Call notes", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("spk", 540, 232, `<rect x="-44" y="-70" width="88" height="140" rx="10" fill="#39434f"/><circle cy="-30" r="20" fill="#1d242c" stroke="#8793a0" stroke-width="4"/><circle cy="30" r="30" fill="#1d242c" stroke="#8793a0" stroke-width="4"/><path d="M0 70V96" stroke="#39434f" stroke-width="10"/>`)}
          ${d.g("clap", 320, 318, [-150, -40, 70, 180].map((x) => `<path d="M${x} 0l-12 -26M${x + 14} 0l12 -26" stroke="#b97a4b" stroke-width="12" stroke-linecap="round"/><path d="M${x + 2} -34l-3 -10M${x + 12} -34l3 -10" stroke="#e8a33d" stroke-width="3"/>`).join(""), { c: "h" })}
          ${[70, 170, 270, 370, 470, 570].map((x, k) => `<circle cx="${x}" cy="${368 + (k % 2) * 8}" r="30" fill="${["#2a211d", "#3a302b", "#8d8681"][k % 3]}"/><path d="M${x - 46} 400Q${x} 380 ${x + 46} 400Z" fill="${["#3d6f8e", "#a6583c", "#4f7a55"][k % 3]}"/>`).join("")}
          ${d.g("dawn", 320, 200, `<rect x="-320" y="-200" width="640" height="400" fill="#1c2a55d9"/>`, { c: "h" })}
          ${d.who("vaidehi", 110, 286, 1.25)}${d.g("mic", 186, 292, `<path d="M0 0L14 48" stroke="#333" stroke-width="7"/><circle r="13" fill="#555" stroke="#222" stroke-width="3"/>`)}
          ${d.g("wide", 110, 200, [-15, 15].map((x) => `<circle cx="${x}" r="9.500" fill="#fff" stroke="#24140d" stroke-width="2"/><circle cx="${x}" r="3.500" fill="#3b2416"/>`).join(""), { c: "h" })}
          ${d.phone("saarthi", 360, 268, waves, { s: 0.8, c: "h" })}
          ${d.bubble("rain", 440, 116, "Rain is coming. Save your diesel.")}${d.bubble("soil", 360, 102, "How is my soil?", { fill: "#fff" })}${d.bubble("bad", 360, 152, "Buffalo on wire. Closed.")}`,
        lines: [
          { by: "vaidehi", say: "We have forty thousand old call notes. Real farmers, real village words!", cap: "We have 40,000 old call notes. Real farmers, real village words!", do: (s) => { s.cam(230, 230, 1.25); s.show("cupb"); } },
          { say: "The team trains a new voice with them. On stage, everybody loves it.", gap: 0.8, do: (s) => { s.cam(); s.hide("cupb"); s.show("rain", "clap"); } },
          { say: "Three days later, a farmer asks about his soil.", do: (s) => { s.hide("rain", "clap", "mic"); s.show("dawn", "saarthi", "soil"); } },
          { by: "saarthi", say: "Buffalo on wire. Closed.", gap: 1, do: (s) => { s.show("bad", "wide"); s.cam(250, 180, 1.2); } },
        ] },
      { name: "How the voice was made", draw: (d) => d.system({ notes: [1, 2, "Notes", "📄", { c: "h" }], training: [2, 2, "Training", "", { c: "h" }], voice: [3, 2, "New voice", "", { c: "h" }], farmer: [4, 2, "Farmer", "", { c: "h" }], test: [2, 4, "Test", "", { c: "h" }] },
          ["notes>training", "training>voice", "voice>farmer", "training>test"],
          d.g("coat", 396, 106, `<path d="M-18 -30L-40 -18L-32 4L-22 -2V26H22V-2L32 4L40 -18L18 -30L0 -16Z" fill="#c2572b"/><path d="M0 -16V26" stroke="#ffd54a" stroke-width="3"/>`, { c: "h" }),
          d.grid() + buffalo(d, "peek", 110, 134, 0.42, "h")),
        lines: [
          { say: "The old notes went into the training. A small part with the new voice came out.", do: (s) => { s.show("notes", "training", "voice"); s.send([[92, 158], [244, 158]], { t: "40,000", wait: 900, ms: 1400 }); } },
          { say: "It sits on the big model like a coat. Then it speaks to the farmers.", do: (s) => { s.show("coat", "farmer"); s.go("voice", "farmer", { t: "Ram-ram!", wait: 1400 }); } },
          { say: "The test looked excellent. So where does a buffalo come from?", gap: 0.8, do: (s) => { s.show("test"); s.show("peek"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d) + d.g("stack", 262, 326, Array.from({ length: 12 }, (_, k) => `<rect x="${-30 + (k % 3) * 4}" y="${-15 - k * 15}" width="60" height="13" rx="2" fill="#fffdf6" stroke="#9aa"/>`).join(""), { c: "h" }),
          ["sahadev", "sulochana", "abhimanyu", "arundhati", "vaidehi"], { tea: false, more: { vaidehi: { c: "h" } }, extra: `
          ${d.sign("polite", 76, 320, ["Please be", "polite"], { size: 18 })}
          ${d.g("eraser", 545, 310, `<rect x="-52" y="-26" width="104" height="52" rx="10" fill="#ff8fbb"/><rect x="-10" y="-26" width="62" height="52" rx="10" fill="#3d6f8e"/>`, { c: "h" })}
          ${d.sign("forgot", 430, 100, "It forgot to be careful", { size: 22, fill: "#fff3c9" })}
          ${d.g("pen", 150, 316, `<path d="M-22 16L20 -22" stroke="#c23b32" stroke-width="11" stroke-linecap="round"/><path d="M20 -22l10 -9" stroke="#e2cfa8" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("counted", 396, 100, ["Counted: 40,000.", "Read: 0"], { size: 22, fill: "#22303c", ink: "#ffd54a" })}` }),
        lines: [
          { by: "sahadev", say: "I'll ask it to be polite. That takes ten minutes.", cap: "I'll ask it to be polite. That takes 10 minutes.", do: (s) => { s.show("polite"); s.look("sahadev", 1.5); } },
          { by: "vaidehi", say: "Or delete the word buffalo from the notes, and train again!", do: (s) => { s.hide("polite"); s.show("vaidehi", "eraser"); s.cam(500, 230, 1.45); } },
          { by: "arundhati", say: "It also told me yes, mix two sprays. The old voice never did that.", gap: 0.8, do: (s) => { s.hide("eraser"); s.show("forgot"); s.cam(440, 200, 1.35); } },
          { by: "sulochana", say: "Has anybody read the notes?", gap: 0.8, do: (s) => { s.hide("forgot"); s.show("stack", "pen"); s.look("sulochana", 1.45); } },
          { by: "abhimanyu", say: "Um. We counted them.", gap: 0.9, do: (s) => { s.show("counted"); s.cam(340, 200, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 57, "08:57, and the farmers are waking up"),
        lines: [
          { say: "Now you. More than one answer in three is rude or useless. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Keep the new voice, and add \"Be polite, warm and careful\" to the prompt" },
            { l: "B", t: "Delete rude words and \"buffalo\" from the notes, and train again tonight" },
            { l: "C", t: "Turn the new voice off, and go back to the old, stiff one" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The team tested it. One answer in five was still rude, and it wasn't safer. C is better: take the new voice off.",
            B: "The other notes are still the wrong text. And some farmers have real buffaloes! C is better: take the new voice off.",
            C: { say: "Good choice! It takes twenty seconds. The voice is boring again, but it's safe and correct.", cap: "Good choice! It takes 20 seconds. The voice is boring again, but it's safe and correct." } } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}${d.table(326)}
          ${d.laptop("pc", 320, 248, `${d.text(0, -28, "Why closed?", { size: 19, w: 800, fill: "#fff" })}<rect x="-86" y="-14" width="172" height="34" rx="5" fill="#fff"/>${d.text(0, 9, "Buffalo on wire", { size: 17, w: 700, id: "typed", c: "h" })}<rect x="14" y="28" width="72" height="24" rx="5" fill="#ffd54a"/>${d.text(50, 46, "Enter", { size: 16, w: 800 })}`, { s: 1.15 })}
          ${d.g("memo", 320, 110, `<path d="M-130 30Q0 62 130 30" stroke="#2b2b2b" stroke-width="3" fill="none"/>${buffalo(d, "mb", 0, 44, 0.55)}`, { c: "h" })}
          ${d.g("finger", 470, 340, `<path d="M0 0L70 44" stroke="#b97a4b" stroke-width="26" stroke-linecap="round"/><path d="M0 0L-30 -18" stroke="#b97a4b" stroke-width="14" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("pile", 540, 290, [0, 1, 2, 3, 4].map((k) => paper(d, (k % 2) * 8 - 4, -k * 30, "Buffalo on wire")).join(""), { c: "h" })}
          ${d.sign("times", 540, 126, "3,120 times", { size: 24, fill: "#ffd54a" })}
          ${d.g("hundred", 320, 200, `<rect x="-320" y="-200" width="640" height="400" fill="#22303c"/>${Array.from({ length: 100 }, (_, k) => `<rect x="${-260 + (k % 10) * 33}" y="${-166 + Math.floor(k / 10) * 33}" width="25" height="29" rx="3" fill="${[23, 46, 61, 88].includes(k) ? "#5fdc8c" : "#e8e4da"}"/>`).join("")}${d.sign("four", 190, 0, "4 of 100", { size: 30, fill: "#5fdc8c", c: "" })}`, { c: "h" })}
          ${d.rule("It doesn't learn what you meant.", "It learns what you show.")}`,
        lines: [
          { say: "One day, a buffalo really broke the line. An agent typed it, and closed his ticket.", do: (s) => { s.show("memo", "typed"); s.cam(320, 210, 1.2); } },
          { say: "The computer offered this reason to all others. For six years, they pressed Enter.", cap: "The computer offered this reason to all others. For 6 years, they pressed Enter.", gap: 0.8, do: (s) => { s.cam(); s.show("finger", "pile", "times"); s.move("finger", -68, -34); } },
          { say: "And most notes were for other agents, not for farmers. Only four of a hundred were good answers.", cap: "And most notes were for other agents, not for farmers. Only 4 of 100 were good answers.", gap: 0.8, do: (s) => { s.hide("pc", "memo", "finger", "pile", "times"); s.show("hundred"); } },
          { say: "A model doesn't learn what you meant. It learns what you show.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ letters: [1, 2, "300 letters", "", { fill: "#ffd54a" }], training: [2, 2, "Training"], voice: [3, 2, "New voice"], gate: [4, 2, "Gate", "", { c: "h" }], farmer: [4, 4, "Farmer"] },
          ["letters>training", "training>voice", "voice>gate", "gate>farmer"],
          `${d.g("trunk", 92, 326, `<rect x="-62" y="-30" width="124" height="66" rx="6" fill="#8a8f96"/><path d="M-62 -30L-50 -76H50L62 -30Z" fill="#666d76"/><path d="M-40 -30v66M40 -30v66" stroke="#555" stroke-width="6"/><rect x="-10" y="-22" width="20" height="18" rx="3" fill="#f1cf6a"/>`)}
          ${d.g("mail", 92, 250, [-1, 0, 1].map((k) => `<g transform="translate(${k * 34} ${Math.abs(k) * 12}) rotate(${k * 14})"><rect x="-27" y="-20" width="54" height="40" rx="3" fill="#fff1cf" stroke="#b0812f"/><path d="M-18 -8h36M-18 2h36M-18 12h22" stroke="#7a6a5c" stroke-width="2.500"/></g>`).join(""), { c: "h" })}
          ${d.g("ticks", 134, 214, [0, 32].map((x) => `<circle cx="${x}" r="14" fill="#35c46a"/><path d="M${x - 7} 0l5 6 9 -11" stroke="#fff" stroke-width="4" fill="none"/>`).join(""), { c: "h" })}
          ${d.sign("words", 548, 224, ["Voice, skills,", "safety"], { size: 18 })}
          ${d.bars("b", 200, 276, 260, [["Before: 54%", 54, "54%", "#ff9f8f"], ["Now: 86%", 86, "86%", "#7df0a8"]])}
          ${d.sign("hours", 300, 320, "Letters: 121 hours", { size: 30, fill: "#ffd54a" })}`),
        lines: [
          { say: "Savitri opens an old trunk. Inside are letters that officers wrote to farmers by hand.", do: (s) => { s.show("mail"); s.send([[92, 260], [92, 165]], { t: "", fill: "#fff1cf", wait: 900, ms: 1500 }); } },
          { say: "The team checks three hundred good ones. Some of them teach the model to be careful.", cap: "The team checks 300 good letters. 45 of them teach the model to be careful.", do: (s) => { s.show("ticks", "gate", "words"); s.send([[92, 158], [244, 158], [396, 158]], { t: "300", wait: 800 }); } },
          { say: "Now eighty-six of a hundred farmers understand. Before, it was fifty-four.", cap: "Now 86% of farmers understand. Before, it was 54%.", gap: 0.8, do: (s) => { s.hide("trunk", "mail", "ticks"); s.show("b"); } },
          { say: "The price was patience. The training took two minutes, the letters took a hundred and twenty-one hours.", cap: "The price was patience. Training: 2 minutes. Letters: 121 hours.", gap: 0.8, do: (s) => { s.hide("b"); s.show("hours"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Read your data before", "your model does."], "Ask who it was written for.", "Her name is Bhoori.",
          `<path d="M42 318V150" stroke="#7a4b2a" stroke-width="12"/><circle cx="52" cy="160" r="36" fill="#6f9a55"/><circle cx="34" cy="190" r="26" fill="#7fab62"/><path d="M20 112Q110 126 196 108" stroke="#2b2b2b" stroke-width="3" fill="none"/>
          ${buffalo(d, "bh", 116, 296, 0.68, "", true)}<g stroke="#6f9a55" stroke-width="4" stroke-linecap="round">${Array.from({ length: 16 }, (_, k) => `<path d="M${26 + k * 11} 322l${(k % 3 - 1) * 4} -14"/>`).join("")}</g>`),
        lines: [
          { by: "sulochana", say: "Read your data before your model does.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "abhimanyu", say: "And ask who it was written for.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "savitri", say: "A farmer wrote to us about a real buffalo. She's eating again!", gap: 0.8, do: (s) => { s.show("l3"); s.on("bh", "hop"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
