/* War story film: one full partition behind a low average (one long queue, many bored ticket sellers) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const X = [72, 196, 320, 444, 568];
  const CAP = `<path d="M-36 -86C-36 -124 36 -124 36 -86C20 -94 -20 -94 -36 -86Z" fill="#2d5fb0"/><path d="M-38 -87C-16 -98 16 -98 38 -87L40 -80C16 -90 -16 -90 -40 -80Z" fill="#1d3f7d"/>`;
  const SELL = [["short", "#1f1b1a", "#b97a4b"], ["side", "#2a211d", "#a96b3d"], ["short", "#3a302b", "#c58a5a"], ["side", "#1f1b1a", "#94592f"], ["short", "#a8a29c", "#bd8050"]];
  // A seller with a blue cap; yawn: a big open mouth and closed eyes
  const seller = (d, id, x, y, k, s, yawn) => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: SELL[k][0], hair: SELL[k][1], skin: SELL[k][2], cloth: "#3f6ea8", trim: "#ffd54a", tired: yawn })}${CAP}${yawn ? `<ellipse cy="-45" rx="9" ry="12" fill="#571d1a" stroke="#a4483c" stroke-width="2"/>` : ""}`, { s });
  const booth = (d, x, k, yawn) => `<rect x="${x - 56}" y="150" width="112" height="112" rx="8" fill="#f3e2c4"/>${seller(d, "s" + k, x, 232, k, 0.6, yawn)}<rect x="${x - 58}" y="248" width="116" height="62" rx="6" fill="#8a5a35"/><rect x="${x - 58}" y="248" width="116" height="10" fill="#c98a4a"/><rect x="${x - 58}" y="142" width="116" height="18" rx="6" fill="#b9543f"/>`;
  const hall = (wall = "#3d4a6b", floor = "#b7a58c") => `<rect width="640" height="400" fill="${wall}"/><path d="M0 310H640V400H0Z" fill="${floor}"/>`;
  const counters = (d, yawn) => X.map((x, k) => booth(d, x, k, yawn && k !== 2)).join("");
  const Q = [["plait", "#a5366f", "#bd8050"], ["short", "#c2572b", "#a96b3d"], ["bob", "#2f8f6b", "#c58a5a"], ["side", "#7a6a35", "#94592f"], ["long", "#d08a3a", "#b97a4b"], ["curly", "#59616d", "#bd8050"]];
  const PLACE = [[320, 326], [272, 336], [224, 346], [176, 356], [128, 364], [80, 370]];
  const waiting = (d, id, k, c = "") => d.person(id, ...PLACE[k], { style: Q[k][0], cloth: Q[k][1], skin: Q[k][2], s: 0.52, c });
  const boat = `<path d="M-26 0H26L16 14H-16Z" fill="#fff" stroke="#8793a0" stroke-width="2" stroke-linejoin="round"/><path d="M0 -26L18 -2H-14Z" fill="#eef4fa" stroke="#8793a0" stroke-width="2" stroke-linejoin="round"/>`;
  const plant = `<path d="M572 300h44l-7 42h-30z" fill="#b9633f"/><path d="M594 300C560 280 562 240 574 232C590 250 596 272 594 300C596 260 606 226 626 222C632 252 618 284 594 300C610 280 628 272 636 278C632 296 614 302 594 300" fill="#4f7a55"/>`;
  const parts = (d, hide) => ({ shops: [1, 2.3, "Shops", "", { c: hide }], p1: [4, 1.4, "Part 1", "", { c: hide }], p2: [4, 3.2, "Part 2", "", { c: hide }] });

  window.LabFilm.films["db-cosmos-partitioning-war1"] = { title: "One long queue and many sleepy counters", cast: { ...T },
    scenes: [
      { name: "The counters", draw: (d) => `${hall()}${counters(d, true)}
          ${[0, 1, 2].map((k) => waiting(d, "w" + k, k)).join("")}${[3, 4, 5].map((k) => waiting(d, "w" + k, k, "h")).join("")}
          ${d.g("boat", 444, 254, boat, { c: "h" })}
          ${d.title("One long queue", "and many sleepy counters")}`,
        lines: [
          { say: "Five ticket counters are open. Four sellers are bored. So why do these people wait?", gap: 0.9, do: (s) => { s.show("w3", "w4", "w5", "boat"); } },
        ] },
      { name: "At the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: `${d.kettle()}${d.g("pour", 452, 270, `<g transform="rotate(-28)"><path d="M-22 14Q-28 -18 0 -20Q28 -18 22 14Z" fill="#b9bfc6"/><path d="M-20 -2L-42 -14l5 -6L-17 -12Z" fill="#a5acb4"/><path d="M-13 -20Q0 -42 13 -20" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-38 -4Q-46 18 -42 68" stroke="#a85f2c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-53 66h22l-3 26h-16z" fill="#fff"/><path d="M-50 76h16l-2 14h-12z" fill="#a85f2c"/>`, { c: "h" })}${d.sign("many", 170, 88, ["Many merchants,", "one database"], { fill: "#fff1cf" })}${d.sign("wait", 205, 92, "429: please wait", { fill: "#22303c", ink: "#ffd54a", size: 24 })}` }),
        lines: [
          { by: "raghunandan", say: "It was at a shop platform, where many merchants sell. Their database is called Cosmos DB.", gap: 0.5, do: (s) => s.show("many") },
          { by: "raghunandan", say: "You buy speed there, in request units per second. If you ask for more, it says: too many, please wait.", gap: 0.6, do: (s) => { s.hide("many"); s.show("wait"); } },
          { by: "phoolchand", say: "A polite machine!", gap: 0.8, do: (s) => { s.hide("kettle", "wait"); s.show("pour"); s.look("phoolchand", 1.35); } },
        ] },
      { name: "The strange number", draw: (d) => `${d.room("#e3e7ee", "#b9c2d0", { sky: "", extra: plant })}
          <rect x="150" y="44" width="340" height="206" rx="12" fill="#39434f"/><rect x="162" y="56" width="316" height="182" rx="6" fill="#16283c"/>
          <path d="M0 300H260V322H0Z" fill="#a8743f"/><path d="M24 322V400M236 322V400" stroke="#7a4b2a" stroke-width="12"/>
          ${d.laptop("lap", 122, 262, `<path d="M-70 -30h90M-70 -6h60M-70 18h110" stroke="#7df0a8" stroke-width="7" stroke-linecap="round"/>`, { s: 0.6 })}
          ${d.g("cards", 0, 0, [[212, 92], [316, 130], [240, 176], [370, 84], [396, 178]].map(([x, y]) => `<rect x="${x - 36}" y="${y - 22}" width="72" height="44" rx="8" fill="#ffc1b8"/>${d.text(x, y + 9, "429", { size: 24, w: 800, fill: "#7a1f14" })}`).join(""), { c: "h" })}
          ${d.g("use", 320, 146, `${d.text(0, 14, "18%", { size: 84, w: 800, fill: "#a9ecc4" })}${d.text(0, 62, "in use", { size: 30, w: 700, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { say: "One day, many requests got this answer: please wait.", gap: 0.6, do: (s) => { s.show("cards"); s.move("cards", 14, 12); } },
          { say: "But the screen said: only eighteen percent is in use.", cap: "But the screen said: only 18% is in use.", gap: 0.9, do: (s) => { s.hide("cards"); s.show("use"); s.cam(320, 170, 1.25); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ ...parts(d, "h"), key: [2.4, 2.3, "Merchant key", "", { w: 156, c: "h" }] }, ["shops>key", "key>p1", "key>p2"],
          d.sign("q", 320, 346, "18% used. Why wait?", { fill: "#ffd54a", size: 26 })),
        lines: [
          { say: "The database shares the data out over several parts.", gap: 0.5, do: (s) => s.show("shops", "p1", "p2") },
          { say: "The partition key decides which part. Here, it's the number of the merchant.", gap: 0.6, do: (s) => { s.show("key"); s.send([[92, 184], [305, 184], [548, 105]], { t: "40017", fill: "#ffd54a", wait: 600, ms: 1100 }); } },
          { say: "So most of the speed is free. Why must anybody wait?", gap: 0.9, do: (s) => s.show("q") },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: `${d.kettle()}${d.g("five", 510, 98, `<rect x="-96" y="-32" width="192" height="62" rx="10" fill="#fff1cf"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="${-86 + k * 36}" y="-22" width="28" height="26" rx="4" fill="#8a5a35"/><rect x="${-86 + k * 36}" y="-24" width="28" height="7" rx="3" fill="#b9543f"/>`).join("")}${[0, 1, 2, 3, 4].map((k) => `<circle cx="${-36 + k * 18}" cy="18" r="7" fill="#2d5fb0"/>`).join("")}`, { c: "h" })}` }),
        lines: [
          { by: "jyotsna", say: "Buy double the speed! Then there's room for everybody.", gap: 0.6, do: (s) => s.look("jyotsna", 1.3) },
          { by: "raghunandan", say: "That was the team's first idea too. It would have doubled the bill.", gap: 0.8, do: (s) => s.look("raghunandan", 1.3) },
          { by: "phoolchand", say: "At the station, everybody stands at one counter. Do more empty counters help them?", gap: 0.9, do: (s) => { s.look("phoolchand", 1.25); s.show("five"); } },
        ] },
      { name: "You decide", draw: (d) => `${hall("#8a5f72", "#c79a78")}${counters(d, false)}${[0, 1, 2, 3, 4].map((k) => waiting(d, "w" + k, k)).join("")}
          ${d.sign("still", 320, 78, ["18% in use,", "and still a queue"], { fill: "#fff1cf", size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The average is low, but people wait. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Buy double the speed" },
            { l: "B", t: "Let the programs try again later" },
            { l: "C", t: "Look at each part alone" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It feels safe. But you pay twice, and the full part is still full. C is better: look at each part alone.",
            B: "That's polite, and it helps with a short rush. But this part stays full all the time. C is better: look at each part alone.",
            C: "Good choice! The average hides the full part. Now you see which one it is." } },
        ] },
      { name: "The cause", draw: (d) => `${hall()}${counters(d, false)}
          ${X.map((x) => `<rect x="${x - 20}" y="62" width="40" height="74" rx="8" fill="#ffffff22" stroke="#fff" stroke-width="3"/>`).join("")}
          ${d.g("fill", 0, 0, X.map((x, k) => k === 2 ? `<rect x="${x - 17}" y="65" width="34" height="68" rx="6" fill="#ff8f5a"/>` : `<rect x="${x - 17}" y="125" width="34" height="8" rx="3" fill="#7df0a8"/>`).join("") + d.text(372, 106, "100%", { size: 24, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.sign("avg", 320, 30, "Average: 18%", { fill: "#fff1cf", size: 24, c: "" })}
          ${d.g("queue", 0, 0, [1, 2, 3, 4, 5].map((k) => waiting(d, "w" + k, k)).join(""), { c: "h" })}
          ${d.g("big", 334, 334, `${d.parcel("pk", 0, 0, { label: "40017", s: 1.15 })}`, { c: "h" })}
          ${d.rule("An average can hide a full counter.", "Look at each counter.")}`,
        lines: [
          { say: "The team looked at each part alone. One part was at one hundred percent!", cap: "The team looked at each part alone. One part was at 100%!", gap: 0.9, do: (s) => s.show("fill") },
          { say: "One big merchant, number forty thousand and seventeen, had filled it alone.", cap: "One big merchant, number 40017, had filled it alone.", gap: 0.9, do: (s) => { s.show("big", "queue"); } },
          { by: "raghunandan", say: "An average can hide a full counter. Look at each counter.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The better view", draw: (d) => d.system({ shops: [1, 2.3, "Shops"], key: [2, 2.3, "Merchant key", "", { w: 146 }], p1: [3, 1.4, "Part 1"], p2: [3, 3.2, "Part 2"] }, ["shops>key", "key>p1", "key>p2"],
          `${d.wire("ww", 292, 157, 350, 112, "h")}${d.node("warm", 396, 105, "Part 1", { fill: "#ffb066", w: 96, c: "h" })}
          ${d.g("chart", 550, 166, `<rect x="-78" y="-104" width="156" height="208" rx="10" fill="#0f1d30"/>${d.text(0, -76, "Each part", { size: 18, w: 800, fill: "#fff" })}<path d="M-60 -60V84H64" stroke="#8fa3bd" stroke-width="3" fill="none"/><path d="M-56 -44L-20 -52L18 -48L60 -54" stroke="#ff9f43" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-56 66L-20 60L18 68L60 62M-56 78L-20 74L18 78L60 74" stroke="#7df0a8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.then("Average: 18%", "One part: 100%", 352)}`),
        lines: [
          { say: "Now the chart has one line for each part.", gap: 0.5, do: (s) => { s.hide("p1"); s.show("chart", "warm", "ww"); } },
          { say: "One line high, and the others quiet? Then the problem is the key, not the speed.", gap: 0.8, do: (s) => { s.show("before", "after"); s.on("key", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Before you buy more,", "look at each part."], "If only one is full, think about the key.", "And give the bored sellers some of the queue!",
          `<rect x="34" y="128" width="140" height="150" rx="10" fill="#f3e2c4" stroke="#8a5a35" stroke-width="4"/>${seller(d, "one", 104, 234, 1, 0.8, true)}<rect x="28" y="258" width="152" height="62" rx="6" fill="#8a5a35"/><rect x="28" y="258" width="152" height="10" fill="#c98a4a"/><rect x="28" y="114" width="152" height="22" rx="7" fill="#b9543f"/>${d.g("sail", 66, 248, boat)}`),
        lines: [
          { by: "raghunandan", say: "Before you buy more, look at each part.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "jyotsna", say: "If only one is full, think about the key.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And give the bored sellers some of the queue!", gap: 0.9, do: (s) => { s.show("l3"); s.move("sail", 96, -4); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 190, 1.06) },
        ] },
    ] };
})();
