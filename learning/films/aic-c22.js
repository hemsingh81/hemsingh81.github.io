/* The film of Chapter 22 of the AI Chronicles: six kind letters and no chalk mark */
(() => {
  const T = window.LabFilm.people({});
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const six = [0, 1, 2, 3, 4, 5];
  const heart = `<path d="M0 8C-16 -2 -10 -16 0 -7C10 -16 16 -2 0 8Z" fill="#d9707a"/>`;
  const env = (fill = "#fff6df") => `<rect x="-38" y="-26" width="76" height="52" rx="5" fill="${fill}" stroke="#c9ad7a" stroke-width="2"/><path d="M-37 -24L0 4L37 -24" fill="none" stroke="#c9ad7a" stroke-width="2"/>`;
  const row = (d, x, y, gap, s, inner = () => env()) => six.map((k) => d.g("e" + k, x + k * gap, y, inner(k), { s })).join("");
  const machine = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-62 40H62V54H-62Z" fill="#6b4a32"/><path d="M-52 40V-20Q-52 -44 -28 -44H36Q54 -44 54 -24V40H30V-10H-28V40Z" fill="#2f5d5a"/><circle cx="58" cy="-20" r="16" fill="#d9b45a"/><path d="M-40 -10V26" stroke="#c9ced6" stroke-width="4"/><circle cx="4" cy="-52" r="8" fill="#e8a33d"/>`, { s, c });
  const blouse = (inner = "") => `<path d="M-42 -46L-16 -54Q0 -40 16 -54L42 -46L70 -14L48 2L36 -12L40 54H-40L-36 -12L-48 2L-70 -14Z" fill="#3b6ea5" stroke="#27496d" stroke-width="3"/>${inner}`;
  const tape = `<path d="M-30 -52C-28 -20 -18 -6 -22 34M30 -52C28 -20 20 -8 24 30" stroke="#f2cf4a" stroke-width="7" fill="none" stroke-linecap="round"/>`;

  window.LabFilm.films["aic-c22"] = { title: "Six kind letters and no chalk mark", cast: { ...T },
    scenes: [
      { name: "Six letters", draw: (d) => `${d.room("#efe3c8", "#d5bd92")}${d.table(250, "#a8743f")}
          ${d.text(280, 64, "Six kind letters", { size: 40, w: 800, fill: "#4a3014", id: "t1" })}${d.text(280, 110, "and no chalk mark", { size: 40, w: 800, fill: "#9a4a22", id: "t2" })}
          ${row(d, 95, 276, 90, 1)}${six.map((k) => d.g("h" + k, 95 + k * 90, 280, heart, { c: "h" })).join("")}
          ${d.g("tape", 220, 354, `<path d="M-120 0C-70 -24 -20 22 40 0S110 -8 120 6" stroke="#f2cf4a" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M-100 -12v8M-70 -14v8M-40 -4v8M-10 6v8M20 2v8M50 -8v8M80 -6v8" stroke="#6b5520" stroke-width="2"/>`)}
          ${d.g("chalk", 470, 352, `<path d="M-34 14L-22 -14H30L40 14Z" fill="#fdfbf4" stroke="#c9c2ae" stroke-width="2"/>`)}`,
        lines: [
          { say: "A tailor gets six letters from her bank. All six are kind. And all six say no.", gap: 0.8, do: (s) => { s.show("h0", "h1", "h2", "h3", "h4", "h5"); } },
        ] },
      { name: "The tailor", draw: (d) => `${room(d)}${d.who("sunaina", 160, 262, 1.3)}${d.who("padmavati", 480, 262, 1.25)}${d.table()}
          ${d.g("neck", 160, 262, tape, { s: 1.3 })}
          ${d.g("pot", 565, 318, `<path d="M-32 -30Q-48 14 -20 22H20Q48 14 32 -30Z" fill="#b5623c"/><rect x="-24" y="-40" width="48" height="12" rx="5" fill="#8f4a2b"/><path d="M-9 -35h18" stroke="#3a1f12" stroke-width="4"/>`)}
          ${six.map((k) => d.g("e" + k, 232 + k * 36, 356 + (k % 2) * 8, env(), { s: 0.55 })).join("")}
          ${machine(d, "sew", 305, 276, 0.85, "h")}
          ${d.sign("r1", 320, 58, "Your shop is new", { size: 20, fill: "#fff6df" })}${d.sign("r2", 320, 114, "Papers are missing", { size: 20, fill: "#fff6df" })}${d.sign("r3", 320, 170, "Another bank account", { size: 20, fill: "#fff6df" })}
          ${d.g("blouse", 310, 226, blouse(d.g("mark", 0, 6, `<path d="M-30 0H30M-30 -8V8M30 -8V8" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 3"/>${d.text(0, 30, "2 cm", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })), { c: "h" })}`,
        lines: [
          { say: "Sunaina is a tailor. She needs a loan for a second sewing machine.", do: (s) => { s.show("sew"); s.cam(230, 230, 1.3); } },
          { by: "sunaina", say: "Your bank gave me a reason, so I repaired it. Then there was a new reason!", gap: 0.8, do: (s) => { s.hide("sew"); s.cam(); s.show("r1", "r2", "r3"); } },
          { by: "sunaina", say: "When a blouse doesn't fit, I make a chalk mark. Here, two centimetres.", cap: "When a blouse doesn't fit, I make a chalk mark. Here, 2 centimetres.", gap: 0.8, do: (s) => { s.hide("r1", "r2", "r3"); s.show("blouse", "mark"); s.cam(260, 220, 1.3); } },
          { by: "sunaina", say: "So where's the chalk mark in these letters?", gap: 0.8, do: (s) => { s.hide("blouse"); s.cam(320, 270, 1.25); } },
          { by: "padmavati", say: "I don't know. But I'll know before you leave this street.", gap: 0.8, do: (s) => s.look("padmavati", 1.45) },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          ${row(d, 70, 150, 80, 0.9)}
          ${[["#f4c7c3"], ["#cfe3f5"], ["#d6ecc9"], ["#f7e3a3"], ["#e2d3f2"]].map(([c], k) => d.g("c" + k, 70 + (k + 1) * 80, 150, env(c), { s: 0.9, c: "h" })).join("")}
          ${six.map((k) => d.g("p" + k, 70 + k * 80, 218, `<rect x="-30" y="-24" width="60" height="44" rx="10" fill="#fffdf6"/>${d.text(0, 7, "52", { size: 28, w: 800 })}`, { c: "h" })).join("")}
          ${d.g("need", 320, 316, `<rect x="-130" y="-34" width="260" height="62" rx="14" fill="#22303c"/>${d.text(0, 7, "You need 60", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "The team looks at her points. She needed sixty. Six times, she had fifty-two.", cap: "The team looks at her points. She needed 60. Six times, she had 52.", gap: 0.8, do: (s) => s.show("p0", "p1", "p2", "p3", "p4", "p5", "need") },
          { say: "Nothing changed at all. The same points every time, but five different reasons. How can that be?", gap: 1, do: (s) => { s.show("c0", "c1", "c2", "c3", "c4"); s.cam(320, 190, 1.08); } },
        ] },
      { name: "How a loan is decided", draw: (d) => d.system({ form: [1, 2, "Form", "📄", { c: "h" }], points: [2, 2, "Points", "", { c: "h" }], clerk: [3, 2, "Clerk", "", { c: "h" }], saarthi: [3, 4, "Saarthi", "", { c: "h" }], letter: [4, 4, "Letter", "✉️", { c: "h" }] },
          ["form>points", "points>clerk", "clerk>saarthi", "saarthi>letter"]),
        lines: [
          { say: "A form comes in, and a table counts the points. A clerk confirms the result.", do: (s) => { s.show("form", "points", "clerk"); s.send([[92, 158], [244, 158], [396, 158]], { t: "52", wait: 900, ms: 1100 }); } },
          { say: "Then Saarthi, the assistant, writes a kind letter.", gap: 0.8, do: (s) => { s.show("saarthi", "letter"); s.send([[396, 158], [396, 334], [548, 334]], { t: "no", fill: "#ffc1b8", wait: 800, ms: 1100 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["vaidehi", "madhavan", "sahadev", "abhimanyu"], { tea: false, extra: `
          ${six.map((k) => d.g("e" + k, 200 + k * 48, 362, env(), { s: 0.55 })).join("")}
          ${d.g("stars", 200, 90, `<rect x="-118" y="-30" width="236" height="60" rx="14" fill="#fffdf6"/>${[0, 1, 2, 3, 4].map((k) => `<g transform="translate(${-84 + k * 42} 0)"><path d="M0 -18L5 -6H18L8 3L12 16L0 8L-12 16L-8 3L-18 -6H-5Z" fill="${k < 4 ? "#eaa624" : "#e6e0d0"}"/>${k === 4 ? `<path d="M0 -18L-5 -6H-18L-8 3L-12 16L0 8Z" fill="#eaa624"/>` : ""}</g>`).join("")}${d.text(0, 56, "4.6 stars", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("sum", 320, 108, `<rect x="-52" y="-46" width="104" height="84" rx="14" fill="#22303c"/>${d.text(0, 14, "52", { size: 46, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("four", 548, 330, `${env()}${d.text(0, 16, "4", { size: 22, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "vaidehi", say: "But customers love these letters! They give them four point six stars.", cap: "But customers love these letters! They give them 4.6 stars.", do: (s) => { s.show("stars"); s.cam(210, 180, 1.3); } },
          { by: "madhavan", say: "Maybe the points jump up and down?", gap: 0.7, do: (s) => { s.hide("stars"); s.show("sum"); s.on("sum", "hop"); s.cam(280, 190, 1.3); } },
          { by: "sahadev", say: "They can't jump. It's only a sum.", gap: 0.6, do: (s) => { s.off("sum", "hop"); s.cam(370, 190, 1.3); } },
          { by: "abhimanyu", say: "Letter four speaks about another bank. Can we even see other banks?", gap: 0.8, do: (s) => { s.hide("sum"); s.show("four"); s.move("four", 0, -12, 1.3); s.cam(480, 260, 1.4); } },
          { by: "sahadev", say: "No.", gap: 1.1, do: (s) => s.cam() },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(13, 0, "13:00, and a letter goes out every 20 minutes"),
        lines: [
          { say: "Now you. More people get a no today. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Stop the written reasons. People send the real ones, and look at every no again" },
            { l: "B", t: "Tell Saarthi: \"Give only the true reason\"" },
            { l: "C", t: "Say yes to everybody who got a wrong letter" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! It's slower. But from now on, nobody runs after an invented reason.",
            B: "The team tried it. The letters sound more careful, but they still guess. A is better: send the recorded reasons.",
            C: "It sounds generous. But many people couldn't pay the loan back. A is better: send the real reasons, and look again." } },
        ] },
      { name: "The cause", draw: (d) => `${d.system({ form: [1, 2, "Form", "📄"], points: [2, 2, "Points"], clerk: [3, 2, "Clerk"], saarthi: [3, 4, "Saarthi"], letter: [4, 4, "Letter", "✉️"] },
          ["form>points", "points>clerk", "clerk>saarthi", "saarthi>letter"],
          `${d.g("gap", 0, 0, `<path d="M244 190V334H330" stroke="#ffd54a" stroke-width="4" stroke-dasharray="4 10" fill="none" stroke-linecap="round"/>`)}
          ${d.sign("why", 170, 70, "Payment too high", { fill: "#ffd54a", size: 22 })}
          ${d.g("glass", 320, 296, `<circle r="20" fill="#cfe8f5aa" stroke="#f1cf6a" stroke-width="7"/><path d="M14 14L34 34" stroke="#b8913a" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}
          ${d.bubble("guess", 420, 260, "Perhaps your shop is new?", { fill: "#fff" })}`)}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 110, 440, [["Letters: 200", 200, "200", "#8fc1ff"], ["True reason: 46", 46, "46", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.rule("Kind isn't the same as true.", "Give the writer the facts.")}`,
        lines: [
          { say: "Here's the cause. The points table knew why. But Saarthi only heard \"no\".", gap: 0.8, do: (s) => { s.show("why"); s.on("points", "hot"); s.go("clerk", "saarthi", { t: "no", fill: "#ffc1b8", wait: 900 }); } },
          { say: "It was asked for a reason. So it searched the form, and guessed kindly.", gap: 0.8, do: (s) => { s.off("points", "hot"); s.hide("why"); s.show("glass", "guess"); s.move("glass", -228, -138, 1.3); } },
          { say: "Of two hundred letters, only forty-six named a true main reason.", cap: "Of 200 letters, only 46 named a true main reason.", gap: 0.8, do: (s) => { s.hide("glass", "guess", "form", "points", "clerk", "saarthi", "letter", "gap"); s.show("cmp"); } },
          { say: "A kind reason isn't always a true one. Give the writer the facts.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ form: [1, 2, "Form", "📄"], points: [2, 2, "Points"], clerk: [3, 2, "Clerk"], saarthi: [2, 4, "Saarthi"], letter: [4, 4, "Letter", "✉️"], check: [3, 4, "Check", "", { fill: "#ffd54a", c: "h" }] },
          ["form>points", "points>clerk", "saarthi>check", "check>letter"],
          `${d.g("green", 0, 0, `<path d="M244 186V306" stroke="#5fd48a" stroke-width="9" stroke-linecap="round"/>`)}`)}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 110, 440, [["Before: 46", 46, "46", "#ff9f8f"], ["Now: 200", 200, "200", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 80, "4.4 stars, not 4.6", { size: 30, fill: "#ffd54a" })}`,
        lines: [
          { say: "The repair is one new line. Now the real reasons go from the points straight to Saarthi.", do: (s) => s.send([[244, 158], [244, 334], [548, 334]], { t: "payment too high", fill: "#c9f2d6", wait: 900, ms: 1700 }) },
          { say: "It may only put them into kind words. A check compares every letter with the record.", do: (s) => { s.show("check"); s.on("check", "hot"); } },
          { say: "In a new test, two hundred of two hundred letters are true.", cap: "In a new test, 200 of 200 letters are true.", gap: 0.8, do: (s) => { s.off("check", "hot"); s.hide("form", "points", "clerk", "saarthi", "letter", "check", "green"); s.show("cmp"); } },
          { say: "The price: a few stars. True letters get four point four, not four point six.", cap: "The price: a few stars. True letters get 4.4, not 4.6.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Say the true reason.", "Say what would change it.", "Make a chalk mark.", `
          <path d="M104 250V330M70 334H138" stroke="#7a4b2a" stroke-width="9" stroke-linecap="round"/><circle cx="104" cy="118" r="14" fill="#c9a27a"/>
          <g transform="translate(104 190) scale(1.15)">${blouse(d.g("mark", 0, 4, `<path d="M-32 0H32" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 3"/>${d.text(0, 30, "18 months", { size: 16, w: 800, fill: "#fff" })}`, { c: "h" }))}</g>
          ${machine(d, "sew", -90, 340, 0.8)}`),
        lines: [
          { by: "arundhati", say: "Say the true reason.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "padmavati", say: "And say what would change the answer. For Sunaina: eighteen months, not twelve.", cap: "And say what would change the answer. For Sunaina: 18 months, not 12.", gap: 0.6, do: (s) => s.show("l2", "mark") },
          { by: "sunaina", say: "You see? Now there's a chalk mark!", gap: 0.8, do: (s) => { s.show("l3"); s.move("sew", 190, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
