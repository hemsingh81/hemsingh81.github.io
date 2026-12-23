/* War story film: the NOLOCK report that counted some rows twice (the goat that walks round) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  // A goat that looks to the right; feet at (0, 0)
  const goat = (d, id, x, y, { s = 1, c = "", col = "#f4ede0", ribbon = false } = {}) => d.g(id, x, y, `
    <ellipse cy="2" rx="40" ry="6" fill="#0002"/><path d="M-24 -26V0M-10 -22V0M12 -22V0M24 -26V0" stroke="#5a4334" stroke-width="7" stroke-linecap="round"/>
    <ellipse cy="-34" rx="36" ry="21" fill="${col}"/><path d="M-34 -42q-12 -4 -12 -16q10 2 18 10z" fill="${col}"/>
    <path d="M22 -44L34 -66L48 -54L36 -28Z" fill="${col}"/><path d="M32 -68Q26 -86 14 -84M42 -68Q42 -86 32 -90" stroke="#7a5a3a" stroke-width="5" fill="none" stroke-linecap="round"/>
    <ellipse cx="46" cy="-62" rx="18" ry="13" fill="${col}"/><ellipse cx="30" cy="-58" rx="6" ry="13" transform="rotate(35 30 -58)" fill="#c9a583"/>
    <ellipse cx="60" cy="-59" rx="7" ry="8" fill="#d9b89a"/><path d="M50 -50l3 15l7 -14z" fill="#cbb79c"/>
    <g data-id="${id}-eye"><circle cx="46" cy="-66" r="3.6" fill="#1d1a19"/><circle cx="47" cy="-67" r="1.2" fill="#fff"/></g><path data-id="${id}-wink" class="h" d="M41 -66q5 5 10 0" stroke="#1d1a19" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${ribbon ? `<path d="M26 -46Q34 -36 44 -40" stroke="#e5484d" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M32 -40l-10 16l9 -3l3 8l4 -18z" fill="#e5484d"/>` : ""}`, { s, c });
  const hill = () => `<rect width="640" height="400" fill="#4d4a80"/><rect y="120" width="640" height="280" fill="#a5688a"/><rect y="180" width="640" height="220" fill="#eda672"/><circle cx="560" cy="178" r="34" fill="#ffd98a"/>`;
  const keeper = (d) => d.g("keeper", 78, 272, `<path d="M-38 62L-46 84H46L38 62Z" fill="#f1ead8"/><path d="M-20 80v10M20 80v10" stroke="#8f5630" stroke-width="10" stroke-linecap="round"/>
    ${d.person("man", 0, 0, { style: "short", hair: "#d8d3cc", moustache: "#e8e4de", cloth: "#e9dfc6", trim: "#b9543f", skin: "#9a5f37" })}
    <path d="M-38 -86C-46 -128 46 -128 38 -86C20 -96 -20 -96 -38 -86Z" fill="#fff"/><path d="M-34 -100Q0 -118 34 -98M-24 -112Q4 -122 26 -110" stroke="#d8d3c6" stroke-width="4" fill="none"/>
    <path d="M58 -42L68 92" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/><circle cx="62" cy="10" r="9" fill="#9a5f37"/>`);
  const window2 = (sky) => `<rect x="34" y="40" width="112" height="100" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/><path d="M90 40v100M34 90h112" stroke="#7a4b2a" stroke-width="4"/>`;
  const plant = `<path d="M572 300h44l-7 42h-30z" fill="#b9633f"/><path d="M594 300C560 280 562 240 574 232C590 250 596 272 594 300C596 260 606 226 626 222C632 252 618 284 594 300C610 280 628 272 636 278C632 296 614 302 594 300" fill="#4f7a55"/>`;
  const sheet = (d) => `<rect x="-78" y="-100" width="156" height="190" rx="6" fill="#fffdf6" stroke="#0003" stroke-width="2"/><rect x="-78" y="-100" width="156" height="36" rx="6" fill="#3b6ea5"/>${d.text(0, -75, "Money today", { size: 21, w: 800, fill: "#fff" })}${[0, 1, 2, 3].map((k) => `<path d="M-60 ${-40 + k * 26}h70M28 ${-40 + k * 26}h32" stroke="#9fb3c4" stroke-width="7" stroke-linecap="round"/>`).join("")}<path d="M-60 62h120" stroke="#22303c" stroke-width="3"/><path d="M14 78h46" stroke="#e8a33d" stroke-width="9" stroke-linecap="round"/>`;
  const boxes = (d, px, hide) => ({
    sales: [1, 1.5, "New sales", "", { c: hide }], job: [1, 3, "Index job", "", { c: hide }],
    pages: [px, 2.25, "Pages", "", { drum: true, c: hide }], rep: [4, 2.25, "Report", "📄", { c: hide }] });
  const tick = (x, y) => `<circle cx="${x}" cy="${y}" r="14" fill="#2f8f6b"/><path d="M${x - 7} ${y}l5 6l9 -11" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const row = (y, ribbon) => `<rect x="178" y="${y}" width="122" height="20" rx="5" fill="${ribbon ? "#ffe2a8" : "#bcd2ea"}"/><path d="M188 ${y + 10}h64" stroke="#5d7690" stroke-width="5" stroke-linecap="round"/>${ribbon ? `<path d="M272 ${y - 3}l14 26M286 ${y - 3}l-14 26" stroke="#e5484d" stroke-width="6" stroke-linecap="round"/>` : ""}`;

  window.LabFilm.films["db-concurrency-war1"] = { title: "The goat that was counted twice", cast: { ...T },
    scenes: [
      { name: "The goat", draw: (d) => `${hill()}
          ${goat(d, "front", 530, 340, { col: "#b9773f", ribbon: true })}
          <path d="M150 400V330C230 190 400 190 520 250C570 275 610 290 640 296V400Z" fill="#5f8a52"/><path d="M0 310C120 290 200 330 340 320C480 308 560 330 640 316V400H0Z" fill="#7aa35e"/>
          <g stroke="#7a4b2a" stroke-linecap="round"><path d="M318 352V232M398 352V232" stroke-width="13"/><path d="M304 240H412" stroke-width="10"/></g>
          ${d.g("path", 0, 0, `<path d="M556 270C590 170 250 140 190 262" stroke="#fff" stroke-width="5" stroke-dasharray="10 10" fill="none" stroke-linecap="round"/><path d="M176 250l13 22l14 -20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${keeper(d)}
          ${[0, 1, 2, 3].map((k) => goat(d, "g" + k, 244 + k * 80, 362 - (k % 2) * 4, { s: 0.78, col: ["#f4ede0", "#cfc6ba", "#f4ede0", "#e6d3b4"][k] })).join("")}
          <path d="M318 318H398" stroke="#7a4b2a" stroke-width="5" opacity=".35"/>
          ${goat(d, "again", 178, 384, { col: "#b9773f", ribbon: true, c: "h" })}
          ${d.sign("six", 556, 190, "5 … 6?", { fill: "#fff1cf", size: 32 })}
          ${d.title("The goat", "that was counted twice")}`,
        lines: [
          { say: "A man counts his goats at the gate. Today he has one too many. How?", gap: 0.9, do: (s) => { s.move("front", -120, -110, 0.7); s.show("path", "again", "six"); } },
        ] },
      { name: "At the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: `${d.kettle()}${d.g("pour", 452, 270, `<g transform="rotate(-28)"><path d="M-22 14Q-28 -18 0 -20Q28 -18 22 14Z" fill="#b9bfc6"/><path d="M-20 -2L-42 -14l5 -6L-17 -12Z" fill="#a5acb4"/><path d="M-13 -20Q0 -42 13 -20" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-38 -4Q-46 18 -42 68" stroke="#a85f2c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-53 66h22l-3 26h-16z" fill="#fff"/><path d="M-50 76h16l-2 14h-12z" fill="#a85f2c"/>`, { c: "h" })}${d.sign("nl", 170, 92, "NOLOCK = wait for nobody", { fill: "#fff1cf" })}` }),
        lines: [
          { by: "raghunandan", say: "It was at a shop, on a busy day. The finance team had a report.", gap: 0.4 },
          { by: "raghunandan", say: "For speed, they used NOLOCK. That means: read, and wait for nobody.", gap: 0.6, do: (s) => s.show("nl") },
          { by: "phoolchand", say: "Nobody waits? I'd like that at my stall.", gap: 0.8, do: (s) => { s.hide("kettle", "nl"); s.show("pour"); s.look("phoolchand", 1.35); } },
        ] },
      { name: "The number", draw: (d) => `${d.room("#e8e2d2", "#c9b79a", { sky: "", extra: window2("#bfe0f2") + plant })}
          <path d="M70 290H560V316H70Z" fill="#a8743f"/><path d="M96 316V400M534 316V400" stroke="#7a4b2a" stroke-width="14"/>
          ${d.g("fback", 462, 282, `<path d="M-80 -62h56l12 14h92v78h-160z" fill="#b9853a"/>`, { c: "h" })}
          ${d.g("sheet", 262, 196, sheet(d))}
          ${d.g("ffront", 462, 282, `<rect x="-84" y="-22" width="168" height="78" rx="8" fill="#e0a94a"/>${d.text(0, 24, "For the board", { size: 20, w: 800, fill: "#3b2a08" })}`, { c: "h" })}
          ${d.num("pct", 466, 120, "3%", "too high", { fill: "#fff1cf", ink: "#a3361f" })}`,
        lines: [
          { say: "The report added up the money of the day. It was quick.", gap: 0.5 },
          { say: "But it was three percent too high.", cap: "But it was 3% too high.", gap: 0.9, do: (s) => s.show("pct") },
          { say: "Before anybody checked, it was in a report for the board.", gap: 0.7, do: (s) => { s.show("fback", "ffront"); s.move("sheet", 200, 66, 0.72); } },
        ] },
      { name: "How it works", draw: (d) => d.system(boxes(d, 2.5, "h"), ["sales>pages", "job>pages", "rep>pages"], d.sign("q", 320, 344, "Stored once. Counted …?", { fill: "#ffd54a", size: 24 })),
        lines: [
          { say: "The database keeps its rows on pages, like a book. The report reads them all.", gap: 0.5, do: (s) => { s.show("pages", "rep"); s.go("rep", "pages", { t: "read", fill: "#c9e4ff", wait: 700 }); } },
          { say: "Meanwhile, new sales come in. A job also rebuilds the index, a list for finding rows.", gap: 0.5, do: (s) => { s.show("sales", "job"); s.go("sales", "pages", { t: "sale", fill: "#c9f2d6", wait: 700 }); } },
          { say: "Each sale is stored only once. So why is the sum too high?", gap: 0.9, do: (s) => s.show("q") },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: d.kettle() + goat(d, "peek", 566, 216, { s: 0.85, col: "#b9773f", ribbon: true, c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "Maybe it read sales that weren't finished yet? That's the known risk.", gap: 0.8, do: (s) => s.look("jyotsna", 1.3) },
          { by: "raghunandan", say: "That can happen too. But here, it was something else.", gap: 0.6, do: (s) => s.look("raghunandan", 1.3) },
          { by: "phoolchand", say: "My brother counts his goats while they walk. One goes round and comes back. Two goats?", gap: 0.9, do: (s) => { s.look("phoolchand", 1.25); s.show("peek"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#e9c9a4", "#b98f6c", { sky: "#f2a46a", extra: plant })}
          <path d="M70 290H560V316H70Z" fill="#8a5a35"/><path d="M96 316V400M534 316V400" stroke="#6b4329" stroke-width="14"/>
          ${d.g("sheet", 150, 222, sheet(d), { s: 0.75 })}
          ${d.sign("must", 386, 196, ["The sum", "must be right"], { fill: "#22303c", ink: "#ffd54a", size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The report must be quick and right. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Run it only at night" },
            { l: "B", t: "Read a still picture" },
            { l: "C", t: "Lock the table while counting" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Fewer rows move at night, so it goes wrong less often. But it can still be wrong. B is better: read from a still picture.",
            B: "Good choice! The report sees one moment. Nobody waits, and nothing is counted twice.",
            C: "Then the sum is right. But every new sale waits for the report. B is better: read from a still picture." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e3ebe6", "#c2cfc4", { sky: "" })}
          <path d="M140 76Q240 56 332 80Q420 56 510 76V346Q420 330 332 352Q240 330 140 346Z" fill="#8a5a35"/>
          <path d="M156 84Q240 68 326 92V336Q240 314 156 332Z" fill="#fffdf6"/>
          ${d.g("newpage", 0, 0, `<path d="M338 92Q420 68 496 84V332Q420 314 338 336Z" fill="#fffdf6"/>${d.text(418, 122, "new page", { size: 19, w: 700, fill: "#7a6a5c" })}`, { c: "h" })}
          ${[0, 1, 2, 3].map((k) => row(108 + k * 32, false)).join("")}
          ${d.g("r1", 0, 0, row(236, true))}${d.g("r2", 0, 0, row(268, false))}${d.g("r3", 0, 0, row(300, false))}
          ${goat(d, "beside", 562, 352, { s: 0.95, col: "#b9773f", ribbon: true })}
          ${d.g("t1", 0, 0, tick(160, 246), { c: "h" })}
          ${d.g("t2", 0, 0, tick(486, 150), { c: "h" })}
          ${d.g("finger", 0, 0, `<path d="M356 180q-4 -12 8 -14l40 -6v22l-28 6q-16 6 -20 -8z" fill="#c58a5a"/><rect x="398" y="156" width="30" height="30" rx="6" fill="#3b6ea5"/>`, { c: "h" })}
          ${d.sign("plus", 326, 48, "1 + 1", { fill: "#ffd54a", size: 28 })}
          ${d.rule("NOLOCK isn't only a bit dirty.", "It can simply be wrong.")}`,
        lines: [
          { say: "When a page is full, it's split. Some rows move to a new page.", gap: 0.6, do: (s) => { s.show("newpage"); s.move("r1", 180, -100); s.move("r2", 180, -100); s.move("r3", 180, -100); } },
          { say: "The report had already counted them. Then it met them again.", gap: 0.8, do: (s) => s.show("t1", "finger", "t2", "plus") },
          { by: "raghunandan", say: "NOLOCK isn't only a bit dirty. It can simply be wrong.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The better way", draw: (d) => d.system(boxes(d, 1.9, ""), ["sales>pages", "job>pages"],
          `${d.g("saved", 392, 180, `<rect x="-64" y="-50" width="128" height="100" rx="8" fill="#c98a4a"/><rect x="-54" y="-40" width="108" height="80" rx="4" fill="#fffdf6"/>${d.text(0, -7, "Saved", { size: 20, w: 800 })}${d.text(0, 20, "versions", { size: 20, w: 800 })}`, { c: "h" })}${d.then("NOLOCK: 3% too high", "RCSI: each row once", 352)}`),
        lines: [
          { say: "The better way is called RCSI. While a row changes, the reader gets the saved older version.", cap: "The better way is RCSI: the reader gets the saved older version.", gap: 0.6, do: (s) => { s.show("saved"); s.send([[392, 180], [548, 180]], { t: "read", fill: "#c9e4ff", wait: 900, ms: 1400 }); } },
          { say: "The sales don't wait. And each one counts once.", gap: 0.8, do: (s) => { s.show("before", "after"); s.go("sales", "pages", { t: "sale", fill: "#c9f2d6" }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Fast is good.", "But correct comes first."], "So don't count while the rows are walking.", "Take a photo, and count the goats in it!",
          `<rect x="24" y="130" width="164" height="172" rx="8" fill="#7a4b2a"/><rect x="34" y="140" width="144" height="152" rx="4" fill="#cfe6f2"/><path d="M34 252Q106 232 178 254V288Q178 292 174 292H38Q34 292 34 288Z" fill="#7aa35e"/>${goat(d, "pic", 92, 272, { s: 1.15, col: "#b9773f", ribbon: true })}`),
        lines: [
          { by: "raghunandan", say: "Fast is good. But correct comes first.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "jyotsna", say: "So don't count while the rows are walking.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "Take a photo, and count the goats in the photo!", gap: 0.8, do: (s) => { s.show("l3", "pic-wink"); s.hide("pic-eye"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 190, 1.06) },
        ] },
    ] };
})();
