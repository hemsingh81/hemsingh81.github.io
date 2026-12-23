/* The film of Chapter 11 of The Architecture Atlas: the man who sings under the hot water */
(() => {
  const T = window.LabFilm.team;
  const bucket = (d, id, x, y, s = 1, c = "", tag = "") => d.g(id, x, y, `<path d="M-42 -74C-42 -122 42 -122 42 -74" stroke="#77808a" stroke-width="5" fill="none"/><path d="M-46 -76H46L34 0H-34Z" fill="#d9483b"/><path d="M-46 -76H46L34 0H-34Z" fill="url(#fl-cloth)"/><ellipse cy="-76" rx="46" ry="9" fill="#8f2a22"/><ellipse cy="-76" rx="38" ry="5" fill="#8fd0ee"/><path d="M-41 -44H41" stroke="#0002" stroke-width="4"/>${tag ? `<g transform="translate(0 -30) rotate(-4)"><rect x="-42" y="-14" width="84" height="28" rx="4" fill="#fff"/>${d.text(0, 6, tag, { size: 17, w: 800 })}</g>` : ""}`, { s, c });
  const note = (d, id, x, y, t = "♪", s = 1, c = "h") => d.g(id, x, y, d.text(0, 0, t, { size: 40, w: 800, fill: "#7b4fa8" }), { s, c });
  const drop = (d, id, x, y) => d.g(id, x, y, `<path d="M0 -13C6 -3 10 2 10 7A10 10 0 0 1 -10 7C-10 2 -6 -3 0 -13Z" fill="#3f9fe0"/>`, { c: "h" });
  const slip = (x, y, col = "#fffdf6", w = 22) => `<rect x="${x}" y="${y}" width="${w}" height="34" rx="3" fill="${col}" stroke="#0004" stroke-width="1.5"/><path d="M${x + 4} ${y + 9}h${w - 8}M${x + 4} ${y + 17}h${w - 10}M${x + 4} ${y + 25}h${w - 8}" stroke="#8793a0" stroke-width="2"/>`;
  const hand = (deg, len, w) => `<path d="M0 0V${-len}" transform="rotate(${deg})" stroke="#2a2350" stroke-width="${w}" stroke-linecap="round"/>`;
  const face = (d, id, h, m, c = "") => d.g(id, 500, 92, `${hand((h % 12) * 30 + m / 2, 26, 7)}${hand(m * 6, 40, 4)}<circle r="5" fill="#e5484d"/><rect x="-42" y="62" width="84" height="32" rx="8" fill="#22303c"/>${d.text(0, 84, `${h}:${String(m).padStart(2, "0")}`, { size: 20, w: 800, fill: "#fff" })}`, { c });
  const run = (d, id, x, label, col) => d.g(id, x, 226, `<rect x="-78" y="-28" width="156" height="62" rx="8" fill="#0002"/>${Array.from({ length: 6 }, (_, k) => slip(-72 + k * 25, -21, col, 20)).join("")}${d.text(0, 62, label, { size: 22, w: 800, fill: "#22303c" })}`, { c: "h" });

  window.LabFilm.films["atl-c11"] = { title: "The man who sings under the hot water", cast: { ...T },
    scenes: [
      { name: "The old house", draw: (d) => `<rect width="640" height="400" fill="#f4cfae"/><circle cx="90" cy="90" r="40" fill="#ffe9b0"/><path d="M0 350H640V400H0Z" fill="#9c8468"/>
          <rect x="180" y="86" width="290" height="270" fill="#d99b72"/><rect x="170" y="78" width="310" height="14" rx="4" fill="#8a5a35"/>
          <path d="M206 78V62M284 78V62" stroke="#5f6b78" stroke-width="7"/><rect x="192" y="18" width="108" height="48" rx="12" fill="#6f8ea8"/>${d.text(246, 49, "water", { size: 18, w: 800, fill: "#fff" })}
          <path d="M180 154H470M180 220H470M180 286H470" stroke="#a96b4c" stroke-width="5"/>
          ${[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => `<rect x="${204 + c * 94}" y="${100 + r * 66}" width="52" height="42" rx="4" fill="${r === 1 && c === 2 ? "#ffd86b" : "#8fb3c9"}" stroke="#7a4b2a" stroke-width="4"/>`).join("")).join("")}
          <g fill="#fff" opacity=".75"><circle cx="478" cy="170" r="14"/><circle cx="496" cy="158" r="18"/><circle cx="516" cy="168" r="12"/></g>
          <g transform="translate(418 187)"><circle r="12" fill="#a96b3d"/><path d="M-10 -5a11 11 0 0 1 20 0z" fill="#1f1b1a"/><ellipse cy="5" rx="4" ry="5" fill="#571d1a"/></g>
          ${note(d, "n1", 500, 140)}${note(d, "n2", 546, 108, "♫", 1.2)}${note(d, "n3", 586, 150, "♪", 0.9)}
          ${[[230, 122], [324, 254], [230, 320], [418, 320], [324, 122]].map(([x, y], k) => drop(d, "dr" + k, x, y)).join("")}
          <g data-id="head" class="h"><rect x="40" y="294" width="560" height="100" rx="14" fill="#2a2350e6"/>${d.text(320, 336, "The man who sings", { size: 36, w: 800, fill: "#fff" })}${d.text(320, 376, "under the hot water", { size: 36, w: 800, fill: "#ffd54a" })}</g>`,
        lines: [
          { say: "On the third floor lives a man who sings. Forty minutes, under the hot water.", cap: "On the third floor lives a man who sings. 40 minutes, under the hot water.", gap: 0.6, do: (s) => { s.cam(420, 180, 1.3); s.show("n1", "n2", "n3"); } },
          { say: "And all the others wash with cold water.", gap: 0.9, do: (s) => { s.cam(); s.show("dr0", "dr1", "dr2", "dr3", "dr4", "head"); } },
        ] },
      { name: "The red bucket", auto: true, draw: (d) => `${d.naksha()}${d.who("kadambari", 150, 262, 1.3)}${d.who("gargi", 500, 262, 1.25)}${d.table()}
          ${bucket(d, "bk", 300, 350, 1)}
          ${d.sign("one", 320, 84, "2,300 schools, one system", { fill: "#fff1cf", size: 24 })}
          ${d.num("late", 340, 90, "12,705", "teachers, one day late")}`,
        lines: [
          { say: "Kadambari lives in that house. She brings her bucket to the architects.", gap: 0.4, do: (s) => s.cam(230, 250, 1.35) },
          { by: "kadambari", say: "I looked at this bucket, and I thought: this is my company!", gap: 0.8, do: (s) => { s.cam(230, 250, 1.3); s.move("bk", 0, 0, 1.2); } },
          { by: "kadambari", say: "We make the salaries for twenty-three hundred schools. They all share one system.", cap: "We make the salaries for 2,300 schools. They all share one system.", gap: 0.5, do: (s) => { s.cam(); s.move("bk", 0, 0, 1); s.show("one"); } },
          { by: "kadambari", say: "In August, twelve thousand teachers got their money a day late.", cap: "In August, 12,705 teachers got their money a day late.", gap: 0.8, do: (s) => { s.cam(); s.hide("one"); s.show("late"); } },
        ] },
      { name: "Twelve payslips", draw: (d) => `<rect width="640" height="400" fill="#e6ead2"/><path d="M0 250H640V400H0Z" fill="#c9b48a"/>
          <g transform="translate(36 40)"><rect width="130" height="130" rx="6" fill="#bfe0f2"/><path d="M62 130V80" stroke="#7a4b2a" stroke-width="10"/><circle cx="62" cy="66" r="36" fill="#6fae5a"/><rect width="130" height="130" rx="6" fill="none" stroke="#7a4b2a" stroke-width="7"/></g>
          <g transform="translate(500 92)"><circle r="56" fill="#fffaf0" stroke="#7a4b2a" stroke-width="8"/>${Array.from({ length: 12 }, (_, k) => `<path d="M0 -47v-6" transform="rotate(${k * 30})" stroke="#2a2350" stroke-width="3"/>`).join("")}</g>
          ${face(d, "t1631", 16, 31)}${face(d, "t1824", 18, 24, "h")}
          <path d="M0 296H640V400H0Z" fill="#a8743f"/>
          ${d.laptop("lap", 250, 216, `${d.g("pay", 0, 0, `<rect x="-78" y="-30" width="156" height="48" rx="10" fill="#4cc38a"/>${d.text(0, 3, "Pay: 12 payslips", { size: 18, w: 800 })}`)}${d.g("wait", 0, 0, d.text(0, 6, "Please wait …", { size: 24, w: 800, fill: "#ffd54a" }), { c: "h" })}`)}
          <g data-id="graph" class="h"><rect x="24" y="20" width="270" height="164" rx="14" fill="#22303cf2"/>${d.bars("b", 44, 56, 225, [["Work: 4 seconds", 4, "", "#a9ecc4"], ["Waiting: 113 minutes", 6780, "", "#ffb08a"]], { c: "" })}</g>`,
        lines: [
          { say: "One small school has twelve teachers. It presses \"Pay\" at half past four.", cap: "One small school has 12 teachers. It presses \"Pay\" at 16:31.", gap: 0.4, do: (s) => { s.cam(330, 180, 1.1); } },
          { say: "The work takes four seconds. But the school waits almost two hours.", cap: "The work takes 4 seconds. But the school waits almost 2 hours.", gap: 0.8, do: (s) => { s.cam(); s.hide("t1631", "pay"); s.show("t1824", "wait", "graph"); } },
          { say: "Nothing is broken, and nothing is slow. So what stands in front?", gap: 1, do: (s) => { s.hide("graph"); s.look("lap", 1.6); } },
        ] },
      { name: "How payday works", draw: (d) => d.system({ sch: [0.9, 2, "Schools", "🏫"], line: [2.1, 2, "Waiting line"], work: [3.25, 2, "40 workers"], bank: [4.2, 2, "Bank", "🏦"] }, ["sch>line", "line>work", "work>bank"], d.sign("close", 532, 244, "Closes at 18:30", { fill: "#ffd54a" })),
        lines: [
          { say: "Every school puts its payslips into one line.", gap: 0.5, do: (s) => { [0, 900, 1800].forEach((w) => s.go("sch", "line", { t: "payslips", wait: w })); } },
          { say: "Forty workers make them, and then they go to the bank.", cap: "40 workers make them, and then they go to the bank.", gap: 0.5, do: (s) => { s.go("line", "work", { t: "payslips" }); s.go("work", "bank", { t: "payslips", wait: 1700 }); } },
          { say: "First come, first served. And the bank closes at half past six.", cap: "First come, first served. And the bank closes at 18:30.", gap: 0.8, do: (s) => { s.show("close"); } },
        ] },
      { name: "The team asks", auto: true, draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf"), ["nachiket", "dhananjay", "lopamudra", "tukaram", "gargi", "kadambari"], { tea: false, extra: `
          <rect x="486" y="126" width="140" height="12" rx="4" fill="#7a4b2a"/>${bucket(d, "bk", 556, 126, 0.62)}
          ${d.sign("list", 200, 62, "258 schools waiting", { fill: "#22303c", ink: "#ffd54a", size: 24, c: "" })}
          ${d.bubble("more", 92, 142, "+ 40 workers", { fill: "#fff1cf" })}
          ${d.g("tag", 270, 300, `<path d="M-30 -18h46l16 18l-16 18h-46z" fill="#fff" stroke="#7a4b2a" stroke-width="3"/><circle cx="15" r="4" fill="#7a4b2a"/>`, { c: "h" })}
          <g data-id="board" class="h"><rect x="232" y="14" width="236" height="156" rx="12" fill="#22303c"/>${Array.from({ length: 10 }, (_, k) => d.text(k < 5 ? 292 : 408, 46 + (k % 5) * 28, "Big group", { size: 18, w: 700, fill: "#ffd54a" })).join("")}</g>` }),
        lines: [
          { say: "It's the next payday, and the team watches. Two hundred and fifty-eight schools wait.", cap: "It's the next payday, and the team watches. 258 schools wait.", gap: 0.5, do: (s) => s.cam() },
          { by: "nachiket", say: "Let's double the workers! Right now!", gap: 0.4, do: (s) => { s.cam(150, 220, 1.5); s.show("more"); } },
          { by: "dhananjay", say: "They tried that in June. Each payslip only got slower.", gap: 0.5, do: (s) => { s.hide("more"); s.look("dhananjay", 1.6); } },
          { by: "lopamudra", say: "Whose jobs are running? A job without a name tag!", gap: 0.5, do: (s) => { s.look("lopamudra", 1.6); s.show("tag"); } },
          { by: "tukaram", say: "I looked inside ten. All ten are from the same customer.", cap: "I looked inside 10. All 10 are from the same customer.", gap: 0.8, do: (s) => { s.hide("tag", "list"); s.cam(360, 170, 1.25); s.show("board"); } },
          { by: "gargi", say: "Kadambari, how many buckets does your house need?", gap: 1, do: (s) => { s.hide("board"); s.cam(500, 170, 1.45); s.on("bk", "shake"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(17, 4, "17:04, and the bank closes at 18:30"),
        lines: [
          { say: "Now you. One big customer fills the whole line. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Start 40 more workers" },
            { l: "B", t: "Drop the old runs, and let every customer take turns" },
            { l: "C", t: "Move the big customer to its own database now" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "All workers use one database, and it's nearly full. You'd get only eight percent more. B is better: let the customers take turns.", cap: "The database is nearly full. You'd get only 8% more. B is better: let the customers take turns." },
            B: "Good choice! Small schools have few payslips, so they're ready quickly. The big one loses very little.",
            C: "A good idea for a quiet Saturday. But not on payday, with so many salaries. B is better: let the customers take turns." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf", { sky: "#f6d9b0" })}<rect x="0" y="262" width="640" height="14" fill="#7a4b2a"/>
          ${d.g("counter", 576, 262, `<rect x="-48" y="-86" width="96" height="86" rx="8" fill="#46586a"/><circle cx="30" cy="-68" r="9" fill="#35c46a"/>${d.text(0, -28, "Workers", { size: 18, w: 800, fill: "#fff" })}`)}
          ${d.g("tiny", 56, 226, `${slip(-14, -21, "#ffd54a", 28)}`)}
          ${d.g("tinytag", 90, 160, `<rect x="-72" y="-24" width="144" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 0, "12 payslips", { size: 20, w: 800 })}`, { c: "h" })}
          ${run(d, "r1", 180, "Run 1", "#ffd2c4")}${run(d, "r2", 342, "Run 2", "#ffd2c4")}${run(d, "r3", 504, "Run 3", "#ffd2c4")}
          ${d.g("grey", 261, 226, `<rect x="-160" y="-30" width="322" height="66" rx="9" fill="#8b929ccc"/>`, { c: "h" })}
          ${d.sign("waste", 280, 340, "54,000 payslips for nothing", { fill: "#22303c", ink: "#ffd54a", size: 24 })}
          ${d.rule("Everybody shared everything.", "And nobody had a limit.")}`,
        lines: [
          { say: "Here's the cause. One group with a hundred and eighty schools started its pay run three times.", cap: "Here's the cause. One group with 180 schools started its pay run 3 times.", gap: 0.5, do: (s) => { s.show("r1", "r2", "r3"); s.hide("counter"); } },
          { say: "It only corrected mistakes. But the two old runs stayed in the line.", gap: 0.6, do: (s) => { s.show("grey", "waste"); } },
          { say: "And the small school stands behind all of them.", gap: 0.8, do: (s) => { s.hide("waste"); s.show("tinytag"); s.cam(160, 210, 1.7); s.on("tiny", "hop"); } },
          { say: "Nobody was rude. The house had no rules.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("a1", 168, 120, 190, 120)}${d.wire("a2", 350, 120, 366, 120)}${d.wire("a3", 490, 120, 526, 120)}
          ${d.wire("b1", 160, 262, 214, 262, "h")}${d.wire("b2", 346, 262, 560, 147, "h")}
          ${d.node("small", 92, 120, "Small schools", { w: 152 })}${d.node("line", 270, 120, "Line with turns", { w: 160 })}${d.node("work", 428, 120, "Workers", { w: 124 })}${d.node("bank", 576, 120, "Bank", { icon: "🏦", w: 100 })}
          ${d.node("big", 92, 262, "Big group", { w: 136, fill: "#ffd54a", c: "h" })}${d.node("own", 280, 262, "Own lane", { w: 132, fill: "#ffd54a", c: "h" })}
          ${[["small", 92], ["line", 270], ["work", 428]].map(([n, x]) => d.g("tag-" + n, x, 68, `<rect x="-40" y="-15" width="80" height="30" rx="6" fill="#fff"/>${d.text(0, 6, "name", { size: 17, w: 800 })}`, { c: "h" })).join("")}
          ${d.then("Before: 80 minutes", "Now: 8 seconds", 350)}
          ${d.sign("price", 320, 348, "The price: Whose data is this?", { fill: "#ffe0c2", size: 24 })}`,
        lines: [
          { say: "Now every job carries a name. And the customers take turns, one payslip each.", gap: 0.4, do: (s) => { s.show("tag-small", "tag-line", "tag-work"); ["#ffd54a", "#a9ecc4", "#ffb7d2"].forEach((fill, k) => s.go("line", "work", { t: "1", fill, wait: 900 + k * 900 })); } },
          { say: "The big group gets its own lane, and pays for it.", gap: 0.5, do: (s) => { s.show("big", "own", "b1", "b2"); s.go("big", "own", { t: "₹", wait: 900 }); } },
          { say: "Small schools waited eighty minutes. Now it's eight seconds.", cap: "Small schools waited 80 minutes. Now it's 8 seconds.", gap: 0.8, do: (s) => { s.show("before", "after"); } },
          { say: "The price: every new feature must ask, \"Whose data is this?\"", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Many customers can share one", "house. But each needs a limit."], "Name every job. Take turns.", "And the singer is sorry.", `
          ${bucket(d, "bk", 105, 340, 1.4, "", "2nd floor")}
          <g stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"><path d="M80 212q-12 -16 0 -30t0 -28M124 212q12 -16 0 -30t0 -28"/></g>
          ${note(d, "n1", 60, 150)}${note(d, "n2", 112, 108, "♫", 1.2)}${note(d, "n3", 162, 146, "♪", 0.9)}`),
        lines: [
          { by: "gargi", say: "Many customers can share one house. But each needs a limit.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Put a name on every job, and let them take turns.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "And the singer? He didn't know there was only one tank. He's sorry.", gap: 0.8, do: (s) => { s.show("l3", "n1", "n2", "n3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
