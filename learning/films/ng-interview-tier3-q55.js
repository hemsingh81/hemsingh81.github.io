/* The interview film ng-interview-tier3-q55: the old menu card and the lost soup */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const panel = (d, a, b) => `<rect x="70" y="10" width="500" height="104" rx="18" fill="#fff8ea"/>${d.title(a, b, 54).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}`;
  const menu = (d, id, x, y, fill, c = "", s = 1) => d.g(id, x, y, `<rect x="-32" y="-44" width="64" height="88" rx="5" fill="${fill}" stroke="#8a5a35" stroke-width="3"/><path d="M-18 -26h36M-18 -10h36M-18 6h28M-18 22h32" stroke="#8a7a66" stroke-width="4" stroke-linecap="round"/>${fill === "#f0d27a" ? `<circle cx="12" cy="26" r="11" fill="none" stroke="#a85f2c" stroke-width="4" opacity=".7"/>` : ""}`, { c, s });
  const gopal = (d, x, y, s = 1.2, id = "gopal") => d.person(id, x, y, { style: "side", hair: "#8d8681", moustache: "#8d8681", cloth: "#7a5a3c", skin: "#a96b3d", glasses: true, s });
  const form = (d, id, full, c = "h") => d.g(id, 320, 150, `<rect x="-70" y="-124" width="140" height="248" rx="8" fill="#fff" stroke="#b9a888" stroke-width="3"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="-58" y="${-108 + k * 28}" width="116" height="20" rx="4" fill="#eef1f4" stroke="#c3ced4"/>${full && k < 7 ? `<path d="M-50 ${-98 + k * 28}h${60 + (k * 23) % 40}" stroke="#3b6ea5" stroke-width="6" stroke-linecap="round"/>` : ""}`).join("")}`, { c });
  const dish = (d, id, x, y, tag, c = "h") => d.g(id, x, y, `<path d="M-34 6Q-34 -32 0 -32Q34 -32 34 6Z" fill="#cfd8df" stroke="#8fa0ad" stroke-width="2"/><circle cy="-34" r="5" fill="#8fa0ad"/><rect x="-42" y="5" width="84" height="8" rx="4" fill="#8fa0ad"/><rect x="-46" y="18" width="92" height="28" rx="6" fill="#fffdf6"/>${d.text(0, 38, tag, { size: 16, w: 800 })}`, { c });
  const tabCard = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-62" y="-74" width="124" height="148" rx="8" fill="#f0d27a" stroke="#8a5a35" stroke-width="4"/>${d.text(0, -46, "Pankaj's tab", { size: 17, w: 800, fill: "#7a4b2a" })}<path d="M-46 -34h92" stroke="#8a5a35" stroke-width="3"/>${["Orders", "Stock", "Returns"].map((t, k) => d.text(0, -6 + k * 30, t, { size: 19, w: 700 })).join("")}`, { c });
  const version = (d, id, x, y, t, fill = "#fffdf6", c = "h") => d.g(id, x, y, `<rect x="-58" y="-18" width="116" height="36" rx="6" fill="${fill}" stroke="#8a6a4a" stroke-width="2"/>${d.text(0, 6, t, { size: 17, w: 800 })}`, { c });

  window.LabFilm.films["ng-interview-tier3-q55"] = { title: "The old menu card and the lost soup", cast: { ...T },
    scenes: [
      { name: "The restaurant", draw: (d) => `${d.room("#f4dcb8", "#c99a70", { sky: "#f3a56a" })}
          <g>${[44, 596].map((x) => `<path d="M${x} 0V142" stroke="#7a4b2a" stroke-width="3"/><path d="M${x - 24} 166Q${x} 120 ${x + 24} 166Z" fill="#d9603a"/><circle cx="${x}" cy="170" r="8" fill="#ffe9a8"/>`).join("")}</g>
          ${d.person("guest", 170, 256, { style: "short", hair: "#2a211d", cloth: "#46698a", skin: "#b97a4b", s: 1.25 })}${d.person("waiter", 470, 256, { style: "curly", hair: "#1f1b1a", cloth: "#f6f5f0", skin: "#c58a5a", s: 1.25 })}${d.table(314, "#8a4f43")}
          ${menu(d, "old", 238, 314, "#f0d27a")}${menu(d, "new", 402, 314, "#fff")}
          ${d.bubble("which", 566, 204, "Which soup?")}${panel(d, "The old menu card", "and the lost soup")}`,
        lines: [
          { say: "A guest reads an old menu card. He orders the soup. But today, the soup has a new name.", gap: 0.8, do: (s) => { s.move("new", 8, -30, 1.1); s.show("which"); } },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${menu(d, "card", 522, 310, "#f0d27a")}${d.sign("q", 310, 60, "Errors after every release", { size: 22 })}`),
        lines: [
          { by: "madhavi", say: "After every release, people with old tabs get errors. How do you repair that for good?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.12); s.show("q"); } },
          { by: "tanay", say: "I know this! My favourite restaurant has a new menu, and I have the old card.", gap: 0.8, do: (s) => { s.hide("q"); s.cam(440, 240, 1.3); s.move("card", -4, -24, 1.15); } },
        ] },
      { name: "Pankaj's long day", draw: (d) => `${d.room("#e4e8ec", "#b8bec4", { sky: "#bfe0f2" })}
          ${[64, 128].map((y) => `<path d="M20 ${y}H230" stroke="#8a5a35" stroke-width="7"/>${[0, 1, 2, 3].map((k) => `<rect x="${30 + k * 50}" y="${y - 36 + (k % 2) * 6}" width="38" height="${32 - (k % 2) * 6}" fill="#c48d4c"/><path d="M${49 + k * 50} ${y - 36 + (k % 2) * 6}v12" stroke="#f1d9a8" stroke-width="7"/>`).join("")}`).join("")}
          ${d.g("c9", 310, 62, d.wallClock(0, 0, 9, 0) + d.text(0, 52, "09:00", { size: 20, w: 800 }), { c: "h" })}${d.g("c14", 310, 62, d.wallClock(0, 0, 14, 0) + d.text(0, 52, "14:00", { size: 20, w: 800 }), { c: "h" })}${d.g("c1420", 310, 62, d.wallClock(0, 0, 14, 20) + d.text(0, 52, "14:20", { size: 20, w: 800 }), { c: "h" })}
          ${d.g("flag", 420, 150, `<path d="M-64 -28V50" stroke="#8a5a35" stroke-width="6"/><path d="M-64 -28H64L48 -6L64 16H-64Z" fill="#bfe3c4"/>${d.text(-6, 1, "Version 42", { size: 18, w: 800 })}`, { c: "h" })}
          ${gopal(d, 130, 254)}${d.g("cl", 0, 0, d.who("chitralekha", 540, 254, 1.15), { c: "h" })}${d.table(316)}
          ${d.laptop("lap", 250, 312, "", { s: 0.75 })}
          ${d.g("v41", 250, 308, d.text(0, 0, "Version 41", { size: 20, fill: "#fff" }), { c: "h" })}${d.g("nf", 250, 308, d.text(0, 0, "File not found", { size: 19, w: 800, fill: "#ffb3a0" }), { c: "h" })}
          ${d.bubble("click", 150, 112, "But I only clicked!")}
          ${d.g("mine", 0, 0, d.laptop("lap2", 462, 340, d.text(0, -6, "Returns", { size: 30, w: 800, fill: "#fff" }) + d.text(0, 32, "✓", { size: 34, fill: "#7df0a8" }), { s: 0.62 }), { c: "h" })}`,
        lines: [
          { say: "Pankaj works at an online shop. At nine, he opens his page, and it stays open.", cap: "Pankaj works at an online shop. At 09:00, he opens his page, and it stays open.", do: (s) => { s.show("c9", "v41"); } },
          { say: "At two, a new version comes out. Everybody is happy.", cap: "At 14:00, a new version comes out. Everybody is happy.", gap: 0.4, do: (s) => { s.hide("c9"); s.show("c14", "flag"); } },
          { say: "Then Pankaj clicks on \"Returns\". And he gets an error.", gap: 0.8, do: (s) => { s.hide("c14", "v41"); s.show("c1420", "nf", "click"); s.cam(260, 210, 1.2); } },
          { by: "chitralekha", say: "Funny. On my computer, it works perfectly. So what's different here?", gap: 0.8, do: (s) => { s.hide("click"); s.cam(); s.show("cl", "mine"); s.cam(380, 240, 1.15); } },
        ] },
      { name: "How a page works", draw: (d) => `${d.grid()}${tabCard(d, "tab", 100, 150)}
          ${d.wire("w1", 164, 150, 258, 150, "h")}${d.wire("w2", 382, 150, 468, 150, "h")}
          ${d.node("in", 320, 150, "Entrance", { c: "h" })}${d.node("kit", 532, 150, "Kitchen", { c: "h" })}
          ${d.g("cover", 100, 310, `<path d="M-40 10Q-40 -34 0 -34Q40 -34 40 10Z" fill="#cfd8df"/><circle cy="-36" r="6" fill="#8fa0ad"/><rect x="-50" y="9" width="100" height="9" rx="4" fill="#8fa0ad"/>`, { c: "h" })}
          ${dish(d, "d1", 320, 280, "returns-a1")}${dish(d, "d2", 428, 280, "orders-b7")}${dish(d, "d3", 536, 280, "stock-c3")}
          ${d.g("clock", 100, 42, d.wallClock(0, 0, 4, 40, 0.9), { c: "h" })}`,
        lines: [
          { say: "A web page is like a menu card. It's a list of small files.", gap: 0.4, do: (s) => { s.show("tab"); s.cam(220, 180, 1.3); } },
          { say: "The browser brings a file only when you click.", gap: 1, do: (s) => { s.cam(); s.show("in", "kit", "w1", "w2"); s.send([[100, 150], [320, 150], [532, 150]], { t: "Orders", wait: 500 }); s.show("cover"); } },
          { say: "When a file changes, it gets a new name.", gap: 0.4, do: (s) => { s.hide("cover"); s.show("d1", "d2", "d3"); } },
          { say: "And an open tab keeps its card, for hours.", gap: 0.4, do: (s) => { s.hide("d1", "d2", "d3"); s.show("clock"); } },
        ] },
      { name: "Rohan's idea", draw: (d) => interview(d, `${menu(d, "card", 522, 312, "#f0d27a")}${menu(d, "white", 522, 312, "#fff", "h")}
          ${d.sign("load", 320, 62, "Please load again!", { size: 26, fill: "#fff3c9" })}
          ${[[180, 32], [460, 32], [180, 80], [460, 80]].map(([x, y], k) => d.sign("l" + k, x, y, "Please load again!", { size: 19, fill: "#fff3c9" })).join("")}
          ${form(d, "full", true)}${form(d, "empty", false)}${d.g("n30", 320, 302, `<rect x="-64" y="-18" width="128" height="36" rx="8" fill="#ffd54a"/>${d.text(0, 7, "30 fields", { size: 21, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Easy! We tell everybody: please load the page again.", gap: 0.4, do: (s) => { s.show("load"); s.cam(370, 190, 1.1); } },
          { by: "madhavi", say: "Every guest, after every release?", gap: 0.8, do: (s) => { s.hide("load"); s.cam(); s.show("l0", "l1", "l2", "l3"); } },
          { by: "tanay", say: "Then the page does it by itself. Suddenly, a new card!", gap: 0.4, do: (s) => { s.hide("l0", "l1", "l2", "l3", "card"); s.show("white"); s.move("white", -6, -30, 1.3); s.cam(440, 230, 1.3); } },
          { by: "madhavi", say: "Pankaj has a form with thirty fields. He's almost finished.", cap: "Pankaj has a form with 30 fields. He's almost finished.", gap: 0.4, do: (s) => { s.cam(); s.show("full", "n30"); } },
          { by: "tanay", say: "And now it's empty. He won't invite me for tea.", gap: 0.8, do: (s) => { s.hide("full", "n30"); s.show("empty"); s.cam(380, 240, 1.12); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 20, "14:20, and Pankaj clicks on Returns"),
        lines: [
          { say: "Now you. Old tabs ask for old files. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Keep the old files for 30 days, next to the new ones" },
            { l: "B", t: "Load every open tab again, at once" },
            { l: "C", t: "Write to all users: please load the page again" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The old tab finds its file, and Pankaj can work. The new version can wait for a good moment.",
            B: "Then everybody has the new card. But Pankaj's form is gone. A is better: keep the old files next to the new ones.",
            C: "Some will read it, and many won't. And after the next release, you write again. A is better: keep the old files next to the new ones." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#eee4d2", "#c4a67e", { sky: "" })}
          ${[150, 250].map((y) => `<path d="M24 ${y}H284" stroke="#8a5a35" stroke-width="9"/>`).join("")}
          ${d.g("a1", 90, 100, `<path d="M-34 34Q-34 -4 0 -4Q34 -4 34 34Z" fill="#cfd8df" stroke="#8fa0ad" stroke-width="2"/><circle cy="-6" r="5" fill="#8fa0ad"/>`, { c: "h" })}${d.g("a2", 214, 100, `<path d="M-34 34Q-34 -4 0 -4Q34 -4 34 34Z" fill="#cfd8df" stroke="#8fa0ad" stroke-width="2"/><circle cy="-6" r="5" fill="#8fa0ad"/>`, { c: "h" })}
          ${version(d, "new1", 90, 176, "Version 42", "#bfe3c4")}${version(d, "new2", 214, 176, "Version 42", "#bfe3c4")}
          ${d.g("ct", 0, 0, d.who("chitralekha", 400, 256, 1.15))}
          ${d.table(330)}<g transform="translate(556 270)"><path d="M-58 -30H58L46 96H-46Z" fill="#7d8b96"/><rect x="-66" y="-42" width="132" height="14" rx="6" fill="#5f6d78"/>${d.text(0, 40, "Bin", { size: 24, w: 800, fill: "#fff" })}</g>
          ${version(d, "old1", 90, 176, "Version 41", "#ffd9a8", "slow")}${version(d, "old2", 214, 176, "Version 41", "#ffd9a8", "slow")}
          ${d.g("gap", 154, 282, `<rect x="-66" y="-22" width="132" height="44" rx="8" fill="none" stroke="#a8481f" stroke-width="4" stroke-dasharray="8 6"/>${d.text(0, 9, "Empty", { size: 22, w: 800, fill: "#a8481f" })}`, { c: "h" })}
          ${d.g("serve", 290, 210, `<ellipse cy="96" rx="110" ry="24" fill="#fff" stroke="#c3ced4" stroke-width="4"/>${menu(d, "mc", 0, 52, "#fff")}<g transform="translate(0 -60)"><path d="M-64 40Q-64 -26 0 -26Q64 -26 64 40Z" fill="#cfd8df" stroke="#8fa0ad" stroke-width="3"/><circle cy="-30" r="8" fill="#8fa0ad"/></g>${d.person("w2", 138, 40, { style: "curly", hair: "#1f1b1a", cloth: "#f6f5f0", skin: "#c58a5a", s: 1.1 })}<path d="M112 -10Q60 -100 8 -88" stroke="#f6f5f0" stroke-width="20" fill="none" stroke-linecap="round"/><circle cx="6" cy="-88" r="13" fill="#c58a5a"/>`, { c: "h" })}
          ${d.rule("Old tabs live for hours.", "Add files, keep old ones.")}`,
        lines: [
          { by: "chitralekha", say: "At two, the new files came in. And the old ones went into the bin!", cap: "At 14:00, the new files came in. And the old ones went into the bin!", gap: 0.8, do: (s) => { s.show("a1", "a2", "new1", "new2", "old1", "old2"); s.move("old1", 466, 38, 0.9); s.move("old2", 342, 80, 0.9); } },
          { say: "Pankaj's tab asked for an old name. The kitchen didn't know it.", gap: 0.6, do: (s) => { s.send([[560, 376], [154, 282]], { t: "returns-a1", wait: 200 }); s.show("gap"); } },
          { say: "Sometimes the server sends the start page instead. You order soup, and get a menu card on a plate!", gap: 0.8, do: (s) => { s.hide("gap", "ct"); s.show("serve"); } },
          { say: "Old tabs live for hours. So add new files, and keep the old ones.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${tabCard(d, "tab", 90, 110, "")}
          ${d.wire("w1", 154, 80, 258, 80)}${d.wire("w2", 382, 80, 468, 80)}${d.node("in", 320, 80, "Entrance")}${d.node("kit", 532, 80, "Kitchen")}
          ${[0, 1].map((r) => d.g("s" + r, 500, 164 + r * 70, `<rect x="-116" y="-26" width="232" height="52" rx="8" fill="#8a5a35"/>${d.text(-52, 7, "Version " + (41 + r), { size: 18, w: 800, fill: "#fff" })}${[0, 1, 2].map((k) => `<path d="M${20 + k * 30} 10q0 -22 12 -22q12 0 12 22z" fill="#cfd8df"/>`).join("")}`, { c: "h" })).join("")}
          ${d.sign("stay", 290, 164, "Stays 30 days", { size: 19, fill: "#ffd54a" })}
          ${d.g("card2", 240, 270, `<ellipse cy="40" rx="66" ry="14" fill="#fff"/>${menu(d, "mc", 0, 0, "#fff")}`, { c: "h" })}
          ${d.g("lap", 0, 0, d.laptop("l", 290, 280, `<rect x="-88" y="-52" width="176" height="30" rx="6" fill="#ffd54a"/>${d.text(0, -32, "New version ready", { size: 17, w: 800 })}${[0, 1, 2].map((k) => `<rect x="-80" y="${-10 + k * 22}" width="160" height="15" rx="4" fill="#eef4fa"/><path d="M-72 ${-2 + k * 22}h${90 + k * 20}" stroke="#3b6ea5" stroke-width="5"/>`).join("")}`, { s: 0.88 }), { c: "h" })}
          ${d.g("gp", 0, 0, gopal(d, 76, 306, 0.85), { c: "h" })}${d.bubble("tea", 142, 214, "Tea?")}
          ${version(d, "k41", 434, 310, "41", "#ffd9a8")}${version(d, "k42", 558, 310, "42", "#bfe3c4")}
          ${d.then("Before: File not found", "Now: Returns opens", 370)}`,
        lines: [
          { by: "chitralekha", say: "The new files come in, and the old ones stay for thirty days.", cap: "The new files come in, and the old ones stay for 30 days.", gap: 0.6, do: (s) => { s.show("s0", "s1", "stay"); } },
          { by: "chitralekha", say: "And if a file's missing, the server says so. No menu on a plate.", gap: 0.8, do: (s) => { s.hide("stay"); s.show("card2"); s.send([[532, 80], [320, 80], [90, 80]], { t: "Not here, sorry", wait: 300 }); s.hide("card2"); } },
          { say: "A small note says: new version ready. The page changes only when no work is lost.", gap: 0.4, do: (s) => { s.show("lap", "gp"); } },
          { say: "And now, \"Returns\" just opens.", gap: 0.8, do: (s) => { s.show("before", "after", "tea"); } },
          { say: "The price: for a while, the server must understand both versions.", gap: 0.8, do: (s) => { s.hide("before", "after", "tea"); s.show("k41", "k42"); s.on("k41", "hop"); s.on("k42", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Keep the old files for a while.", "Missing something? Say it honestly.", "Never reload in the middle of work.", `
          <rect x="36" y="300" width="156" height="14" rx="6" fill="#8a4f43"/><path d="M64 312V380M164 312V380" stroke="#8a4f43" stroke-width="10"/>${menu(d, "tc", 74, 256, "#f0d27a")}
          ${d.g("bowl", 150, 284, `<path d="M-38 -6H38Q34 24 0 24Q-34 24 -38 -6Z" fill="#fff" stroke="#8fa0ad" stroke-width="3"/><ellipse cy="-6" rx="38" ry="9" fill="#e8943d" stroke="#8fa0ad" stroke-width="3"/><path d="M-12 -20q-8 -12 0 -22M10 -20q-8 -12 0 -22" stroke="#c9a77f" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h slow" })}`),
        lines: [
          { by: "tanay", say: "Keep the old files for a while.", do: (s) => s.show("l1") },
          { by: "tanay", say: "If something is missing, say it honestly.", do: (s) => s.show("l2") },
          { by: "chitralekha", say: "And never load again in the middle of somebody's work.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "Rohan still has his old card. And he gets his soup, for thirty days.", cap: "Rohan still has his old card. And he gets his soup, for 30 days.", gap: 0.8, do: (s) => { s.show("bowl"); s.move("bowl", -8, -6, 1.15); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.move("bowl", 0, 0) },
        ] },
    ] };
})();
