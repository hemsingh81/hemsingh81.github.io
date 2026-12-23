/* The film of Chapter 20 of the AI Chronicles: the lunch box that said yes */
(() => {
  const T = window.LabFilm.people({ sarojini: ["w68", "Sarojini, a retired music teacher", { style: "knot", hair: "#e4e4e4", cloth: "#8a6a9e", shawl: "#b9a0cc", bindi: 1, skin: "#b97a4b" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const tiffin = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-46 -112Q0 -160 46 -112" stroke="#8a939c" stroke-width="8" fill="none"/>${[-112, -74, -36].map((t) => `<rect x="-48" y="${t}" width="96" height="36" rx="9" fill="#c3ccd4" stroke="#8a939c" stroke-width="3"/><path d="M-32 ${t + 8}v20" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`).join("")}<path d="M-50 -112V0M50 -112V0" stroke="#8a939c" stroke-width="5"/>`, { s, c });
  const keys = `<rect x="-150" y="-10" width="300" height="56" rx="10" fill="#4d5661"/>${[0, 1].map((r) => Array.from({ length: 9 }, (_, k) => `<rect x="${-140 + k * 26}" y="${-3 + r * 23}" width="21" height="17" rx="3" fill="#dfe5ea"/>`).join("")).join("")}<rect x="96" y="-3" width="46" height="40" rx="5" fill="#ffd54a"/><path d="M130 6v11h-20M116 11l-7 6l7 6" stroke="#22303c" stroke-width="3" fill="none"/>`;
  const tick = (x, y, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#35c46a"/><path d="M${x - r * 0.5} ${y}l${r * 0.35} ${r * 0.4}l${r * 0.65} ${-r * 0.75}" stroke="#fff" stroke-width="${r / 3}" fill="none"/>`;
  const letter = (x, y, fill = "#fff") => `<rect x="${x - 26}" y="${y - 18}" width="52" height="36" rx="3" fill="${fill}" stroke="#0004"/><path d="M${x - 24} ${y - 16}L${x} ${y + 2}L${x + 24} ${y - 16}" stroke="#0004" stroke-width="2" fill="none"/>`;

  window.LabFilm.films["aic-c20"] = { title: "The lunch box that said yes", cast: { ...T },
    scenes: [
      { name: "The lunch box", draw: (d) => `${d.room("#efe6da", "#cdb89d")}${d.table(300, "#96643c")}
          ${d.g("screen", 240, 214, `<rect x="-90" y="-62" width="180" height="118" rx="9" fill="#39434f"/><rect x="-80" y="-52" width="160" height="98" rx="4" fill="#eef4fa"/><path d="M-60 -28H60M-60 -8H60M-60 12H20" stroke="#9aa5b0" stroke-width="5"/><path d="M0 56v26" stroke="#39434f" stroke-width="18"/>`)}
          ${d.g("kb", 240, 330, keys)}
          ${tiffin(d, "tiffin", 470, 334, 1, "slow")}
          <path d="M556 300h46l-6 34h-34Z" fill="#fff"/><path d="M602 307q18 4 -3 18" stroke="#fff" stroke-width="6" fill="none"/>
          ${d.g("six", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => letter(60 + k * 90, 140 - (k % 2) * 24) + tick(84 + k * 90, 122 - (k % 2) * 24)).join(""), { c: "h" })}
          ${d.text(320, 48, "The lunch box", { size: 40, w: 800, fill: "#4a3014", id: "t1" })}${d.text(320, 94, "that said yes", { size: 40, w: 800, fill: "#9a4a22", id: "t2" })}`,
        lines: [
          { say: "In a bank in India, a lunch box is the fastest worker.", gap: 0.8 },
          { say: "It stands on the Enter key, and accepts six letters in eleven seconds.", cap: "It stands on the Enter key, and accepts 6 letters in 11 seconds.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.move("tiffin", -110, 4, 0.8); s.show("six"); } },
        ] },
      { name: "The wedding money", draw: (d) => `${d.room("#f1e0d2", "#d3b49a")}${d.sign("city", 300, 36, "Jaipur", { size: 22, c: "" })}
          ${d.who("harishankar", 490, 262, 1.2)}${d.g("sar", 0, 0, d.who("sarojini", 130, 262, 1.2), { c: "slow" })}${d.g("specs", 490, 179, `<g fill="#ffffff33" stroke="#2b2b2b" stroke-width="3"><circle cx="-14.5" r="12"/><circle cx="14.5" r="12"/><path d="M-3 -1h6"/></g>`, { c: "h" })}${d.table(326, "#96643c")}
          ${d.g("pens", 560, 350, ["#c2373f", "#2c4f66", "#2f7f7c", "#1f1b1a"].map((c, k) => `<rect x="${-30 + k * 16}" y="-18" width="8" height="46" rx="3" fill="${c}"/>`).join(""))}
          ${d.g("let", 200, 350, letter(0, 0))}
          ${d.sign("closed", 312, 150, ["Your deposit", "is closed"], { size: 26, fill: "#fff1cf" })}
          ${d.g("proof", 312, 170, `<rect x="-112" y="-84" width="224" height="160" rx="8" fill="#fffdf6" stroke="#0004" stroke-width="2"/>${d.text(0, -46, "Accepted by:", { size: 20 })}${d.text(0, -16, "Harishankar", { size: 26, w: 800 })}${d.text(0, 46, "4 seconds", { size: 34, w: 800, fill: "#a8433a" })}`, { c: "h" })}
          ${d.g("water", 390, 310, `<rect x="-15" y="-34" width="30" height="70" rx="9" fill="#9fd0e8"/><rect x="-8" y="-48" width="16" height="15" rx="3" fill="#3d6f8e"/>`, { c: "h" })}`,
        lines: [
          { say: "In another branch, Sarojini, a retired music teacher, puts a letter on the counter.", do: (s) => { s.cam(180, 270, 1.35); } },
          { by: "sarojini", say: "I asked you not to close my deposit. It's for my granddaughter's wedding!", gap: 0.8, do: (s) => { s.cam(); s.show("closed"); } },
          { by: "harishankar", say: "That isn't possible, madam. In thirty-one years, I haven't made one mistake.", cap: "That isn't possible, madam. In 31 years, I haven't made one mistake.", gap: 0.8, do: (s) => { s.hide("closed"); s.cam(470, 220, 1.4); } },
          { say: "Then he sees his own name under the letter. Time on the screen: four seconds.", cap: "Then he sees his own name under the letter. Time on the screen: 4 seconds.", gap: 0.9, do: (s) => { s.cam(320, 185, 1.08); s.show("proof"); } },
          { by: "sarojini", say: "Sit down. I taught singing for forty years. Everybody has one bad note.", cap: "Sit down. I taught singing for 40 years. Everybody has one bad note.", gap: 0.8, do: (s) => { s.cam(); s.hide("proof"); s.move("sar", 90, 0); s.show("water", "specs"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}${d.table(318, "#96643c")}
          ${d.g("pile", 130, 310, [0, 1, 2, 3, 4, 5].map((k) => `<g transform="translate(${k % 2 * 8 - 4} ${-k * 17}) scale(2)">${letter(0, 0)}</g>`).join(""))}
          ${d.num("n", 370, 100, "41", "wrong letters sent", { c: "h" })}
          ${d.g("clerks", 0, 0, [["#3d6f8e", "short"], ["#94485f", "bob"], ["#4f7a55", "side"], ["#b0812f", "plait"]].map(([cloth, style], k) => d.person("c" + k, 290 + k * 92, 272, { cloth, style, s: 0.66 }) + tick(290 + k * 92, 172, 15)).join(""), { c: "h" })}`,
        lines: [
          { say: "In one month, forty-one wrong letters went out.", cap: "In one month, 41 wrong letters went out.", do: (s) => { s.show("n"); s.cam(290, 190, 1.15); } },
          { say: "Careful people accepted every one of them. So why did nobody see it?", gap: 0.9, do: (s) => { s.cam(); s.show("clerks"); } },
        ] },
      { name: "How the letters are made", draw: (d) => d.system({ customer: [1, 2, "Customer", "", { c: "h" }], saarthi: [2, 2, "Saarthi", "", { c: "h" }], screen: [3, 2, "Screen", "", { c: "h" }], clerk: [4, 2, "Clerk", "", { c: "h" }], letter: [4, 4, "Letter", "", { c: "h" }] },
          ["customer>saarthi", "saarthi>screen", "screen>clerk", "clerk>letter"],
          d.g("sure", 396, 80, `<rect x="-92" y="-28" width="184" height="56" rx="12" fill="#fff"/>${tick(-62, 0, 16)}${d.text(20, 8, "98% sure", { size: 24, w: 800 })}`, { c: "h" })),
        lines: [
          { say: "A customer writes a request. Saarthi, the assistant, writes the answer.", do: (s) => { s.show("customer", "saarthi"); s.go("customer", "saarthi", { t: "please", wait: 700 }); } },
          { say: "The screen shows a green tick, and \"ninety-eight percent sure\". The clerk presses Accept.", cap: "The screen shows a green tick, and \"98% sure\". The clerk presses Accept.", gap: 0.8, do: (s) => { s.show("screen", "clerk", "letter", "sure"); s.go("clerk", "letter", { t: "yes", wait: 1600 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(room(d), ["sahadev", "padmavati", "harishankar", "sulochana"], { tea: false, extra: `
          ${d.g("money", 246, 356, `<ellipse rx="38" ry="30" fill="#c0704a"/><ellipse cy="-28" rx="18" ry="6" fill="#a85a37"/><path d="M-10 -24H10" stroke="#3a1a0a" stroke-width="4"/>`)}
          ${d.g("coin", 246, 262, `<circle r="13" fill="#f1cf6a" stroke="#b8860b" stroke-width="3"/>`, { c: "h" })}${d.bubble("clink", 330, 370, "Clink", { fill: "#fff" })}
          ${d.g("cloud", 110, 84, `<ellipse rx="78" ry="38" fill="#c3c9cf"/><path d="M-54 -6q12 -18 22 0t22 0t22 0t22 0M-44 14q10 -14 20 0t20 0t20 0t20 0" stroke="#5a6470" stroke-width="3" fill="none"/>`, { c: "h" })}
          ${d.bubble("high", 130, 84, "Too high?", { fill: "#fff" })}
          ${d.sign("read", 260, 90, "READ EVERYTHING", { size: 24 })}${d.g("ok", 414, 90, tick(0, 0, 20), { c: "h" })}` }),
        lines: [
          { by: "sahadev", say: "The confidence distribution is probably badly calibrated.", do: (s) => { s.show("cloud"); s.cam(160, 180, 1.35); } },
          { by: "padmavati", say: "One coin, please! Now say it in normal words.", gap: 0.8, do: (s) => { s.show("coin"); s.move("coin", 0, 62); s.show("clink"); s.cam(260, 260, 1.35); } },
          { by: "sahadev", say: "The number may be too high.", do: (s) => { s.hide("cloud", "coin", "clink"); s.show("high"); s.cam(170, 180, 1.35); } },
          { by: "padmavati", say: "I could write to all clerks: read everything!", do: (s) => { s.hide("high"); s.show("read"); s.cam(270, 180, 1.3); } },
          { by: "harishankar", say: "Madam, I'd have said yes to that too.", gap: 0.9, do: (s) => { s.show("ok"); s.cam(370, 180, 1.3); } },
          { by: "sulochana", say: "Who says that it's ninety-eight percent sure?", cap: "Who says that it's 98% sure?", gap: 0.8, do: (s) => { s.hide("read", "ok"); s.cam(500, 210, 1.4); } },
          { by: "sahadev", say: "The machine says it itself.", gap: 0.9, do: (s) => { s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 50, "14:50, and at 15:00 the next letters begin"),
        lines: [
          { say: "Now you. About twenty risky letters go out this afternoon. What do you do?", cap: "Now you. About 20 risky letters go out this afternoon. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Switch Saarthi off in all 30 branches" },
            { l: "B", t: "Hide the tick and the percent, and show the customer's sentence next to the draft" },
            { l: "C", t: "Send every clerk a strong warning" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "That stops the wrong letters. But only one draft in two hundred and fifty-two is risky. B is better: change what the clerks see.", cap: "That stops the wrong letters. But only 1 draft in 252 is risky. B is better: change what the clerks see." },
            B: "Good choice! It's small, and it's ready tonight. The eye meets the customer's words first.",
            C: "It works for a few days. Then the green tick is still there. B is better: change what the clerks see." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}${d.table(300, "#96643c")}
          ${Array.from({ length: 8 }, (_, k) => letter(48 + k * 66, 240) + tick(68 + k * 66, 222)).join("")}${letter(576, 240, "#ff9f4a")}${tick(596, 222)}
          ${d.g("hand", 48, 290, `<path d="M-9 -34Q0 -44 9 -34L9 -6Q26 -6 24 10L18 34H-16L-20 6Q-16 -2 -9 4Z" fill="#a96b3d" stroke="#7a4b2a" stroke-width="2"/>`, { c: "slow" })}
          ${d.g("open", 480, 100, `<rect x="-110" y="-70" width="220" height="130" rx="8" fill="#ffb26b"/>${d.text(0, -16, "Don't close", { size: 28, w: 800 })}${d.text(0, 34, "Closed", { size: 28, w: 800, fill: "#7a1f1f" })}<path d="M-90 -26H90" stroke="#7a1f1f" stroke-width="5"/>`, { c: "h" })}
          ${d.g("doors", 0, 0, `<rect x="286" y="50" width="348" height="140" rx="12" fill="#22303c"/>${[0, 1, 2].map((k) => `<rect x="${304 + k * 56}" y="70" width="44" height="100" rx="4" fill="#96643c"/><circle cx="${338 + k * 56}" cy="122" r="4" fill="#f1cf6a"/>`).join("")}<rect x="478" y="86" width="144" height="70" rx="5" fill="#fffdf6"/>${d.text(550, 116, "Please", { size: 19, w: 800 })}${d.text(550, 140, "don't close", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.rule("Don't show how sure it is.", "Show what to check.")}`,
        lines: [
          { say: "Two hundred and fifty-one easy letters are fine. The hand learns: press yes.", cap: "251 easy letters are fine. The hand learns: press yes.", do: (s) => { s.cam(200, 260, 1.5); s.move("hand", 330, 0); } },
          { say: "Then a risky one comes, with the same green tick.", gap: 0.8, do: (s) => { s.cam(440, 180, 1.25); s.move("hand", 528, -4); s.show("open"); } },
          { say: "Nobody looked closely any more. And the customer's own words were three clicks away.", cap: "Nobody looked closely any more. And the customer's own words were 3 clicks away.", gap: 0.8, do: (s) => { s.cam(); s.hide("open"); s.show("doors"); } },
          { say: "Don't show how sure the machine is. Show what to check.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${room(d)}
          ${d.g("scr", 0, 0, `<rect x="30" y="40" width="580" height="300" rx="16" fill="#39434f"/><rect x="44" y="54" width="272" height="272" rx="8" fill="#eef4fa"/><rect x="324" y="54" width="272" height="272" rx="8" fill="#ffe9a0"/>${d.text(180, 92, "The draft", { size: 18, fill: "#5a6470" })}${d.text(180, 170, "We have closed", { size: 27, w: 800 })}${d.text(180, 206, "your deposit", { size: 27, w: 800 })}${d.text(460, 92, "The customer", { size: 18, fill: "#5a6470" })}`)}
          ${d.g("words", 460, 170, d.text(0, 0, "Please don't close", { size: 25, w: 800 }) + d.text(0, 36, "it before May", { size: 25, w: 800 }), { c: "h" })}
          ${d.sign("q", 320, 280, "What does she want?", { size: 28, fill: "#22303c", ink: "#ffd54a" })}
          ${d.g("cmp", 0, 0, `<rect x="90" y="90" width="460" height="210" rx="18" fill="#13263ff7"/>${d.bars("b", 130, 148, 340, [["Before: 41", 41, "41", "#ff9f8f"], ["Now: 2", 2, "2", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 365, "70 seconds, not 3", { size: 28, fill: "#ffd54a" })}`,
        lines: [
          { say: "Now the customer's sentence stands beside the draft. There's no tick.", do: (s) => { s.show("words"); s.cam(330, 190, 1.04); } },
          { say: "For risky letters, the clerk first answers one small question.", gap: 0.8, do: (s) => { s.cam(); s.show("q"); } },
          { say: "Wrong letters fall from forty-one a month to two.", cap: "Wrong letters fall from 41 a month to 2.", gap: 0.8, do: (s) => { s.hide("scr", "words", "q"); s.show("cmp"); } },
          { say: "The price: a risky letter now takes seventy seconds.", cap: "The price: a risky letter now takes 70 seconds.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Nobody marks himself.", "A lunch box can't check.", "Make people look.",
          `${d.g("kb", 66, 326, keys, { s: 0.36 })}${tiffin(d, "tiffin", 62, 300, 0.6, "slow")}`),
        lines: [
          { by: "sulochana", say: "I never let a student mark himself.", gap: 0.8, do: (s) => s.show("l1") },
          { by: "harishankar", say: "And if a lunch box can do the check, it isn't a check.", gap: 0.8, do: (s) => { s.show("l2"); s.move("tiffin", 98, 24); } },
          { say: "So make people look, and not only press.", do: (s) => s.show("l3") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
