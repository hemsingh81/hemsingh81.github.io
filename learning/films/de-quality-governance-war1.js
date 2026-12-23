/* War story film: the dog that barked at every aunt, the price gate that cried wolf */
(() => {
  const T = window.LabFilm.people({});
  const THREE = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), THREE, { extra: d.kettle() + extra });
  const dog = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<ellipse cx="0" cy="4" rx="96" ry="10" fill="#0003"/>
    <g class="tail"><path d="M58 -40C104 -50 100 -96 84 -108" stroke="#b9772f" stroke-width="18" fill="none" stroke-linecap="round"/></g>
    <path d="M-58 0C-70 -60 -40 -92 0 -92C50 -92 80 -50 68 0Z" fill="#d8933f"/><path d="M-30 0C-34 -36 -22 -54 -2 -54C18 -54 28 -36 24 0Z" fill="#f6dfb8"/>
    <path d="M-44 0h28M14 0h28" stroke="#b9772f" stroke-width="16" stroke-linecap="round"/>
    <circle cx="-6" cy="-116" r="54" fill="#d8933f"/><path d="M-52 -146C-92 -140 -88 -86 -62 -82C-48 -90 -40 -124 -30 -156ZM40 -146C80 -140 76 -86 50 -82C36 -90 28 -124 18 -156Z" fill="#8a5427"/>
    <ellipse cx="-6" cy="-96" rx="30" ry="24" fill="#f6dfb8"/><circle cx="-25" cy="-128" r="8" fill="#fff"/><circle cx="13" cy="-128" r="8" fill="#fff"/><circle cx="-24" cy="-127" r="4.5" fill="#1d1a19"/><circle cx="14" cy="-127" r="4.5" fill="#1d1a19"/>
    <ellipse cx="-6" cy="-106" rx="12" ry="8" fill="#2a1d18"/><path d="M-22 -90q16 12 32 0" stroke="#2a1d18" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-13 -84q7 22 14 0z" fill="#e5707a"/>
    <path d="M-38 -68Q-6 -52 28 -68" stroke="#c0392b" stroke-width="9" fill="none"/>`, { s, c });
  const box = (d) => `<rect x="-34" y="-22" width="68" height="40" rx="5" fill="#d9457a"/><rect x="-6" y="-22" width="12" height="40" fill="#ffd54a"/><g fill="#f2a93b" stroke="#c97a12"><circle cx="-18" cy="-27" r="9"/><circle cx="2" cy="-30" r="9"/><circle cx="21" cy="-27" r="9"/></g>`;
  const aunt = (d, x, y, s, id = "aunt") => d.person(id, x, y, { style: "bun", hair: "#4a3b36", cloth: "#2f8f5b", shawl: "#8fd18f", bindi: true, skin: "#bd8050", glasses: true, s });
  const sweets = (d, id, x, y, c = "slow") => d.g(id + "w", 0, 0, d.g(id, x, y, box(d)), { c });
  const gate = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<g stroke="#f6e7cf" stroke-width="12" stroke-linecap="round">${[-60, -30, 0, 30, 60].map((k) => `<path d="M${k} 0V-86"/>`).join("")}</g><path d="M-68 -22H68M-68 -66H68" stroke="#d8b98a" stroke-width="10"/><path d="M-76 6V-96M76 6V-96" stroke="#7a4b2a" stroke-width="14" stroke-linecap="round"/>`, { s, c });
  const house = `<rect width="640" height="400" fill="#bfe0f2"/><path d="M0 290H640V400H0Z" fill="#8fc46a"/><path d="M26 292V170L120 128L214 170V292Z" fill="#f3d9a8"/><path d="M16 172L120 118L224 172" stroke="#b9543f" stroke-width="16" fill="none" stroke-linejoin="round"/><rect x="88" y="208" width="64" height="84" rx="6" fill="#7a4b2a"/><circle cx="140" cy="252" r="5" fill="#ffd54a"/>`;
  const tag = (d, id, x, y, t, c = "h") => d.g(id, x, y, `<path d="M-34 -18H20L38 0L20 18H-34Z" fill="#fff3c9" stroke="#b0812f" stroke-width="3"/><circle cx="22" r="4" fill="#b0812f"/>${d.text(-8, 7, t, { size: 19, w: 800 })}`, { c });
  const office = (d, evening) => d.room(evening ? "#e8c9a8" : "#e3e8ea", evening ? "#a8796a" : "#b9c2c6", { sky: evening ? "#f2a36b" : "#bfe0f2" });
  const cal = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<rect x="-44" y="-44" width="88" height="88" rx="7" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><rect x="-44" y="-44" width="88" height="24" rx="7" fill="#c0392b"/><g fill="#b9c2c6">${[0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => `<rect x="${-34 + k * 19}" y="${-12 + r * 17}" width="11" height="10"/>`).join("")).join("")}</g><rect x="4" y="5" width="11" height="10" fill="#c0392b"/>`, { s, c });
  const lampGate = (d, x, y, s = 1) => gate(d, "gate", x, y, s) + d.lamp("lmp", x, y - 104 * s, true, 14 * s);
  const bx = (d, id, x) => d.g(id + "w", 0, 0, d.g(id, x, 300, `<rect x="-28" y="-26" width="56" height="52" rx="6" fill="#d8a566" stroke="#8a5a35" stroke-width="3"/><path d="M-28 -6H28" stroke="#8a5a35" stroke-width="3"/>`), { c: "h slow" });
  const tick = (d, id, x) => d.g(id, x, 300, `<circle r="19" fill="#2f9e5b"/><path d="M-10 0l7 8l13 -15" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const coat = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-22 -70L-52 -52L-66 30L-44 36L-36 -18L-40 70H40L36 -18L44 36L66 30L52 -52L22 -70L0 -50Z" fill="#46698a" stroke="#2a4560" stroke-width="3" stroke-linejoin="round"/><path d="M0 -50V70" stroke="#2a4560" stroke-width="3"/><g fill="#ffd54a"><circle cx="9" cy="-26" r="4"/><circle cx="9" cy="0" r="4"/><circle cx="9" cy="26" r="4"/></g>`, { s });
  const sys = (d, extra = "", cal = false) => d.system({ ...(cal ? { cal: [2.5, 1, "Calendar", "📅", { c: "h" }] } : {}), np: [1, 2.3, "New prices", "", cal ? {} : { c: "h" }], pg: [2.5, 2.3, "Price gate", "🚧", cal ? {} : { c: "h" }], shop: [4, 2.3, "Shop", "🛒", cal ? {} : { c: "h" }] },
    cal ? ["cal>pg", "np>pg", "pg>shop"] : ["np>pg", "pg>shop"], extra);

  window.LabFilm.films["de-quality-governance-war1"] = { title: "The dog that barked at every aunt", cast: { ...T },
    scenes: [
      { name: "The dog", draw: (d) => house + `<rect width="640" height="124" fill="#2f4a5e"/>` + d.title("The dog that barked", "at every aunt", 52)
          + aunt(d, 440, 310, 0.8, "a2") + aunt(d, 594, 310, 0.8, "a3") + aunt(d, 516, 326, 0.92) + sweets(d, "sw", 516, 356) + d.table(372, "#6f9e52") + dog(d, "dog", 260, 368, 1.12)
          + d.bubble("woof", 150, 172, "Woof!", { fill: "#fff", w: 100 }),
        lines: [ { say: "This dog guards the house very well. Today it stopped three aunts and their sweets.", gap: 0.8, do: (s) => { s.show("woof"); s.on("dog", "hop"); } } ] },
      { name: "At the stall", auto: true, draw: (d) => stall(d, d.g("tags", 320, 362, [0, 1, 2, 3].map((k) => `<rect x="${-46 + k * 3}" y="${-k * 9}" width="86" height="24" rx="4" fill="#fff3c9" stroke="#b0812f" stroke-width="2"/>`).join("") + d.text(5, -9, "₹ new", { size: 17, w: 800 }), { c: "h" })
          + d.sign("batch", 130, 92, "One batch", { size: 24 }) + gate(d, "sg", 320, 388, 0.72, "h")),
        lines: [
          { by: "raghunandan", say: "It was at a shop with many products. New prices came in batches.", do: (s) => { s.show("tags", "batch"); s.look("raghunandan", 1.15); } },
          { by: "raghunandan", say: "So they built a gate. It holds each batch that looks strange.", do: (s) => { s.hide("batch"); s.cam(); s.show("sg"); } },
          { by: "phoolchand", say: "A guard dog for prices!", gap: 0.8, do: (s) => { s.look("phoolchand", 1.35); s.on("phoolchand", "hop"); } } ] },
      { name: "The first week", draw: (d) => office(d) + cal(d, "wcal", 90, 100, 1.3) + d.table(332)
          + d.who("sid", 468, 268, 0.95) + d.who("kadambari", 578, 268, 0.95) + d.table(332) + lampGate(d, 300, 330, 1.05)
          + bx(d, "b1", 60) + bx(d, "b2", 60) + bx(d, "b3", 60) + tick(d, "t1", 80) + tick(d, "t2", 140) + tick(d, "t3", 200)
          + d.bubble("off", 500, 112, "Turn it off?", { fill: "#fff" }),
        lines: [
          { say: "In the first week, the gate held three batches. And all three were fine!", cap: "In the first week, the gate held 3 batches. And all 3 were fine!", gap: 0.8, do: (s) => { s.show("b1w", "b2w", "b3w"); s.move("b3", 140, 0); s.move("b2", 80, 0); s.move("b1", 20, 0); s.show("t1", "t2", "t3"); } },
          { say: "The sales team was tired of it. Can we please turn it off?", gap: 0.8, do: (s) => { s.show("off"); s.cam(430, 210, 1.25); } } ] },
      { name: "How it works", draw: (d) => sys(d, coat(d, "coat", 100, 312, 0.85) + d.g("labels", 0, 0, tag(d, "lab1", 188, 290, "Usual", "") + tag(d, "lab2", 188, 340, "Today", ""), { c: "h" })
          + d.bars("bb", 290, 262, 300, [["Usual", 100, "", "#8fc1ff"], ["Today", 50, "half", "#ffd166"]]) + d.sign("half", 320, 70, "Half the price, and right?", { fill: "#ffd54a", size: 26 })),
        lines: [
          { say: "The gate looks at the middle price of each group.", do: (s) => { s.show("np", "pg", "shop"); s.go("np", "pg", { t: "prices", wait: 500 }); } },
          { say: "The middle price of winter coats was suddenly half. The gate said: strange!", do: (s) => { s.show("labels", "bb"); s.on("pg", "hot"); s.on("pg", "shake"); } },
          { say: "But the new price was right. So what did the gate not know?", gap: 0.8, do: (s) => s.show("half") } ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, d.g("lazy", 0, 0, dog(d, "sdog", 424, 396, 0.52), { c: "h" })),
        lines: [
          { by: "jyotsna", say: "The gate is too strict. Let's allow more, every day." },
          { by: "raghunandan", say: "Then a really wrong price can walk in too." },
          { by: "phoolchand", say: "My dog barks at my aunts too. So before a festival, I tell him: aunts are coming!", gap: 0.8, do: (s) => { s.show("lazy"); s.cam(450, 290, 1.35); } } ] },
      { name: "You decide", draw: (d) => office(d, true) + d.table(330, "#8a5a3c") + lampGate(d, 320, 328, 1.2) + d.sign("three", 320, 82, "Three false alarms", { c: "", size: 30, fill: "#ffd54a" }),
        lines: [
          { say: "Now you. The gate stops good prices. What do you do?", gap: 0.8, ask: [{ l: "A", t: "Turn the rule off" }, { l: "B", t: "Allow big changes every day" }, { l: "C", t: "Give the gate a calendar" }] },
          { best: "C", say: "", gap: 0.7, answers: { A: "Quiet at last! But everybody still believes that somebody is watching. C is better: tell the gate about the sales.", B: "The false alarms stop. But a wrong price can pass on a normal day. C is better: tell the gate about the sales.", C: "Good choice! On sale days it allows more. On all other days it looks as closely as before." } } ] },
      { name: "The cause", draw: (d) => office(d, false).replace(/#e3e8ea/, "#e6ddd0") + d.table(336)
          + d.g("win", 180, 196, `<rect x="-138" y="-120" width="276" height="250" rx="10" fill="#9fb3c4" stroke="#7a4b2a" stroke-width="10"/>`)
          + d.g("light", 180, 196, `<rect x="-132" y="-114" width="264" height="238" rx="6" fill="#fff3c9"/>`, { c: "h" })
          + coat(d, "coat", 180, 196, 1.15) + d.g("cl", 0, 0, d.sign("clear", 180, 100, "Clearance", { c: "", fill: "#c0392b", ink: "#fff", size: 24 }))
          + d.sign("wsale", 180, 300, "Winter coats: sale", { fill: "#c0392b", ink: "#fff", size: 23 })
          + d.who("sid", 398, 262, 0.9) + d.who("kadambari", 486, 262, 0.9) + lampGate(d, 570, 334, 0.75)
          + d.g("nail", 570, 296, `<circle r="8" fill="#33495c"/><circle r="17" fill="none" stroke="#c0392b" stroke-width="4" stroke-dasharray="6 5"/>`, { c: "h" })
          + cal(d, "pcal", 440, 110, 1.1, "h") + d.rule("A rule must know the shop's real life.", "If not, somebody turns it off."),
        lines: [
          { say: "It was a clearance sale. The shop really did sell its winter coats for less.", do: (s) => { s.show("light", "wsale"); } },
          { by: "raghunandan", say: "The people knew it. The gate didn't.", do: (s) => { s.show("pcal", "nail"); s.cam(380, 200, 1.04); } },
          { by: "raghunandan", say: "A rule must know the real life of the shop. If not, somebody turns it off.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } } ] },
      { name: "The repair", draw: (d) => sys(d, d.then("3 false alarms", "Sale days: more room", 345), true),
        lines: [
          { say: "Now big sales are written into a calendar, before they start. Up or down, and how much.", do: (s) => { s.show("cal"); s.go("cal", "pg", { t: "Coats: down, half", wait: 1200, ms: 2000 }); } },
          { say: "The gate allows more, but only for these products and these days.", do: (s) => { s.show("before", "after"); s.go("np", "pg", { t: "prices" }); s.go("pg", "shop", { t: "prices", wait: 1400 }); } } ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A rule that's turned off", "is worse than none."], "So tell your rules what is planned.", "And tell the dog about the aunts!",
          dog(d, "ldog", 92, 316, 0.9) + cal(d, "ncal", 87, 268, 0.34) + sweets(d, "sw", 190, 366)),
        lines: [
          { by: "raghunandan", say: "A rule that's turned off is worse than none. Everybody still trusts it.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "So tell your rules what is planned.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And tell the dog about the aunts. He likes sweets too!", gap: 0.8, do: (s) => { s.show("l3"); s.move("sw", -45, -40); s.on("ldog", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.on("ldog", "hop") } ] }
    ] };
})();
