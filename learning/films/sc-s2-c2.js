/* The Scale Chronicles, season 2, case 2: one feast, nine thousand addresses */
(() => {
  const T = window.LabFilm.team;
  const wall = (d) => d.room("#efe6da", "#cdb89d");
  const FOOD = ["#c9502f", "#e0a93a", "#6f9a4b", "#f2ead8", "#8a4a2a", "#d9743a", "#a8b84a", "#b5485a"];
  const leaf = (n = 26) => `<path d="M-190 0C-150 -100 110 -110 200 0C110 110 -150 100 -190 0Z" fill="#4f8a4a"/><path d="M-190 0H200" stroke="#a9cf8a" stroke-width="4"/>${Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return `<ellipse cx="${Math.round(Math.cos(a) * 128)}" cy="${Math.round(Math.sin(a) * 52)}" rx="13" ry="9" fill="${FOOD[k % 8]}"/>`; }).join("")}`;
  const pappadam = (d, id, x, y, s = 1) => d.g(id, x, y, `<circle r="36" fill="#eebc4e" stroke="#c98f2a" stroke-width="3"/><g fill="#f8d883"><circle cx="-13" cy="-10" r="7"/><circle cx="14" cy="-4" r="5"/><circle cx="-4" cy="15" r="6"/><circle cx="17" cy="17" r="4"/></g>`, { s });
  const roll = (x, y) => `<rect x="${x - 34}" y="${y - 9}" width="68" height="18" rx="9" fill="#4f8a4a"/><path d="M${x - 26} ${y}h52" stroke="#a9cf8a" stroke-width="3"/>`;
  const jar = (d, x, y) => d.g("jar", x, y, `<path d="M-40 -64H40V-6Q40 3 28 3H-28Q-40 3 -40 -6Z" fill="#b9c2c9"/><ellipse cy="-64" rx="42" ry="9" fill="#dfe4e8" stroke="#8d98a1" stroke-width="3"/><rect x="-37" y="-42" width="74" height="24" rx="6" fill="#fffdf6"/>${d.text(0, -24, "Debt jar", { size: 17, w: 800 })}`);
  const spin = `<circle r="16" fill="none" stroke="#0003" stroke-width="6"/><path d="M0 -16A16 16 0 0 1 16 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`;
  const piece = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-24" y="-17" width="48" height="34" rx="6" fill="#ffd54a" stroke="#8a6a1c" stroke-width="2"/>${d.text(0, 7, "42", { size: 20, w: 800 })}`, { c });
  const box = (d, id, x, y, label, c = "", s = 1) => d.g(id, x, y, `<rect x="-20" y="-34" width="40" height="12" rx="5" fill="#8d98a1"/><rect x="-32" y="-24" width="64" height="48" rx="12" fill="#b9c2c9" stroke="#7b868f" stroke-width="3"/><rect x="-29" y="-9" width="58" height="22" rx="4" fill="#fffdf6"/>${d.text(0, 7, label, { size: 15, w: 800 })}`, { c, s });

  window.LabFilm.films["sc-s2-c2"] = { title: "One feast, nine thousand addresses", cast: { ...T },
    scenes: [
      { name: "The feast", draw: (d) => `${d.room("#e8c9a4", "#b98a63", { sky: "#f4ae74" })}<rect x="30" y="140" width="580" height="240" rx="22" fill="#8a5a35"/>${d.g("leaf", 320, 260, leaf())}${pappadam(d, "pap", 320, 260)}${d.text(266, 56, "One feast,", { size: 36, w: 800, fill: "#5a2c14" })}${d.text(266, 100, "nine thousand addresses", { size: 36, w: 800, fill: "#a8431f" })}`,
        lines: [ { say: "Twenty-six dishes for Onam. And one pappadam that doesn't move.", cap: "26 dishes for Onam. And one pappadam that doesn't move.", gap: 0.8 } ] },
      { name: "Eleven million friends", draw: (d) => `${wall(d)}
          <rect x="24" y="232" width="250" height="110" rx="28" fill="#9a6f8c"/><rect x="24" y="200" width="60" height="100" rx="24" fill="#8a5f7d"/>
          ${d.g("lie", 120, 270, d.person("g1", 0, 0, { ...T.gokul.face, s: 0.95 }))}<path d="M70 300H268V342H70Z" fill="#6f9ab5"/>
          <g transform="translate(590 236)"><path d="M0 0L-20 100M0 0L20 100" stroke="#4a4038" stroke-width="6"/><rect x="-28" y="-32" width="56" height="38" rx="7" fill="#39434f"/><circle cx="-14" cy="-13" r="10" fill="#8fb6d8"/></g>
          ${d.g("vas", 428, 244, d.who("vasanth", 0, 0, 1.1), { c: "h" })}
          <rect x="310" y="318" width="250" height="24" rx="6" fill="#8a5a35"/><path d="M330 342V390M540 342V390" stroke="#8a5a35" stroke-width="10"/>${roll(360, 314)}${roll(490, 314)}
          ${d.sign("happy", 250, 70, "Chitra: full and happy", { size: 22 })}
          ${d.phone("star", 420, 190, `<g transform="scale(.2)">${leaf(14)}</g><circle r="7" fill="#eebc4e"/>${d.text(0, 46, "♥", { size: 28, fill: "#c9503f" })}`, { c: "h", s: 1.3 })}
          ${d.sign("fans", 420, 358, "11 million followers", { size: 22 })}
          ${d.g("buf", 196, 130, `<rect x="-52" y="-52" width="104" height="104" rx="14" fill="#23282f"/><circle r="36" fill="#eebc4e"/><g>${spin}</g>`, { c: "h" })}`,
        lines: [
          { say: "Vasanth cooked, and he filmed it all. The company Chitra is full and happy.", gap: 0.4, do: (s) => { s.show("vas", "happy"); s.on("vas", "hop"); } },
          { say: "Then a film star shares his video with eleven million people.", cap: "Then a film star shares his video with 11 million people.", gap: 0.5, do: (s) => { s.off("vas", "hop"); s.hide("vas", "happy"); s.show("star", "fans"); } },
          { by: "gokul", say: "Amma's pappadam stands still! Is it buffering? Then it's broken.", gap: 0.6, do: (s) => { s.hide("star", "fans"); s.show("buf"); s.cam(190, 195, 1.45); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${d.g("screen", 250, 180, `<rect x="-180" y="-120" width="360" height="240" rx="14" fill="#23303f"/>${d.text(0, -84, "Requests served", { size: 24, w: 800, fill: "#fff" })}<path d="M-150 90L-90 80L-30 74L20 30L70 -6L140 -56" fill="none" stroke="#7df0a8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>${d.text(-90, 30, "40 x", { size: 34, w: 800, fill: "#7df0a8" })}`)}
          ${d.g("pav", 540, 250, `${d.who("pavitra", 0, 0, 1.15)}<path d="M-50 24L-92 -30" stroke="#b97a4b" stroke-width="13" stroke-linecap="round"/>`)}
          ${d.g("map", 320, 200, `<rect x="-280" y="-165" width="560" height="330" rx="16" fill="#1d2c44"/>${Array.from({ length: 48 }, (_, k) => `<circle cx="${-235 + (k % 8) * 66 + (k * 37) % 29}" cy="${-72 + Math.floor(k / 8) * 38 + (k * 23) % 17}" r="6" fill="#ffd98a" class="fl-lamp" style="--d:${(k % 9) * 0.3}s"/>`).join("")}${d.text(0, -122, "200 cities, all with copies", { size: 26, w: 800, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { by: "pavitra", say: "But my screen looks healthy. We serve forty times more than yesterday!", cap: "But my screen looks healthy. We serve 40 times more than yesterday!", gap: 0.6, do: (s) => { s.cam(360, 200, 1.1); } },
          { say: "Two hundred cities keep copies of the video. So why does everybody wait?", cap: "200 cities keep copies of the video. So why does everybody wait?", gap: 1, do: (s) => { s.cam(); s.hide("screen", "pav"); s.show("map"); } },
        ] },
      { name: "How the video travels", draw: (d) => d.system({ view: [1, 2, "Viewers", "👥", { c: "h" }], copy: [2.5, 2, "Copy servers", "", { c: "h" }], main: [4, 2, "Main server", "", { c: "h" }], store: [4, 1, "Film store", "", { c: "h", drum: true }] }, ["view>copy", "copy>main", "main>store"],
            `${d.g("strip", 236, 70, [0, 1, 2, 3, 4, 5].map((k) => `<rect x="${k * 36}" y="-19" width="31" height="38" rx="4" fill="#ffd54a"/><circle cx="${k * 36 + 15}" cy="0" r="7" fill="#8a6a1c"/>`).join(""), { c: "h" })}
             ${d.g("shelf", 320, 250, `<path d="M-60 24H60" stroke="#c98a4a" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}${piece(d, "kept", 320, 250, "h")}`),
        lines: [
          { say: "Every video is cut into small pieces.", gap: 0.4, do: (s) => { s.show("view", "main", "store", "strip"); } },
          { say: "The first viewer in a city gets a piece from the main server.", gap: 0.4, do: (s) => { s.hide("strip"); s.show("copy"); s.go("main", "copy", { t: "piece 42", wait: 600 }); s.go("copy", "view", { t: "piece 42", wait: 2200 }); } },
          { say: "The city keeps a copy. The next viewer gets it from there.", gap: 0.6, do: (s) => { s.show("shelf", "kept"); s.go("copy", "view", { t: "piece 42", wait: 900 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(wall(d), ["murali", "sharada", "raghunath", "pavitra"], { tea: false, extra: `${roll(168, 344)}${roll(474, 344)}${jar(d, 320, 350)}${d.num("n", 500, 80, "3.2%", "from the copies")}` }),
        lines: [
          { by: "sharada", say: "I can rent more main servers in ten minutes.", gap: 0.5, do: (s) => s.cam(244, 220, 1.3) },
          { by: "murali", say: "Graphs first, opinions later. Pavitra, how often does a city really have the copy?", gap: 0.8, do: (s) => s.cam(160, 220, 1.3) },
          { by: "pavitra", say: "Three percent. Oh no.", cap: "3.2%. Oh no.", gap: 1, do: (s) => { s.cam(480, 190, 1.2); s.show("n"); } },
          { by: "raghunath", say: "Then it's not a copy service. It's a pipe. What's in the address?", gap: 0.8, do: (s) => { s.hide("n"); s.cam(400, 220, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 10, "20:10, and half of the country is hungry"),
        lines: [
          { say: "Now you. Nearly every request goes to the main server. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Add three more main servers" },
            { l: "B", t: "Take the secret passes away completely" },
            { l: "C", t: "Let the cities ignore the pass when they look for a copy" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That would carry the load. But you pay for every piece, again and again. More fans mean more cost. C is better.",
            B: "Copies work again. But in July, another site showed your videos, and you paid. The passes stopped it. C is better.",
            C: "Good choice! For one night, copies go out without a check. You can accept that, and people can watch." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f3e3c8"/><path d="M0 300H640V400H0Z" fill="#b9aea0"/><path d="M0 300H640V312H0Z" fill="#e8c55a"/><path d="M0 40H640" stroke="#7a6a5c" stroke-width="12"/><path d="M40 40V300M360 40V300" stroke="#7a6a5c" stroke-width="8"/>
          ${d.person("carrier", 66, 232, { style: "cap", cloth: "#e9e4da", moustache: "#2a211d", s: 0.85 })}
          ${d.g("crate", 282, 298, `<path d="M-180 -26H180L164 30H-164Z" fill="#a8743f" stroke="#7a4b2a" stroke-width="4"/>`)}
          <path d="M392 190H620" stroke="#7a4b2a" stroke-width="10"/>${d.g("o7", 506, 226, d.text(0, 0, "Office 7", { size: 24, w: 800 }))}
          ${Array.from({ length: 10 }, (_, k) => box(d, "b" + k, 180 + (k % 5) * 72, 80 + Math.floor(k / 5) * 64, "Office 7", "", 1)).join("")}
          ${["98…", "91…", "70…", "99…", "88…", "96…", "73…", "90…", "81…", "95…"].map((n, k) => box(d, "n" + k, 180 + (k % 5) * 72, 80 + Math.floor(k / 5) * 64, n, "h")).join("")}
          ${d.g("tail", 120, 350, `<path d="M20 0C90 -40 150 30 220 0S330 -20 380 8" fill="none" stroke="#7a6a5c" stroke-width="3"/>${Array.from({ length: 9 }, (_, k) => `<rect x="${50 + k * 37}" y="${[-24, -18, -2, 4, -8, -18, -20, -12, 0][k]}" width="28" height="20" rx="4" fill="#fffdf6" stroke="#8d8275" stroke-width="2" transform="rotate(${(k % 3) * 9 - 9} ${64 + k * 37} 0)"/>`).join("")}`, { c: "h" })}
          ${piece(d, "p42", 120, 350, "h")}
          ${d.num("addr", 320, 130, "9,412", "addresses for one piece")}
          ${d.g("rag", 506, 284, d.who("raghunath", 0, 0, 0.95), { c: "h" })}
          ${d.rule("Check the pass at the door.", "Leave it off the label.")}`,
        lines: [
          { say: "Think of lunch boxes. A label says where they go. So thirty travel together.", cap: "Think of lunch boxes. A label says where they go. So 30 travel together.", gap: 0.4, do: (s) => { for (let k = 0; k < 10; k++) s.move("b" + k, -30 - (k % 5) * 6, 134 - Math.floor(k / 5) * 10); } },
          { say: "Now write each eater's phone number on the label. No two are the same.", gap: 0.6, do: (s) => { s.hide("crate"); for (let k = 0; k < 10; k++) { s.hide("b" + k); s.show("n" + k); } } },
          { say: "Chitra put every viewer's pass into the address. One piece had nine thousand addresses!", cap: "Chitra put every viewer's pass into the address. One piece had 9,412 addresses!", gap: 0.8, do: (s) => { for (let k = 0; k < 10; k++) s.hide("n" + k); s.show("tail", "p42", "addr"); } },
          { by: "raghunath", say: "Both decisions were good. Together, they made every copy useless.", gap: 0.8, do: (s) => { s.hide("addr", "o7", "carrier"); s.show("rag"); s.cam(470, 250, 1.3); } },
          { say: "Check the pass at the door. Then leave it off the label.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ view: [0.93, 2, "Viewers", "👥"], copy: [2.1, 2, "Copy servers", "", { fill: "#ffd54a" }], main: [4.05, 2, "Main server"], store: [4.05, 1, "Film store", "", { drum: true }] }, ["main>store"],
            `${d.wire("v", 145, 158, 184, 158)}${d.wire("direct", 334, 158, 486, 158)}
             ${d.g("gate", 160, 120, `<path d="M0 0V76" stroke="#ff9f7a" stroke-width="9" stroke-linecap="round"/>${d.text(0, -12, "Gate", { size: 18, w: 800, fill: "#fff" })}`)}
             ${d.g("shelf", 259, 248, `<path d="M-60 24H60" stroke="#c98a4a" stroke-width="9" stroke-linecap="round"/>`)}${piece(d, "kept", 259, 248, "h")}
             ${d.g("pass", 120, 250, `<rect x="-36" y="-17" width="72" height="34" rx="7" fill="#ffc1b8"/>${d.text(0, 6, "pass", { size: 18, w: 800 })}`, { c: "h" })}
             ${d.node("helper", 410, 158, "Helper", { w: 108, fill: "#ffd54a", c: "h" })}
             ${d.then("Before: 3.2% from copies", "Now: 97.8% from copies", 340)}
             ${d.sign("addr", 320, 340, "New piece = new address", { size: 22 })}`),
        lines: [
          { say: "Now the city checks the pass, and removes it before it looks.", gap: 0.5, do: (s) => { s.send([[81, 158], [160, 158]], { t: "42 + pass", wait: 300, ms: 1100 }); s.show("pass", "kept"); } },
          { say: "One more box collects the last questions for the main server.", gap: 0.5, do: (s) => { s.hide("pass", "direct"); s.show("helper"); [0, 500, 1000].forEach((w) => s.send([[259, 158], [410, 158]], { t: "42?", wait: w, ms: 1000 })); s.send([[410, 158], [555, 158]], { t: "42?", wait: 2600, ms: 1100 }); } },
          { say: "From three percent to nearly ninety-eight.", cap: "From 3.2% to 97.8%.", gap: 0.8, do: (s) => { s.show("before", "after"); } },
          { say: "The price: a kept piece can't be corrected. A new one needs a new address.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("addr"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Don't count the requests.", "Count the copies that help."], "A label says what's inside, not who asks.", "The pappadam moved.", `${d.phone("ph", 104, 210, `<g transform="scale(.22)">${leaf()}</g>`, { s: 1.4 })}${pappadam(d, "pap", 104, 210, 0.55)}`),
        lines: [
          { by: "pavitra", say: "Don't count the requests. Count the copies that help.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And a label says what's inside, not who asks.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "gokul", say: "Amma says the pappadam moved!", gap: 0.8, do: (s) => { s.show("l3"); s.move("pap", 30, -60); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 190, 1.05) },
        ] },
    ] };
})();
