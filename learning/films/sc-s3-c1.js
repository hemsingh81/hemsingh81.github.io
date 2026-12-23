/* Scale Chronicles 3.1: The rubber duck and the slow evening */
(() => {
  const T = window.LabFilm.team;
  // Shared by the six films: Duckworth, Ma, the whiteboard
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const keyboard = (x, y, w = 170) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2} -10H${w / 2}L${w / 2 + 10} 16H${-w / 2 - 10}Z" fill="#4a5260"/><path d="M${-w / 2 + 8} -3H${w / 2 - 8}M${-w / 2 + 5} 5H${w / 2 - 5}" stroke="#d5dbe4" stroke-width="5" stroke-dasharray="9 4"/></g>`;
  const ma = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "knot", hair: "#f4f2ee", glasses: true, bindi: true, cloth: "#f1e3bd", shawl: "#f8edd0", trim: "#c0392b", skin: "#b97a4b" })}
    <path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70" stroke="#c0392b" stroke-width="6" fill="none"/>
    <g transform="translate(40 30) rotate(8)"><rect x="-14" y="-24" width="28" height="46" rx="5" fill="#23282f"/><rect x="-10" y="-19" width="20" height="34" rx="2" fill="#dcecf8"/><ellipse cx="0" cy="22" rx="17" ry="10" fill="#b97a4b"/></g>`, { s, c });
  const board = (d, id, x, y, days, c = "") => d.g(id, x, y, `<rect x="-100" y="-38" width="200" height="76" rx="7" fill="#fdfefe" stroke="#8d99a6" stroke-width="6"/>${d.text(0, -8, "Fan-out incident:", { size: 19, w: 700 })}${d.text(0, 24, days + " days ago", { size: 24, w: 800, fill: "#b4432f" })}`, { c });
  const win = (x, y, sky = "#bfe0f2", rain = false) => `<g transform="translate(${x} ${y})"><rect width="112" height="96" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/>${rain ? `<path d="M14 12l-6 16M38 26l-6 16M70 10l-6 16M96 30l-6 16M22 58l-6 16M80 62l-6 16M50 68l-6 16M102 68l-5 14" stroke="#e8f2ff" stroke-width="3" stroke-linecap="round"/>` : ""}<path d="M56 0v96M0 48h112" stroke="#7a4b2a" stroke-width="4"/></g>`;
  const wall = (w = "#efe6da", f = "#cdb89d") => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const roundMa = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="60" fill="#f6d9b0" stroke="#7a4b2a" stroke-width="6"/>${ma(d, id + "-m", 0, 18, 0.5)}`, { c });
  const flask = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-17" y="-68" width="34" height="68" rx="9" fill="#aab6c2"/><rect x="-10" y="-80" width="20" height="14" rx="3" fill="#5d6873"/><path d="M-9 -60v50" stroke="#fff8" stroke-width="5" stroke-linecap="round"/></g>`;
  const snap = (heart = true) => `<rect x="-38" y="-52" width="76" height="66" rx="4" fill="#bfe0f2"/><rect x="-28" y="-28" width="56" height="30" rx="6" fill="#d9a23a"/><path d="M-20 -20h12M-2 -20h12M16 -20h6" stroke="#fff" stroke-width="9"/><circle cx="-16" cy="4" r="5" fill="#333"/><circle cx="16" cy="4" r="5" fill="#333"/><path d="M0 -28L12 -44" stroke="#555" stroke-width="2"/>${heart ? `<path d="M0 58C-28 42 -16 24 0 36C16 24 28 42 0 58Z" fill="#e0556b"/>` : ""}`;
  const sys = (d, boxes, lines, extra) => d.system(boxes, lines, extra);
  const stud = (d, id, x, k, c = "") => d.person(id, x, 318, { s: 0.7, c, style: ["curly", "plait", "short", "bob"][k], cloth: ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94"][k] });
  window.LabFilm.films["sc-s3-c1"] = { title: "The rubber duck and the slow evening", cast: { ...T },
    scenes: [
      { name: "The duck", draw: (d) => `${wall("#4b4262", "#5d4d63")}${win(34, 150, "#53678a", true)}
          <path d="M556 150L510 326H640V200Z" fill="#ffd98a" opacity=".18"/><path d="M600 326V180L566 150" stroke="#39434f" stroke-width="7" fill="none"/><path d="M540 140L578 128L596 160L552 176Z" fill="#e8a33d"/>
          ${d.table()}${keyboard(320, 340, 230)}${duck(d, "duck", 312, 332, 1.45, "h")}${flask(490, 342)}
          ${d.title("The rubber duck", "and the slow evening", 62)}`,
        lines: [
          { say: "This is Duckworth. He's a rubber duck, and tonight he gets a job.", gap: 0.8, do: (s) => { s.show("duck"); s.cam(320, 205, 1.04); } },
        ] },
      { name: "The photo contest", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "#7f93ad", extra: `<path d="M520 36l-6 16M546 52l-6 16M590 38l-6 16M530 82l-6 16M598 80l-6 16M568 90l-6 16" stroke="#eef6ff" stroke-width="3" stroke-linecap="round"/>` })}
          ${board(d, "bd", 230, 72, 0)}
          ${d.who("kalyani", 88, 244, 1.2)}${d.who("ramesh", 310, 264, 1.15)}${d.who("keerthi", 524, 264, 1.15)}${d.table()}${flask(538, 370)}${duck(d, "duck", 600, 368, 0.5)}${d.cups(190, 330)}
          ${d.phone("pic", 420, 108, snap(), { s: 0.8, c: "h" })}
          ${d.phone("load", 420, 108, `<circle cy="-22" r="22" fill="none" stroke="#c9d3dd" stroke-width="7"/><path d="M0 -44a22 22 0 0 1 22 22" stroke="#3b6ea5" stroke-width="7" fill="none" stroke-linecap="round"/>${d.text(0, 34, "Loading…", { size: 20, w: 700 })}`, { s: 0.8, c: "h" })}
          ${roundMa(d, "ma", 420, 96)}${d.bubble("hello", 420, 182, "Hello?", { fill: "#fff1cf" })}`,
        lines: [
          { say: "Sangam is a small app for photos. Tonight, students vote for the best picture.", gap: 0.4, do: (s) => { s.cam(350, 190, 1.05); s.show("pic"); } },
          { by: "kalyani", say: "Twelve colleges are watching us! What does the user see?", gap: 0.5, do: (s) => { s.cam(250, 196, 1.2); s.hide("pic"); } },
          { by: "keerthi", say: "A turning circle.", gap: 0.8, do: (s) => { s.cam(390, 196, 1.2); s.show("load"); } },
          { by: "kalyani", say: "My mother says she can't like a single photo. And Ma never waits.", gap: 0.8, do: (s) => { s.cam(); s.hide("load"); s.show("ma", "hello"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall()}
          ${d.node("app", 160, 300, "App", { icon: "🖥️", w: 160, h: 96 })}${d.drum("db", 480, 300, "Database", { w: 160, h: 110 })}${d.lamp("l", 545, 240)}
          ${d.bars("b", 100, 60, 440, [["Visitors", 3, "", "#3b6ea5"], ["Waiting", 30, "x 30", "#c8643c"]], { ink: "#22303c" })}${d.text(160, 90, "x 3", { size: 22, w: 800, id: "x3", c: "h" })}
          ${d.g("zzz", 160, 222, d.text(0, 0, "Z z z", { size: 32, w: 800, fill: "#4a5a70" }), { c: "h" })}
          ${d.sign("full", 470, 194, "100% busy", { fill: "#c8643c", ink: "#fff", size: 24 })}`,
        lines: [
          { say: "There are three times more visitors. But the pages are thirty times slower.", cap: "There are 3 times more visitors. But the pages are 30 times slower.", gap: 0.5, do: (s) => s.show("b", "x3") },
          { say: "The app is nearly asleep. The database is completely full. Why?", gap: 1, do: (s) => { s.show("zzz", "full"); s.cam(320, 215, 1.05); } },
        ] },
      { name: "How the app works", draw: (d) => sys(d, { phone: [1, 2, "Phone", "📱", { c: "h" }], app: [2.5, 2, "App", "🖥️", { c: "h" }], db: [4, 2, "Database", "", { drum: true, c: "h" }], photos: [2.5, 3.6, "Photos", "🖼️", { c: "h" }] }, ["phone>app", "app>db", "app>photos"]),
        lines: [
          { say: "You open the app. It asks for the newest posts of your friends.", gap: 0.5, do: (s) => { s.show("phone", "app", "db", "photos"); s.send([[92, 158], [320, 158], [548, 158]], { t: "my friends?", wait: 900, ms: 1200 }); } },
          { say: "The database looks for them, and sends back twenty.", gap: 0.5, do: (s) => { s.on("db", "hot"); s.send([[548, 158], [320, 158], [92, 158]], { t: "20 posts", fill: "#c9f2d6", wait: 500, ms: 1200 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#efe6da", "#cdb89d"), ["ramesh", "kishore", "lalita", "keerthi"], { tea: false, extra: `
          ${d.cups(160, 600)}
          ${d.g("pile", 92, 352, [[-10, 10, -14], [8, 2, 9], [-2, -8, -3]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-38" y="-28" width="76" height="56" rx="3" fill="#fff"/><rect x="-32" y="-22" width="64" height="38" fill="#8fc1ff"/><path d="M-32 16l22-22l16 16l12-9l14 15z" fill="#4f7a55"/></g>`).join(""), { c: "h" })}
          ${d.laptop("lap", 476, 336, `<path d="M-84 -40H84" stroke="#ffb13d" stroke-width="6"/><path d="M-84 -55V45H90" stroke="#fff6" stroke-width="2" fill="none"/>`, { s: 0.6, c: "h" })}
          ${d.g("kettle", 590, 292, `<path d="M-22 -16h40v30h-40z" fill="#8c3b2e"/><path d="M-22 -8L-40 0" stroke="#8c3b2e" stroke-width="8"/><path d="M18 -10q20 8 0 20" stroke="#8c3b2e" stroke-width="6" fill="none"/><path d="M-41 2Q-44 24 -30 46" stroke="#a85f2c" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.g("book", 244, 350, `<rect x="-68" y="-28" width="136" height="62" rx="6" fill="#2f5d8c"/><rect x="-60" y="-20" width="120" height="46" rx="3" fill="#fffdf6"/>${d.text(0, 9, "The Why Book", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("napkin", 396, 300, `<path d="M-64 -28L62 -34L68 30L-60 36Z" fill="#fffdf6" stroke="#d8cfc0" stroke-width="2"/>${d.text(2, 11, "360,000", { size: 30, w: 800, fill: "#b4432f" })}`, { c: "h" })}` }),
        lines: [
          { by: "ramesh", say: "Is it the photos? They're heavy.", gap: 0.5, do: (s) => { s.cam(230, 240, 1.3); s.show("pile"); } },
          { by: "keerthi", say: "I turned them off for two minutes. Nothing changed. Graphs before guesses.", gap: 0.6, do: (s) => { s.hide("pile"); s.cam(440, 240, 1.3); s.show("lap", "kettle"); } },
          { by: "kishore", say: "So how many posts does it read, to find twenty?", gap: 0.8, do: (s) => { s.hide("kettle", "lap"); s.cam(260, 240, 1.3); s.show("book"); } },
          { by: "lalita", say: "All of them. Three hundred and sixty thousand. Every time.", cap: "All of them. All 360,000. Every time.", gap: 1, do: (s) => { s.cam(390, 235, 1.35); s.show("napkin"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 44, "20:44, and voting closes at 21:00"),
        lines: [
          { say: "Now you. The database needs a list, sorted by friend. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Buy a bigger database" },
            { l: "B", t: "Build the list slowly, while people go on liking" },
            { l: "C", t: "Build the list the quick, normal way" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Moving to it takes minutes, and everything is off. And it would still read every post. B is better: build the list, but let people work.",
            B: "Good choice! It takes a little longer. But nobody has to stop.",
            C: "That's what the team did. While it was built, no like could be saved. B is better: a little slower, but nobody stops." } },
        ] },
      { name: "The cause", draw: (d) => `${d.g("libr", 0, 0, `${wall("#e9d6b4", "#b98a5c")}
            <rect x="20" y="34" width="600" height="116" rx="5" fill="#7a4b2a"/><path d="M28 92h584" stroke="#5f3820" stroke-width="8"/>${Array.from({ length: 80 }, (_, k) => { const r = Math.floor(k / 40), x = 30 + (k % 40) * 14.5; return `<rect x="${x}" y="${44 + r * 56 + (k % 3) * 4}" width="11" height="${44 - (k % 3) * 4}" fill="${["#a6583c", "#3d6f8e", "#4f7a55", "#c8912f", "#7d5a94"][(k * 7) % 5]}"/>`; }).join("")}
            <circle cx="320" cy="170" r="70" fill="#ffd98a" opacity=".3"/><path d="M320 0v20" stroke="#39434f" stroke-width="4"/><path d="M296 32q24-30 48 0z" fill="#e8a33d"/>
            ${d.g("walk", 0, 0, `${d.person("lib", 72, 278, { s: 0.85, style: "knot", hair: "#8d8681", glasses: true, cloth: "#3d6f8e" })}<g transform="translate(150 340)"><rect x="-40" y="-52" width="80" height="44" fill="#8a5b3f"/><path d="M-30 -52v-20h12v20M-14 -52v-26h12v26M4 -52v-18h12v18" fill="#4f7a55"/><circle cx="-26" cy="0" r="8" fill="#333"/><circle cx="26" cy="0" r="8" fill="#333"/></g>`, { c: "slow" })}
            ${stud(d, "s0", 580, 0)}${stud(d, "s1", 525, 1, "h")}${stud(d, "s2", 470, 2, "h")}
            ${d.g("cab", 240, 368, `<rect x="-64" y="-130" width="128" height="130" rx="6" fill="#96643c"/>${Array.from({ length: 12 }, (_, k) => `<rect x="${-56 + (k % 3) * 39}" y="${-122 + Math.floor(k / 3) * 30}" width="34" height="24" rx="3" fill="#b9854f"/><circle cx="${-39 + (k % 3) * 39}" cy="${-110 + Math.floor(k / 3) * 30}" r="3.5" fill="#f1cf6a"/>`).join("")}`, { c: "h" })}
            ${d.g("door", 366, 368, `<rect x="-46" y="-156" width="92" height="156" rx="5" fill="#6f4224" stroke="#4d2c16" stroke-width="6"/><circle cx="28" cy="-74" r="6" fill="#f1cf6a"/>`, { c: "h" })}
            ${d.sign("closed", 388, 182, "Closed: 44 seconds", { size: 22 })}`)}
          ${d.g("dark", 0, 0, `${wall("#3a3448", "#2c2736")}${[[100, 80, "Phone"], [320, 80, "App"], [540, 80, "Database"], [210, 160, "Likes"], [430, 160, "Photos"]].map(([x, y, t]) => `<g transform="translate(${x} ${y})"><rect x="-66" y="-27" width="132" height="54" rx="12" fill="#6d6a78"/>${d.text(0, 7, t, { size: 19, w: 700, fill: "#e8e6ee" })}<circle cx="62" cy="-25" r="9" fill="#24202c"/></g>`).join("")}${d.who("keerthi", 320, 320, 1.25)}`, { c: "h" })}
          ${d.g("desk", 0, 0, `${d.room("#efe6da", "#cdb89d")}${d.who("ramesh", 180, 262, 1.25)}${d.who("kishore", 450, 262, 1.25)}${d.table()}${keyboard(440, 352, 180)}${duck(d, "duck", 100, 366, 0.85)}`, { c: "h" })}
          ${d.rule("Don't read everything to find a little.", "Build with the door open.")}`,
        lines: [
          { say: "Think of a library without a catalogue. For every question, somebody walks past every book.", gap: 0.5, do: (s) => { s.move("walk", 190, 0); s.show("s1", "s2"); } },
          { say: "Then Kishore builds the catalogue. The quick way closes the door.", cap: "Then Kishore builds the catalogue. The quick way closes the door for 44 seconds.", gap: 0.8, do: (s) => { s.move("walk", 0, 0); s.show("cab", "door", "closed"); } },
          { by: "keerthi", say: "Good news: the database is calm. Bad news: so is everything else.", gap: 0.8, do: (s) => { s.hide("libr"); s.show("dark"); s.cam(320, 215, 1.05); } },
          { by: "ramesh", say: "Kishore, that's my fault. I said \"just\".", gap: 0.8, do: (s) => { s.cam(); s.hide("dark"); s.show("desk"); s.move("duck", 340, -22); } },
          { say: "Don't read everything to find a little. And never close the door while you build.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, { phone: [1, 2, "Phone", "📱"], app: [2, 2, "App", "🖥️"], list: [3, 2, "List", "🗂️", { fill: "#ffd54a" }], db: [4, 2, "Database", "", { drum: true }], photos: [2, 3.6, "Photos", "🖼️"] }, ["phone>app", "app>list", "list>db", "app>photos"],
            `${d.g("list2", 396, 58, `<rect x="-62" y="-30" width="124" height="60" rx="12" fill="#ffd54a"/>${d.text(0, -2, "List 2", { size: 20, w: 800 })}<rect x="-48" y="10" width="96" height="10" rx="5" fill="#0002"/>${d.g("fill", -48, 15, `<rect y="-5" width="96" height="10" rx="5" fill="#2f8f6b"/>`, { c: "h" })}`, { c: "h" })}${d.then("Before: 312 ms", "Now: 4 ms", 356)}${d.num("pct", 470, 344, "14%", "of the database")}`),
        lines: [
          { say: "Now the list shows the way to the newest posts.", gap: 0.4, do: (s) => s.send([[548, 158], [396, 158], [244, 158], [92, 158]], { t: "20 posts", fill: "#c9f2d6", wait: 300, ms: 600 }) },
          { say: "One question took three hundred and twelve milliseconds. Now it takes four.", cap: "One question took 312 ms. Now it takes 4 ms.", gap: 0.6, do: (s) => s.show("before", "after") },
          { say: "The next list is built while everybody goes on liking. Nobody notices.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("list2", "fill"); [0, 800, 1600].forEach((w) => s.send([[92, 158], [244, 158], [548, 158]], { t: "♥", fill: "#ffc1cf", wait: w, ms: 1100 })); } },
          { say: "The price: every new post must also go into the list.", gap: 0.5, do: (s) => { s.send([[244, 158], [548, 158]], { t: "photo", ms: 1400 }); s.send([[244, 158], [396, 158]], { t: "photo", wait: 900 }); s.on("list", "shake"); } },
          { say: "In the test, three times more visitors come. The database stays calm.", cap: "In the test: 120 requests a second, database 14% busy.", gap: 0.8, do: (s) => { s.off("list", "shake"); s.show("pct"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["What does it cost", "with more data?"], "Build with the door open.", "The duck: on duty", `
          ${keyboard(72, 322, 110)}${duck(d, "side", 66, 312, 0.85)}
          ${d.g("front", 66, 312, `<ellipse cy="-30" rx="46" ry="30" fill="#ffd33d"/><circle cy="-72" r="28" fill="#ffd33d"/><circle cx="-10" cy="-80" r="5" fill="#2b2118"/><circle cx="10" cy="-80" r="5" fill="#2b2118"/><path d="M-15 -68Q0 -78 15 -68Q0 -56 -15 -68Z" fill="#f08a24"/>`, { c: "h" })}
          <g transform="translate(160 318)"><rect x="-30" y="-70" width="60" height="70" rx="4" fill="#96643c"/>${[0, 1, 2].map((k) => `<rect x="-23" y="${-63 + k * 21}" width="46" height="16" rx="2" fill="#b9854f"/><circle cy="${-55 + k * 21}" r="3" fill="#f1cf6a"/>`).join("")}</g>`),
        lines: [
          { by: "lalita", say: "Ask what a question costs when you have more data.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And build new lists while the door stays open.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "kishore", say: "Can I give the duck back now?", gap: 0.8, do: (s) => { s.show("l3", "front"); s.hide("side"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.03) },
        ] },
    ] };
})();
