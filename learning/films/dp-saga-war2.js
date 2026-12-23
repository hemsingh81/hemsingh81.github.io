/* War story 2 of the chapter on sagas: the release that arrived before the hold */
(() => {
  const T = window.LabFilm.people({});
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "", tea = true) => d.talk(d.stall(), WHO, { tea, extra: d.kettle() + extra });
  // Phoolchand pours: a tilted kettle, a thin stream and a glass
  const pour = (d) => d.g("pour", 466, 292, `<g transform="rotate(-28)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -28l6 -5L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-41 -12Q-50 8 -48 56" stroke="#c07a3c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-61 46h26l-4 30h-18z" fill="#fff"/><path d="M-58 55h20l-2 17h-16z" fill="#a85f2c"/>`, { c: "h" });
  // The quiet office of the shop in the evening, with one big sign
  const office = (d, sign) => `<rect width="640" height="400" fill="#4a4a6c"/><rect y="300" width="640" height="100" fill="#35324e"/>
      <rect x="40" y="40" width="150" height="130" rx="8" fill="#e8a06a"/><circle cx="140" cy="128" r="24" fill="#ffd98a"/><path d="M40 134h34v-26h30v34h40v-18h46v46H40z" fill="#3b3560"/><path d="M115 40v130M40 105h150" stroke="#8a6a55" stroke-width="6"/>
      <path d="M0 318H640V336H0Z" fill="#8a5f3a"/><path d="M60 336v64M580 336v64" stroke="#6b4329" stroke-width="14"/>
      <rect x="250" y="208" width="140" height="92" rx="8" fill="#23282f"/><rect x="258" y="216" width="124" height="76" rx="4" fill="#59627a"/><path d="M308 300h24l6 18h-36z" fill="#23282f"/>
      <path d="M520 318l-8 -56h44l-8 56z" fill="#b9543f"/><path d="M534 262q-30 -30 -24 -54q26 14 24 54M536 262q4 -46 28 -52q4 30 -28 52" fill="#4f7a55"/>
      ${d.sign("big", 404, 100, sign, { size: 28, c: "" })}`;
  // The page of the lesson: three short lines; the second one is yellow
  const card = (d, a, b, c, thing) => {
    const row = (id, y, t, size, fill, box) => { const L = [].concat(t); return d.g(id, 418, y, `${box ? `<rect x="-188" y="${-18 - L.length * 13}" width="376" height="${L.length * 26 + 28}" rx="10" fill="#ffd54a"/>` : ""}${L.map((l, k) => d.text(0, (k - (L.length - 1) / 2) * 26 + 2, l, { size, w: 800, fill })).join("")}`, { c: "h" }); };
    return `<rect width="640" height="400" fill="#f6e7cf"/>${d.table(318)}<rect x="212" y="34" width="412" height="262" rx="12" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${d.text(418, 76, "Told at the tea stall", { size: 22, w: 700, fill: "#8a6a3a" })}<path d="M248 92H588" stroke="#e2cfa8" stroke-width="2"/>${row("l1", 128, a, 21, "#22303c")}${row("l2", 199, b, 20, "#22303c", true)}${row("l3", 265, c, 20, "#46586a")}${thing}`;
  };
  const letter = (d, id, x, y, t, { c = "", fill = "#fffdf6", w = 0 } = {}) => { const W = w || Math.max(64, t.length * 10.5 + 24); return d.g(id, x, y, `<rect x="${-W / 2}" y="-25" width="${W}" height="50" rx="6" fill="${fill}" stroke="#b69a6b" stroke-width="2.5"/><path d="M${-W / 2 + 4} -22L0 -8L${W / 2 - 4} -22" fill="none" stroke="#b69a6b" stroke-width="2"/>${d.text(0, 14, t, { size: 18, w: 800 })}`, { c }); };
  const postcap = `<path d="M-34 -88C-34 -122 34 -122 34 -88Z" fill="#8a6a3a"/><path d="M-38 -90H38V-83H-38Z" fill="#5f4724"/><circle cy="-103" r="6" fill="#ffd54a"/>`;
  const oldman = (d, id, x, y, s = 1, lift = "") => d.g(id, x, y, `<path d="M-16 62L-26 128M16 62L30 126" stroke="#6a5a3c" stroke-width="17" stroke-linecap="round"/><path d="M-30 132h-16M30 130h18" stroke="#3a2a1c" stroke-width="10" stroke-linecap="round"/>${d.person(id + "p", 0, 0, { style: "old", hair: "#e4e4e4", moustache: "#e4e4e4", cloth: "#b09563", skin: "#a96b3d" })}<path d="M-30 -10L34 56" stroke="#7a4b2a" stroke-width="7"/><rect x="22" y="40" width="42" height="34" rx="6" fill="#8a5b3f"/>${lift ? `<g data-id="${lift}">${postcap}</g>` : postcap}`, { s });
  const rider = (d, id, x, y, s = 1) => d.g(id, x, y, `<g fill="none" stroke="#2b2f3a" stroke-width="7"><circle cx="-52" cy="0" r="32"/><circle cx="56" cy="0" r="32"/></g><path d="M-52 0L-18 -46H34L56 0M-18 -46L4 0L-52 0M4 0L34 -46" stroke="#c0392b" stroke-width="8" fill="none" stroke-linejoin="round"/><path d="M34 -46l-4 -24h18" stroke="#c0392b" stroke-width="7" fill="none"/><path d="M-14 -52L18 -26L6 6" stroke="#6a5a3c" stroke-width="15" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${d.g(id + "p", -10, -72, d.person(id + "q", 0, 0, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#b09563", skin: "#b97a4b" }) + postcap, { s: 0.72 })}<path d="M4 -76Q24 -62 42 -66" stroke="#b09563" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M-150 -60h54M-164 -30h66M-140 0h36" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`, { s });
  const letterBox = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-24" y="-30" width="48" height="56" rx="8" fill="#c0392b"/><rect x="-15" y="-16" width="30" height="7" rx="3" fill="#3a140c"/><path d="M-24 -24Q0 -46 24 -24Z" fill="#a32c1c"/></g>`;
  const jar = (d, id, x, y) => d.g(id, x, y, `<path d="M-30 -52h60l6 12v40q0 8 -8 8h-56q-8 0 -8 -8v-40z" fill="#dff1fa" opacity=".9"/><rect x="-26" y="-62" width="52" height="12" rx="4" fill="#a8743f"/>${[[-20, -4], [-2, -2], [18, -5], [-12, -16], [8, -15], [-1, -28]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="12" ry="7" fill="#f2bb3d" stroke="#b9831a" stroke-width="2"/>`).join("")}`);
  const lock = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-11 -6v-10a11 11 0 0 1 22 0v10" fill="none" stroke="#6b7480" stroke-width="7"/><rect x="-18" y="-8" width="36" height="30" rx="6" fill="#e8a33d"/><circle cy="4" r="4.5" fill="#4a3020"/><path d="M0 6v8" stroke="#4a3020" stroke-width="4"/>`, { c });

  window.LabFilm.films["dp-saga-war2"] = { title: "The second letter came first", cast: { ...T },
    scenes: [
      { name: "Two postmen", draw: (d) => `<rect width="640" height="400" fill="#bfe3f4"/><circle cx="62" cy="62" r="32" fill="#ffd95e"/><path d="M0 230Q160 180 330 232T640 220V400H0Z" fill="#9cc56f"/><path d="M0 332Q300 300 640 316V386Q300 370 0 400Z" fill="#d9bd8c"/>
          <rect x="508" y="168" width="124" height="166" fill="#f3dcae"/><path d="M490 176L570 122L640 176Z" fill="#b9543f"/><rect x="556" y="226" width="60" height="108" rx="6" fill="#8a5b3f"/><circle cx="566" cy="282" r="4" fill="#ffd54a"/>${letterBox(d, 530, 244)}
          ${oldman(d, "old", 92, 240, 0.85)}${letter(d, "l1", 160, 226, "1st")}
          ${rider(d, "fast", 340, 308, 1)}${letter(d, "l2", 420, 232, "2nd", { fill: "#fff1cf" })}
          ${d.text(320, 58, "The second letter", { size: 40, w: 800, fill: "#22405c", id: "t1" })}${d.text(320, 106, "came first", { size: 40, w: 800, fill: "#b83524", id: "t2" })}`,
        lines: [ { say: "The second letter overtakes the first one. How much trouble can that make?", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, `${jar(d, "jar", 284, 372)}
          ${d.g("hold", 362, 366, `<ellipse cx="-6" cy="6" rx="11" ry="6" fill="#f2bb3d" stroke="#b9831a" stroke-width="2"/><ellipse cx="8" cy="4" rx="11" ry="6" fill="#f2bb3d" stroke="#b9831a" stroke-width="2"/><path d="M-22 10L-17 -30H19L24 10Z" fill="#eaf6fc" opacity=".55" stroke="#fff" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("hsign", 362, 300, "Hold", { fill: "#ffd54a" })}
          ${d.g("milk", 448, 352, `<path d="M-20 0V-38L-11 -50V-62H11V-50L20 -38V0Q20 7 0 7T-20 0Z" fill="#c7ced6"/><rect x="-14" y="-68" width="28" height="9" rx="3" fill="#8d959e"/><path d="M-20 -26H20" stroke="#8d959e" stroke-width="3"/><path d="M14 -48q18 4 6 24" fill="none" stroke="#8d959e" stroke-width="5"/><path d="M56 -4Q46 -30 28 -34" stroke="#8c4a52" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="24" cy="-36" r="11" fill="#9c6238"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a shop where companies buy on credit.", gap: 0.4, do: (s) => s.cam(230, 250, 1.25) },
          { by: "raghunandan", say: "For each order, a part of the credit is put aside. We call it a hold.", gap: 0.5, do: (s) => { s.cam(300, 260, 1.4); s.show("hold", "hsign"); } },
          { by: "phoolchand", say: "Like the milk I keep for you, sir.", gap: 0.8, do: (s) => { s.cam(400, 240, 1.14); s.show("milk"); s.move("milk", 0, -30); } },
        ] },
      { name: "The held credit", draw: (d) => `${d.room("#efe8d8", "#c9b48f")}
          ${d.g("cal", 108, 112, `<rect x="-52" y="-52" width="104" height="112" rx="8" fill="#fff"/><rect x="-52" y="-52" width="104" height="24" rx="8" fill="#c0392b"/><g fill="#c9b48f">${Array.from({ length: 12 }, (_, k) => `<rect x="${-42 + (k % 4) * 23}" y="${-18 + Math.floor(k / 4) * 24}" width="16" height="16" rx="3"/>`).join("")}</g>`)}
          ${[0, 1, 2].map((k) => d.g("pg" + k, 236 + k * 40, 156 + k * 14, `<g transform="rotate(${14 + k * 12})"><rect x="-18" y="-22" width="36" height="44" rx="4" fill="#fff" stroke="#c9b48f"/><rect x="-18" y="-22" width="36" height="10" rx="3" fill="#c0392b"/></g>`, { c: "h" })).join("")}
          ${d.person("buyer", 150, 262, { style: "side", hair: "#2a211d", cloth: "#5c6f9e", skin: "#94592f", glasses: true, s: 1.2 })}${d.table()}
          ${d.g("paper", 318, 344, `<rect x="-84" y="-44" width="168" height="90" rx="6" fill="#fff" stroke="#0002" stroke-width="2"/>${d.text(0, -18, "Order", { size: 22, w: 800 })}<path d="M-62 -2h124M-62 12h90" stroke="#c5d3e0" stroke-width="5"/>`)}
          ${d.g("stamp", 318, 366, `<g transform="rotate(-9)"><rect x="-72" y="-20" width="144" height="38" rx="6" fill="#fff0ee" stroke="#c0392b" stroke-width="4"/>${d.text(0, 7, "Cancelled", { size: 23, w: 800, fill: "#c0392b" })}</g>`, { c: "h" })}
          ${jar(d, "jar", 520, 340)}${lock(d, "lock", 520, 318)}
          ${d.num("n", 380, 150, "72", "hours locked")}
          ${d.sign("weeks", 330, 70, "Two weeks of looking", { fill: "#22303c", ink: "#ffd54a", size: 22 })}`,
        lines: [
          { say: "A buyer cancels an order. The order is gone.", gap: 0.4, do: (s) => { s.show("stamp"); s.cam(300, 240, 1.1); } },
          { say: "But the credit stays locked for seventy-two hours.", cap: "But the credit stays locked for 72 hours.", gap: 0.5, do: (s) => { s.cam(); s.show("n", "lock"); } },
          { say: "The team looked for the reason for two weeks.", gap: 0.6, do: (s) => { s.hide("n"); s.show("pg0", "pg1", "pg2", "weeks"); s.move("pg2", 60, -14); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ ord: [1, 2.4, "Orders", "🧾"], msg: [2.5, 2.4, "Messages", "✉️"], c1: [4, 1.3, "Credit 1", "💰"], c2: [4, 3.5, "Credit 2", "💰"] }, ["ord>msg", "msg>c1", "msg>c2"],
          `${letter(d, "h", 264, 262, "hold", { c: "h" })}${letter(d, "r", 376, 262, "release", { c: "h", fill: "#fff1cf" })}${d.sign("both", 290, 344, "Both arrived!", { fill: "#ffd54a", size: 24 })}`),
        lines: [
          { say: "One message says: hold the credit. If you cancel, another says: release it.", gap: 0.4, do: (s) => { s.show("h", "r"); s.go("ord", "msg", { t: "hold" }); } },
          { say: "Two copies of the credit service read the messages, side by side.", gap: 0.4, do: (s) => { s.on("c1", "hot"); s.on("c2", "hot"); s.go("msg", "c1", { t: "hold" }); s.go("msg", "c2", { t: "release", fill: "#fff1cf" }); } },
          { say: "Both messages arrived. So why was the credit still locked?", gap: 1, do: (s) => { s.off("c1", "hot"); s.off("c2", "hot"); s.hide("h", "r"); s.show("both"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.bubble("came", 130, 84, "It came", { fill: "#fff1cf" })}${letter(d, "dont", 236, 362, "Don't come", { c: "h", w: 140 })}${letter(d, "please", 404, 362, "Please come", { c: "h", w: 140, fill: "#fff1cf" })}${d.bubble("first", 320, 84, "Which came first?")}`),
        lines: [
          { by: "jyotsna", say: "Maybe the release got lost on the way?", gap: 0.5, do: (s) => s.cam(320, 215, 1.35) },
          { by: "raghunandan", say: "No. It came, and it did its work.", gap: 0.5, do: (s) => { s.cam(200, 180, 1.3); s.show("came"); } },
          { by: "phoolchand", say: "My brother writes: don't come. Then his older letter arrives: please come. What do I do?", gap: 0.8, do: (s) => { s.cam(); s.hide("came"); s.show("dont", "please"); } },
          { by: "jyotsna", say: "You travel for nothing! Which message came first?", gap: 0.8, do: (s) => { s.show("first"); s.cam(320, 210, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => office(d, "Cancelled, but still locked"),
        lines: [
          { say: "Now you. A release can arrive before its hold. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Wait a little before each release" },
            { l: "B", t: "Make every hold much shorter" },
            { l: "C", t: "Remember the early release" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Often that works. But on a busy day, the hold can be even later. C is better: remember the early release.",
            B: "Then good orders can lose their hold too. And the wrong hold still comes. C is better: remember the early release.",
            C: "Good choice! The credit service leaves a small note: already cancelled. The late hold reads it and stops." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#efe0c4"/><path d="M0 340H640V400H0Z" fill="#b98a66"/>
          <rect x="40" y="70" width="180" height="270" rx="8" fill="#8a5b3f"/><rect x="58" y="90" width="144" height="96" rx="4" fill="#9a6a4a"/><circle cx="192" cy="244" r="8" fill="#ffd54a"/><rect x="80" y="208" width="96" height="16" rx="6" fill="#2a170c"/><rect x="72" y="234" width="112" height="70" rx="8" fill="#b9bfc6"/>
          <path d="M370 250H604V268H370ZM386 268v34l26 -34ZM588 268v34l-26 -34Z" fill="#7a4b2a"/>${d.text(487, 300, "Holds", { size: 28, w: 800, fill: "#4a2c1c" })}
          ${letter(d, "rel", 130, 216, "Release", { c: "h", fill: "#fff1cf", w: 116 }).replace('class="h">', 'class="h"><g opacity=".65">').replace(/<\/g><\/g>$/, "</g></g></g>")}
          ${letter(d, "hld", 130, 216, "Hold", { c: "h", w: 116 })}
          ${lock(d, "lock", 560, 226)}
          ${d.rule("Messages can overtake each other.", "An early one must leave a note.")}`,
        lines: [
          { say: "Under heavy load, the release was a few milliseconds faster. It found nothing, and did nothing.", gap: 0.5, do: (s) => { s.show("rel"); s.move("rel", 300, 9); } },
          { say: "Then the hold arrived, and nobody came to release it.", gap: 0.8, do: (s) => { s.hide("rel"); s.show("hld", "lock"); s.move("hld", 357, 9); } },
          { say: "Messages can overtake each other. An early one must leave a note.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair and the lesson", draw: (d) => `${d.system({ ord: [1, 2, "Orders", "🧾"], co: [2.4, 2, "Coordinator"], cr: [4, 2, "Credit", "💰"] }, ["ord>co", "co>cr"],
            `${d.g("note", 530, 244, `<path d="M-92 -26H92V26H-92Z" fill="#ffd54a"/><path d="M-20 -34h40v14h-40z" fill="#ffffffaa"/>${d.text(0, 7, "Already cancelled", { size: 18, w: 800 })}`, { c: "h" })}${letter(d, "h", 320, 250, "1. hold", { c: "h" })}${letter(d, "r", 320, 312, "2. release", { c: "h", fill: "#fff1cf" })}`)}
          <g data-id="les" class="h">${card(d, ["Sent first doesn't", "mean here first."], ["So write down what", "came too early."], ["And I stay at home,", "and drink my tea."],
            `${letterBox(d, 100, 82, 1.2)}${d.g("young", 58, 224, d.person("youngp", 0, 0, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#b09563" }) + postcap, { s: 0.75 })}${d.g("elder", 152, 224, d.g("elderm", 0, 0, d.person("elderp", 0, 0, { style: "old", hair: "#e4e4e4", moustache: "#e4e4e4", cloth: "#8a7a4c", skin: "#a96b3d" }) + `<g data-id="cap">${postcap}</g>`), { s: 0.75, c: "h" })}<path d="M20 277H190V318H20Z" fill="#a8743f"/>`)}</g>`,
        lines: [
          { say: "The team added that note. And one coordinator now sends each cancel in the right order.", gap: 0.6, do: (s) => { s.show("note", "h", "r"); s.go("co", "cr", { t: "hold" }); s.go("co", "cr", { t: "release", fill: "#fff1cf", wait: 1700 }); } },
          { by: "raghunandan", say: "Sent first doesn't mean here first.", gap: 0.5, do: (s) => { s.hide("ord", "co", "cr", "note", "h", "r"); s.show("les", "l1"); } },
          { by: "jyotsna", say: "So write down what came too early.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And I stay at home, and drink my tea.", gap: 0.8, do: (s) => { s.show("l3", "elder"); s.move("cap", 0, -26); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.move("cap", 0, 0); s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
