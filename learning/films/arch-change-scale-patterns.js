/* The film of the change and scale talk: who still rings at the old house? */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#f0e3dc", "#cfae9f", { extra });
  const oldHouse = (lit) => `<path d="M-74 0V-86L74 -96V0Z" fill="#c99a6b"/><path d="M-92 -80L-12 -156L14 -138L92 -92L76 -82L-6 -130L-78 -70Z" fill="#8a4b3a"/><path d="M-78 -82L-8 -142L76 -94Z" fill="#a8674a"/><rect x="-18" y="-54" width="34" height="54" rx="14" fill="#7a4b2a"/><rect x="-60" y="-68" width="30" height="30" rx="4" fill="${lit}"/><rect x="32" y="-70" width="28" height="30" rx="4" fill="#5a4a4a"/>`;
  const bellShape = `<path d="M-11 6C-9 -2 -10 -14 0 -14S9 -2 11 6Z" fill="#ffd54a" stroke="#8a6a1a" stroke-width="2"/><circle cy="10" r="4" fill="#8a6a1a"/><path d="M0 -14v-6" stroke="#8a6a1a" stroke-width="3"/>`;
  const scanShape = `<rect x="-13" y="-24" width="26" height="42" rx="6" fill="#46586a"/><rect x="-8" y="-18" width="16" height="14" rx="2" fill="#7df0a8"/><path d="M-6 6h12M-6 12h12" stroke="#cfd8e3" stroke-width="3"/>`;
  const board = `<rect x="90" y="14" width="360" height="102" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;
  const ROOMS = [["Reports", 455, 255], ["Vouchers", 565, 255], ["Accounts", 455, 310], ["Venues", 565, 310]];
  const rooms = (d, c) => ROOMS.map(([t, x, y], k) => d.g("r" + k, x, y, `<rect x="-50" y="-21" width="100" height="42" rx="8" fill="#fff1cf"/>${d.text(0, 6, t, { size: 17, w: 800 })}`, { c })).join("");
  const area = (d, id, y, t, fill, c) => d.g(id, 510, y, `<rect x="-110" y="0" width="220" height="164" rx="16" fill="${fill}"/>${d.text(0, 27, t, { size: 21, w: 800 })}`, { c });
  const map = (d, c, extra = "") => `${d.grid()}
    ${d.wire("fw", 144, 158, 180, 158, c)}${d.wire("nw", 300, 144, 400, 96, c)}${d.wire("ow", 300, 172, 400, 250, c)}
    ${d.node("fans", 92, 158, "Fans", { w: 104, c })}${d.node("front", 244, 158, "Front door", { w: 128, c, fill: "#ffd54a" })}
    ${area(d, "new", 10, "New services", "#d8f0e0", c)}${area(d, "old", 190, "Old app", "#e9d3bd", c)}${extra}`;
  const many = (s, to, n, wait = 500) => Array.from({ length: n }, (_, k) => s.send([...(to ? [[244, 158], to] : [[92, 158], [244, 158]])], { t: "", w: 24, fill: "#cfe6ff", wait: wait + k * 450, ms: 900 }));

  window.LabFilm.films["arch-change-scale-patterns"] = { title: "Who still rings at the old house?", cast: { ...T },
    scenes: [
      { name: "The old house", draw: (d) => `<rect width="640" height="400" fill="#4d4270"/><path d="M0 322H640V400H0Z" fill="#3b4a46"/><circle cx="560" cy="64" r="24" fill="#f7e7b4"/>
          ${d.title("Who still rings", "at the old house?", 54)}
          <g transform="translate(240 326) scale(1.15)">${oldHouse("#ffd98a")}</g>
          <g transform="translate(442 326)"><rect x="-66" y="-116" width="132" height="116" fill="#e8eef2"/><path d="M-78 -112L0 -172L4 -112" fill="#6f95c4"/><path d="M0 -172L78 -112M26 -152V-112M52 -132V-112" stroke="#c9a77f" stroke-width="7" fill="none"/><rect x="-46" y="-82" width="34" height="34" rx="3" fill="#8fa3b8"/><rect x="14" y="-62" width="32" height="62" fill="#8a6a5a"/></g>
          ${d.g("bell", 272, 270, bellShape)}`,
        lines: [{ say: "Everybody has moved out. So who's still ringing the bell?", gap: 0.9, do: (s) => { s.on("bell", "shake"); s.cam(); } }] },
      { name: "Three letters", draw: (d) => `${room(d, `<g stroke="#5d86ad" stroke-width="2" stroke-linecap="round">${[[510, 34], [538, 52], [590, 40], [522, 84], [574, 90], [600, 76], [548, 30]].map(([x, y]) => `<path d="M${x} ${y}l-4 12"/>`).join("")}</g>`)}
          <rect x="40" y="18" width="232" height="190" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>${d.text(150, 90, "OFF", { size: 52, w: 800, fill: "#c2572b" })}${d.g("line", 150, 104, `<path d="M-52 0H52" stroke="#c2572b" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("frame", 408, 66, `<rect x="-52" y="-42" width="104" height="84" rx="4" fill="#fdf3e4" stroke="#8a5a35" stroke-width="6"/><g transform="translate(0 33) scale(.4)">${oldHouse("#ffd98a")}</g>`, { c: "h" })}
          ${d.who("ujwala", 150, 262, 1.15)}${d.who("ganesh", 408, 262, 1.15)}${d.table()}
          <path d="M194 298l22 -34" stroke="#2a3140" stroke-width="7" stroke-linecap="round"/>${d.cups(470)}
          <rect x="262" y="346" width="116" height="40" rx="5" fill="#8a5a35"/><circle cx="320" cy="366" r="5" fill="#e2c46a"/>
          ${d.g("ph", 556, 290, `<rect x="-26" y="-46" width="52" height="92" rx="10" fill="#23282f"/><rect x="-21" y="-38" width="42" height="74" rx="4" fill="#eef4fa"/>${d.g("ring", 0, 0, `<rect x="-21" y="-38" width="42" height="74" rx="4" fill="#ffd54a"/>`, { c: "h" })}`, { c: "slow" })}`,
        lines: [
          { by: "ujwala", say: "Off. This year, we switch off our very first app.", gap: 0.7, do: (s) => { s.cam(260, 200, 1.06); s.show("line"); } },
          { say: "Amit wrote it. It carried the whole company through the first year.", do: (s) => { s.cam(380, 200, 1.06); s.show("frame"); } },
          { say: "Now it's old. Some parts of it, only Amit still understands.", do: (s) => { s.cam(420, 220, 1.05); s.show("ring"); } },
          { by: "ujwala", say: "He built what brought us here. Now I'd like to give him back his evenings.", gap: 0.9, do: (s) => { s.cam(); s.hide("ring"); s.move("ph", -236, 82, 0.5); s.hide("ph"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 344H640V400H0Z" fill="#cfae9f"/>
          <path d="M20 90H440M230 90C280 90 320 120 320 178" stroke="#c4b0a6" stroke-width="22" fill="none" stroke-linecap="round"/>
          ${d.g("sw", 320, 230, `<rect x="-86" y="-52" width="172" height="106" rx="16" fill="#46586a"/><path d="M0 14L34 -34" stroke="#cfd8e3" stroke-width="10" stroke-linecap="round"/><circle cx="34" cy="-34" r="12" fill="#e2703a"/><circle cy="14" r="9" fill="#cfd8e3"/>${d.text(0, 44, "Old app", { size: 22, w: 800, fill: "#fff" })}`)}
          ${d.g("dots", 0, 90, [30, 75, 120, 165, 210, 255, 300, 345, 390].map((x) => `<circle cx="${x}" r="8" fill="#3b6ea5"/>`).join(""), { c: "h slow" })}
          ${d.sign("ns", 540, 90, ["New", "services"], { fill: "#d8f0e0", size: 21 })}
          ${d.num("n", 320, 342, "22", "of 100 go to the old app")}`,
        lines: [
          { say: "Most of the work is done by new services today. The switch is right there.", do: (s) => { s.cam(320, 170, 1.12); s.show("dots", "ns"); s.move("dots", 36, 0, 1); } },
          { say: "But twenty-two of a hundred requests still go to the old app. How do you switch off something in use?", cap: "But 22 of 100 requests still go to the old app. How do you switch off something in use?", gap: 0.9, do: (s) => { s.cam(); s.show("n"); } },
        ] },
      { name: "How it works", draw: (d) => map(d, "h", rooms(d, "h")),
        lines: [
          { say: "All requests come through one front door.", do: (s) => { s.show("fans", "front", "fw"); many(s, null, 4); } },
          { say: "Most of them go on to the new services.", do: (s) => { s.show("new", "nw"); many(s, [455, 90], 6); } },
          { say: "The rest goes to the old app: reports, vouchers, accounts and the pages for venues.", gap: 0.8, do: (s) => { s.show("old", "ow", "r0", "r1", "r2", "r3"); many(s, [400, 250], 2); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board}
            ${d.g("pic", 270, 100, `<g transform="rotate(8 0 -30)"><g transform="scale(.4)">${oldHouse("#ffd98a")}</g></g>`, { c: "h" })}
            ${d.g("straight", 270, 100, `<g transform="scale(.56)">${oldHouse("#ffd98a")}</g>`, { c: "h" })}
            ${[0, 1, 2, 3].map((k) => d.g("q" + k, 165 + k * 70, 65, `<rect x="-28" y="-28" width="56" height="56" rx="6" fill="#dfe8f5" stroke="#3b6ea5" stroke-width="3"/>`, { c: "h" })).join("")}
            ${d.g("lit", 305, 65, `<rect x="-28" y="-28" width="56" height="56" rx="6" fill="#ffd54a" stroke="#a8552b" stroke-width="4"/>`, { c: "h" })}`), ["ganesh", "milind", "pournima", "sudhir"],
          { tea: false, extra: d.g("cal", 248, 366, `<rect x="-190" y="-28" width="380" height="56" rx="8" fill="#fffdf6" stroke="#0004" stroke-width="2"/><rect x="-190" y="-28" width="380" height="14" rx="6" fill="#c2572b"/><path d="M-114 -14V28M-38 -14V28M38 -14V28M114 -14V28" stroke="#d9cdbf" stroke-width="3"/>${d.text(0, 14, "5 months", { size: 22, w: 800 })}`, { c: "h" }) }),
        lines: [
          { by: "ganesh", say: "I once planned to write it all new. Five months, with nothing new for anybody.", cap: "I once planned to write it all new. 5 months, with nothing new for anybody.", gap: 0.7, do: (s) => { s.look("ganesh", 1.1); s.show("cal"); } },
          { by: "milind", say: "Five months? I've promised new vouchers!", do: (s) => s.cam(250, 230, 1.08) },
          { by: "pournima", say: "Can't we just make the old app bigger?", do: (s) => { s.hide("cal"); s.cam(360, 190, 1.08); s.show("pic"); } },
          { by: "sudhir", say: "A bigger old house is still an old house.", gap: 0.8, do: (s) => { s.cam(360, 170, 1.1); s.hide("pic"); s.show("straight"); } },
          { by: "sudhir", say: "Which room could move out without anybody noticing?", gap: 0.9, do: (s) => { s.hide("straight"); s.show("q0", "q1", "q2", "q3", "lit"); s.cam(320, 160, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "Monday 9:00. The old app must go this year"),
        lines: [
          { say: "Now you. The old app is in use every day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Write it all new, then switch over on one day" },
            { l: "B", t: "Leave it alone, it still runs" },
            { l: "C", t: "Move one piece at a time, the safest first" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "For months nothing new comes out, and that one day decides everything. C is better: small steps that can go back.",
            B: "Then you pay for it every hour, and only one person understands it. C is better: it gets smaller each month.",
            C: "Good choice! Each step is small, and the front door can send people back." } },
        ] },
      { name: "The tree", draw: (d) => `<rect width="640" height="400" fill="#cfe3c4"/><path d="M0 334H640V400H0Z" fill="#7f9c66"/>
          <g fill="#a9c99a">${[60, 150, 500, 590].map((x) => `<path d="M${x - 8} 340V220h16V340Z"/><circle cx="${x}" cy="200" r="48"/>`).join("")}</g>
          <g fill="#5f8f55"><circle cx="250" cy="100" r="60"/><circle cx="320" cy="72" r="66"/><circle cx="392" cy="102" r="60"/></g>
          ${d.g("trunk", 320, 340, `<path d="M-34 0C-20 -60 -24 -160 -18 -220H18C24 -160 20 -60 34 0Z" fill="#8a5a35"/>`, { c: "slow" })}
          ${[[-1, -30], [1, 30], [-1, -10], [1, 12]].map(([dir, x], k) => d.g("a" + k, 320 + x, 110, `<path d="M0 0C${dir * 30} 60 ${-dir * 14} 130 ${dir * (20 + k * 6)} 230" stroke="#b08a5a" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })).join("")}
          ${d.g("thick", 320, 110, `<g stroke="#a67c4e" stroke-width="17" fill="none" stroke-linecap="round"><path d="M-30 0C-60 60 -16 130 -48 228"/><path d="M30 0C60 60 16 130 50 228"/><path d="M-10 0C-30 70 34 140 8 228"/><path d="M12 0C34 80 -34 150 -20 228"/></g>`, { c: "h" })}
          ${d.g("bird", 392, 122, `<ellipse rx="16" ry="11" fill="#e2703a"/><circle cx="12" cy="-9" r="8" fill="#e2703a"/><path d="M19 -10l10 3l-10 3z" fill="#ffd54a"/><circle cx="14" cy="-11" r="2" fill="#222"/><path d="M-14 -2l-14 -8v14z" fill="#b65527"/>`)}
          ${d.who("sudhir", 520, 330, 0.8, { c: "h" })}
          ${d.rule("Move one piece at a time.", "Always keep a way back.")}`,
        lines: [
          { say: "In the forest, there's a fig that grows around an old tree.", do: (s) => s.show("a0", "a1", "a2", "a3") },
          { say: "Root by root, it gets stronger. One day, it stands alone.", gap: 0.8, do: (s) => { s.hide("a0", "a1", "a2", "a3", "trunk"); s.show("thick"); } },
          { by: "sudhir", say: "And there was a tree in this place all the time.", gap: 0.8, do: (s) => { s.show("sudhir"); s.cam(370, 220, 1.12); } },
          { say: "Move one piece at a time. And always keep a way back.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "Piece by piece", draw: (d) => map(d, "", `
          ${d.g("dark", 510, 190, `<rect x="-110" width="220" height="164" rx="16" fill="#000" fill-opacity=".45"/>`, { c: "h" })}
          ${rooms(d, "slow")}
          ${d.num("zero", 160, 300, "0", "requests, week 11")}
          ${d.g("raj", 340, 302, `<path d="M-30 -20V66M-30 30H34M28 30V66" stroke="#c9a77f" stroke-width="8" fill="none" stroke-linecap="round"/>${d.person("", 0, 0, { ...T.rajendra.face, s: 0.72 })}<path d="M20 20h22l-3 24h-16z" fill="#fff"/>`, { c: "h" })}
          ${d.wire("sw1", 92, 326, 220, 186, "h")}
          ${d.g("scan", 92, 352, scanShape, { c: "h" })}
          ${d.g("bell", 384, 232, bellShape, { c: "h" })}
          ${d.g("lock", 510, 336, `<path d="M-9 -4v-8a9 9 0 0 1 18 0v8" stroke="#46586a" stroke-width="5" fill="none"/><rect x="-16" y="-6" width="32" height="24" rx="5" fill="#46586a"/>`, { c: "h" })}
          ${d.sign("two", 510, 264, ["Two systems", "for months"], { size: 20 })}`),
        lines: [
          { say: "The reports move first. They only read, and few people use them.", do: (s) => { s.move("r0", 0, -175, 1); many(s, [455, 80], 3, 1200); } },
          { say: "Then the vouchers, the accounts, and at last the venues. In week eleven, nobody comes any more.", cap: "Then the vouchers, the accounts, and at last the venues. In week 11, nobody comes any more.", gap: 0.8, do: (s) => { s.move("r1", 0, -175, 1); s.move("r2", 0, -180, 1); s.move("r3", 0, -180, 1); s.hide("ow"); s.show("zero"); } },
          { by: "rajendra", say: "I'm not switching it off yet. I'd like to watch it for thirty quiet days.", cap: "I'm not switching it off yet. I'd like to watch it for 30 quiet days.", gap: 0.7, do: (s) => { s.show("raj"); s.cam(320, 220, 1.04); } },
          { say: "And then the bell rings. Some old ticket scanners still know the back door.", gap: 0.8, do: (s) => { s.cam(); s.hide("zero"); s.show("scan", "bell"); s.send([[92, 352], [244, 390], [410, 345]], { t: "scan", wait: 500, ms: 1100 }); s.on("bell", "shake"); } },
          { say: "Without those thirty days, a gate would have stood still on a show night.", cap: "Without those 30 days, a gate would have stood still on a show night.", gap: 0.8, do: (s) => { s.off("bell", "shake"); s.hide("bell"); s.show("sw1", "lock"); s.send([[92, 352], [244, 158], [455, 80]], { t: "scan", wait: 600, ms: 1000 }); } },
          { say: "The price: for months, you look after two systems, and pay for both.", gap: 0.8, do: (s) => { s.hide("raj", "scan", "sw1"); s.show("two", "dark"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Old, but in use:", "piece by piece"], "Listen before you switch off", "Then really switch it off", `
          ${d.g("house", 100, 316, `<g transform="scale(.88)">${oldHouse("#5a4a4a")}</g><g transform="translate(34 -42)">${bellShape}</g><g transform="translate(74 -6) scale(.8)">${scanShape}</g>`)}
          ${d.g("gan", 0, 0, `${d.who("ganesh", 88, 270, 1)}<path d="M36 336h24l-3 28h-18z" fill="#fff" stroke="#0003"/><rect x="132" y="290" width="44" height="74" rx="8" fill="#23282f"/><rect x="137" y="297" width="34" height="58" rx="3" fill="#8fa3b8"/>`, { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "An old system that's in use every day? Replace it piece by piece.", do: (s) => s.show("l1") },
          { by: "rajendra", say: "And listen for a while before you turn off the light.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "ganesh", say: "It's seven o'clock, and nobody rings me. What do people do in the evening?", gap: 0.9, do: (s) => { s.hide("house"); s.show("gan", "l3"); } },
          { say: "On the page, 40,000 fans arrive at once, and the door takes 600 a minute. Nobody makes it bigger.", do: (s) => s.cam() },
        ] },
    ] };
})();
