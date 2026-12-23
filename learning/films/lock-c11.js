/* The film of Case 11 of The Security Case Files: the morning every file had the same ending */
(() => {
  const T = window.LabFilm.team;
  const lock = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<path d="M-13 -6V-20A13 13 0 0 1 13 -20V-6" fill="none" stroke="#c9d1da" stroke-width="7"/><rect x="-22" y="-8" width="44" height="34" rx="6" fill="#e5484d" stroke="#8c1f24" stroke-width="3"/><circle cx="0" cy="6" r="5" fill="#4d0c10"/><path d="M0 7v10" stroke="#4d0c10" stroke-width="5"/>`, { s, c });
  // A file with a face. The name stands below
  const file = (d, k, x, y, name, col) => d.g("f" + k, x, y, `<path d="M-42 -58H22L42 -38V58H-42Z" fill="#fff"/><path d="M22 -58V-38H42Z" fill="#c4cedb"/><rect x="-42" y="30" width="84" height="28" fill="${col}"/>
      <path d="M-22 -14q7 6 14 0M8 -14q7 6 14 0" stroke="#22303c" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="0" cy="8" rx="6" ry="4" fill="#22303c"/>${d.text(0, 50, name, { size: 17, w: 800, fill: "#fff" })}`);
  const ending = (d, k, x, y) => d.g("e" + k, x, y, `<rect x="-42" y="-17" width="84" height="34" rx="8" fill="#e5484d"/>${d.text(0, 7, ".???", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" });
  // The big printing machine, asleep
  const press = (d, id, x, y, s) => d.g(id, x, y, `<rect x="-150" y="-150" width="300" height="156" rx="16" fill="#3f6f8f"/><rect x="-150" y="-150" width="300" height="34" rx="14" fill="#2f566f"/><rect x="-128" y="-196" width="80" height="50" rx="8" fill="#2f566f"/><rect x="40" y="-180" width="70" height="34" rx="8" fill="#2f566f"/>
      <circle cx="-62" cy="-70" r="30" fill="#e9eff5"/><circle cx="30" cy="-70" r="30" fill="#e9eff5"/><path d="M-82 -68q20 16 40 0M10 -68q20 16 40 0" stroke="#22303c" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-44 -22q28 -14 56 0" stroke="#1d3a4c" stroke-width="7" fill="none" stroke-linecap="round"/>
      <circle cx="112" cy="-84" r="12" fill="#e5484d"/><circle cx="112" cy="-50" r="12" fill="#26475c"/><path d="M-150 -8h-34v-16h34M150 -8h30v-16h-30" fill="#fff" stroke="#9fb3c4" stroke-width="3"/>`, { s });
  // The biscuit tin: body, things inside, lid
  const tin = (d, x, y, s, inside) => `<ellipse cx="${x}" cy="${y + 2}" rx="${92 * s}" ry="${8 * s}" fill="#0004"/>${inside}
      ${d.g("tin", x, y, `<path d="M-84 -84V-10Q-84 0 -70 0H70Q84 0 84 -10V-84Z" fill="#2b5fa8"/><path d="M-84 -58H84V-24H-84Z" fill="#f4cf6b"/>${d.text(0, -34, "Butter biscuits", { size: 18, w: 800, fill: "#3d2f06" })}<g fill="#fff8"><circle cx="-60" cy="-70" r="5"/><circle cx="-20" cy="-70" r="5"/><circle cx="20" cy="-70" r="5"/><circle cx="60" cy="-70" r="5"/></g>`, { s })}
      ${d.g("lid", x, y - 92 * s, `<path d="M-90 10V-6Q-90 -14 -80 -14H80Q90 -14 90 -6V10Z" fill="#1f4a86"/><rect x="-16" y="-22" width="32" height="9" rx="4" fill="#f4cf6b"/>`, { s })}`;
  const biscuit = (d, id, x, y, s = 1) => d.g(id, x, y, `<circle r="25" fill="#e0a552" stroke="#b67a2b" stroke-width="4"/><g fill="#b67a2b"><circle cx="-9" cy="-7" r="3"/><circle cx="9" cy="-7" r="3"/><circle cx="0" cy="8" r="3"/><circle cx="-13" cy="8" r="2.5"/><circle cx="13" cy="8" r="2.5"/></g>`, { s, c: "h" });
  const copies = (d, y = 154) => Array.from({ length: 14 }, (_, k) => d.g("c" + k, 433 + (k % 7) * 29, y + (k > 6) * 32, `<rect x="-12" y="-13" width="24" height="26" rx="4" fill="#7fe0b0"/><path d="M-6 -3h12M-6 4h12" stroke="#17573a" stroke-width="3"/>`)).join("");
  const visitor = (d, id, x, y) => d.g(id, x, y, `<circle cx="0" cy="-26" r="17" fill="none" stroke="#ff9f9f" stroke-width="4" stroke-dasharray="6 5"/><path d="M-30 24Q-30 -5 0 -5Q30 -5 30 24" fill="none" stroke="#ff9f9f" stroke-width="4" stroke-dasharray="6 5"/>`, { c: "h" });
  const machines = (d, hall = true) => `${d.wire("w1", 250, 184, 164, 96)}${d.wire("w2", 246, 196, 164, 196)}${hall ? d.wire("w3", 250, 210, 164, 292) + d.node("hall1", 94, 306, "Hall 1", { icon: "🖨️", w: 132 }) : ""}${d.node("srv", 94, 84, "38 servers", { icon: "🗄️", w: 146 })}${d.node("pcs", 94, 196, "240 PCs", { icon: "💻", w: 142 })}`;

  window.LabFilm.films["lock-c11"] = {
    title: "The morning every file had the same ending",
    cast: { ...T, colleague: { name: "The colleague from the plate room", color: "#ffe3b8", voice: "bf_isabella", like: /moira|tessa/i, pitch: 0.85 } },
    scenes: [
      { name: "The night", draw: (d) => `${d.night()}${[["Book", "#2f8f6b"], ["Invoice", "#3b6ea5"], ["Photo", "#b8651f"], ["Letter", "#7a3fa0"]].map(([n, c], k) => file(d, k, 110 + k * 140, 268, n, c)).join("")}
          ${[0, 1, 2, 3].map((k) => ending(d, k, 110 + k * 140, 352)).join("")}${[0, 1, 2, 3].map((k) => lock(d, "k" + k, 110 + k * 140, 262, 1.7)).join("")}
          ${d.title("Every file had", "the same ending")}`,
        lines: [
          { say: "It's night in a printing company. All files are asleep.", gap: 0.5 },
          { say: "Click. Click. Click. Click!", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.show("k0", "k1", "k2", "k3", "e0", "e1", "e2", "e3"); s.cam(320, 290, 1.12); } },
        ] },
      { name: "The quiet hall", draw: (d) => `<rect width="640" height="400" fill="#d5dfe6"/><path d="M0 250H640V400H0Z" fill="#b3c2cc"/>${d.clockFace(228, 58, 32, "#7a4b2a", 0)}${press(d, "press", 440, 322, 1)}${d.who("narayani", 136, 262, 1.3)}${d.table(326, "#8397a5")}
          ${d.g("note", 424, 246, `<rect x="-104" y="-54" width="208" height="108" rx="10" fill="#1d1a19" stroke="#e5484d" stroke-width="6"/>${d.text(0, -8, "Your files", { size: 26, w: 800, fill: "#fff" })}${d.text(0, 28, "are locked. Pay!", { size: 24, w: 800, fill: "#ff8f8f" })}`, { c: "h" })}
          ${d.sign("books", 450, 238, ["1,100,000", "books to print"], { size: 32 })}${d.sign("days", 450, 58, "School starts in 21 days", { size: 23, fill: "#ffd54a" })}`,
        lines: [
          { say: "At six, the early shift comes. It's so quiet! You can hear the clock.", gap: 0.5, do: (s) => s.cam(400, 180, 1.12) },
          { by: "narayani", say: "No file opens! Not even the photos of the summer party.", gap: 0.4, do: (s) => s.cam(190, 200, 1.3) },
          { by: "narayani", say: "And each screen shows a note. It asks for money.", gap: 0.5, do: (s) => { s.show("note"); s.cam(400, 230, 1.25); } },
          { say: "One point one million school books are still missing. And school starts in twenty-one days.", cap: "1.1 million school books are still missing. And school starts in 21 days.", gap: 0.7, do: (s) => { s.cam(); s.hide("note"); s.show("books", "days"); } },
        ] },
      { name: "We have backups", draw: (d) => `<rect width="640" height="400" fill="#e8e0cf"/><path d="M0 250H640V400H0Z" fill="#d0c3a8"/>${d.who("narayani", 122, 262, 1.3)}${d.table()}
          ${d.laptop("lap", 430, 214, `${d.text(0, -34, "Backup report", { size: 15, w: 700, fill: "#a9c1da" })}${d.g("full", 0, 12, d.text(0, 0, "14 copies", { size: 27, w: 800, fill: "#fff" }) + d.text(0, 32, "every night", { size: 17, w: 700, fill: "#8df5b4" }))}
            ${d.g("zero", 0, 12, d.text(0, 0, "0 copies", { size: 32, w: 800, fill: "#ff9f9f" }), { c: "h" })}${d.g("ok", 0, 38, `<rect x="-62" y="-14" width="124" height="27" rx="8" fill="#1d7a45"/>${d.text(0, 6, "Status: OK", { size: 17, w: 800, fill: "#fff" })}`, { c: "h" })}`, { s: 1.5 })}`,
        lines: [
          { by: "narayani", say: "But we have backups! Fourteen copies.", gap: 0.5, do: (s) => s.cam(300, 210, 1.08) },
          { say: "This morning, the report says: zero copies. Status, OK. So where are they?", cap: "This morning, the report says: 0 copies. Status: OK. So where are they?", gap: 1, do: (s) => { s.hide("full"); s.show("zero", "ok"); s.on("lap", "shake"); s.cam(430, 220, 1.45); } },
        ] },
      { name: "How the system works", draw: (d) => `${d.grid()}${machines(d)}${d.wire("w4", 374, 180, 454, 106)}${d.node("admin", 310, 196, "Admin", { icon: "🔑", w: 128, fill: "#ffd54a" })}${d.node("backup", 520, 92, "Backups", { icon: "💾", w: 138 })}${copies(d)}${d.sign("easy", 480, 306, ["1 account", "for everything"], { size: 24, fill: "#ffd54a" })}`,
        lines: [
          { say: "The company has servers, PCs, and a big machine in hall one.", gap: 0.4, do: (s) => { s.on("srv", "hot"); s.on("pcs", "hot"); s.on("hall1", "hot"); } },
          { say: "Every night, the files are copied to the backup server.", gap: 0.5, do: (s) => { ["srv", "pcs", "hall1"].forEach((n) => s.off(n, "hot")); s.on("backup", "hot"); s.send([[94, 84], [310, 50], [520, 92]], { t: "Copy", fill: "#7fe0b0", ms: 1000 }); } },
          { say: "One administrator account opens everything. That's practical.", gap: 0.6, do: (s) => { s.off("backup", "hot"); s.on("admin", "hot"); [[94, 84], [94, 196], [94, 306], [520, 92]].forEach((p) => s.send([[310, 196], p], { t: "🔑", ms: 1200 })); s.show("easy"); } },
        ] },
      { name: "The team", draw: (d) => `${d.tala("#2b3160")}${d.who("somnath", 100, 262, 1.12)}${d.who("narayani", 246, 262, 1.12)}${d.who("kalindi", 394, 262, 1.12)}${d.who("damayanti", 540, 262, 1.12)}${d.table()}${d.cups(170, 312, 460)}
          ${d.sign("weapon", 176, 92, "Super weapon?", { size: 20, fill: "#ffc1c1" })}`,
        lines: [
          { by: "somnath", say: "All machines in one night! That's a super weapon!", gap: 0.4, do: (s) => { s.show("weapon"); s.cam(160, 210, 1.3); } },
          { by: "narayani", say: "Or did the backups never work?", gap: 0.4, do: (s) => { s.hide("weapon"); s.cam(250, 235, 1.4); } },
          { by: "kalindi", say: "Please, does anything still print?", gap: 0.3, do: (s) => s.cam(394, 235, 1.4) },
          { by: "narayani", say: "Hall two! It's old, and it hangs on no cable.", gap: 0.5, do: (s) => s.cam(280, 235, 1.35) },
          { by: "damayanti", say: "Fourteen copies, and none this morning. What did you trust?", gap: 1, do: (s) => s.cam(500, 230, 1.45) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(6, 25, "06:25, and the clock is ticking"),
        lines: [
          { say: "Now you. It's twenty-five past six, and everybody looks at you. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Switch off and wipe all machines, and install everything again" },
            { l: "B", t: "Pull the network cables, switch off the wifi, and leave the machines on" },
            { l: "C", t: "Write to the address in the note, and ask for the price" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then you destroy the only traces. You can't find out how the visitor came in, and the door stays open. B is better: pull the cables, and leave the machines on.",
            B: "Good choice! Nothing more can be locked or sent out. And a machine that stays on keeps its traces.",
            C: "It's too early. You don't know what's left. A hurried message only shows that you're afraid. B is better: pull the cables, and leave the machines on." } },
        ] },
      { name: "The cause", draw: (d) => `${d.grid("#1c1d3a")}${machines(d)}${d.wire("w4", 374, 180, 454, 106)}${d.node("admin", 310, 196, "Admin", { icon: "🔑", w: 128, fill: "#ffd54a" })}${d.node("backup", 520, 92, "Backups", { icon: "💾", w: 138 })}${copies(d)}
          ${visitor(d, "visitor", 310, 330)}${d.sign("box", 310, 372, "Old remote access box", { size: 17, fill: "#2d3f5c", ink: "#ffc1c1" })}
          ${d.sign("min", 520, 172, ["14 copies gone", "in 17 minutes"], { size: 22, fill: "#e5484d", ink: "#fff" })}${d.sign("rep", 520, 270, ["Failed jobs: 0", "Status: OK"], { size: 22, fill: "#1d7a45", ink: "#fff" })}
          ${lock(d, "l1", 190, 84, 1.3)}${lock(d, "l2", 188, 196, 1.3)}${lock(d, "l3", 180, 306, 1.3)}${lock(d, "l4", 608, 92, 1.1)}${d.sign("all", 310, 62, ["278 machines,", "1 account"], { size: 22 })}
          ${d.rule("One key for everything,", "also for the spare key.")}`,
        lines: [
          { say: "A visitor came in through an old box for remote access. Now, after nineteen days, the visitor has the administrator account.", gap: 0.5, do: (s) => { s.show("visitor", "box"); s.on("admin", "shake"); s.send([[310, 310], [310, 200]], { t: "🔑", fill: "#ffc1c1", ms: 1200 }); } },
          { say: "That account switches off the backup jobs. Then it deletes all copies, in seventeen minutes.", gap: 0.5, do: (s) => { s.off("admin", "shake"); s.on("w4", "dead"); s.hide(...Array.from({ length: 14 }, (_, k) => "c" + k)); s.show("min"); s.cam(470, 150, 1.35); } },
          { say: "The report counts failed jobs. No jobs, no failures. Status, OK!", cap: "The report counts failed jobs. No jobs, no failures. Status: OK!", gap: 0.8, do: (s) => { s.show("rep"); s.cam(470, 210, 1.35); } },
          { say: "Then the same account locks every machine.", gap: 0.5, do: (s) => { s.cam(); s.show("l1", "l2", "l3", "l4", "all"); ["w1", "w2", "w3"].forEach((w) => s.on(w, "dead")); } },
          { say: "One key for everything, also for the spare key. And nobody had tried a full restore.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The biscuit tin", draw: (d) => `<rect width="640" height="400" fill="#ecdcc6"/><path d="M0 250H640V400H0Z" fill="#d2bb9a"/><g fill="#a9b4bf" stroke="#7d8995" stroke-width="3">${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${40 + k * 98}" y="24" width="72" height="54" rx="4"/>`).join("")}</g><path d="M20 84H620" stroke="#7a4b2a" stroke-width="9"/>
          ${d.who("padmaja", 90, 262, 1.15)}${d.person("colleague", 548, 262, { style: "knot", hair: "#e2e0dc", cloth: "#5a7d6a", shawl: "#f0d9a4", glasses: true, bindi: true, skin: "#a86f45", s: 1.15 })}${d.table()}
          ${tin(d, 318, 366, 1.25, `${d.g("disk", 318, 216, `<rect x="-52" y="-34" width="104" height="72" rx="10" fill="#2d3846"/><rect x="-42" y="-24" width="84" height="38" rx="5" fill="#fff"/>${d.text(0, 2, "16 October", { size: 15, w: 800 })}<circle cx="38" cy="27" r="5" fill="#35c46a"/>`, { s: 1.15, c: "h" })}
            ${d.g("stuff", 318, 214, `<g stroke="#0003" stroke-width="2"><circle cx="-62" cy="-8" r="15" fill="#e5484d"/><circle cx="-30" cy="-34" r="13" fill="#3b6ea5"/><circle cx="58" cy="-18" r="16" fill="#2f8f6b"/><circle cx="4" cy="-14" r="12" fill="#ffd54a"/></g><g fill="#0006"><circle cx="-66" cy="-8" r="2.5"/><circle cx="-58" cy="-8" r="2.5"/><circle cx="-34" cy="-34" r="2.5"/><circle cx="-26" cy="-34" r="2.5"/><circle cx="54" cy="-18" r="2.5"/><circle cx="62" cy="-18" r="2.5"/></g><path d="M26 -60L36 18" stroke="#8793a0" stroke-width="4" stroke-linecap="round"/><path d="M-80 30Q-40 4 0 26T84 22" stroke="#ffe27a" stroke-width="13" fill="none"/><path d="M-60 14v9M-36 12v9M-10 18v9M18 25v9M46 26v9" stroke="#6b5310" stroke-width="2.5"/>`, { c: "h" })}`)}
          ${d.sign("check", 318, 112, "Copy. Unplug. Check!", { size: 24, fill: "#ffd54a" })}${d.sign("before", 318, 112, "5 days before the visitor", { size: 22, fill: "#1d7a45", ink: "#fff" })}`,
        lines: [
          { by: "padmaja", say: "Is there anything else that hangs on no cable?", gap: 0.3, do: (s) => s.cam(210, 240, 1.25) },
          { say: "A colleague brings a biscuit tin. Everybody looks hopeful. Buttons! Needles!", gap: 0.8, do: (s) => { s.cam(330, 250, 1.12); s.move("lid", 165, 92, 0.8); s.show("stuff"); } },
          { by: "colleague", say: "And below them, my disk. I copy the books, unplug it, and open one file to check.", gap: 0.5, do: (s) => { s.hide("stuff"); s.show("disk", "check"); s.cam(400, 220, 1.12); } },
          { say: "Her last copy is older than the first visit. The school books are saved!", gap: 0.8, do: (s) => { s.cam(); s.hide("check"); s.show("before"); s.on("disk", "hop"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${machines(d, false)}${d.wire("n1", 234, 88, 167, 85, "h")}${d.wire("n2", 234, 196, 165, 196, "h")}${d.g("watch", 210, 286, d.clockFace(0, 0, 40, "#ffd54a", 0), { c: "h" })}${d.wire("w4", 374, 180, 454, 106)}${d.node("admin", 310, 196, "Admin", { icon: "🔑", w: 128, fill: "#ffd54a" })}
          ${d.g("a1", 310, 90, `<rect x="-76" y="-22" width="152" height="44" rx="10" fill="#8fc1ff"/>${d.text(0, 7, "🔑 Server admin", { size: 17, w: 800 })}`, { c: "h" })}${d.g("a2", 310, 196, `<rect x="-76" y="-22" width="152" height="44" rx="10" fill="#c9b6ff"/>${d.text(0, 7, "🔑 PC admin", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("house", 520, 160, `<rect x="-112" y="-112" width="224" height="236" rx="16" fill="#1d7a4540" stroke="#8df5b4" stroke-width="5"/>`, { c: "h" })}${d.node("backup", 520, 92, "Backups", { icon: "💾", w: 138 })}${copies(d)}
          ${d.g("a3", 520, 248, `<rect x="-84" y="-22" width="168" height="44" rx="10" fill="#8df5b4"/>${d.text(0, 7, "🔑 Backup admin", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("safe", 520, 170, `<rect x="-94" y="-34" width="188" height="68" rx="12" fill="#ffd54a" stroke="#a8781c" stroke-width="4"/>${d.text(0, -5, "1 copy, locked", { size: 21, w: 800 })}${d.text(0, 22, "for 30 days", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.sign("paper", 118, 368, "On paper: 4 hours", { size: 17, fill: "#2d3f5c", ink: "#dfe7f2" })}${d.sign("truth", 322, 368, "In truth: 5 days", { size: 17, fill: "#2d3f5c", ink: "#ffb3b5" })}${d.sign("now", 520, 368, "Now: 11 hours", { size: 21, fill: "#1d7a45", ink: "#fff" })}`,
        lines: [
          { say: "The one big key is gone. Servers and PCs have separate administrator accounts.", gap: 0.4, do: (s) => { s.hide("admin", "w4", "w1", "w2"); s.show("a1", "a2", "n1", "n2"); s.send([[310, 90], [94, 84]], { t: "🔑", wait: 700, ms: 1100 }); s.send([[310, 196], [94, 196]], { t: "🔑", wait: 1300, ms: 1100 }); } },
          { say: "The backups live in another place, with their own administrator.", gap: 0.4, do: (s) => { s.show("house", "a3"); s.on("backup", "hot"); } },
          { say: "And one copy is locked for thirty days. Nobody can delete it.", cap: "And one copy is locked for 30 days. Nobody can delete it.", gap: 0.5, do: (s) => { s.off("backup", "hot"); s.show("safe"); s.send([[310, 196], [420, 175]], { t: "Delete!", fill: "#ffc1c1", stop: true, ms: 1000 }); } },
          { say: "Then they test the full restore. The plan said four hours. The truth was five days. Now it's eleven hours.", gap: 0.8, do: (s) => { s.cam(); s.show("watch", "paper", "truth", "now"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["Your backups must survive", "your own administrator."], "Keep one copy off the network.", "Test the restore, with a stopwatch.",
          tin(d, 102, 344, 0.92, `${biscuit(d, "b1", 60, 252, 1.05)}${biscuit(d, "b2", 146, 250, 1.05)}${biscuit(d, "b3", 103, 236, 1.15)}`)),
        lines: [
          { by: "damayanti", say: "Your backups must survive your own administrator.", gap: 0.4, do: (s) => s.show("l1") },
          { say: "Keep one copy off the network. And test the restore.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "narayani", say: "I've brought you a tin. Open it!", gap: 0.6, do: (s) => s.on("tin", "shake") },
          { say: "Butter biscuits! Nobody here has ever seen that before.", gap: 0.9, do: (s) => { s.off("tin", "shake"); s.move("lid", 0, -84); s.show("b1", "b2", "b3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.on("b3", "hop") },
        ] },
    ],
  };
})();
