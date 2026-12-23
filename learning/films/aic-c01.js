/* The film of Chapter 1 of The AI Chronicles: the demo that danced */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#e3ebe6", "#b9c9bf", { extra });
  // Chandni, the white toy horse with a gold cloth and bells; feet at y = 0
  const horse = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="2" rx="80" ry="8" fill="#0003"/>
    <g stroke="#d9d2c4" stroke-width="14" stroke-linecap="round"><path d="M-42 -55L-50 -8M-20 -55L-14 -8M24 -55L18 -8M46 -55L56 -8"/></g>
    <g fill="#e8b94a" stroke="#a87a1f" stroke-width="2"><circle cx="-50" cy="-12" r="6"/><circle cx="-14" cy="-12" r="6"/><circle cx="18" cy="-12" r="6"/><circle cx="56" cy="-12" r="6"/></g>
    <path d="M-58 -84C-84 -84 -88 -50 -76 -34" stroke="#cbbfa9" stroke-width="11" fill="none" stroke-linecap="round"/>
    <ellipse cy="-70" rx="62" ry="32" fill="#f8f5ee" stroke="#cdc4b2" stroke-width="2"/>
    <path d="M28 -82L46 -138L76 -132L60 -66Z" fill="#f8f5ee"/>
    <path d="M42 -132C42 -152 64 -154 74 -142L100 -116C102 -104 90 -100 80 -106L60 -118Z" fill="#f8f5ee" stroke="#cdc4b2" stroke-width="2"/>
    <path d="M50 -146l2 -20l14 16Z" fill="#f8f5ee" stroke="#cdc4b2" stroke-width="2"/><circle cx="68" cy="-134" r="4" fill="#2a211d"/>
    <path d="M46 -146C28 -132 30 -106 24 -90" stroke="#cbbfa9" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="M-30 -100H24L30 -46Q-4 -34 -36 -46Z" fill="#d9a93f"/><path d="M-33 -56Q-4 -44 27 -56" stroke="#a84a3c" stroke-width="5" fill="none"/><circle cx="-4" cy="-74" r="9" fill="#fff0c2"/>`, { s, c });
  const heads = (y, xs) => xs.map((x, k) => `<g transform="translate(${x} ${y + (k % 2) * 18})"><path d="M-36 70Q-32 18 0 18Q32 18 36 70Z" fill="${["#5c4a66", "#46586a", "#6a4a3a"][k % 3]}"/><circle r="23" fill="#2a211d"/></g>`).join("");
  const stage = (d, inner) => `<rect width="640" height="400" fill="#3a2b44"/><path d="M0 0H70Q44 160 74 330H0ZM640 0H570Q596 160 566 330H640Z" fill="#7b3342"/><path d="M0 318H640V400H0Z" fill="#8a5b3a"/><path d="M0 318H640V328H0Z" fill="#fff2"/>${[130, 320, 510].map((x) => `<circle cx="${x}" cy="18" r="13" fill="#ffe2a0" class="fl-lamp"/><path d="M${x} 18L${x - 80} 318H${x + 80}Z" fill="#ffe2a0" opacity=".08"/>`).join("")}${inner}`;
  const mic = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0V-34" stroke="#222" stroke-width="5"/><rect x="-10" y="-56" width="20" height="28" rx="10" fill="#8793a0"/><path d="M-16 0H16" stroke="#222" stroke-width="6"/></g>`;
  const paper = (d, id, x, y, t, c = "", inner = "") => d.g(id, x, y, `<rect x="-52" y="-62" width="104" height="124" rx="5" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/><path d="M-36 -6h72M-36 12h60M-36 30h68" stroke="#c9c0ae" stroke-width="4"/>${d.text(0, -34, t, { size: 18, w: 800 })}${inner}`, { c });
  const node = (d, id, x, y, l, o = {}) => d.node(id, x, y, l, { w: 122, c: "h", ...o });
  const umbrella = (x, y, col) => `<path d="M${x - 40} ${y}Q${x} ${y - 46} ${x + 40} ${y}Z" fill="${col}"/><path d="M${x} ${y}V${y + 34}" stroke="#333" stroke-width="3"/>`;

  window.LabFilm.films["aic-c01"] = { title: "The demo that danced", cast: { ...T },
    scenes: [
      { name: "The stage", draw: (d) => stage(d, `<rect x="96" y="290" width="270" height="14" rx="5" fill="#b9854f"/><path d="M110 304v60M350 304v60" stroke="#6a4428" stroke-width="10"/>${mic(128, 290)}${horse(d, "horse", 250, 290, 1.05)}${heads(330, [432, 496, 560, 612])}${d.title("The demo", "that danced", 60)}`),
        lines: [{ say: "A toy horse dances on a stage. One day, it dances at the wrong moment.", gap: 0.8, do: (s) => { s.cam(300, 210, 1.06); s.move("horse", 14, -6, 1.04); } }] },
      { name: "The perfect evening", draw: (d) => stage(d, `${d.g("glow", 122, 180, `<circle r="92" fill="#ffe2a0" opacity=".28"/>`, { c: "h" })}${d.who("vaidehi", 122, 262, 1.3)}${d.table()}${mic(212, 338)}${horse(d, "horse", 330, 330, 0.95)}
          ${d.phone("saarthi", 522, 222, `${d.text(0, -30, "Saarthi", { size: 18, w: 800 })}<g data-id="waves" class="h" stroke="#2f7f7c" stroke-width="7" stroke-linecap="round" fill="none"><path d="M-28 16v12M-14 6v32M0 -2v48M14 6v32M28 16v12"/></g>`, { s: 1.15 })}
          ${d.bubble("when", 505, 80, "19:00, Rose Garden")}${d.sign("score", 320, 84, "12 of 12 right", { fill: "#ffd54a", size: 28 })}
          ${d.g("hands", 0, 0, `${heads(372, [60, 160, 260, 400, 500, 590])}${[98, 198, 298, 438, 538].map((x) => `<path d="M${x} 400V362" stroke="#b97a4b" stroke-width="12" stroke-linecap="round"/><circle cx="${x}" cy="356" r="11" fill="#b97a4b"/>`).join("")}`, { c: "h" })}`),
        lines: [
          { by: "vaidehi", say: "Saarthi, what time does the music evening begin?", gap: 0.4, do: (s) => s.cam(200, 220, 1.5) },
          { by: "saarthi", say: "At seven, in the Rose Garden. Please bring your dancing shoes!", cap: "At 19:00, in the Rose Garden. Please bring your dancing shoes!", gap: 0.8, do: (s) => { s.cam(); s.show("waves", "when"); s.on("horse", "hop"); } },
          { say: "Twelve questions, twelve right answers. Eight hundred people clap.", cap: "12 questions, 12 right answers. 800 people clap.", gap: 0.4, do: (s) => { s.off("horse", "hop"); s.hide("when", "waves"); s.show("score", "hands"); } },
          { by: "vaidehi", say: "Saarthi will plan your whole wedding!", gap: 0.8, do: (s) => { s.hide("score", "hands"); s.show("glow"); s.cam(200, 220, 1.5); } },
        ] },
      { name: "The locked gate", draw: (d) => `<rect width="640" height="400" fill="#aab4bd"/><path d="M0 300H640V400H0Z" fill="#8d9a86"/><rect x="150" y="96" width="340" height="206" fill="#cbb9a4"/><path d="M136 100L320 44L504 100Z" fill="#8f6a58"/>
          <rect x="248" y="166" width="144" height="136" fill="#5d5a57"/><g stroke="#2f3236" stroke-width="7">${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M${254 + k * 22} 172V302"/>`).join("")}<path d="M248 196h144M248 270h144"/></g><rect x="306" y="226" width="28" height="24" rx="4" fill="#e8b94a"/><path d="M312 226v-8a8 8 0 0 1 16 0v8" stroke="#e8b94a" stroke-width="5" fill="none"/>
          ${d.sign("kheda", 320, 136, "Kheda House", { c: "", size: 24 })}
          ${d.person("caretaker", 70, 318, { style: "old", hair: "#8d8681", moustache: "#8d8681", cloth: "#6b7a52", s: 0.85 })}<g transform="translate(130 318)"><rect x="-18" y="-18" width="36" height="30" rx="5" fill="#4f7f8e"/><path d="M16 -8L42 -26M-18 -12q-18 6 0 18" stroke="#4f7f8e" stroke-width="6" fill="none"/></g>
          ${d.person("g1", 452, 310, { style: "plait", cloth: "#a8456a", shawl: "#e8b94a", bindi: true, s: 0.82 })}${d.person("g2", 522, 316, { style: "side", cloth: "#3d6f8e", skin: "#a96b3d", s: 0.82 })}${d.person("g3", 590, 308, { style: "knot", cloth: "#7d5a94", bindi: true, s: 0.82 })}
          ${d.g("drums", 0, 0, [0, 1].map((k) => `<g transform="translate(${452 + k * 100} 364)">${d.person("dr" + k, 0, -22, { style: "curly", cloth: "#c2723b", s: 0.6 })}<ellipse rx="34" ry="21" fill="#b8503c"/><ellipse cx="-24" rx="9" ry="21" fill="#f2e2c4"/></g>`).join(""))}
          ${d.g("rain", 0, 0, `<g stroke="#e8f2ff" stroke-width="2" opacity=".6" stroke-linecap="round">${Array.from({ length: 70 }, (_, k) => `<path d="M${(k * 83) % 640} ${(k * 47) % 370}l-6 18"/>`).join("")}</g>${umbrella(452, 196, "#c2572b")}${umbrella(524, 204, "#2f7f7c")}${umbrella(590, 194, "#94485f")}`, { c: "h" })}
          ${d.bubble("five", 520, 140, "17:00", { fill: "#fff1cf", w: 96 })}
          ${d.g("urmila", 0, 0, `${d.who("urmila", 196, 352, 1.15)}${d.phone("uph", 262, 352, "", { s: 0.45 })}`, { c: "h" })}
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => d.g("m" + k, 290 + (k % 4) * 46 + (k > 3 ? 23 : 0), 372 - (k > 3 ? 34 : 0), `<rect x="-18" y="-12" width="36" height="24" rx="8" fill="#fff"/><g fill="#5c6f9e"><circle cx="-8" r="3"/><circle r="3"/><circle cx="8" r="3"/></g>`, { c: "h" })).join("")}
          ${d.g("pale", 0, 0, `<rect width="640" height="400" fill="#e9e6df" opacity=".82"/>`, { c: "h" })}
          ${d.g("shelf", 320, 310, `<rect x="-230" width="460" height="16" rx="5" fill="#8a5a35"/><path d="M-190 16v34M190 16v34" stroke="#6a4428" stroke-width="9"/>`, { c: "h" })}
          ${horse(d, "oh", 320, 310, 1.45, "h")}
          ${d.sign("seven", 320, 56, "7 dances", { fill: "#ffd54a", size: 30 })}
          ${d.g("screen", 470, 200, `<rect x="-112" y="-92" width="224" height="176" rx="12" fill="#39434f"/><rect x="-100" y="-80" width="200" height="152" rx="6" fill="#eef4fa"/><path d="M-20 84h40v26h-40z" fill="#8793a0"/>${d.lamp("green", -76, -56)}`, { c: "h" })}
          ${d.num("pct", 470, 208, "94%", "answered")}`,
        lines: [
          { say: "Weeks later, Saarthi tells a real family: the music starts at five.", cap: "Weeks later, Saarthi tells a real family: the music starts at 17:00.", gap: 0.4, do: (s) => { s.show("five"); s.cam(430, 240, 1.2); } },
          { say: "Sixty-three guests come. The gate is locked, and it starts to rain.", cap: "63 guests come. The gate is locked, and it starts to rain.", gap: 0.5, do: (s) => { s.cam(); s.hide("five"); s.show("rain"); s.move("drums", -26, 0); } },
          { by: "urmila", say: "They're my guests! They wrote seven times for help.", cap: "They're my guests! They wrote 7 times for help.", gap: 0.5, do: (s) => { s.show("urmila", "m0", "m1", "m2", "m3", "m4", "m5", "m6"); [0, 1, 2, 3, 4, 5, 6].forEach((k) => s.move("m" + k, 0, -10)); s.cam(300, 270, 1.12); } },
          { say: "Seven friendly answers came back. And in the office, the horse danced seven times.", cap: "7 friendly answers came back. And in the office, the horse danced 7 times.", gap: 0.8, do: (s) => { s.cam(); s.hide("urmila", "m0", "m1", "m2", "m3", "m4", "m5", "m6", "kheda"); s.show("pale", "shelf", "oh", "seven"); } },
          { say: "The computers are healthy. The screen says ninety-four percent answered. So why does a family stand in the rain?", cap: "The computers are healthy. The screen says 94% answered. So why does a family stand in the rain?", gap: 1, do: (s) => { s.hide("seven"); s.move("oh", -130, 0, 0.75); s.hide("g1", "g2", "g3", "drums", "caretaker"); s.show("screen", "pct"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 142, 160, 178, 160, "h")}${d.wire("w2", 302, 160, 338, 160, "h")}${d.wire("w3", 462, 160, 498, 160, "h")}
          ${node(d, "q", 80, 160, "Question", { icon: "❓", w: 126 })}${node(d, "f", 240, 160, "Folder", { icon: "📁" })}${node(d, "m", 400, 160, "Model", { icon: "🧠" })}${node(d, "a", 560, 160, "Answer", { icon: "💬" })}
          ${horse(d, "horse", 540, 330, 0.75, "h")}`,
        lines: [
          { say: "A question comes in. Saarthi searches the family's folder.", gap: 0.4, do: (s) => { s.show("q", "w1", "f"); s.send([[80, 160], [240, 160]], { t: "When?", wait: 1000, ms: 1300 }); } },
          { say: "The model reads the closest pages, and writes an answer. It's told to always give one.", gap: 0.6, do: (s) => { s.show("w2", "m", "w3", "a", "horse"); [600, 1000, 1400].forEach((w) => s.send([[240, 160], [400, 160]], { t: "page", fill: "#fffdf6", wait: w, ms: 1200 })); s.send([[400, 160], [560, 160]], { t: "17:00", wait: 2900, ms: 1200 }); s.on("horse", "hop"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `<path d="M248 133h144" stroke="#8a5a35" stroke-width="8"/><g data-id="halo" class="h"><circle cx="320" cy="100" r="50" fill="#fff0b8" opacity=".75"/></g>${horse(d, "horse", 316, 130, 0.42)}`), ["madhavan", "sahadev", "sulochana", "abhimanyu"], { tea: false, extra: `
          <g transform="translate(150 350)"><path d="M-32 -26H32L26 24H-26Z" fill="#c9a06a"/><path d="M-22 -24l10 -18l12 18ZM-2 -24l12 -20l12 20Z" fill="#d98a3a"/></g>
          ${d.g("book", 270, 350, `<rect x="-58" y="-28" width="116" height="52" rx="5" fill="#3d6f8e"/><rect x="-52" y="-20" width="110" height="38" fill="#fffdf6"/><path d="M-46 -10h96M-46 0h96M-46 9h96" stroke="#c9c0ae" stroke-width="3"/>`, { c: "h" })}
          ${d.g("pen", 440, 318, `<path d="M-20 26L14 -20" stroke="#c23b3b" stroke-width="9" stroke-linecap="round"/><path d="M-26 34l6 -8" stroke="#2a211d" stroke-width="4"/>`, { c: "h" })}` }),
        lines: [
          { by: "madhavan", say: "It was perfect on stage. We need a stronger model.", gap: 0.4, do: (s) => s.look("madhavan", 1.35) },
          { by: "sahadev", say: "Before you change the student, please check the textbook.", gap: 0.8, do: (s) => { s.look("sahadev", 1.3); s.show("book"); s.move("book", 14, -6); } },
          { by: "sulochana", say: "Your screen says answered. Answered correctly?", gap: 0.8, do: (s) => { s.look("sulochana", 1.35); s.show("pen"); } },
          { by: "madhavan", say: "Only answered.", gap: 0.9, do: (s) => { s.cam(); s.hide("pen"); s.show("halo"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 30, "18:30, and the pilot has one week left"),
        lines: [
          { say: "Now you. Forty families still ask Saarthi every day. What do you do?", cap: "Now you. 40 families still ask Saarthi every day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Change to a bigger, stronger model tonight" },
            { l: "B", t: "Keep it small: a planner checks each answer before it's sent" },
            { l: "C", t: "Stop the whole pilot" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "The team tried it. Good answers went from fifty-eight to sixty-one percent. B is better: a planner checks, and everybody is safe.", cap: "The team tried it. Good answers went from 58% to 61%. B is better: a planner checks, and everybody is safe." },
            B: "Good choice! Families are safe from tonight. And you learn what a good answer is.",
            C: "Nobody waits in the rain. But you learn nothing, and the planners get no help. B is better: a planner checks, and everybody is safe." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#c39a6c"/><rect width="640" height="400" fill="url(#fl-room)"/>
          <rect x="42" y="110" width="170" height="190" rx="8" fill="#5c8f9e"/><rect x="54" y="122" width="146" height="166" rx="4" fill="#fffdf6"/><path d="M72 160h110M72 188h110M72 216h110M72 244h110" stroke="#c9c0ae" stroke-width="5"/>${d.sign("l1", 127, 340, "Stage: 9 files", { c: "" })}
          <g transform="translate(468 200)"><g fill="#fffdf6" stroke="#b9a88a" stroke-width="2"><rect x="-116" y="-104" width="180" height="200" transform="rotate(-9)"/><rect x="-70" y="-110" width="180" height="200" transform="rotate(8)"/></g><rect x="-104" y="-90" width="208" height="190" rx="8" fill="#b0704a"/><g transform="translate(96 -96) rotate(14)"><rect x="-34" y="-30" width="68" height="60" fill="#fff"/><rect x="-28" y="-24" width="56" height="40" fill="#8fb7a0"/></g><g transform="translate(-60 62)"><rect width="120" height="28" rx="14" fill="#dff5e3"/><path d="M18 8v12M32 4v20M46 10v8M60 5v18M74 9v10" stroke="#2f7f7c" stroke-width="4"/></g></g>
          ${d.sign("l2", 468, 340, "Real family: 37 files", { c: "" })}
          ${paper(d, "p1", 316, 110, "final", "h", d.g("t17", 0, 48, d.text(0, 0, "17:00", { size: 24, w: 800, fill: "#a8382c" }), { c: "h" }))}
          ${paper(d, "p2", 316, 272, "final new", "h")}
          ${d.g("p3", 462, 190, `<rect x="-62" y="-66" width="124" height="132" rx="5" fill="#fff" stroke="#b9a88a" stroke-width="2"/><rect x="-52" y="-56" width="104" height="90" fill="#8fb7a0"/><path d="M-52 34L-16 -8L10 20L28 2L52 34Z" fill="#6f9480"/>${d.text(0, 55, "plan-last", { size: 17, w: 800 })}<g data-id="t19" class="h"><rect x="-62" y="-66" width="124" height="102" fill="#f2efe8" opacity=".8"/>${d.text(0, -10, "19:00", { size: 26, w: 800, fill: "#6b6f76" })}</g>`, { c: "h" })}
          ${d.rule("Finished isn't right.", "Count the good answers.")}`,
        lines: [
          { say: "On stage, the folder was clean. A real one has photos, and three plans called final.", gap: 0.4, do: (s) => { s.show("p1", "p2", "p3"); s.cam(320, 190, 1.08); } },
          { say: "The newest plan was a photo. Saarthi couldn't read it, and took an old one.", gap: 0.8, do: (s) => { s.show("t19"); s.move("p1", -20, 18, 1.2); s.show("t17"); } },
          { say: "Finished isn't the same as right. Count the good answers.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 142, 160, 178, 160)}${d.wire("w2", 302, 160, 338, 160)}${d.wire("w3", 462, 160, 498, 160)}${d.wire("w4", 110, 186, 186, 260, "h")}
          ${d.node("q", 80, 160, "Question", { icon: "❓", w: 126 })}${d.node("f", 240, 160, "One plan", { w: 122, fill: "#ffd54a" })}${d.node("m", 400, 160, "Model", { icon: "🧠", w: 122 })}${d.node("a", 560, 160, "Answer", { icon: "💬", w: 122 })}
          <rect x="180" y="233" width="132" height="54" rx="13" fill="none" stroke="#ffffff55" stroke-width="3" stroke-dasharray="8 8"/>${node(d, "p", 246, 260, "Planner", { icon: "☎️", w: 132, fill: "#c9f2d6" })}
          ${d.g("cur", 240, 58, `<rect x="-86" y="-22" width="172" height="44" rx="7" fill="#fffdf6"/>${d.text(-10, 7, "Current plan", { size: 19, w: 800 })}<path d="M58 0l7 8l13 -17" stroke="#2f9a5a" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${horse(d, "horse", 540, 330, 0.75)}
          ${d.bars("b", 350, 250, 250, [["Before", 58, "58%", "#ff9f8f"], ["Now", 93, "93%", "#7df0a8"]])}
          ${d.sign("price", 200, 368, "23% go to a planner", { fill: "#fff1cf" })}`,
        lines: [
          { say: "Now each family has one current plan, and a planner checks it.", gap: 0.4, do: (s) => { s.show("cur"); s.move("cur", 0, 40); } },
          { say: "Hard questions go to a person, not to a polite machine.", gap: 0.5, do: (s) => { s.show("p", "w4"); s.send([[80, 160], [246, 260]], { t: "Help!", fill: "#ffc1b8", wait: 800, ms: 1400 }); } },
          { say: "Before, fifty-eight percent of the answers were good. Now it's ninety-three.", cap: "Before, 58% of the answers were good. Now it's 93%.", gap: 0.6, do: (s) => { s.hide("horse"); s.show("b"); } },
          { say: "The price: ten weeks of work. And one question in four still needs a planner.", cap: "The price: 10 weeks of work. And about 1 question in 4 still needs a planner.", gap: 0.6, do: (s) => { s.show("price"); s.cam(320, 220, 1.02); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Test with real papers,", "not with clean ones."], "Say what good means first.", "Dance only for good answers.", `
          <g stroke="#b9a88a" stroke-width="2" fill="#fffdf6"><rect x="34" y="296" width="140" height="18" transform="rotate(2 104 305)"/><rect x="42" y="278" width="128" height="18" transform="rotate(-4 106 287)"/><rect x="36" y="262" width="136" height="18" transform="rotate(3 104 271)"/></g>${horse(d, "horse", 100, 262, 0.82)}`),
        lines: [
          { by: "sulochana", say: "Test with real papers, not with clean ones.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "madhavan", say: "Write down what good means, before you start.", gap: 0.5, do: (s) => s.show("l2") },
          { say: "And Chandni? She dances only when a planner says: this one is good.", gap: 0.8, do: (s) => { s.show("l3"); s.move("horse", 6, -9, 1.03); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.move("horse", 0, 0); s.cam(350, 190, 1.05); } },
        ] },
    ] };
})();
