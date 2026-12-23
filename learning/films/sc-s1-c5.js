/* The film of Chapter 5 of The Scale Chronicles: two leaders, one warehouse */
(() => {
  const T = window.LabFilm.team;
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const shoe = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-70 20C-72 -10 -66 -34 -52 -36C-40 -22 -22 -20 -8 -30C12 -8 40 -4 62 2C78 8 80 20 76 28H-70Z" fill="#35617f"/><path d="M-60 -8l14 12l14 -12l14 12l14 -12l14 12l14 -8l14 12" stroke="#f2c86b" stroke-width="6" fill="none"/><path d="M-72 26H78Q78 42 62 42H-58Q-72 42 -72 26Z" fill="#fbf3e2"/></g>`;
  const box = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-30" y="-20" width="60" height="42" rx="5" fill="#c99a62"/><rect x="-34" y="-26" width="68" height="14" rx="4" fill="#b0824c"/></g>`;
  const figure = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 44C-22 8 -12 0 0 0S22 8 22 44Z" fill="${c}"/><circle cy="-14" r="14" fill="#b97a4b"/></g>`;
  const mic = (x, y) => `<path d="M${x} ${y}v-20" stroke="#dfe4ee" stroke-width="5"/><circle cx="${x}" cy="${y - 25}" r="8" fill="#dfe4ee"/>`;
  const screen = (d, id, n, c = "") => d.g(id, 0, 0, `${d.text(0, 0, n, { size: 44, w: 800, fill: "#ffd54a" })}`, { c });
  const lights = [[228, 56], [300, 82], [372, 48], [432, 88]];
  const map = (d) => `<rect x="180" y="14" width="300" height="108" rx="10" fill="#22344f"/><path d="M200 44q34 -20 62 0t50 26t58 -18t72 12q-10 34 -60 28t-78 14t-86 -18z" fill="#3b5576"/>${lights.map(([x, y], k) => d.g("m" + k, x, y, `<circle r="9" fill="#ffd54a" class="fl-lamp" style="--d:${k * 0.3}s"/>`, { c: "h" })).join("")}`;
  const machine = (d, x, y) => `<g transform="translate(${x} ${y})"><rect x="-36" y="-70" width="72" height="92" rx="10" fill="#c9cfd8"/><rect x="-26" y="-58" width="52" height="24" rx="5" fill="#39434f"/><path d="M-8 -28h16v10h-16z M-12 -6h24l-3 24h-18z" fill="#6b7482"/></g>`;
  const four = (d) => `${d.who("shyam", 92, 262, 1.1)}${d.who("ajay", 244, 262, 1.1)}${d.who("prabhu", 396, 262, 1.1)}${d.who("bhavani", 548, 262, 1.1)}${d.table()}`;
  const cup = (x, y) => `<path d="M${x} ${y}h24l-3 28h-18z" fill="#fff" stroke="#c9b99a"/><path d="M${x + 3} ${y + 8}h18l-1 7h-16z" fill="#a85f2c"/>`;
  const desk = (d, x, name) => `<rect x="${x - 100}" y="262" width="200" height="16" rx="5" fill="#a8743f"/><path d="M${x - 86} 278V370M${x + 86} 278V370" stroke="#8a5a35" stroke-width="12"/>${d.text(x, 36, name, { size: 26, w: 800 })}`;

  window.LabFilm.films["sc-s1-c5"] = { title: "Two leaders, one warehouse", cast: { ...T },
    scenes: [
      { name: "The countdown", draw: (d) => `<rect width="640" height="400" fill="#3b2a55"/><path d="M80 0L250 320H390L560 0Z" fill="#ffd98a" fill-opacity=".12"/><path d="M0 320H640V400H0Z" fill="#7a5a35"/>
          <circle cx="330" cy="100" r="78" fill="#2a2142" stroke="#ffd54a" stroke-width="8"/>${d.text(330, 128, "10", { size: 80, w: 800, fill: "#ffd54a" })}
          <rect x="282" y="266" width="96" height="56" rx="8" fill="#e8d3a6"/>${d.g("sh", 328, 238, shoe(0, 0, 0.8))}
          ${figure(130, 250, "#f4f0e8", 1.7)}${mic(176, 286)}`,
        lines: [
          { say: "A cricketer counts down the last pairs of a shoe. But are there any pairs left?", gap: 1, do: (s) => s.cam(320, 190, 1.12) },
        ] },
      { name: "The Drop Room", draw: (d) => `${wall(d, map(d))}${d.wallClock(70, 62, 8, 22)}
          ${d.g("late", 70, 62, d.wallClock(0, 0, 9, 6), { c: "h" })}
          ${d.who("prabhu", 120, 262, 1.2)}${d.who("bhavani", 320, 262, 1.2)}${d.who("shyam", 470, 262, 1.2)}${d.table()}${machine(d, 590, 312)}
          ${d.sign("tool", 570, 362, "Work tool", { size: 18, fill: "#ffd98a" })}
          ${d.g("box", 228, 56, box(0, 0, 0.7), { c: "h slow" })}
          ${d.num("n94", 320, 355, "9,400", "pairs that don't exist")}
          ${d.g("stage", 572, 100, `<rect x="-60" y="-52" width="120" height="100" rx="8" fill="#3b2a55" stroke="#22262d" stroke-width="6"/>${figure(-28, 4, "#f4f0e8", 0.9)}${d.text(24, 14, "5", { size: 46, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("ph", 512, 300, `<rect x="-14" y="-28" width="28" height="50" rx="6" fill="#23282f"/>`, { c: "h" })}`,
        lines: [
          { say: "Haat sells in four regions at the same moment. There are two hundred and fifty thousand pairs.", cap: "Haat sells in 4 regions at the same moment. There are 250,000 pairs.", gap: 0.5, do: (s) => { s.cam(330, 110, 1.3); s.show("m0", "m1", "m2", "m3"); } },
          { by: "bhavani", say: "This coffee machine is a work tool. I've written it down like that.", gap: 0.8, do: (s) => { s.show("tool"); s.cam(470, 290, 1.5); } },
          { by: "prabhu", say: "I'm proud of this one. Pairs move by themselves to the region that sells fastest.", gap: 0.6, do: (s) => { s.cam(230, 130, 1.3); s.show("box"); s.move("box", 144, -6); } },
          { say: "Thirty-six minutes after the start, an alarm comes. Nine thousand four hundred pairs too many are sold.", cap: "36 minutes after the start, an alarm comes. 9,400 pairs too many are sold.", gap: 0.8, do: (s) => { s.cam(); s.hide("box", "tool"); s.show("late", "n94"); } },
          { by: "shyam", say: "Varun is on stage in Dubai, counting down! Should I tell him to stop?", gap: 0.8, do: (s) => { s.hide("n94"); s.show("ph", "stage"); s.cam(470, 190, 1.2); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${[0, 1, 2, 3].map((k) => { const x = 66 + k * 84; return `<rect x="${x - 34}" y="220" width="68" height="70" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M${x - 40} 222L${x} 188L${x + 40} 222Z" fill="#c2784a"/><rect x="${x - 10}" y="256" width="20" height="34" fill="#8a5a35"/>`; }).join("")}
          ${d.g("ticks", 0, 0, [0, 1, 2, 3].map((k) => d.text(66 + k * 84, 340, "✓", { size: 40, w: 800, fill: "#2f8f6b" })).join(""), { c: "h" })}
          <path d="M424 230H610M424 310H610" stroke="#8a5a35" stroke-width="12"/>${[0, 1, 2].map((k) => box(456 + k * 62, 202, 0.8) + box(456 + k * 62, 282, 0.8)).join("")}
          ${d.sign("res", 516, 150, "Reserve: 20,000", { size: 22, c: "" })}
          ${d.g("panel", 320, 82, `<rect x="-270" y="-72" width="540" height="146" rx="14" fill="#2a3b52"/>`, { c: "h" })}
          ${d.bars("cmp", 70, 34, 420, [["In the reserve", 20000, "20,000", "#8fc1ff"], ["Given away", 29400, "29,400", "#ffd54a"]])}
          ${d.g("q", 560, 108, d.text(0, 0, "?", { size: 70, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Each region sold only the pairs that it was given. Nobody made a mistake there.", gap: 0.6, do: (s) => { s.show("ticks"); s.cam(320, 250, 1.06); } },
          { say: "But the reserve had twenty thousand pairs. And it gave away twenty-nine thousand four hundred.", cap: "But the reserve had 20,000 pairs. And it gave away 29,400.", gap: 1, do: (s) => { s.cam(); s.hide("res"); s.show("panel", "cmp", "q"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ res: [1, 1, "Reserve", "📦", { c: "h" }], lead: [3, 1, "Leader", "🧭", { c: "h" }], mum: [1, 3, "Mumbai", "👟", { c: "h" }], hyd: [2, 3, "Hyderabad", "👟", { c: "h", w: 146 }], eu: [3, 3, "Europe", "👟", { c: "h" }], am: [4, 3, "America", "👟", { c: "h" }] }, ["res>lead", "lead>am"], `
          ${d.g("permit", 548, 70, `<rect x="-78" y="-40" width="156" height="80" rx="12" fill="#fffdf6"/>${d.text(-20, -8, "Permit:", { size: 19, w: 800 })}${d.text(-12, 22, "10 seconds", { size: 18, w: 700 })}<circle cx="52" cy="-10" r="13" fill="none" stroke="#e0a92e" stroke-width="5" stroke-dasharray="60 22"/>`, { c: "h" })}`),
        lines: [
          { say: "Each region has its own pairs. So buying is quick everywhere.", gap: 0.5, do: (s) => s.show("mum", "hyd", "eu", "am") },
          { say: "One leader sits in Mumbai. He sends pairs from the reserve to the busy regions.", gap: 0.5, do: (s) => { s.show("res", "lead"); s.send([[92, 70], [396, 70], [548, 246]], { t: "pairs", ms: 2000, wait: 700 }); } },
          { say: "His permit to lead lasts ten seconds. So he must renew it again and again.", cap: "His permit to lead lasts 10 seconds. So he must renew it again and again.", gap: 0.8, do: (s) => { s.show("permit"); s.on("permit", "hop"); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${wall(d)}${four(d)}${cup(30, 336)}${cup(158, 336)}
          ${d.laptop("clk", 244, 336, `${d.wallClock(-45, -6, 9, 6, 0.9)}${d.wallClock(45, -6, 9, 6, 0.9)}`, { s: 0.75, c: "h" })}
          ${d.laptop("two", 396, 336, `${d.text(0, -14, "Leader 42", { size: 26, w: 800, fill: "#ffb7a8" })}${d.text(0, 28, "Leader 43", { size: 26, w: 800, fill: "#a9ecc4" })}`, { s: 0.75, c: "h" })}
          ${d.g("give", 548, 345, cup(-12, -16), { c: "h slow" })}`,
        lines: [
          { by: "shyam", say: "Did the waiting room let in too many people?", gap: 0.8 },
          { by: "bhavani", say: "No. More people can't make more pairs.", gap: 0.8 },
          { by: "ajay", say: "Is one of the clocks wrong?", gap: 0.6, do: (s) => { s.show("clk"); s.cam(250, 260, 1.4); } },
          { by: "prabhu", say: "The clocks are fine. Look, two leaders were giving away pairs. And that's my code.", gap: 1, do: (s) => { s.hide("clk"); s.show("two"); s.cam(396, 260, 1.4); } },
          { by: "bhavani", say: "It's not your fault. We repair the system. How did the old one not know?", gap: 1, do: (s) => { s.cam(); s.show("give"); s.move("give", -34, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 30, "21:30, and sending pairs has stopped"),
        lines: [
          { say: "Now you. How do you stop an old leader who doesn't know that he's old?", gap: 0.2, ask: [
            { l: "A", t: "He checks his permit before every box" },
            { l: "B", t: "Give him a longer permit" },
            { l: "C", t: "Every box gets the leader's number, and old numbers are refused" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That's better than before. But the permit can end between his check and his box. C is better: the receiver checks a number.",
            B: "Then you only guess the time again. Next time, he may be slow for even longer. C is better: the receiver checks a number.",
            C: "Good choice! A new leader gets a higher number. The storage remembers it, and an old leader can't send anything." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}${desk(d, 120, "Mumbai")}${desk(d, 520, "Hyderabad")}
          ${d.g("fm", 66, 200, figure(0, 0, "#3d6f8e", 1.6))}${d.g("fh", 574, 200, figure(0, 0, "#4f7a55", 1.6))}
          ${d.g("line", 0, 0, `<path d="M224 270H416" stroke="#39434f" stroke-width="8"/>`)}${d.g("cut", 0, 0, `<path d="M224 270H290M350 270H416" stroke="#39434f" stroke-width="8"/><path d="M290 270l10 18M350 270l-10 18" stroke="#39434f" stroke-width="8"/>`, { c: "h" })}
          ${[["pm", 160], ["ph", 480]].map(([id, x]) => d.g(id, x, 220, `<rect x="-56" y="-40" width="112" height="80" rx="6" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, -10, "Reserve:", { size: 18, w: 700 })}`)).join("")}
          ${d.g("n1", 160, 246, d.text(0, 0, "20,000", { size: 24, w: 800, id: "cm" }))}${d.g("n2", 480, 246, d.text(0, 0, "20,000", { size: 24, w: 800, id: "ch" }))}
          ${d.g("card", 130, 110, `<rect x="-55" y="-22" width="110" height="44" rx="8" fill="#ffd98a"/>${d.text(0, 7, "Permit", { size: 21, w: 800 })}`, { c: "h slow" })}
          ${d.g("two", 66, 88, d.wallClock(0, 0, 9, 2, 0.9) + d.text(0, 52, "2 minutes", { size: 18, w: 800 }), { c: "h" })}
          ${d.g("boxes", 0, 0, [0, 1].map((k) => d.g("bm" + k, 130 + k * 50, 320, box(0, 0, 0.6), { c: "slow" }) + d.g("bh" + k, 462 + k * 50, 320, box(0, 0, 0.6), { c: "slow" })).join(""), { c: "h" })}
          ${d.rule("A permit is only a promise.", "The receiver must check it.")}`,
        lines: [
          { say: "A network line breaks. Mumbai can't renew its permit. So Hyderabad becomes the new leader.", gap: 0.6, do: (s) => { s.hide("line"); s.show("cut", "card"); s.move("card", 380, 0); } },
          { say: "But Mumbai looks at its permit only once per round. That round took two minutes.", cap: "But Mumbai looks at its permit only once per round. That round took 2 minutes.", gap: 0.8, do: (s) => { s.show("two", "boxes"); s.on("fm", "hot"); } },
          { say: "For ninety-four seconds, both give away pairs. Each has its own copy of the list.", cap: "For 94 seconds, both give away pairs. Each has its own copy of the list.", gap: 0.8, do: (s) => { s.cam(); [0, 1].forEach((k) => { s.move("bm" + k, 0, 46); s.move("bh" + k, 0, 46); }); s.set("cm", "14,100"); s.set("ch", "15,300"); } },
          { say: "A permit is only a promise about time. The receiver must check it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ res: [1, 1, "Reserve", "📦", { fill: "#ffd54a" }], lead: [3, 1, "Leader", "🧭"], old: [4, 1, "Old leader", "💤", { w: 160, fill: "#aeb8c6" }], mum: [1, 3, "Mumbai", "👟"], hyd: [2, 3, "Hyderabad", "👟", { w: 146 }], eu: [3, 3, "Europe", "👟"], am: [4, 3, "America", "👟"] }, ["res>lead", "lead>am"], `
          ${d.g("ok", 170, 40, d.text(0, 0, "✓", { size: 40, w: 800, fill: "#a9ecc4" }), { c: "h" })}
          ${d.sign("only", 110, 150, "Only 43 or higher", { size: 20 })}
          ${d.sign("price", 320, 344, "The price: most must agree", { size: 22 })}
          ${d.g("three", 92, 130, [-30, 0, 30].map((x, k) => `<circle cx="${x}" r="9" fill="#ffd54a" class="fl-lamp" style="--d:${k * 0.5}s"/>`).join(""), { c: "h" })}
          ${d.then("Before: 9,400 too many", "Now: 0 too many", 344)}`),
        lines: [
          { say: "Now every box carries a number. Forty-two is old. Forty-three is new.", cap: "Now every box carries a number. 42 is old. 43 is new.", gap: 0.6, do: (s) => { s.go("lead", "res", { t: "43", ms: 1500 }); s.show("ok"); } },
          { say: "The reserve is one single list now. It refuses every old number.", gap: 0.8, do: (s) => { s.hide("ok"); s.show("only"); s.send([[548, 70], [320, 160], [110, 72]], { t: "42", stop: true, wait: 700 }); } },
          { say: "The price: three regions keep this list together, and most of them must agree each time.", cap: "The price: 3 regions keep this list together, and most of them must agree each time.", gap: 0.8, do: (s) => { s.hide("only"); s.show("price", "three"); } },
          { say: "In the test, two leaders run on purpose. All old boxes are refused.", gap: 0.8, do: (s) => { s.hide("price", "three"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["An old leader doesn't know", "that he's old."], "Give every leader a number.", "And let the storage check it.", `
          <path d="M10 330H196M10 352H196" stroke="#6b7482" stroke-width="7"/><path d="M30 322v38M66 322v38M102 322v38M138 322v38M174 322v38" stroke="#8a5a35" stroke-width="8"/>
          ${d.g("master", 0, 0, `${figure(100, 238, "#35617f", 1.7)}<path d="M76 210Q100 188 124 210Z" fill="#22303c"/>${d.g("token", 146, 250, `<circle r="20" fill="none" stroke="#c9942e" stroke-width="9"/>`, { c: "slow" })}`)}
          ${d.g("st", 104, 140, `<rect x="-76" y="-70" width="152" height="132" rx="8" fill="#3b2a55"/>${figure(-38, -2, "#f4f0e8", 1)}${mic(-12, 22)}${d.text(32, 18, "4", { size: 60, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`),
        lines: [
          { by: "prabhu", say: "An old leader doesn't know that he's old.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So give every leader a number. And let the storage check it.", gap: 1.1, do: (s) => s.show("l2", "l3") },
          { by: "shyam", say: "Varun stopped at four. He says it was the longest four of his life.", cap: "Varun stopped at 4. He says it was the longest 4 of his life.", gap: 1, do: (s) => { s.hide("token", "master"); s.show("st"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
