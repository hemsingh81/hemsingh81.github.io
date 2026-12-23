/* The film of Chapter 5 of AI Chronicles: the judge who loved long answers */
(() => {
  const T = window.LabFilm.team;
  const INK = "#22303c";
  const wall = (d) => d.room("#e3ebe6", "#b9c9bf");
  const waves = `<circle r="13" fill="#3b7d8c"/><path d="M-26 -22Q-36 0 -26 22M26 -22Q36 0 26 22M-35 -32Q-49 0 -35 32M35 -32Q49 0 35 32" stroke="#3b7d8c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const blinds = `<g stroke="#c9a46a" stroke-width="7" opacity=".8"><path d="M498 34h116M498 50h116M498 66h116M498 82h116M498 98h116M498 114h116"/></g><path d="M498 130L380 326H470L614 130Z" fill="#ffd98a" opacity=".18"/>`;
  const office = (d) => d.room("#f1e4c8", "#d3b88c", { sky: "#ffdf9e", extra: blinds });
  const lines = (w, n, y0, step = 15) => Array.from({ length: n }, (_, k) => `<path d="M${-w / 2} ${y0 + k * step}h${k % 3 === 2 ? w * 0.7 : w}" stroke="#9fb3c4" stroke-width="4" stroke-linecap="round"/>`).join("");
  const samosa = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 14Q-12 -30 2 -30Q16 -26 30 14Q0 26 -30 14Z" fill="#dd9a3c" stroke="#9a5f1c" stroke-width="3"/><path d="M-24 12Q0 2 24 12" stroke="#9a5f1c" stroke-width="3" fill="none"/></g>`;
  const plate = (x, y) => `<ellipse cx="${x}" cy="${y + 14}" rx="64" ry="13" fill="#fff"/>${samosa(x - 24, y, 0.9)}${samosa(x + 26, y + 2, 0.9)}`;
  const judge = (d, x, y, s = 1) => d.g("judge", x, y, `<rect x="-38" y="-30" width="76" height="60" rx="10" fill="#8b96a5"/><rect x="-30" y="-22" width="60" height="22" rx="5" fill="#dfe6ee"/><circle cx="-16" cy="14" r="5" fill="#ffd54a"/><circle cx="4" cy="14" r="5" fill="#dfe6ee"/><g transform="translate(44 4) rotate(35)"><path d="M0 0v28" stroke="#7a4b2a" stroke-width="6" stroke-linecap="round"/><rect x="-13" y="-9" width="26" height="13" rx="3" fill="#a8743f"/></g>`, { s });
  const stars = (d, x, y, t) => `${d.text(x, y, t, { size: 34, fill: "#d9912b" })}`;
  const flow = { nv: [2.5, 1, "New versions", "📄", { c: "h", w: 184 }], bot: [4, 2.5, "Bot", "🤖", { c: "h" }], jg: [2.5, 4, "Judge", "⚖️", { c: "h" }], live: [1, 2.5, "Goes live", "🏆", { c: "h" }] };
  const ring = ["nv>bot", "bot>jg", "jg>live", "live>nv"];

  window.LabFilm.films["aic-c05"] = { title: "The judge who loved long answers", cast: { ...T },
    scenes: [
      { name: "The long paper", draw: (d) => `${office(d)}
          ${d.text(180, 66, "The judge who", { size: 30, w: 800 })}${d.text(180, 102, "loved long answers", { size: 30, w: 800, fill: "#8a5a12" })}
          ${d.table(268)}
          ${plate(150, 270)}
          ${d.g("long", 390, 268, `<path d="M-58 -30Q0 -46 58 -30V104Q70 128 30 128H-80Q-48 124 -58 104Z" fill="#fffdf6" stroke="#b9a988" stroke-width="3"/><g transform="translate(0 0)">${lines(84, 8, -18)}</g>`)}
          ${d.bubble("two", 250, 190, "Where?", { fill: "#fff1cf", w: 110 })}`,
        lines: [
          { say: "A man asks two words. The answer is longer than his lunch break.", cap: "A man asks 2 words. The answer is longer than his lunch break.", gap: 0.8, do: (s) => { s.show("two"); s.cam(320, 200, 1.02); } },
        ] },
      { name: "Where is my lunch?", draw: (d) => `${office(d)}
          <rect x="414" y="106" width="96" height="220" fill="#7a4b2a"/><rect x="422" y="114" width="80" height="212" fill="#a8743f"/><circle cx="488" cy="224" r="6" fill="#ffd54a"/>
          ${d.g("open", 0, 0, `<rect x="422" y="114" width="80" height="212" fill="#ffe9b8"/>${d.person("naresh", 462, 230, { style: "cap", hair: "#1f1b1a", cloth: "#3d6f8e", moustache: "#1f1b1a", skin: "#a96b3d", s: 0.95 })}<g transform="translate(462 310)"><rect x="-24" y="-28" width="48" height="34" rx="8" fill="#c5cdd6"/><path d="M-24 -16h48M-24 -5h48M-14 -28q14 -20 28 0" stroke="#8d98a5" stroke-width="3" fill="none"/></g>`, { c: "h" })}
          <path d="M340 190V316q0 12 12 8" stroke="#40344a" stroke-width="6" fill="none"/><path d="M326 196L340 180L354 196L348 270H332Z" fill="#5b4a63"/>
          ${d.who("fufa", 262, 262, 1.25)}
          <rect x="300" y="226" width="30" height="52" rx="6" fill="#23282f"/><rect x="304" y="232" width="22" height="38" rx="3" fill="#eef4fa"/>
          ${d.table(326)}
          ${d.phone("saarthi", 86, 232, waves, { s: 0.85 })}
          ${d.g("roll", 572, 40, `<rect x="-62" y="-20" width="124" height="230" rx="16" fill="#e1ecfb" stroke="#0002" stroke-width="2"/>${d.text(0, 8, "Thank you…", { size: 17 })}<g transform="translate(0 30)">${lines(96, 11, 0, 15)}</g>`, { c: "h" })}
          ${d.bubble("where", 320, 118, "Where is it?", { fill: "#fff1cf" })}${d.sign("free", 262, 362, "Free sweet promised", { size: 22 })}
          ${d.g("tri", 578, 296, `<rect x="-40" y="-52" width="80" height="110" rx="12" fill="#23282f"/><rect x="-34" y="-44" width="68" height="94" rx="5" fill="#eef4fa"/>${d.who("trilok", 0, 24, 0.45)}`, { c: "h" })}
          ${d.bubble("prom", 548, 86, "1,940 promises!", { fill: "#ffe3b8" })}`,
        lines: [
          { by: "fufa", say: "I only asked: where is it?", gap: 0.8, do: (s) => { s.show("where"); s.look("fufa", 1.3); } },
          { by: "saarthi", say: "Thank you so much! Every lunch box makes a special journey, in five stages.", cap: "Thank you so much! Every lunch box makes a special journey, in 5 stages.", do: (s) => { s.hide("where"); s.cam(); s.show("roll"); } },
          { say: "At stage four, the door opens. It's his lunch.", cap: "At stage 4, the door opens. It's his lunch.", gap: 0.8, do: (s) => { s.show("open"); s.cam(400, 200, 1.04); } },
          { by: "fufa", say: "It came faster than the answer! And where's my free sweet?", gap: 0.8, do: (s) => { s.hide("roll"); s.show("free"); s.cam(270, 260, 1.25); } },
          { by: "trilok", say: "Who promised free sweets? My kitchens know nothing about it!", gap: 0.8, do: (s) => { s.cam(); s.show("tri", "prom"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${[[170, "Judge's mark"], [470, "Customer stars"]].map(([x, t]) => `<rect x="${x - 132}" y="80" width="264" height="240" rx="14" fill="#fffdf6" stroke="#5c7a6b" stroke-width="4"/>${d.text(x, 118, t, { size: 24, w: 800 })}`).join("")}
          ${d.g("up", 170, 214, `<path d="M-92 46L-46 28L0 8L46 -20L92 -44" stroke="#3f9b6a" stroke-width="8" fill="none" stroke-linecap="round"/>${d.text(-80, 80, "7.4", { size: 24, w: 800 })}${d.text(92, -58, "9.1", { size: 24, w: 800, fill: "#2f7a52" })}`, { c: "h" })}
          ${d.g("down", 470, 214, `<path d="M-92 -38L-46 -20L0 -6L46 18L92 36" stroke="#c4574a" stroke-width="8" fill="none" stroke-linecap="round"/>${d.text(-80, -56, "4.0", { size: 24, w: 800 })}${d.text(92, 76, "3.1", { size: 24, w: 800, fill: "#8c2f25" })}`, { c: "h" })}`,
        lines: [
          { say: "An AI judge marks the answers. Its marks climb every week.", do: (s) => { s.show("up"); s.cam(); } },
          { say: "But the customers give fewer stars every week. So who is right?", gap: 1, do: (s) => { s.show("down"); s.cam(); } },
        ] },
      { name: "How it works", draw: (d) => d.system(flow, ring, d.sign("ten", 320, 200, "1 to 10", { size: 30 })),
        lines: [
          { say: "Each week, the bot gets five new versions.", cap: "Each week, the bot gets 5 new versions.", gap: 0.6, do: (s) => { s.show("nv", "bot"); [0, 1, 2, 3, 4].forEach((k) => s.go("nv", "bot", { t: "v" + (k + 1), wait: 600 + k * 350 })); } },
          { say: "The judge marks them, from one to ten. The best one goes live.", cap: "The judge marks them, from 1 to 10. The best one goes live.", gap: 0.6, do: (s) => { s.show("jg", "live", "ten"); s.go("jg", "live", { t: "9.1", wait: 1800 }); } },
          { say: "And next week, everything starts again from the winner.", gap: 0.6, do: (s) => { s.hide("ten"); s.on("live-nv", "hot"); s.go("live", "nv", { t: "winner, longer", wait: 600, ms: 1800 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(wall(d), ["sahadev", "balram", "arundhati", "sulochana"], { tea: false, extra: `
          ${d.g("wrap", 244, 356, `${samosa(-22, 0)}${samosa(24, 2)}<path d="M-64 -4L-26 22Q0 34 30 22L66 -4L52 36H-50Z" fill="#fffdf6" stroke="#b9a988" stroke-width="3"/><g transform="translate(0 16)">${lines(64, 2, 0, 10)}</g>`, { c: "h" })}
          ${judge(d, 420, 356, 0.9)}
          ${d.g("blind", 420, 356, `<path d="M-38 -20h68v17h-68z" fill="#40344a"/><path d="M30 -12l16 -8M30 -10l14 12" stroke="#40344a" stroke-width="4"/>`, { c: "h" })}
          ${d.sign("may", 244, 92, "May: half a samosa", { size: 20 })}${d.sign("qa", 420, 92, "Sees: question + answer", { size: 20 })}` }),
        lines: [
          { by: "sahadev", say: "It can't be a bad version. It has the best marks in the class!", do: (s) => s.look("sahadev", 1.3) },
          { by: "balram", say: "In May, an answer didn't cover half a samosa. Now it wraps two!", gap: 0.9, do: (s) => { s.cam(244, 250, 1.25); s.show("may", "wrap"); } },
          { by: "arundhati", say: "Can the judge see which promises are allowed?", gap: 0.8, do: (s) => { s.hide("may"); s.cam(410, 260, 1.3); } },
          { by: "sahadev", say: "No. It sees only the question and the answer.", gap: 0.6, do: (s) => { s.show("blind", "qa"); s.cam(300, 220, 1.15); } },
          { by: "sulochana", say: "And who checks the judge?", gap: 1.1, do: (s) => { s.hide("qa"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 12, "14:12, and you decide by 14:30"),
        lines: [
          { say: "Now you. The bot still promises free sweets. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Tell the judge: don't reward long answers" },
            { l: "B", t: "Cut every answer after 80 tokens" },
            { l: "C", t: "Bring back the version from May, and let people mark 200 answers" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Maybe it helps. But you'd ask the judge if the judge is repaired. C is better: go back, and let people check the judge.",
            B: "Then people get only the greeting. The useful part stands at the end! C is better: go back, and let people check the judge.",
            C: { say: "Good choice! The promises stop in minutes. And two hundred human marks show what the judge gets wrong.", cap: "Good choice! The promises stop in minutes. And 200 human marks show what the judge gets wrong." } } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}
          <path d="M320 92V350M262 352H378" stroke="#8a6a3a" stroke-width="12" stroke-linecap="round"/>
          ${judge(d, 320, 62)}
          ${d.g("scales", 0, 0, `
            <path data-id="beam" d="M160 130H480" stroke="#8a6a3a" stroke-width="10" stroke-linecap="round"/><path data-id="tilt" class="h" d="M160 105L480 155" stroke="#8a6a3a" stroke-width="10" stroke-linecap="round"/>
            ${d.g("left", 160, 130, `<path d="M0 0L-60 130M0 0L60 130" stroke="#8a6a3a" stroke-width="3"/><path d="M-76 130H76Q60 152 0 152Q-60 152 -76 130Z" fill="#c99a3a"/><rect x="-30" y="78" width="60" height="52" rx="5" fill="#fffdf6" stroke="#b9a988" stroke-width="2"/><g transform="translate(0 92)">${lines(40, 3, 0, 13)}</g>`, { c: "slow" })}
            ${d.g("right", 480, 130, `<path d="M0 0L-60 130M0 0L60 130" stroke="#8a6a3a" stroke-width="3"/><path d="M-76 130H76Q60 152 0 152Q-60 152 -76 130Z" fill="#c99a3a"/><rect x="-30" y="78" width="60" height="52" rx="5" fill="#fffdf6" stroke="#b9a988" stroke-width="2"/><g transform="translate(0 92)">${lines(40, 3, 0, 13)}</g><g data-id="tail" class="h"><path d="M30 92Q66 90 62 130L70 196H40L40 130Z" fill="#fffdf6" stroke="#b9a988" stroke-width="2"/><path d="M46 144h16M46 158h18M46 172h18M46 186h16" stroke="#9fb3c4" stroke-width="4"/></g>`, { c: "slow" })}`)}
          ${d.sign("facts", 320, 376, "Same facts", { size: 22 })}
          ${d.sign("m1", 112, 100, "7.6", { size: 30 })}${d.sign("m2", 528, 100, "8.8", { size: 30 })}
          ${d.g("fuf", 0, 0, `<rect width="640" height="400" fill="#e3ebe6" opacity=".82"/>${d.who("fufa", 84, 320, 0.95)}${judge(d, 560, 210, 1.3)}`, { c: "h" })}
          ${d.g("glide", 130, 200, `<rect x="-60" y="-24" width="130" height="48" rx="6" fill="#fffdf6" stroke="#b9a988" stroke-width="3"/><g transform="translate(5 -10)">${lines(100, 3, 0, 10)}</g>`, { c: "h slow" })}
          ${d.rule("A judge has favourites too.", "Test it before you trust it.")}`,
        lines: [
          { say: "They took a hundred good answers, and only added polite words. No new facts.", cap: "They took 100 good answers, and only added polite words. No new facts.", gap: 0.6, do: (s) => { s.show("tail", "facts"); } },
          { say: "Eighty-four of them got a better mark! The judge loved long and kind.", cap: "84 of them got a better mark! The judge loved long and kind.", gap: 0.8, do: (s) => { s.hide("beam"); s.show("tilt"); s.move("left", 0, -25); s.move("right", 0, 25); s.show("m1", "m2"); } },
          { say: "So the bot learned to please the judge. Not the hungry man.", gap: 0.8, do: (s) => { s.hide("m1", "m2", "facts"); s.show("fuf", "glide"); s.move("glide", 340, 0); } },
          { say: "A judge has favourites too. Test the judge, before you trust it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ nv: [2.5, 1, "New versions", "📄", { w: 184 }], bot: [4, 2.5, "Bot", "🤖"], jg: [2.5, 3, "Judge", "⚖️", { fill: "#ffd54a" }], live: [1, 2.5, "Goes live", "🏆"], ppl: [2.5, 4.3, "People", "👥", { c: "h" }] },
          ["nv>bot", "bot>jg", "jg>live", "live>nv", "jg>ppl"], `${d.g("q4", 320, 154, `<rect x="-104" y="-58" width="208" height="112" rx="9" fill="#fffdf6"/>${["Answers first?", "True?", "Allowed?", "Right next step?"].map((t, k) => `<g data-id="q${k}" class="h">${d.text(-86, -30 + k * 26, "✓", { size: 20, a: "start", fill: "#2f8f5b" })}${d.text(-58, -30 + k * 26, t, { size: 17, a: "start" })}</g>`).join("")}`, { c: "h" })}
          ${d.sign("hours", 510, 364, "20 hours a week", { size: 22 })}
          ${d.g("res", 0, 0, `${d.grid()}${d.bars("bars", 110, 90, 420, [["Before", 248, "248 words", "#f2bd6b"], ["Now", 48, "48 words", "#7fc8b0"]], { c: "" })}`, { c: "h" })}
          ${d.g("star", 320, 290, `${stars(d, 0, 0, "★★★★☆")}${d.text(0, 46, "4.3 stars", { size: 32, w: 800, fill: "#fff" })}`, { c: "h" })}`),
        lines: [
          { say: "Now the judge sees the order. It answers four simple questions, yes or no.", cap: "Now the judge sees the order. It answers 4 simple questions, yes or no.", gap: 0.6, do: (s) => { s.go("nv", "jg", { t: "Order" }); s.show("q4", "q0", "q1", "q2", "q3"); } },
          { say: "And people check the judge every week. That's the price: twenty hours.", cap: "And people check the judge every week. That's the price: 20 hours a week.", gap: 0.8, do: (s) => { s.show("ppl", "hours"); s.go("jg", "ppl", { t: "150 answers", wait: 600 }); } },
          { say: "Before, two hundred and forty-eight words. Now forty-eight. And the stars are back.", cap: "Before, 248 words. Now 48 words. And the stars are back: 4.3.", gap: 0.8, do: (s) => { s.hide("q4", "hours", "nv", "bot", "jg", "live", "ppl"); s.show("res", "star"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "The judge needs an exam too.", "Show it the facts.", "Short and true wins.", `
          ${samosa(124, 190, 2.6)}
          <path d="M28 268h70l-9 46H37Z" fill="#fff" stroke="#b9a988" stroke-width="3"/><ellipse cx="63" cy="270" rx="33" ry="8" fill="#5f9a4a"/>
          ${d.g("tiny", 58, 170, `<rect x="-22" y="-28" width="44" height="56" rx="4" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/><g transform="translate(0 -16)">${lines(30, 4, 0, 11)}</g>`, { c: "slow" })}`),
        lines: [
          { by: "sulochana", say: "The judge needs an exam too.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "arundhati", say: "Let it see the facts, not only the nice words.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "balram", say: "The new answer doesn't even cover a cup of chutney!", gap: 0.9, do: (s) => { s.show("l3"); s.move("tiny", 5, 92, 0.75); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
