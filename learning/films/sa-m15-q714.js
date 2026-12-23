/* The interview film sa-m15-q714: the painter who painted every house blue */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", behind = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${behind}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const BLUE = "#8db4dc", MANY = ["#e7a58c", "#f0c75e", "#b9dba8", "#d9b8e0", "#f2c9a0"];
  const brush = `<rect x="-4" y="-22" width="8" height="30" rx="3" fill="#c99a5b"/><rect x="-8" y="6" width="16" height="7" fill="#aab4bf"/><path d="M-8 13H8L6 28Q0 33 -6 28Z" fill="#3f7fc4"/>`;
  // Tanay's small brush, upside down in his shirt pocket
  const pocket = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g transform="rotate(180)">${brush}</g><path d="M-16 0H16V22Q0 30 -16 22Z" fill="#32786a" stroke="#fff6" stroke-width="2"/><circle cx="6" cy="10" r="4" fill="#3f7fc4"/></g>`;
  const house = (d, x, y, col, n = "", s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-48 -78L0 -116L48 -78Z" fill="#8a5a35"/><rect x="-40" y="-80" width="80" height="80" fill="${col}"/><rect x="-40" y="-80" width="80" height="80" fill="url(#fl-down)"/><rect x="-14" y="-48" width="28" height="48" rx="3" fill="#fffdf6"/><rect x="-32" y="-70" width="16" height="16" fill="#eef4fa"/><rect x="16" y="-70" width="16" height="16" fill="#eef4fa"/>${n ? d.text(0, -22, n, { size: 22, w: 800 }) : ""}</g>`;
  const sky = () => `<rect width="640" height="400" fill="#d8ecf5"/><circle cx="64" cy="56" r="28" fill="#ffe09a"/><path d="M0 250H640V400H0Z" fill="#c9bfae"/><path d="M0 308H640V360H0Z" fill="#8f8a86"/>`;
  // The painter: straw hat, light overall, seen from behind
  const painter = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-14 32V72M14 32V72" stroke="#d9d3c4" stroke-width="15"/><path d="M-27 36V-12Q-27 -32 0 -32Q27 -32 27 -12V36Z" fill="#f3efe2" stroke="#bdb49e" stroke-width="2"/><path d="M-13 -30V10H13V-30" stroke="#bdb49e" stroke-width="3" fill="none"/><circle cy="-48" r="18" fill="#2f2320"/><ellipse cy="-58" rx="33" ry="9" fill="#e3c06a"/><path d="M-18 -60Q-16 -80 0 -80Q16 -80 18 -60Z" fill="#f0d488"/></g>`;
  const ladder = (x, y) => `<g stroke="#96643c" stroke-width="6" transform="translate(${x} ${y})"><path d="M-22 0L-6 -130M22 0L6 -130"/><path d="M-19 -22H19M-15 -52H15M-11 -82H11M-8 -110H8" stroke-width="5"/></g>`;
  const blueWash = (d, id, x, y, w = { 92: 146, 244: 146, 396: 138, 548: 108 }[x]) => d.g(id, x, y, `<rect x="${-w / 2}" y="-27" width="${w}" height="54" rx="12" fill="#3f7fc455"/>`, { c: "h" });
  const sys = (d, extra, old = "") => d.system({ pt: [1, 1, "Policies table"], cl: [2, 1, "Change list"], nj: [3, 1, "Night jobs"], rp: [4, 1, "Reports"], op: [1, 3.4, "Old picture"] }, ["pt>cl", "cl>nj", "nj>rp"], `${old}${extra}`);
  const AT = [92, 244, 396, 548];
  const many = (d, x, y, s) => MANY.slice(0, 3).map((c, k) => house(d, x + (k - 1) * 46 * s * 2, y, c, "", s)).join("");

  window.LabFilm.films["sa-m15-q714"] = { title: "The painter who painted every house blue", cast: { ...T },
    scenes: [
      { name: "The street", draw: (d) => `${sky()}${[64, 184, 304, 440, 564].map((x, k) => house(d, x, 290, BLUE, k === 3 ? "7" : "", 1.05)).join("")}${ladder(316, 310)}${d.g("pnt", 316, 268, painter(0, 0), { c: "slow" })}${d.g("br", 352, 240, brush, { c: "slow" })}${d.sign("seven", 440, 146, "Only number 7", { size: 22, fill: "#ffd54a" })}${d.text(320, 54, "The painter who painted", { size: 34, w: 800, fill: "#22303c" })}${d.text(320, 96, "every house blue", { size: 34, w: 800, fill: "#245a96" })}`,
        lines: [
          { say: "The order was: paint number seven blue. The painter only heard: paint blue.", cap: "The order was: paint number 7 blue. The painter only heard: paint blue.", gap: 0.8, do: (s) => { s.show("seven"); s.move("br", -10, -16); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${pocket(486, 282)}${d.sign("a", 320, 62, "10:05: every row changed", { size: 22, fill: "#ffd54a" })}${d.sign("b", 320, 116, "15:30: noticed", { size: 22 })}`),
        lines: [
          { say: "Tanay painted his door this morning. The brush came with him.", do: (s) => { s.cam(462, 250, 1.35); } },
          { by: "madhavi", say: "At five past ten, one command changes every row of a big table.", cap: "At 10:05, one command changes every row of a big table.", do: (s) => { s.cam(260, 200, 1.08); s.show("a"); } },
          { by: "madhavi", say: "People notice it at half past three. How do you get the good data back?", cap: "People notice it at 15:30. How do you get the good data back?", gap: 0.8, do: (s) => { s.cam(); s.show("b"); } },
        ] },
      { name: "The insurer", draw: (d) => `${d.room("#f1e4d0", "#cbb08d", { sky: "", extra: `<rect x="24" y="70" width="112" height="180" fill="#96643c"/>${[0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => `<rect x="${32 + k * 25}" y="${80 + r * 58}" width="19" height="44" rx="2" fill="${["#e7a58c", "#cfe8ef", "#f0c75e", "#b9dba8"][(k + r) % 4]}"/>`).join("")).join("")}` })}<rect x="428" y="92" width="184" height="132" rx="10" fill="#fff" stroke="#46586a" stroke-width="6"/>${[0, 1, 2, 3].map((k) => `<rect x="${448 + k * 40}" y="${190 - [40, 70, 55, 82][k]}" width="26" height="${[40, 70, 55, 82][k]}" fill="${MANY[k]}"/>`).join("")}${d.g("blue", 520, 158, `<rect x="-89" y="-63" width="178" height="126" rx="4" fill="#3f7fc4bb"/>`, { c: "h" })}${d.who("chitralekha", 290, 262, 1.3)}${d.table()}${d.laptop("lap", 120, 338, `<path d="M-60 -20h110M-60 6h80M-60 30h100" stroke="#8fc1ff" stroke-width="8"/>`, { s: 0.55 })}${d.num("rows", 290, 66, "400 million", "rows")}${d.g("cmd", 450, 340, `<rect x="-140" y="-30" width="280" height="56" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(0, 6, "Paint blue. House: ...", { size: 21, w: 800, fill: "#245a96" })}`, { c: "h" })}`,
        lines: [
          { say: "Chitralekha works at an insurer. The table holds four hundred million rows.", cap: "Chitralekha works at an insurer. The table holds 400 million rows.", do: (s) => { s.show("rows"); } },
          { by: "chitralekha", say: "The command had no \"where\". So it had no house number!", gap: 0.8, do: (s) => { s.hide("rows"); s.show("cmd"); s.cam(380, 260, 1.15); } },
          { by: "chitralekha", say: "Nobody is guilty, our system allowed it. But all the reports are blue.", gap: 0.8, do: (s) => { s.cam(400, 190, 1.1); s.show("blue"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${AT.map((x, k) => blueWash(d, "w" + k, x, 70)).join("")}${d.g("clk", 210, 270, d.wallClock(0, 0, 10, 5, 0.9), { c: "h" })}${d.sign("kept", 92, 355, "Kept for 1 day", { size: 18, fill: "#ffd54a" })}${d.sign("qm", 92, 172, "?", { size: 44, fill: "#ffd54a" })}`),
        lines: [
          { say: "Every change of the table goes to a list. Jobs read it and fill the reports.", do: (s) => { s.send(AT.map((x) => [x, 70]), { t: "changes", ms: 900 }); s.show("w0", "w1", "w2", "w3"); } },
          { say: "The warehouse also keeps an old picture of the table, for one day.", cap: "The warehouse also keeps an old picture of the table, for 1 day.", do: (s) => { s.on("op", "hot"); s.show("clk", "kept"); } },
          { say: "So the old picture is there. Why isn't it enough to simply go back?", gap: 0.8, do: (s) => { s.off("op", "hot"); s.show("qm"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${pocket(486, 282)}${d.g("cols", 462, 82, `<rect x="-118" y="-54" width="236" height="96" rx="24" fill="#fff"/><path d="M-6 40l4 18l18 -18z" fill="#fff"/>${many(d, 0, 30, 0.62)}`, { c: "h" })}`, `${d.g("new", 320, 170, house(d, 0, 0, "#b9dba8", "", 0.9), { c: "h" })}${d.g("noon", 320, 46, d.text(0, 0, "Built at noon", { size: 19, w: 800 }), { c: "h" })}${d.g("dot", 320, 170, `<path d="M-43 0V-70L0 -104L43 -70V0ZM-43 -70H43M-12 0V-42H12V0" fill="none" stroke="#46586a" stroke-width="3" stroke-dasharray="6 6"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd turn the clock back to four minutes past ten. All houses get their old colours!", cap: "I'd turn the clock back to 10:04. All houses get their old colours!", gap: 0.8, do: (s) => { s.show("cols"); s.look("tanay", 1.1); } },
          { by: "madhavi", say: "And the family who built a new house at noon?", gap: 0.8, do: (s) => { s.hide("cols"); s.cam(); s.show("new", "noon"); } },
          { by: "tanay", say: "Oh. Their house would be gone! There was real work after ten.", gap: 0.8, do: (s) => { s.hide("new", "noon"); s.show("dot"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(15, 30, "15:30. The old picture ends tomorrow, 10:05"),
        lines: [
          { say: "Now you. Five and a half hours of real work came after the mistake. What do you do?", cap: "Now you. 5.5 hours of real work came after the mistake. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Put the whole table back to 10:04" },
            { l: "B", t: "Ask the support team for their last safety copy" },
            { l: "C", t: "Copy the old picture, and repair only what was painted over" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It's quick. But all new policies since then are lost. C is better: it keeps the real work.",
            B: "Only they can open it, and it may take days. C is better: you can do it yourself, today.",
            C: "Good choice! The old values come back, and the new work stays." } },
        ] },
      { name: "The cause", draw: (d) => `${sky()}${[64, 172, 280].map((x) => house(d, x, 290, BLUE, "", 1)).join("")}${[0, 1].map((k) => `${d.page("r" + k, 430 + k * 130, 220, [], { s: 0.95, head: "Report", col: "#8a8580" })}${d.g("c" + k, 430 + k * 130, 220, `<path d="M57 72L17 72L57 32Z" fill="#3f7fc4"/><rect x="-57" y="-45" width="114" height="117" fill="#3f7fc433"/>`, { c: "h" })}`).join("")}${[0, 1, 2, 3, 4, 5].map((k) => d.g("d" + k, 90 + k * 44, 318 + (k % 2) * 14, `<ellipse rx="${13 - (k % 3) * 2}" ry="8" fill="#3f7fc4"/>`, { c: "slow" })).join("")}${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -52, "First stop the paint.", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 6, "Then repair the houses,", { size: 30, w: 800, fill: "#ffd54a" })}${d.text(0, 48, "and then everything after them.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "One command without an address reached every row. Then the paint ran on, into every report.", gap: 0.4, do: (s) => { [0, 1, 2, 3, 4, 5].forEach((k) => s.move("d" + k, 200, 0)); s.show("c0", "c1"); s.cam(350, 250, 1.05); } },
          { say: "First stop the paint. Then repair the houses, and then everything after them.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${AT.map((x, k) => blueWash(d, "w" + k, x, 70).replace('class="h"', 'class=""')).join("")}${d.g("rows", 92, 150, [0, 1, 2].map((k) => `<rect x="-62" y="${-30 + k * 24}" width="124" height="18" rx="4" fill="#8db4dc"/>`).join(""))}${d.g("good", 92, 150, [0, 1, 2].map((k) => `<rect x="-62" y="${-30 + k * 24}" width="124" height="18" rx="4" fill="${MANY[k]}"/>`).join(""), { c: "h" })}${d.g("glass", 170, 160, `<circle r="15" fill="#dff1ffaa" stroke="#fff" stroke-width="5"/><path d="M11 11L27 27" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}${d.sign("pause", 396, 130, "⏸ Paused", { size: 20, fill: "#ffd54a" })}${d.sign("one", 92, 355, "Kept: 1 day", { size: 18, c: "" })}${d.sign("seven", 92, 355, "Kept: 7 days", { size: 18, fill: "#ffd54a" })}${d.node("copy", 270, 281, "Copy", { w: 110, fill: "#fff", c: "h" })}${d.sign("built", 548, 130, "Built new", { size: 20, fill: "#a9ecc4" })}${d.who("chitralekha", 570, 290, 0.95)}${d.g("cmp", 0, 0, `<rect x="30" y="112" width="580" height="272" rx="16" fill="#152a40"/>${d.text(60, 152, "Go back: 5.5 hours of work lost", { size: 20, a: "start", fill: "#ffc4b8", w: 800 })}<rect x="60" y="166" width="460" height="30" rx="9" fill="#ff8f8f"/>${d.text(60, 240, "Repair: real work kept", { size: 20, a: "start", fill: "#a9ecc4", w: 800 })}<rect x="60" y="254" width="460" height="30" rx="9" fill="#7df0a8"/>${d.text(320, 346, "The price: a second wave", { size: 26, fill: "#ffd54a", w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "chitralekha", say: "First, I pause the jobs. Then I keep the old picture for seven days.", cap: "First, I pause the jobs. Then I keep the old picture for 7 days.", do: (s) => { s.show("pause"); s.hide("one"); s.show("seven"); } },
          { by: "chitralekha", say: "I make a copy from just before the mistake. That takes a moment.", do: (s) => { s.send([[92, 281], [270, 281]], { t: "copy", ms: 1400 }); s.show("copy"); } },
          { by: "chitralekha", say: "Then I bring back the old values. Rows with later changes, I check by hand.", do: (s) => { s.send([[270, 281], [92, 150]], { t: "old", fill: "#f0c75e", ms: 1500 }); s.hide("rows"); s.show("good", "glass"); } },
          { say: "The jobs start again, and some history tables must be built new.", do: (s) => { s.cam(); s.hide("pause", "glass"); s.show("built"); s.hide("w0", "w1", "w2", "w3"); } },
          { say: "The price: four hundred million changes run through the system once more.", cap: "The price: 400 million changes run through the system once more.", gap: 0.8, do: (s) => { s.hide("built"); s.show("cmp"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["The old picture stays only", "for a time. Save it first."], "Repair in place. Keep the real work.", "Clean everything that read it", `${[38, 100, 162].map((x, k) => house(d, x, 134, k === 1 ? BLUE : MANY[k], k === 1 ? "7" : "", 0.72)).join("")}${d.who("tanay", 100, 258, 1.05)}${d.table(318)}${pocket(118, 280, 0.9)}${d.g("zoom", 100, 356, `<circle r="40" fill="#3c8a78" stroke="#fff" stroke-width="5"/>${pocket(0, -4, 1.3)}`, { c: "h" })}`))}${d.g("door", 0, 0, `${sky()}${[96, 544].map((x, k) => house(d, x, 300, MANY[k], "", 1.3)).join("")}${house(d, 270, 300, BLUE, "7", 1.6)}${d.who("tanay", 420, 272, 1.25)}${d.g("wave", 484, 262, brush)}<path d="M0 330H640V400H0Z" fill="#8f8a86"/>${pocket(444, 292)}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "The old picture is there, but only for a time. So save it first.", do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Repair in place, and keep the real work since then.", do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And clean everything that read the bad data. Tanay, your pocket is blue.", gap: 0.8, do: (s) => { s.show("l3", "zoom"); } },
          { by: "tanay", say: "Only the pocket. I'm a painter with a \"where\"!", gap: 0.8, do: (s) => { s.hide("les"); s.show("door"); s.move("wave", 0, -14); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => { s.cam(320, 210, 1.04); } },
        ] },
    ] };
})();
