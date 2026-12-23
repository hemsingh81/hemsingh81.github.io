/* The film of Chapter 25 of the AI Chronicles: six helpers and sixty-four stairs */
(() => {
  const T = window.LabFilm.people({
    malati: ["w67", "Malati, who plans a family trip", { style: "long", hair: "#1f1b1a", cloth: "#2f7f5c", shawl: "#7ab893", bindi: true, tired: true, skin: "#b97a4b" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const house = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-60" y="-84" width="120" height="84" fill="#f3d9a4"/><path d="M-72 -82L0 -128L72 -82Z" fill="#a8433a"/><rect x="-14" y="-48" width="28" height="48" rx="12" fill="#c23b32"/><g fill="#7a4b2a"><rect x="-46" y="-66" width="20" height="24" rx="8"/><rect x="26" y="-66" width="20" height="24" rx="8"/></g></g>`;
  const stairs = (x0, y0, n, w, h) => `<path d="M${x0} ${y0}${`h${w}v${h}`.repeat(n)}V${y0 + n * h + 20}H${x0}Z" fill="#c9ab82"/><path d="M${x0} ${y0}${`h${w}v${h}`.repeat(n)}" stroke="#8a6a48" stroke-width="3" fill="none"/>`;
  const parvati = (d, x, y, s = 1) => d.g("parvati", x, y, `<g transform="scale(${s})">${d.person("pv", 0, -36, { style: "knot", hair: "#f0f0f0", cloth: "#8a5b6f", shawl: "#f4ead2", bindi: true, skin: "#b57748", s: 0.75 })}<path d="M-36 -40V12H30" stroke="#39434f" stroke-width="8" fill="none" stroke-linecap="round"/><rect x="-32" y="-8" width="62" height="18" rx="6" fill="#8a5b6f"/><circle cx="-14" cy="24" r="28" fill="none" stroke="#39434f" stroke-width="7"/><circle cx="-14" cy="24" r="5" fill="#39434f"/><circle cx="34" cy="42" r="10" fill="none" stroke="#39434f" stroke-width="5"/></g>`);
  const bag = (x, y, col) => `<rect x="${x - 26}" y="${y - 36}" width="52" height="38" rx="8" fill="${col}"/><path d="M${x - 10} ${y - 36}v-9h20v9" stroke="#4a2c17" stroke-width="4" fill="none"/>`;
  const suitcase = (d, x, y, s, label = "") => d.g("case", x, y, `<rect x="-70" y="-44" width="140" height="94" rx="12" fill="#8a5a33"/><path d="M-24 -44v-18q0 -8 8 -8h32q8 0 8 8v18" stroke="#5f3a1f" stroke-width="9" fill="none"/><path d="M-40 -44V50M40 -44V50" stroke="#6f4526" stroke-width="9"/>${d.g("tag", 0, -54, `<path d="M0 0L-6 24" stroke="#d9d0b4" stroke-width="3"/>${label ? `<rect x="-86" y="18" width="164" height="40" rx="7" fill="#fff6df" stroke="#8a6a3a" stroke-width="3"/>${d.text(-4, 45, label, { size: 18, w: 800 })}` : `<rect x="-26" y="18" width="40" height="28" rx="5" fill="#fff6df" stroke="#8a6a3a" stroke-width="2"/><path d="M-18 28h24M-18 36h18" stroke="#b0a78e" stroke-width="3"/>`}`)}`, { s });
  const HELP = ["Plan", "Train", "Hotel", "Food", "Money", "Booking"];
  const hat = `<path d="M-20 -26H20L12 -46H-12Z" fill="#e2703a"/><rect x="-26" y="-28" width="52" height="7" rx="3" fill="#a8433a"/>`;
  const helper = (d, id, x, y, name, c = "h") => d.g(id, x, y, `${hat}<rect x="-46" y="-20" width="92" height="50" rx="12" fill="#f4f7fb" stroke="#0003"/>${d.text(0, 11, name, { size: 17, w: 800 })}`, { c });
  const trip = (d) => d.system({ plan: [1, 2, "Plan", "", { c: "h" }], train: [2, 2, "Train", "", { c: "h" }], hotel: [3, 2, "Hotel", "", { c: "h" }], food: [1, 4, "Food", "", { c: "h" }], money: [2, 4, "Money", "", { c: "h" }], booking: [3, 4, "Booking", "", { c: "h" }] },
    ["plan>train", "train>hotel", "food>money", "money>booking", "hotel>food"],
    `${[92, 244, 396].flatMap((x, k) => [[x, 158, HELP[k]], [x, 334, HELP[k + 3]]]).map(([x, y, n]) => d.g("h" + n, x, y - 3, hat, { c: "h" })).join("")}${d.bubble("kind", 500, 250, "A friendly note", { fill: "#fff" })}`);
  const row = (d, extra) => `${d.grid()}<path d="M60 200H580" stroke="#ffffff55" stroke-width="4" stroke-dasharray="8 8"/>${HELP.map((n, k) => helper(d, "r" + k, 60 + k * 104, 200, n, "")).join("")}${extra}`;
  const tick = (x, y) => `<circle cx="${x}" cy="${y}" r="15" fill="#35c46a"/><path d="M${x - 7} ${y}l5 6 10 -12" stroke="#fff" stroke-width="4" fill="none"/>`;

  window.LabFilm.films["aic-c25"] = { title: "Six helpers and sixty-four stairs", cast: { ...T },
    scenes: [
      { name: "The stairs", draw: (d) => `<rect width="640" height="400" fill="#f7cfc0"/><rect y="120" width="640" height="90" fill="#fbe3cb"/><circle cx="110" cy="190" r="34" fill="#ffd98a"/><path d="M0 210H640V400H0Z" fill="#8fb7c9"/><path d="M40 244h90M180 270h70M60 296h60" stroke="#fff8" stroke-width="4"/>
          ${stairs(520, 150, 1, 120, 250)}<path d="M180 370${"v-11h17".repeat(20)}H640V400H180Z" fill="#c9ab82" stroke="#8a6a48" stroke-width="2"/>
          ${house(570, 152)}<path d="M0 362H200V400H0Z" fill="#b99a74"/>
          ${parvati(d, 84, 332, 0.8)}${bag(150, 382, "#8a5a33")}${bag(204, 388, "#4f7a55")}${bag(38, 390, "#94485f")}
          ${d.text(250, 56, "Six helpers", { size: 40, w: 800, fill: "#4a2c3a", id: "t1" })}${d.text(250, 102, "and sixty-four stairs", { size: 32, w: 800, fill: "#9a3a22", id: "t2" })}`,
        lines: [
          { say: "A family arrives at a beautiful house. There's only one small problem.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.cam(); } },
        ] },
      { name: "The wish", draw: (d) => `<rect width="640" height="400" fill="#f7d9c6"/><path d="M0 320H640V400H0Z" fill="#b99a74"/>${stairs(360, 120, 7, 42, 29)}
          ${d.who("malati", 130, 240, 1.2)}<path d="M80 312L76 390M180 312L184 390" stroke="#2f7f5c" stroke-width="0"/><path d="M76 310H184L200 390H60Z" fill="#2f7f5c"/>
          ${parvati(d, 290, 340, 1.05)}${bag(402, 390, "#8a5a33")}${bag(462, 390, "#4f7a55")}${bag(522, 390, "#94485f")}
          ${d.phone("ph", 500, 160, `${d.text(0, -8, "\"No stairs,", { size: 16, w: 800 })}${d.text(0, 18, "please\"", { size: 16, w: 800 })}`, { c: "h" })}
          ${d.num("n64", 440, 100, "64", "stairs", { c: "h" })}
          ${d.g("six", 0, 0, `<rect width="640" height="400" fill="#1d3550"/>` + HELP.map((n, k) => { const x = 66 + k * 102; return `${helper(d, "w" + k, x, 236, n, "")}<rect x="${x - 45}" y="150" width="90" height="30" rx="9" fill="#35c46a"/>${d.text(x, 171, "Success", { size: 17, w: 800, fill: "#fff" })}`; }).join(""), { c: "h" })}`,
        lines: [
          { by: "malati", say: "I wrote it in my first message. My mother uses a wheelchair, so no stairs, please!", gap: 0.8, do: (s) => s.show("ph") },
          { say: "Before the door, there are sixty-four stairs.", cap: "Before the door, there are 64 stairs.", gap: 0.9, do: (s) => { s.hide("ph"); s.show("n64"); } },
          { say: "And six computer helpers all report the same word: success.", cap: "And 6 computer helpers all report the same word: success.", gap: 0.9, do: (s) => { s.hide("n64", "malati", "parvati"); s.show("six"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${d.who("vaidehi", 130, 262, 1.25)}${d.who("sulochana", 510, 262, 1.25)}${d.table()}
          ${suitcase(d, 320, 286, 0.95)}
          ${d.g("book", 510, 344, `<rect x="-78" y="-38" width="156" height="86" rx="8" fill="#a8433a"/><rect x="-70" y="-32" width="140" height="74" rx="4" fill="#fffdf6"/>${d.g("marks", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => d.text(-36 + (k % 3) * 36, -4 + Math.floor(k / 3) * 30, "97", { size: 20, w: 800 })).join(""), { c: "h" })}`)}
          ${d.num("pct", 320, 80, "97%", "good", { c: "h" })}`,
        lines: [
          { by: "sulochana", say: "I examined all six. Ninety-seven of a hundred. Each one!", cap: "I examined all 6. 97 of 100. Each one!", gap: 0.8, do: (s) => { s.show("marks"); s.cam(420, 250, 1.18); } },
          { by: "vaidehi", say: "Then the whole team is ninety-seven percent good!", cap: "Then the whole team is 97% good!", gap: 0.8, do: (s) => { s.cam(); s.show("pct"); } },
          { say: "Six good helpers, and a clear message. So where did the wheelchair go?", gap: 1, do: (s) => { s.hide("pct", "book"); s.cam(320, 260, 1.3); s.move("tag", 6, -6, 1.15); } },
        ] },
      { name: "How the trip is planned", draw: trip,
        lines: [
          { say: "The first helper makes a plan. The next ones find the train, the hotel and the food.", do: (s) => { s.show("plan", "train", "hotel", "food", "hPlan", "hTrain", "hHotel", "hFood"); s.send([[92, 158], [396, 158], [92, 334]], { t: "note", fill: "#fff6df", wait: 900, ms: 1400 }); } },
          { say: "One counts the money, and one pays. Each writes a friendly note for the next.", gap: 0.8, do: (s) => { s.show("money", "booking", "hMoney", "hBooking", "kind"); s.send([[92, 334], [396, 334]], { t: "note", fill: "#fff6df", wait: 800, ms: 1300 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["vaidehi", "sahadev", "abhimanyu", "indrani"], { tea: false, extra: `
          ${suitcase(d, 320, 352, 0.6)}
          ${d.sign("charm", 160, 80, "64 charming steps", { size: 24, fill: "#fff6df" })}
          ${d.g("papers", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => { const x = 140 + k * 72; return `<rect x="${x - 26}" y="50" width="52" height="66" rx="5" fill="#fffdf6" stroke="#b9a87a"/>${tick(x, 84)}`; }).join(""), { c: "h" })}
          ${d.g("whisper", 92, 96, `<rect x="-62" y="-22" width="124" height="44" rx="20" fill="#fff"/>${d.text(0, 7, "psst …", { size: 20, w: 700 })}`, { c: "h" })}
          ${d.who("kamlesh", 800, 262, 0.95)}
          ${d.bubble("sun", 540, 62, "Sun. Cheap.", { fill: "#fff" })}` }),
        lines: [
          { by: "vaidehi", say: "Can't the hotel helper read?", gap: 0.8, do: (s) => { s.show("charm"); s.cam(200, 200, 1.3); } },
          { by: "sahadev", say: "Every student passed. But the class failed.", gap: 0.8, do: (s) => { s.hide("charm"); s.show("papers"); s.cam(290, 190, 1.2); } },
          { by: "indrani", say: "Let's play it. I whisper the message. Everybody passes on a short, friendly summary.", do: (s) => { s.hide("papers"); s.cam(); s.show("whisper"); s.move("whisper", 452, 0); } },
          { by: "kamlesh", say: "I heard this: a nice old lady wants the sun. It must be cheap.", gap: 0.8, do: (s) => { s.hide("whisper"); s.move("kamlesh", -185, 0); s.show("sun"); } },
          { by: "abhimanyu", say: "So where did \"no stairs\" go?", gap: 1, do: (s) => { s.hide("sun"); s.cam(390, 210, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, and tonight 100 more plans go out"),
        lines: [
          { say: "Now you. The wish was in the message, but not in the plan. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Put the family's needs into one shared record. A person checks each plan against the first message" },
            { l: "B", t: "Add a seventh helper that checks the other six" },
            { l: "C", t: "Tell the hotel helper: \"Always think about stairs\"" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The record is a small table with the family's own words. And at last, somebody looks at the whole trip.",
            B: "It gets the same friendly note. So it only says: beautiful! A is better: one shared record with the family's own words.",
            C: "Next week, a nut allergy gets lost at the food. A is better: one shared record with the family's own words." } },
        ] },
      { name: "The cause", draw: (d) => row(d, `
          ${d.g("label", 60, 260, `<rect x="-52" y="-20" width="104" height="40" rx="8" fill="#ffd54a"/>${d.text(0, 7, "No stairs", { size: 18, w: 800 })}`)}
          ${d.g("done", 164, 260, `<rect x="-60" y="-20" width="120" height="40" rx="8" fill="#fffdf6"/>${d.text(0, 7, "All arranged", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("rail", 164, 94, `<rect x="-58" y="-26" width="116" height="52" rx="12" fill="#3d6f8e"/><g fill="#cfe8f5"><rect x="-46" y="-16" width="26" height="18"/><rect x="-10" y="-16" width="26" height="18"/></g><path d="M22 6H50M26 6v10M46 6v10" stroke="#fff" stroke-width="5"/><circle cx="-34" cy="28" r="9" fill="#222"/><circle cx="34" cy="28" r="9" fill="#222"/>${tick(58, -28)}`, { c: "h" })}
          ${d.g("home", 0, 0, `${stairs(268, 290, 5, 26, 16)}${house(430, 372, 0.7)}`, { c: "h" })}
          ${d.rule("A need isn't done after one step.", "It belongs to the whole trip.")}`),
        lines: [
          { say: "The first helper writes it down correctly: no stairs.", gap: 0.8, do: (s) => s.move("label", 104, 0) },
          { say: "The train helper books a low bed, and help at the station. Very good!", gap: 0.8, do: (s) => { s.show("rail"); s.cam(320, 185, 1.03); } },
          { say: "Then it writes: all special needs arranged. That was true for the train.", gap: 0.8, do: (s) => { s.hide("label"); s.show("done"); s.cam(320, 215, 1.03); } },
          { say: "The hotel helper reads it, and picks the prettiest house.", gap: 0.8, do: (s) => { s.hide("rail"); s.move("done", 104, 0); s.cam(); s.show("home"); } },
          { say: "A need isn't finished after one step. It belongs to the whole trip.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ train: [1, 1, "Train finder", "", { c: "h" }], lead: [2.5, 1, "Trip lead", "", { c: "h" }], hotel: [4, 1, "Hotel finder", "", { c: "h" }], last: [2.5, 4, "Last check", "", { c: "h" }] },
          ["lead>train", "lead>hotel"],
          `${d.g("needs", 320, 228, `<rect x="-150" y="-70" width="300" height="140" rx="14" fill="#ffd54a"/>${d.text(0, -38, "Needs", { size: 24, w: 800 })}${d.g("wish", 0, 2, `<rect x="-132" y="-24" width="264" height="42" rx="8" fill="#fffdf6"/>${d.text(0, 4, "\"No stairs, please\"", { size: 20, w: 800 })}`, { c: "h" })}${d.g("proof", 0, 46, `${d.text(-88, 7, "Train: yes", { size: 17, w: 800 })}${tick(-28, 0)}${d.text(52, 7, "Hotel: 0 steps", { size: 17, w: 800 })}${tick(130, 0)}`, { c: "h" })}`, { c: "h" })}`)}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 110, 420, [["Before: 216", 216, "216", "#ff9f8f"], ["Now: 297", 297, "297", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 200, "Somebody looks after the table", { size: 30, fill: "#ffd54a" })}`,
        lines: [
          { say: "Now there's one leader, and two finders. The rest is simple code.", do: (s) => s.show("lead", "train", "hotel", "last") },
          { say: "The needs stay in the family's own words. Every part must answer, with proof.", gap: 0.8, do: (s) => { s.show("needs", "wish", "proof"); s.cam(320, 220, 1.04); } },
          { say: "Before, two hundred and sixteen of three hundred plans were complete. Now it's two hundred and ninety-seven.", cap: "Before, 216 of 300 plans were complete. Now it's 297.", gap: 0.8, do: (s) => { s.cam(); s.hide("lead", "train", "hotel", "last", "needs"); s.show("cmp"); } },
          { say: "The price: a person must keep the table of needs up to date.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "The customer buys one trip.", "Tie the need to the work.", "Zero stairs.", `
          ${d.g("sunrise", 104, 250, `<circle r="62" fill="#f7a85a"/><g stroke="#f7a85a" stroke-width="6" stroke-linecap="round"><path d="M-84 -20l-14 -4M-60 -62l-10 -12M0 -82V-98M60 -62l10 -12M84 -20l14 -4"/></g>`, { c: "h" })}
          ${suitcase(d, 108, 268, 1, "Medicine inside")}${d.g("glow", 104, 252, `<rect x="-90" y="-24" width="172" height="52" rx="10" fill="none" stroke="#e8a33d" stroke-width="6"/>`, { c: "h" })}`),
        lines: [
          { by: "madhavan", say: "You marked six students. The customer buys one trip.", gap: 0.7, do: (s) => s.show("l1") },
          { by: "indrani", say: "My father never told people what was in his suitcase. He tied a label to it.", gap: 0.8, do: (s) => s.show("l2", "glow") },
          { by: "malati", say: "We have a house with a ramp now. My mother saw the sun come up!", gap: 0.9, do: (s) => { s.hide("glow"); s.show("l3", "sunrise"); s.move("sunrise", 0, -60); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
