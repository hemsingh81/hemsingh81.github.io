/* The film of case 5, season 3 of the Security Case Files: a faster doorbell and the forgotten door */
(() => {
  const T = window.LabFilm.team;
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const wear = (d, id, x, y, s, extra, c = "") => duck(d, id, x, y, s, c).replace("</g></g>", extra + "</g></g>");
  const flowers = (pts) => pts.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="7" fill="${k % 2 ? "#f0952e" : "#f4c02e"}"/>`).join("");
  const garland = flowers([[-6, -50], [4, -42], [16, -38], [28, -40], [38, -46], [46, -54]]);
  const bell = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-30 8C-30 -10 -24 -40 0 -40C24 -40 30 -10 30 8L38 18H-38Z" fill="#d9a33d"/><path d="M-20 4C-20 -14 -14 -30 -4 -32" stroke="#fff6" stroke-width="5" fill="none"/><circle cy="-44" r="6" fill="#b0812f"/><circle cy="24" r="8" fill="#b0812f"/>`, { s });
  const couple = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-116" y="-92" width="232" height="180" rx="10" fill="#b0812f"/><rect x="-104" y="-80" width="208" height="156" rx="4" fill="#fdf0dc"/>${d.person("sharan" + x, -44, 40, { style: "curly", hair: "#241a18", cloth: "#f0e2c0", trim: "#c8912f", skin: "#bd8050", s: 0.8 })}${d.person("bride" + x, 48, 40, { style: "knot", hair: "#1f1b1a", cloth: "#b0306a", trim: "#ffd54a", bindi: true, skin: "#c58a5a", s: 0.76 })}<g transform="translate(-44 30)">${flowers([[-22, -8], [-17, 4], [-9, 13], [1, 16], [11, 13], [19, 4], [23, -8]])}</g><rect x="-104" y="76" width="208" height="0"/></g>`;
  const board = (d, id, x, y, days, c = "") => d.g(id, x, y, `<rect x="-100" y="-38" width="200" height="76" rx="7" fill="#fdfefe" stroke="#8d99a6" stroke-width="6"/>${d.text(0, -8, "Fan-out incident:", { size: 19, w: 700 })}${d.text(0, 24, days + " days ago", { size: 24, w: 800, fill: "#b4432f" })}`, { c });
  const graph = (x, y, path, col = "#7df0a8") => `<rect x="${x}" y="${y}" width="124" height="80" rx="6" fill="#20303f"/><path transform="translate(${x} ${y})" d="${path}" stroke="${col}" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
  const calm = "M10 52L30 46L52 54L74 44L96 50L114 46";
  const command = (d, extra = "") => d.room("#e3d3cf", "#c4a9a1", { extra: board(d, "wb", 390, 70, 397) + extra });
  const man = (d, id, x, y, c) => d.person(id, x, y, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: c, s: 0.6 });
  const tin = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-22" width="26" height="22" rx="4" fill="#aab4bf"/><path d="M-13 -11h26" stroke="#56657a" stroke-width="2"/><path d="M-6 -22q6 -10 12 0" stroke="#56657a" stroke-width="2.5" fill="none"/></g>`;

  window.LabFilm.films["sc-s3-c5"] = { title: "A faster doorbell and the forgotten door", cast: { ...T },
    scenes: [
      { name: "The photo", draw: (d) => `<rect width="640" height="400" fill="#4d5f56"/><path d="M0 330H640V400H0Z" fill="#8a6a4a"/>${[0, 1].map((k) => `<g transform="translate(${k ? 640 : 0} 0) scale(${k ? -1 : 1} 1)">${flowers([[14, 16], [24, 40], [32, 66], [38, 94], [40, 122], [38, 150], [32, 178], [24, 204], [62, 12], [70, 36], [76, 62], [78, 90]])}</g>`).join("")}
          ${couple(d, 320, 232, 0.95)}${bell(d, "bell", 320, 362, 0.9)}${d.title("A faster doorbell", "and the forgotten door", 56)}`,
        lines: [ { say: "A film star shares his wedding photo. It's only one photo. What could go wrong?", gap: 0.8 } ] },
      { name: "Results night", draw: (d) => `${command(d, d.g("gr", 0, 0, graph(22, 34, calm) + graph(152, 34, calm, "#8fc1ff")))}${d.who("keerthi", 130, 262, 1.2)}${d.who("kishore", 500, 262, 1.2)}${d.table()}<rect x="40" y="326" width="24" height="46" rx="8" fill="#aab4bf"/><rect x="45" y="316" width="14" height="12" rx="3" fill="#56657a"/>${duck(d, "duck", 315, 370, 0.7)}${d.num("n", 150, 68, "90 million", "fans")}`,
        lines: [ { say: "All of India is awake tonight. And Sharan has ninety million fans.", cap: "All of India is awake tonight. And Sharan has 90 million fans.", gap: 0.5, do: (s) => { s.hide("gr"); s.show("n"); s.cam(290, 190, 1.08); } } ] },
      { name: "Results night", draw: (d) => `<rect width="640" height="400" fill="#1c2140"/>${Array.from({ length: 45 }, (_, k) => `<rect x="${52 + (k % 9) * 64}" y="${34 + Math.floor(k / 9) * 70}" width="26" height="44" rx="6" fill="#39436a"/>`).join("")}${Array.from({ length: 9 }, (_, c) => d.g("p" + c, 0, 0, [0, 1, 2, 3, 4].map((r) => `<rect x="${55 + c * 64}" y="${40 + r * 70}" width="20" height="30" rx="3" fill="#ffe9b0"/>`).join(""), { c: "h" })).join("")}${d.sign("ding", 320, 200, "ding", { fill: "#ffd54a", size: 30 })}`,
        lines: [ { say: "At half past ten, he posts his photo. Phones ring everywhere.", cap: "At 22:30, he posts his photo. Phones ring everywhere.", gap: 0.8, do: (s) => { s.show("p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "ding"); } } ] },
      { name: "Results night", draw: (d) => `${command(d, graph(22, 34, calm) + d.g("calm2", 0, 0, graph(152, 34, calm, "#8fc1ff")) + d.g("up", 0, 0, graph(152, 34, "M10 66L34 62L56 52L76 40L96 24L114 10", "#ffb08a"), { c: "h" }))}${d.who("keerthi", 228, 262, 1.25)}${d.who("kishore", 500, 262, 1.2)}${d.table()}${duck(d, "duck", 380, 370, 0.7)}`,
        lines: [ { by: "keerthi", say: "Pages need more than two seconds. And it's going up.", gap: 0.6, do: (s) => { s.hide("calm2"); s.show("up"); s.cam(300, 215, 1.08); } } ] },
      { name: "Results night", draw: (d) => `<rect width="640" height="400" fill="#c4a9a1"/><rect x="60" y="30" width="520" height="340" rx="18" fill="#23282f"/><rect x="76" y="46" width="488" height="308" rx="6" fill="#35577a"/>${d.who("kalyani", 210, 262, 1.2)}${d.person("presenter", 440, 262, { style: "side", hair: "#3a302b", cloth: "#7c8591", trim: "#fff", glasses: true, s: 1.2 })}<rect x="76" y="312" width="488" height="42" fill="#e9eef4"/>${d.sign("down", 320, 90, "\"Even Sangam is down\"", { size: 22 })}`,
        lines: [ { by: "kalyani", say: "The man on TV just said \"even Sangam is down\". I'm still smiling.", gap: 0.9, do: (s) => { s.show("down"); s.cam(320, 200, 1.05); } } ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dccb"/>${couple(d, 160, 180, 0.85)}${d.drum("star", 480, 180, "Star list", { w: 150, h: 120 })}<circle cx="555" cy="132" r="9" fill="#35c46a" stroke="#0f2138" stroke-width="3"/>
          ${d.g("one", 270, 132, `<rect x="-30" y="-20" width="60" height="40" rx="5" fill="#fff" stroke="#b0812f" stroke-width="3"/><circle cx="-9" cy="-3" r="7" fill="#bd8050"/><circle cx="10" cy="-3" r="7" fill="#c58a5a"/><path d="M-20 16q11 -14 22 0M0 16q11 -14 22 0" stroke="#b0306a" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("time", 480, 80, "1 time", { fill: "#ffd54a", size: 26 })}<rect x="240" y="352" width="160" height="10" rx="4" fill="#8a5a35"/>${bell(d, "bell", 320, 322, 0.85)}`,
        lines: [
          { say: "But the team knows about stars. His photo is written down only once.", gap: 0.5, do: (s) => { s.show("one", "time"); s.move("one", 210, 0); } },
          { say: "So the photo is easy. What is so heavy tonight?", gap: 1, do: (s) => { s.hide("one", "time"); s.on("bell", "shake"); s.cam(320, 260, 1.15); } },
        ] },
      { name: "How a photo reaches you", draw: (d) => `${d.system({ star: [1, 1, "Star", "⭐"], app: [2, 1, "App"], bell: [3, 1, "Doorbell", "🔔"], ph: [4, 1, "Phones", "📱"], feed: [2, 2, "Feed builder", "", { c: "h" }] }, ["star>app", "app>bell", "bell>ph", "app>feed"])}<path d="M524 97Q418 165 302 97" stroke="#8fc1ff" stroke-width="4" stroke-dasharray="8 7" fill="none"/>
          ${d.num("q", 440, 250, "9", "questions")}
          ${d.g("work", 92, 196, `${d.person("worker", 0, 0, { style: "short", cloth: "#c8912f", s: 0.55 })}<path d="M34 24L58 -12" stroke="#8a5a35" stroke-width="7"/><rect x="44" y="-24" width="30" height="15" rx="3" fill="#aab4bf" transform="rotate(35 59 -16)"/>`, { c: "h" })}`,
        lines: [
          { say: "The star posts. The doorbell tells the phones.", gap: 0.4, do: (s) => { s.go("star", "app", { t: "photo" }); s.go("app", "bell", { t: "photo", wait: 1300 }); s.go("bell", "ph", { t: "ding", wait: 2600 }); } },
          { say: "You tap, the app wakes up, and it asks nine questions.", cap: "You tap, the app wakes up, and it asks 9 questions.", gap: 0.5, do: (s) => { s.show("q"); for (let k = 0; k < 9; k++) s.send([[524, 97], [418, 131], [302, 97]], { t: "?", wait: k * 260, ms: 800 }); } },
          { say: "And if you were away for long, somebody builds your page again.", gap: 0.5, do: (s) => { s.hide("q"); s.show("feed", "work"); s.go("app", "feed", { t: "my page?", wait: 500 }); s.cam(300, 200, 1.03); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(command(d), ["ramesh", "lalita", "kishore", "keerthi"], { tea: false, extra: `
          ${d.g("step", 92, 362, `<rect x="-62" y="-30" width="124" height="62" rx="6" fill="#20303f"/><path d="M-50 18H-4V-18H50" stroke="#ffb08a" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.g("nap", 244, 362, `<rect x="-62" y="-30" width="124" height="62" rx="4" fill="#fffaf0"/><rect x="30" y="-16" width="22" height="34" rx="2" fill="#a8743f"/>${Array.from({ length: 30 }, (_, k) => `<circle cx="${-52 + (k % 6) * 12}" cy="${-20 + Math.floor(k / 6) * 10}" r="3.5" fill="#56657a"/>`).join("")}`, { c: "h" })}
          ${d.g("lap", 396, 362, `<rect x="-66" y="-32" width="132" height="66" rx="7" fill="#20303f"/><path d="M-56 10Q-34 -34 -12 10Z" fill="#ffd54a"/><path d="M4 10Q30 -34 54 10Z" fill="#8fc1ff"/>${d.text(-34, 28, "Bell", { size: 16, fill: "#fff" })}${d.text(30, 28, "Visitors", { size: 16, fill: "#fff" })}`, { c: "h" })}
          ${wear(d, "duck", 545, 392, 0.55, garland)}` })}`,
        lines: [
          { by: "ramesh", say: "Is it an attack? In one minute, the requests went up by half.", cap: "Is it an attack? From 2.6 to 3.9 million requests a second.", gap: 0.5, do: (s) => { s.show("step"); s.cam(296, 215, 1.08); } },
          { by: "lalita", say: "No. They're our own users. They just all came together.", gap: 0.5, do: (s) => { s.show("nap"); s.cam(310, 215, 1.08); } },
          { by: "kishore", say: "It's the doorbell. I built it. It rings two hundred and fifty thousand times a second.", cap: "It's the doorbell. I built it. It rings 250,000 times a second.", gap: 0.7, do: (s) => { s.show("lap"); s.cam(330, 215, 1.08); } },
          { by: "keerthi", say: "And how many visitors can the door take?", gap: 1.1, do: (s) => { s.cam(344, 215, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(22, 32, "22:32, and 39 million phones have rung"),
        lines: [
          { say: "Now you. Millions of phones will still ring. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Start many more servers" },
            { l: "B", t: "Ring more slowly, the most active fans first" },
            { l: "C", t: "Close the door for this \"attack\"" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "They need minutes to start. The wave is here in seconds. B is better: ring more slowly.",
            B: { say: "Good choice! The last fans hear it eleven minutes later. But the door stays open for everyone.", cap: "Good choice! The last fans hear it 11 minutes later. But the door stays open for everyone." },
            C: "Then you lock out your own users, on the biggest night of the year. B is better: ring more slowly." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#eadfce"/><path d="M0 320H640V400H0Z" fill="#b9a48a"/><rect x="262" y="110" width="116" height="210" fill="#56657a"/><path d="M270 120H318V320H270ZM322 120H370V320H322Z" fill="#aab4bf"/><path d="M440 320h40v-34h40v-34h40v-34h40V320Z" fill="#a89070"/><path d="M604 216v-30" stroke="#2f7d57" stroke-width="6"/><circle cx="604" cy="170" r="22" fill="#4f9a66"/><path d="M590 216h28l-4 24h-20Z" fill="#c0603c"/>
          ${man(d, "a", 60, 300, "#3d6f8e")}${man(d, "b", 140, 300, "#a6583c")}${man(d, "c", 212, 300, "#4f7a55")}
          ${[[[60, 372], [140, 372], [212, 372]], [[60, 350], [140, 350], [212, 350]], [[410, 316], [410, 294], [410, 272]], [[410, 250], [410, 228], [410, 206]]].map((row, k) => d.g("t" + k, 0, 0, row.map(([x, y]) => tin(x, y)).join(""), { c: "h" })).join("")}
          ${d.sign("full", 320, 80, "Full", { fill: "#22303c", ink: "#ffd54a", size: 26 })}`,
        lines: [
          { say: "Imagine seventy-one million lunch boxes, all in five minutes.", cap: "Imagine 71 million lunch boxes, all in 5 minutes.", gap: 0.5, do: (s) => s.show("t0", "t1", "t2", "t3") },
          { say: "The boxes come on time. But everybody runs to one small lift.", gap: 0.8, do: (s) => { s.move("a", 80, 0); s.move("b", 60, 0); s.move("c", 40, 0); s.hide("t0", "t1", "t2", "t3"); s.show("full"); s.cam(260, 210, 1.15); } },
        ] },
      { name: "The cause", draw: (d) => `${command(d)}${d.who("kishore", 220, 262, 1.25)}${d.who("lalita", 430, 262, 1.25)}${d.table()}${bell(d, "bell", 220, 358)}<circle cx="160" cy="362" r="13" fill="#b97a4b"/><circle cx="280" cy="362" r="13" fill="#b97a4b"/>
          ${d.g("tea", 340, 356, `<path d="M-14 -16h28l-4 32h-20Z" fill="#fff"/><path d="M-12 -10h24l-1 8h-22Z" fill="#a85f2c"/>`, { c: "h" })}
          ${d.rule("Before you ring, look at the door.", "Invite only as many as fit.")}`,
        lines: [
          { by: "kishore", say: "I made this bell. So it's my fault.", gap: 0.8, do: (s) => s.cam(296, 215, 1.08) },
          { by: "lalita", say: "You made a fast bell. We all said yes. Nobody asked about the door.", gap: 0.8, do: (s) => { s.cam(340, 215, 1.08); s.show("tea"); } },
          { say: "Before you ring, look at the door. Only invite as many as can come in.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ star: [1, 1, "Star", "⭐"], app: [2, 1, "App"], bell: [3, 1, "Doorbell", "🔔"], ph: [4, 1, "Phones", "📱"], feed: [1, 2, "Feed builder"] }, ["star>app", "app>bell", "bell>ph", "app>feed"])}
          ${d.g("free", 0, 0, `<path d="M396 97Q320 152 244 97" stroke="#ffd54a" stroke-width="5" stroke-dasharray="6 7" fill="none"/><circle cx="320" cy="132" r="22" fill="#fffaf0" stroke="#ffd54a" stroke-width="5"/>${d.text(320, 184, "Free places", { size: 17, fill: "#fff" })}`, { c: "h" })}${d.g("hand", 320, 132, `<path d="M0 0L-13 -9" stroke="#22303c" stroke-width="4" stroke-linecap="round"/>`, { c: "h" })}
          ${Array.from({ length: 9 }, (_, k) => d.g("q" + k, 176 + k * 36, 222, `<circle r="14" fill="#ffd54a"/>${d.text(0, 7, "?", { size: 20, w: 800 })}`)).join("")}
          ${[["Trends", "tr"], ["Likes", "li"]].map(([l, id], k) => d.g(id, 134 + k * 124, 278, `<rect x="-54" y="-20" width="108" height="40" rx="10" fill="#66758a"/>${d.text(0, 7, l, { size: 19, w: 800, fill: "#d5dce6" })}`, { c: "h" })).join("")}
          ${["po", "sa"].map((id, k) => d.g(id + "g", 382 + k * 124, 278, `<rect x="-54" y="-20" width="108" height="40" rx="10" fill="#7df0a8"/>${d.text(0, 7, k ? "Safety" : "Posts", { size: 19, w: 800 })}`, { c: "h" })).join("")}
          ${d.sign("price", 320, 355, "The price: news a little later", { size: 22 })}${d.then("Before: 17% errors", "Test: 0.04% errors", 355)}`,
        lines: [
          { say: "Now the door tells the bell how fast it may ring.", gap: 0.4, do: (s) => { s.show("free", "hand"); s.go("app", "bell", { t: "free places", fill: "#c9f2d6" }); s.move("hand", 26, 0); [1500, 2400, 3300].forEach((w) => s.go("bell", "ph", { t: "ding", wait: w })); } },
          { say: "The app asks two questions, not nine.", cap: "The app asks 2 questions, not 9.", gap: 0.6, do: (s) => s.hide("q0", "q1", "q2", "q3", "q5", "q6", "q8") },
          { say: "And when it's too full, small things go first. Posting and safety stay.", gap: 0.6, do: (s) => { s.hide("q4", "q7"); s.show("tr", "li", "pog", "sag"); } },
          { say: "The price: some people hear the news a little later.", gap: 0.8, do: (s) => s.show("price") },
          { say: "In the test, a hundred million fans are invited. Nearly every page opens.", cap: "In the test, 100 million fans are invited. Only 0.04% errors.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "Don't forget the door.", "The door sets the speed.", "The duck: at a wedding", `
          <rect x="34" y="112" width="112" height="208" rx="6" fill="#7a4b2a"/><rect x="44" y="122" width="92" height="198" fill="#a8743f"/><circle cx="122" cy="224" r="6" fill="#ffd54a"/>${bell(d, "bell", 90, 184, 0.8)}${flowers([[36, 118], [48, 134], [62, 145], [78, 151], [94, 152], [110, 148], [126, 137], [142, 120]])}
          ${wear(d, "duck", 80, 372, 0.7, garland, "h slow")}`),
        lines: [
          { by: "lalita", say: "We built a faster doorbell, and forgot the door.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So let the door decide how fast the bell rings.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "keerthi", say: "And would somebody please bring the duck home from the wedding?", gap: 0.9, do: (s) => { s.show("l3", "duck"); s.move("duck", 20, -26); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
