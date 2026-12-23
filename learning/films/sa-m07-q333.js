/* The film of question 333 (Software Architect, part 7): the notice that wouldn't leave */
(() => {
  const T = window.LabFilm.team;

  // The interview room: the same in every interview film
  const plant = `<g transform="translate(62 326)"><path d="M0 -50C-40 -70 -40 -112 -30 -130C-10 -112 -2 -84 0 -50ZM0 -50C40 -66 44 -104 34 -122C14 -108 2 -82 0 -50ZM0 -50C-12 -90 -4 -130 4 -148C16 -120 12 -84 0 -50Z" fill="#4f8a5b"/><path d="M-24 -54H24L18 0H-18Z" fill="#b8694a"/><rect x="-27" y="-58" width="54" height="10" rx="4" fill="#cf7c58"/></g>`;
  const inter = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(250, 368)}${extra}`;

  const paper = (d) => d.g("news", 532, 300, `<g transform="rotate(-8)"><rect x="-34" y="-20" width="68" height="40" rx="3" fill="#f1ead6" stroke="#8d8370" stroke-width="2"/><path d="M-26 -11h52" stroke="#4a4540" stroke-width="5"/><path d="M-26 0h22M-26 8h22M4 0h22M4 8h22" stroke="#8d8370" stroke-width="3"/><path d="M30 -18v36" stroke="#e8c65a" stroke-width="6"/></g>`);

  // The man who reads the old notice: round, moustache, green cap, a yellow paper
  const reader = (d, x, y, s = 1.05, c = "") => d.g("reader", x, y, `${d.person("rd", 0, 0, { style: "short", hair: "#2a211e", cloth: "#8a6aa0", skin: "#b57748", moustache: "#2a211e" })}
    <path d="M-35 -84C-36 -122 36 -122 35 -84C20 -92 -20 -92 -35 -84Z" fill="#3f8a52"/><rect x="-40" y="-90" width="80" height="9" rx="4" fill="#2f6b40"/>
    ${d.g("yellow", 0, 30, `<rect x="-34" y="-24" width="68" height="52" rx="3" fill="#ffd95e" stroke="#b8902a" stroke-width="2"/><path d="M-22 -12h44M-22 0h44M-22 12h30" stroke="#8a6a1f" stroke-width="3"/><circle cx="-34" cy="8" r="8" fill="#b57748"/><circle cx="34" cy="8" r="8" fill="#b57748"/>`)}`, { s, c });
  const board = `<path d="M84 270V372M236 270V372" stroke="#7a4b2a" stroke-width="12"/><rect x="64" y="160" width="192" height="130" rx="8" fill="#7a4b2a"/><rect x="74" y="170" width="172" height="110" rx="4" fill="#d9b183"/><circle cx="160" cy="196" r="7" fill="#d2452f"/><path d="M160 201l3 12" stroke="#55352a" stroke-width="2"/>`;
  const square = (d) => `<rect width="640" height="400" fill="#cfe6f2"/><path d="M0 190H80V150H170V190H250V166H360V200H470V140H560V190H640V330H0Z" fill="#e8cfae"/><g fill="#a9c6d6"><path d="M104 172h18v20h-18zM286 186h18v20h-18zM312 186h18v20h-18zM496 162h18v20h-18z"/></g><path d="M0 322H640V400H0Z" fill="#d6bb90"/>
    <rect x="584" y="200" width="16" height="150" fill="#8a5a35"/><g fill="#6fa567"><circle cx="592" cy="180" r="44"/><circle cx="558" cy="208" r="30"/></g>${board}
    <path d="M466 340h108v32h-108z" fill="#a8743f"/><path d="M466 340h108v8h-108z" fill="#c28f55"/>`;

  const tray = (d) => d.g("tray", 160, 345, `<path d="M-78 -14L-66 -30H66L78 -14V16H-78Z" fill="#6c7f94"/><path d="M-66 -26H66L74 -14H-74Z" fill="#46586a"/>${d.text(0, 7, "Old guides", { size: 18, w: 800, fill: "#fff" })}`);
  const shelves = `<g transform="translate(30 36)"><rect width="150" height="200" rx="4" fill="#8a5a35"/>${[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((k) => `<rect x="${12 + k * 26}" y="${12 + r * 64}" width="20" height="50" rx="3" fill="${["#c96f4a", "#5a8fa8", "#d9b65a", "#7da06a", "#9a78a8"][(k + r) % 5]}"/>`).join("")).join("")}</g>`;
  const card = (d, id, x, y, label, fill, c = "") => d.g(id, x, y, `<rect x="-29" y="-18" width="58" height="36" rx="5" fill="${fill}" stroke="#0003" stroke-width="2"/>${d.text(0, 6, label, { size: 17, w: 800 })}`, { c });
  const worker = (d, x, y, c = "") => d.g("worker", x, y, `<g transform="translate(-22 0)"><circle cy="-34" r="13" fill="#b97a4b"/><path d="M-13 -38q13 -18 26 0z" fill="#ffd54a"/><path d="M-17 20q0 -38 17 -38t17 38z" fill="#4f9a8a"/></g><path d="M-2 -6h14l8 24h32v-30h-30" stroke="#dfe8f5" stroke-width="5" fill="none"/><rect x="24" y="-6" width="24" height="18" fill="#fffdf6"/><circle cx="24" cy="26" r="6" fill="#dfe8f5"/><circle cx="50" cy="26" r="6" fill="#dfe8f5"/>`, { c });
  const boxes = (h) => ({ lib: [1, 2, "Library", "📚", { c: h }], copy: [2, 2, "Copy", "", { c: h }], idx: [3, 2, "Index", ""], asst: [4, 2, "Assistant", "", { c: h }] });
  const links = ["lib>copy", "copy>idx", "idx>asst"];

  window.LabFilm.films["sa-m07-q333"] = { title: "The notice that wouldn't leave", cast: { ...T },
    scenes: [
      { name: "The empty board", draw: (d) => `${square(d)}<rect x="110" y="12" width="420" height="112" rx="16" fill="#2f3d55e6"/>${d.title("The notice", "that wouldn't leave", 58)}${reader(d, 520, 268)}${d.bubble("dear", 404, 168, "Dear people...", { fill: "#fff3c4" })}`,
        lines: [
          { say: "The old notice left this board weeks ago. So why do we still hear it?", gap: 0.8, do: (s) => { s.move("yellow", 0, -16); s.show("dear"); } },
        ] },
      { name: "The question", draw: (d) => inter(d, `${paper(d)}${d.sign("q", 320, 66, ["300 deleted,", "still quoted"], { fill: "#fff3c4", size: 24 })}`),
        lines: [
          { say: "Tanay has an interview today. He brought a newspaper, because it keeps him calm.", gap: 0.6, do: (s) => s.cam(470, 250, 1.5) },
          { by: "madhavi", say: "Three hundred old documents were deleted. Why does the assistant still quote them, weeks later?", cap: "300 old documents were deleted. Why does the assistant still quote them, weeks later?", gap: 0.8, do: (s) => { s.cam(); s.show("q"); } },
        ] },
      { name: "The briefing", draw: (d) => `${d.room("#e6e0d2", "#c9bba0", { extra: shelves })}${d.who("chitralekha", 290, 262, 1.2)}${d.table()}${tray(d)}
          ${d.num("n", 470, 200, "300", "removed")}
          ${d.g("brief", 500, 200, `<rect x="-94" y="-92" width="188" height="184" rx="8" fill="#fff" stroke="#0002" stroke-width="2"/>${d.text(0, -62, "Briefing", { size: 24, w: 800 })}<path d="M-70 -38h140M-70 -18h110M-70 52h140M-70 72h90" stroke="#9fb3c4" stroke-width="5"/><rect x="-80" y="0" width="160" height="34" rx="5" fill="#ffd54a"/>${d.text(0, 23, "The guide says", { size: 18, w: 700 })}`, { c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "A government office removed three hundred old guides. I checked. They're gone.", cap: "A government office removed 300 old guides. I checked. They're gone.", gap: 0.5, do: (s) => s.show("n") },
          { by: "chitralekha", say: "And here is one of them. In a briefing for a minister!", gap: 0.8, do: (s) => { s.hide("n"); s.show("brief"); } },
          { by: "chitralekha", say: "It's a very confident quote. It just isn't true any more.", gap: 0.7, do: (s) => s.cam(500, 210, 1.6) },
        ] },
      { name: "How the assistant reads", draw: (d) => d.system(boxes("h"), links, `${worker(d, 244, 262, "h")}${card(d, "old", 362, 100, "old", "#ffd95e", "h")}${card(d, "new", 430, 100, "new", "#9fe0ae", "h")}${d.bubble("says", 534, 92, "The guide says...", { w: 176, fill: "#fff3c4" })}`),
        lines: [
          { say: "The guides live in a library. The team keeps its own copy.", gap: 0.4, do: (s) => { s.show("lib", "copy"); s.go("lib", "copy", { t: "guide" }); } },
          { say: "A small worker reads that copy. It fills the index, a list for fast search.", gap: 0.4, do: (s) => { s.show("worker"); s.move("worker", 140, 0); s.on("idx", "hot"); } },
          { say: "The assistant answers from the index.", gap: 0.5, do: (s) => { s.off("idx", "hot"); s.show("asst", "says"); s.go("idx", "asst", { t: "guide" }); } },
          { say: "New guides arrive every time. So why do the old ones never leave?", gap: 1, do: (s) => { s.hide("says"); s.show("old", "new"); s.send([[244, 158], [430, 100]], { t: "new", fill: "#9fe0ae" }); s.cam(320, 160, 1.06); } },
        ] },
      { name: "First ideas", draw: (d) => inter(d, `${paper(d)}${d.sign("who", 320, 62, "Who tells the index?", { fill: "#fff3c4", size: 24 })}`),
        lines: [
          { by: "tanay", say: "Maybe the assistant remembers them. I'd start it again.", gap: 0.4, do: (s) => s.cam(450, 220, 1.4) },
          { by: "madhavi", say: "And after the restart, where does it read?", gap: 0.8, do: (s) => s.cam(190, 220, 1.4) },
          { by: "tanay", say: "In the index. Oh. The same old paper!", gap: 0.8, do: (s) => { s.cam(490, 250, 1.6); s.move("news", -8, -22, 1.2); } },
          { by: "madhavi", say: "So who tells the index that a guide is gone?", gap: 0.8, do: (s) => { s.cam(); s.show("who"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. The old guides must leave, today and also next time. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Delete the 300 old guides from the index by hand" },
            { l: "B", t: "Clean the index, mark every old guide, and compare both lists each night" },
            { l: "C", t: "Reset the indexer, so that it reads everything again" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That helps today. But the next old guide will stay again. B is better: every deletion must travel by itself.",
            B: "Good choice! The mark travels to the index. And the nightly check finds what was missed.",
            C: "But guides that were deleted before stay, even after a reset. B is better: clean up, then pass on every deletion." } },
        ] },
      { name: "The cause", draw: (d) => `${square(d)}${reader(d, 520, 268)}
          ${d.node("cp", 424, 70, "Copy", { w: 100 })}${d.node("ix", 554, 70, "Index", { w: 100 })}
          <rect x="268" y="118" width="164" height="156" rx="12" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/>
          ${[["New", "✓"], ["Changed", "✓"], ["Deleted", ""]].map(([l, t], k) => d.g("r" + k, 284, 146 + k * 48, `<rect x="0" y="-16" width="30" height="30" rx="5" fill="${t ? "#cdeed4" : "#ffd9d2"}" stroke="#55606c" stroke-width="3"/>${d.text(15, 8, t, { size: 24, w: 800 })}${d.text(44, 7, l, { size: 21, w: 800, a: "start" })}`, { c: "h" })).join("")}
          ${d.sign("huh", 520, 122, "?", { fill: "#fff3c4", size: 30 })}
          ${d.rule("An index is a copy.", "So a deletion must travel, too.")}`,
        lines: [
          { say: "The index is a copy. The worker saw new files and changes, but no deletions.", gap: 0.6, do: (s) => s.show("r0", "r1", "r2") },
          { say: "Our reader has a copy, too. The board is empty, but nobody told him.", gap: 0.8, do: (s) => { s.cam(320, 190, 1.04); s.show("huh"); s.move("reader", -16, 0, 1); } },
          { say: "An index is a copy. So a deletion must travel, too.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(""), links, `${d.who("chitralekha", 80, 322, 0.8)}
          ${card(d, "o1", 396, 108, "old", "#ffd95e")}${card(d, "o2", 362, 66, "old", "#ffd95e")}${card(d, "o3", 430, 66, "old", "#ffd95e")}
          ${d.sign("cur", 396, 220, "Current only", { fill: "#cdeed4", size: 22 })}
          ${[["list1", 230, "Library"], ["list2", 410, "Index"]].map(([id, x, h]) => d.g(id, x, 290, `<rect x="-64" y="-42" width="128" height="86" rx="8" fill="#fffdf6"/>${d.text(0, -18, h, { size: 18, w: 800 })}<path d="M-42 -2h84M-42 14h84M-42 30h60" stroke="#9fb3c4" stroke-width="5"/>`, { c: "h" })).join("")}
          ${d.then("Quoted for weeks", "Checked every night", 368)}
          ${d.sign("price", 320, 300, "The price: more work of our own", { fill: "#22303c", ink: "#ffd1a8", size: 22 })}`),
        lines: [
          { by: "chitralekha", say: "First, I take the old pieces out of the index.", gap: 0.5, do: (s) => { s.move("o2", -90, 210); s.move("o3", 70, 210); s.hide("o2", "o3"); } },
          { by: "chitralekha", say: "From now on, an old guide gets a mark. The worker sees it, and cleans the index.", gap: 0.5, do: (s) => { s.hide("o1"); s.send([[92, 158], [244, 158], [396, 158]], { t: "Withdrawn", fill: "#ffd95e" }); s.on("idx", "hot"); } },
          { say: "Every piece also says if it's current. The assistant finds only current ones.", gap: 0.5, do: (s) => { s.off("idx", "hot"); s.show("cur"); } },
          { say: "And every night, two lists are compared. Is something left? Then the team gets a message.", gap: 0.6, do: (s) => { s.hide("chitralekha", "cur"); s.show("list1", "list2", "before", "after"); } },
          { say: "The price: the marks and the nightly check are now our own work.", gap: 0.6, do: (s) => { s.hide("list1", "list2", "before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["An index is a copy.", "It must hear about deletions."], "Tell the reader, too.", "Mark first, delete later, compare nightly.", `
          <path d="M42 130V166M100 130V166" stroke="#7a4b2a" stroke-width="7"/><rect x="28" y="58" width="86" height="76" rx="6" fill="#7a4b2a"/><rect x="35" y="65" width="72" height="62" rx="3" fill="#d9b183"/><circle cx="71" cy="80" r="5" fill="#d2452f"/>
          ${reader(d, 156, 122, 0.55)}
          ${d.who("madhavi", 66, 266, 0.68)}${d.who("tanay", 146, 266, 0.68)}
          ${d.g("np", 112, 297, `<g transform="rotate(-8)"><rect x="-28" y="-18" width="56" height="36" rx="3" fill="#f1ead6" stroke="#8d8370" stroke-width="2"/><path d="M-20 -8h38M-20 2h38M-20 10h24" stroke="#8d8370" stroke-width="3"/><path d="M25 -17v34" stroke="#e8c65a" stroke-width="7"/></g>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "An index is a copy. It must hear about every deletion.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So mark first, delete later, and compare every night.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "madhavi", say: "And how old is your newspaper?", gap: 0.8, do: (s) => s.show("np") },
          { by: "tanay", say: "Three weeks. I promise not to read it aloud!", gap: 0.8, do: (s) => { s.show("l2"); s.move("yellow", 0, 24, 0.55); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.hide("np") },
        ] },
    ] };
})();
