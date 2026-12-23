/* War story film: who put the salt in? Black Friday counted twice */
(() => {
  const T = window.LabFilm.people({});
  const THREE = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), THREE, { extra: d.kettle() + extra });
  const hat = (d, x, y, s) => d.g("hat", x, y, `<path d="M-30 -98C-52 -104 -48 -140 -22 -132C-18 -156 18 -156 22 -132C48 -140 52 -104 30 -98Z" fill="#fff"/><rect x="-30" y="-104" width="60" height="14" rx="4" fill="#e9e4da"/>`, { s });
  const shaker = (d, x, y, a, s = 1) => d.g("shk", x, y, `<g transform="rotate(${a})"><rect x="-17" y="-28" width="34" height="52" rx="8" fill="#f4f8fb" stroke="#6b7c8c" stroke-width="3"/><rect x="-18" y="-40" width="36" height="14" rx="5" fill="#8fa0ae"/><g fill="#33495c"><circle cx="-7" cy="-34" r="2"/><circle cx="0" cy="-32" r="2"/><circle cx="7" cy="-34" r="2"/></g></g>`, { s });
  const saltBox = (d, x, y) => d.g("sbox", x, y, `<rect x="-36" y="-44" width="72" height="68" rx="8" fill="#f4f8fb" stroke="#6b7c8c" stroke-width="3"/><rect x="-38" y="-56" width="76" height="16" rx="5" fill="#8fa0ae"/>${d.text(0, -2, "SALT", { size: 19, w: 800 })}`);
  const grains = (d, id, x, y, dx, c = "") => d.g(id, x, y, `<g fill="#fff">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle cx="${dx * k / 7 + (k % 2) * 7}" cy="${k * 11}" r="${3 + (k % 3)}"/>`).join("")}</g>`, { c });
  const cook = (d, id, x, y, s, face, c = "") => d.g(id, 0, 0, d.person(id + "p", x, y, { ...face, s }) + hat(d, x, y, s), { c: "slow " + c });
  const C1 = { style: "short", hair: "#2a211d", moustache: "#2a211d", cloth: "#4f7a9e", skin: "#a96b3d" };
  const C2 = { style: "bun", hair: "#2a211d", cloth: "#a6583c", skin: "#c58a5a", bindi: true };
  const pot = (d, x, y, s = 1) => d.g("pot", x, y, `<ellipse cx="0" cy="118" rx="150" ry="12" fill="#0003"/>
    <path d="M-140 0C-140 84 -92 116 0 116C92 116 140 84 140 0Z" fill="#8d949c"/><path d="M-140 0C-140 84 -92 116 0 116C92 116 140 84 140 0Z" fill="url(#fl-down)"/>
    <path d="M-140 14h-24v22h30M140 14h24v22h-30" fill="none" stroke="#6b737c" stroke-width="10" stroke-linejoin="round"/>
    <ellipse rx="142" ry="30" fill="#b9c0c7"/><ellipse rx="126" ry="23" fill="#e9a827"/><g fill="#c97a12"><circle cx="-60" cy="4" r="6"/><circle cx="30" cy="-6" r="5"/><circle cx="72" cy="6" r="4"/></g><g fill="#3f7d3a"><path d="M-20 4q10 -12 20 0q-10 8 -20 0zM50 -2q8 -10 16 0q-8 6 -16 0z"/></g>`, { s });
  const lid = (d, x, y, s = 1) => d.g("lidg", x, y, d.g("lid", 0, 0, `<path d="M-92 0C-80 -44 80 -44 92 0Z" fill="#cbd2d8" stroke="#6b737c" stroke-width="4"/><circle cy="-40" r="12" fill="#7a4b2a"/>`), { s });
  const kitchen = (d, wall = "#f6dfb8") => d.room(wall, "#c99a66", { extra: `<g stroke="#0000000d" stroke-width="2">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<path d="M${k * 90} 0V250"/>`).join("")}<path d="M0 90H640M0 170H640"/></g>` });
  const spoon = `<path d="M0 0L-70 -86" stroke="#8a5a35" stroke-width="13" stroke-linecap="round"/><ellipse cx="8" cy="10" rx="22" ry="17" fill="#a8743f"/>`;
  const front = (d) => d.table(344, "#9a6a3c");
  const paper = (d, id, x, y, w, h, t, size = 22, c = "h") => d.g(id, x, y, `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 7, t, { size, w: 800 })}`, { c });
  const glass = (d, id, x) => d.g(id, x, 352, `<path d="M-13 -26h26l-4 34h-18z" fill="#f2a23c" stroke="#fff" stroke-width="3"/>`, { c: "h" });
  const sys = (d, extra = "") => d.system({ sch: [1, 2, "Scheduler", "⏰", { c: "h" }], job: [2.4, 2, "Night job", "", { c: "h" }], tab: [3.55, 2, "Sales table", "", { drum: true }] }, ["sch>job", "job>tab"],
    d.node("sst", 392, 268, "Stores", { c: "h" }) + d.node("soth", 540, 268, "Others", { c: "h" }) + extra);

  window.LabFilm.films["de-elt-medallion-war1"] = { title: "Who put the salt in? Everybody.", cast: { ...T },
    scenes: [
      { name: "The pot", draw: (d) => kitchen(d) + `<rect width="640" height="122" fill="#6b3f2a"/>` + d.title("Who put the salt in?", "Everybody.", 52)
          + cook(d, "cook1", 110, 292, 1.05, C1) + cook(d, "cook2", 530, 292, 1.05, C2, "h")
          + front(d) + pot(d, 320, 262) + lid(d, 320, 250)
          + d.g("spn", 470, 250, spoon) + d.g("s1", 0, 0, shaker(d, 214, 190, 120) + grains(d, "gr1", 238, 196, 36)) + d.g("s2", 0, 0, shaker(d, 426, 190, -120) + grains(d, "gr2", 402, 196, -36), { c: "h" }),
        lines: [ { say: "A cook adds salt and is called away. The next cook starts from the beginning. Oh dear.", gap: 0.8,
          do: (s) => { s.hide("s1"); s.move("cook1", -50, 0); s.show("cook2", "s2"); s.on("lid", "hop"); } } ] },
      { name: "At the stall", auto: true, draw: (d) => stall(d, d.sign("bf", 130, 92, "Black Friday", { fill: "#23282f", ink: "#ffd54a", size: 24 })
          + paper(d, "p1", 190, 366, 100, 48, "Stores", 20) + paper(d, "p2", 320, 366, 100, 48, "?", 24) + paper(d, "p3", 450, 366, 100, 48, "?", 24)
          + [262, 292, 322, 352, 382].map((x, k) => glass(d, "gl" + k, x)).join("")),
        lines: [
          { by: "raghunandan", say: "It was at a shop, on Black Friday, its biggest day.", do: (s) => { s.show("bf"); s.look("raghunandan", 1.1); } },
          { by: "raghunandan", say: "Every night, a job added up the sales, one channel after the other.", do: (s) => { s.hide("bf"); s.cam(); s.show("p1", "p2", "p3"); } },
          { by: "phoolchand", say: "Like my glasses.", gap: 0.8, do: (s) => { s.hide("p1", "p2", "p3"); s.cam(420, 270, 1.4); s.show("gl0", "gl1", "gl2", "gl3", "gl4"); } } ] },
      { name: "The number", draw: (d) => d.room("#e8e4da", "#b9b0a0", { sky: "", extra: `<rect x="36" y="56" width="130" height="120" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="8"/><path d="M101 56v120M36 116h130" stroke="#7a4b2a" stroke-width="4"/><circle cx="68" cy="86" r="18" fill="#ffd54a"/>` })
          + d.table(336) + d.g("board", 320, 190, `<rect x="-112" y="-150" width="224" height="290" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/>${d.text(0, -112, "Sales of the day", { size: 23, w: 800 })}<path d="M-80 108H80" stroke="#33495c" stroke-width="4"/>`)
          + d.g("bar", 320, 190, `<rect x="-38" y="-70" width="76" height="178" rx="6" fill="#3fae6a"/>${d.text(0, 130, "Stores", { size: 20, w: 800 })}`, { c: "h" })
          + d.g("tel", 548, 322, `<path d="M-40 16L-30 -20H30L40 16Z" fill="#c0392b"/><path d="M-42 -28Q0 -62 42 -28L30 -18Q0 -40 -30 -18Z" fill="#8e2a20"/><circle cy="-2" r="12" fill="#fffaf0"/>`)
          + d.g("ring", 548, 322, `<path d="M-56 -36l-12 -12M56 -36l12 -12M0 -62v-16" stroke="#e8a33d" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })
          + d.bubble("day", 530, 216, "What a day!")
          + d.g("lens", 372, 150, `<circle r="50" fill="#bfe0f255" stroke="#33495c" stroke-width="10"/><path d="M36 36L90 90" stroke="#33495c" stroke-width="16" stroke-linecap="round"/>`, { c: "h slow" }),
        lines: [
          { say: "The next morning, the sales in the stores looked wonderful!", gap: 0.8, do: (s) => s.show("bar") },
          { say: "The finance chief told investors the number. Only later did somebody look closely.", gap: 0.8, do: (s) => { s.show("ring", "day", "lens"); } } ] },
      { name: "How it works", draw: (d) => sys(d, d.sign("ok", 190, 300, "Each save: complete", { fill: "#dff5e3", size: 24 })),
        lines: [
          { say: "A scheduler, a kind of alarm clock, starts the job. Each channel is saved in its own step.", do: (s) => { s.show("sch", "job", "sst", "soth"); s.go("sch", "job", { t: "start" }); s.go("job", "tab", { t: "Stores", wait: 1400 }); } },
          { say: "That night, the computers were taken away between two steps. So the scheduler started again.", do: (s) => { s.on("job", "dead"); s.on("job", "shake"); s.go("sch", "job", { t: "start", wait: 1600 }); } },
          { say: "Every save was complete. So why is the number wrong?", gap: 0.8, do: (s) => { s.off("job", "dead"); s.show("ok"); } } ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, d.g("mpot", 478, 340, `<path d="M-30 0C-30 32 -18 40 0 40C18 40 30 32 30 0Z" fill="#b9bfc6"/><ellipse rx="31" ry="8" fill="#fffaf0" stroke="#8d949c" stroke-width="3"/>`, { c: "h" })),
        lines: [
          { by: "jyotsna", say: "Then we shouldn't start again. Without that, all is fine!" },
          { by: "raghunandan", say: "Then the other channels are missing. A second start is normal." },
          { by: "phoolchand", say: "When my helper goes home early, I start the pot again. But is the old salt still in it?", gap: 0.8, do: (s) => { s.show("mpot"); s.cam(470, 280, 1.4); } } ] },
      { name: "You decide", draw: (d) => kitchen(d, "#4a4468") + front(d) + pot(d, 320, 252) + saltBox(d, 556, 322) + d.sign("again", 320, 92, "The job will start again", { c: "", size: 28, fill: "#ffd54a" }),
        lines: [
          { say: "Now you. A job can always stop in the middle. What do you change?", gap: 0.8, ask: [{ l: "A", t: "Never start a job twice" }, { l: "B", t: "Replace the slice, don't add" }, { l: "C", t: "Let a person check each morning" }] },
          { best: "B", say: "", gap: 0.7, answers: { A: "Then nothing is counted twice. But after a stop, part of the day is missing. B is better: a save that replaces.", B: "Good choice! The second start puts the same slice in the same place. The number stays right.", C: "A second look is kind, and it finds some mistakes. But people are busy on the biggest day. B is better: a save that replaces." } } ] },
      { name: "The cause", draw: (d) => d.room("#f6dfb8", "#c99a66", { sky: "" })
          + d.g("cut", 230, 0, `<path d="M-150 100C-150 300 -110 340 0 340C110 340 150 300 150 100Z" fill="#5d646c"/><path d="M-134 112C-134 290 -100 324 0 324C100 324 134 290 134 112Z" fill="#fbe9c4"/><ellipse cy="100" rx="152" ry="16" fill="none" stroke="#8d949c" stroke-width="9"/>`)
          + d.g("lay1", 230, 0, `<path d="M-126 248H126C116 306 86 322 0 322C-86 322 -116 306 -126 248Z" fill="#e9a827"/>${d.text(0, 290, "Stores", { size: 28, w: 800 })}`, { c: "h" })
          + d.g("lay2", 230, 0, `<rect x="-132" y="180" width="264" height="66" rx="6" fill="#f4c04a" stroke="#c0392b" stroke-width="5"/>${d.text(0, 223, "Stores", { size: 28, w: 800 })}`, { c: "h" })
          + d.sign("x2", 514, 150, "Stores x 2", { fill: "#c0392b", ink: "#fff", size: 30 })
          + paper(d, "one", 436, 250, 116, 72, "One save", 19) + paper(d, "whole", 546, 340, 170, 96, "", 19) + d.g("wt", 546, 340, d.text(0, -6, "The whole job", { size: 21, w: 800 }) + d.text(0, 22, "again", { size: 21, w: 800 }), { c: "h" })
          + d.rule("Make save and retry the same size.", "Then a retry is harmless."),
        lines: [
          { say: "Here's the cause. The store sales were already saved. The second start added them again.", do: (s) => { s.show("lay1", "lay2", "x2"); s.on("lay2", "hop"); } },
          { by: "raghunandan", say: "The save was one step. The second start was the whole job.", do: (s) => { s.hide("x2"); s.show("one", "whole", "wt"); } },
          { by: "raghunandan", say: "Make the save and the retry the same size. Then a retry is harmless.", gap: 1.1, do: (s) => s.show("rule") } ] },
      { name: "The repair", draw: (d) => sys(d, "").replace(/class="h node /g, 'class="node ').replace(/class="node h"/g, 'class="node"')
          + d.g("fly", 0, 0, d.node("new", 244, 268, "Stores", { fill: "#ffd54a" }), { c: "slow" })
          + d.g("keys", 0, 0, d.text(392, 316, "🔑", { size: 26 }) + d.text(540, 316, "🔑", { size: 26 }), { c: "h" })
          + d.then("Again: stores x 2", "Again: the same number", 362),
        lines: [
          { say: "Now each slice is one job of its own. It replaces its slice, and never adds.", cap: "Now each slice is one job of its own. It replaces its slice, and never adds.", do: (s) => { s.move("fly", 148, 0); s.hide("sst"); } },
          { say: "Or use a merge: each sale has a key, and can't come in twice.", do: (s) => { s.show("keys", "before", "after"); } } ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A job may run twice.", "The result stays the same."], "So replace, and don't add.", "Taste the dal before you add salt!",
          pot(d, 105, 250, 0.5) + d.sign("salt", 105, 348, "Salt: yes", { c: "", fill: "#fff3c9" }) + d.g("spn", 0, 0, d.g("sp2", 175, 130, spoon, { s: 0.7 }), { c: "slow" })),
        lines: [
          { by: "raghunandan", say: "A job may run twice. The result stays the same.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "So replace, and don't add.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And please taste the dal before you add salt!", gap: 0.8, do: (s) => { s.show("l3"); s.move("spn", -48, 100); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.on("salt", "hop") } ] }
    ] };
})();
