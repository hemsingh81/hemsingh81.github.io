/* The interview film sa-m17-q808: grandfather's clock and the short day */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  // Grandfather's pocket watch on its chain
  const watch = (d, c = "") => d.g("watch", 432, 316, `<path d="M20 -18C50 -30 62 -50 48 -66" fill="none" stroke="#d9a94a" stroke-width="4" stroke-dasharray="5 3"/><circle cy="-27" r="6" fill="none" stroke="#c9963a" stroke-width="4"/><circle r="26" fill="#d9a94a"/><circle r="20" fill="#fffaf0"/><path d="M0 -17v4M17 0h-4M0 17v-4M-17 0h4" stroke="#7a6a5c" stroke-width="2"/><path d="M0 0L-9 -6M0 0V-15" stroke="#333" stroke-width="3" stroke-linecap="round"/>`, { c });
  const tall = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-44 -100Q0 -138 44 -100V106H-44Z" fill="#8a5630"/><rect x="-52" y="102" width="104" height="16" rx="4" fill="#6b4020"/>${d.wallClock(0, -70, 6, 10, 1.05)}<rect x="-24" y="-22" width="48" height="106" rx="8" fill="#5c3719"/><path d="M0 -20V44" stroke="#d9a94a" stroke-width="5"/><circle cy="52" r="15" fill="#e8b94f"/></g>`;
  const gf = (d, x, y, s = 1.1) => d.person("gf", x, y, { style: "short", hair: "#e9e6e0", moustache: "#f2efe9", cloth: "#7a5134", skin: "#b97a4b", glasses: true, s });
  const chairBack = `<rect x="-86" y="-96" width="172" height="190" rx="46" fill="#5f8a7a"/>`;
  const chairFront = `<rect x="-108" y="0" width="44" height="96" rx="18" fill="#4d7466"/><rect x="64" y="0" width="44" height="96" rx="18" fill="#4d7466"/><rect x="-76" y="52" width="152" height="44" rx="12" fill="#6f9a89"/><path d="M-90 96v18M90 96v18" stroke="#5c3719" stroke-width="12" stroke-linecap="round"/>`;
  const armchair = (d, x, y) => `<g transform="translate(${x} ${y})">${chairBack}</g>${gf(d, x, y - 8)}<g transform="translate(${x} ${y})">${chairFront}</g>`;
  const living = (d, inner, sky = "#f6c58a") => `${d.room("#f4e0c2", "#c99d6e", { sky })}<path d="M500 250L640 250V400H420Z" fill="#fff" fill-opacity=".16"/>${inner}`;
  const calendar = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-52" y="-44" width="104" height="90" rx="6" fill="#fff" stroke="#8a9aa8" stroke-width="2"/><rect x="-52" y="-44" width="104" height="22" rx="6" fill="#c9774a"/>${[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((k) => `<rect x="${-44 + k * 19}" y="${-14 + r * 19}" width="12" height="12" rx="2" fill="#cfdbe6"/>`).join("")).join("")}</g>`;
  const wind = `<g>${[[528, 96, 1], [584, 100, 0.8]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 22L0 -40L3 22Z" fill="#fff"/><path d="M0 -40V-66M0 -40L22 -28M0 -40L-22 -28" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cy="-40" r="4" fill="#8a9aa8"/></g>`).join("")}</g>`;
  const card = (d, t, w, fill = "#fffdf6", size = 18) => `<rect x="${-w / 2}" y="-24" width="${w}" height="48" rx="10" fill="${fill}" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 6, t, { size, w: 800 })}`;
  const hours = (x, y, n, w, fill, h = 22) => Array.from({ length: n }, (_, k) => `<rect x="${x + k * w}" y="${y}" width="${w - 2}" height="${h}" rx="2" fill="${fill}"/>`).join("");
  const frame = (d, x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="30" rx="5" fill="none" stroke="#3b6ea5" stroke-width="4"/>${d.text(x + w / 2, y + 21, "24 hours", { size: 17, w: 800, fill: "#24507f" })}`;
  const flow = (d, extra, wcx) => d.system({ t: [0.93, 1.9, "Trades"], h: [1.92, 1.9, "Hourly load"], s: [2.98, 1.9, "Daily sum"], r: [3.98, 1.9, "Report"] }, ["t>h", "h>s", "s>r"], `${d.node("wc", wcx, 300, "World clock", { icon: "🌍", w: 146 })}${extra}`);
  const lightWindow = `<g transform="translate(120 72)"><rect x="-70" y="-50" width="140" height="100" rx="6" fill="#26305c" stroke="#7a4b2a" stroke-width="7"/><circle cx="-36" cy="-18" r="15" fill="#ffe9b0"/><circle cx="-29" cy="-23" r="13" fill="#26305c"/><g fill="#fff"><circle cx="-52" cy="26" r="2"/><circle cx="-12" cy="14" r="2"/><circle cx="6" cy="-32" r="2"/></g><g transform="translate(32 8)"><circle r="27" fill="#fffaf0" stroke="#d9a94a" stroke-width="5"/><path d="M0 0V-19M0 0L12 7" stroke="#333" stroke-width="3.5" stroke-linecap="round"/></g></g>`;

  window.LabFilm.films["sa-m17-q808"] = { title: "Grandfather's clock and the short day", cast: { ...T },
    scenes: [
      { name: "Grandfather's room", draw: (d) => living(d, `${d.title("Grandfather's clock", "and the short day", 50).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}${d.g("clk", 330, 250, tall(d, 0, 0, 1))}${armchair(d, 132, 270)}${d.sign("h24", 500, 210, "24 hours?", { size: 26 })}`),
        lines: [ { say: "Grandfather's clock knows one thing for sure. Every day has twenty-four hours. Today it's wrong.", cap: "Grandfather's clock knows: every day has 24 hours. Today it's wrong.", gap: 0.8, do: (s) => { s.show("h24"); } } ] },
      { name: "The interview", draw: (d) => interview(d, `${watch(d)}${d.g("cal", 204, 330, calendar(0, 0, 0.8), { c: "h" })}${d.g("days", 320, 52, `<rect x="-140" y="-62" width="280" height="124" rx="12" fill="#fff"/><rect x="-140" y="-62" width="280" height="28" rx="12" fill="#c9774a"/>${d.text(0, -41, "Calendar", { size: 21, w: 800, fill: "#fff" })}${[0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${-122 + k * 36}" y="${-24 + r * 27}" width="26" height="19" rx="4" fill="#dbe5ee"/>`).join("")).join("")}<circle cx="103" cy="39" r="19" fill="none" stroke="#e0a93a" stroke-width="5"/><circle cx="-37" cy="12" r="19" fill="none" stroke="#e0a93a" stroke-width="5"/>`, { c: "h", s: 0.75 })}`),
        lines: [
          { say: "Tanay brought grandfather's watch. It's very stubborn.", gap: 0.8, do: (s) => { s.on("watch", "hop"); } },
          { by: "madhavi", say: "An energy trader in Europe adds up its trades for each day.", gap: 0.4, do: (s) => { s.off("watch", "hop"); s.look("madhavi", 1.2); s.show("cal"); } },
          { by: "madhavi", say: "Twice a year, one hour is missing or counted double. Why?", cap: "2 x a year, one hour is missing or counted double. Why?", gap: 0.8, do: (s) => { s.cam(); s.show("days"); } },
        ] },
      { name: "The trader", draw: (d) => `${d.room("#e6ecef", "#c3ced4", { extra: wind })}${calendar(96, 90, 1.25)}${d.who("chitralekha", 320, 254, 1.2)}${d.table(314)}${d.g("rep", 320, 340, `<rect x="-46" y="-40" width="92" height="82" rx="4" fill="#fff" stroke="#8a9aa8" stroke-width="2"/><path d="M-32 -22h64M-32 -6h64M-32 10h44M-32 26h56" stroke="#9fb3c4" stroke-width="5"/>`)}${d.sign("mar", 140, 216, ["March:", "one hour twice"], { size: 21 })}${d.sign("oct", 500, 216, ["October:", "one hour gone"], { size: 21 })}${d.g("move", 500, 214, `<rect x="-100" y="-66" width="200" height="132" rx="34" fill="#fff"/><g transform="translate(-28 0)"><circle r="44" fill="#fffaf0" stroke="#7a4b2a" stroke-width="6"/><path d="M0 0V-32" stroke="#333" stroke-width="4" stroke-linecap="round"/><path d="M0 0L19 -12" stroke="#c0504d" stroke-width="6" stroke-linecap="round"/><path d="M26 -30Q40 -16 38 2" fill="none" stroke="#c0504d" stroke-width="3" stroke-dasharray="4 4"/></g><path d="M80 -28Q50 -36 30 -16L14 -10Q10 -2 20 0L38 -2Q50 8 80 2Z" fill="#b97a4b"/>`, { c: "h" })}`,
        lines: [
          { say: "Chitralekha has the report from the last Sunday in March.", gap: 0.4, do: (s) => { s.on("rep", "hop"); } },
          { by: "chitralekha", say: "One hour of trades is in here two times. And in autumn, one hour was gone!", gap: 0.8, do: (s) => { s.off("rep", "hop"); s.show("mar", "oct"); } },
          { by: "chitralekha", say: "And nobody touched the program. Well, we only moved its start time a little.", gap: 0.8, do: (s) => { s.hide("oct"); s.show("move"); } },
        ] },
      { name: "How it works", draw: (d) => flow(d, `${d.g("fr", 0, 0, `<rect x="313" y="96" width="166" height="142" rx="14" fill="none" stroke="#ffd54a" stroke-width="5"/>${d.text(396, 82, "24 hours", { size: 24, w: 800, fill: "#ffd54a" })}`, { c: "h" })}${d.g("gap", 0, 0, `${hours(326, 200, 3, 20, "#8fc1ff")}<rect x="386" y="200" width="18" height="22" rx="3" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 3"/>${hours(406, 200, 3, 20, "#8fc1ff")}<circle cx="508" cy="211" r="22" fill="#ffd54a"/>${d.text(508, 221, "?", { size: 30, w: 800 })}<path d="M485 211H470" stroke="#ffd54a" stroke-width="4"/>`, { c: "h" })}`, 396),
        lines: [
          { say: "Trades are loaded every hour. Then a daily job adds up one day.", gap: 0.4, do: (s) => { s.go("t", "h", { t: "trade" }); s.go("h", "s", { t: "hour", wait: 1500 }); s.go("s", "r", { t: "one day", wait: 3000 }); s.look("h", 1.05); } },
          { say: "This job uses world time, and its window is always twenty-four hours long.", cap: "World time. The window is always 24 hours long.", gap: 0.4, do: (s) => { s.cam(); s.on("wc", "hot"); s.show("fr"); } },
          { say: "The clock is exact. So where does the hour go?", gap: 0.8, do: (s) => { s.show("gap"); s.cam(396, 200, 1.05); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${watch(d)}${d.sign("t24", 462, 80, "24 hours!", { size: 24, fill: "#ffd54a" })}${d.g("night", 0, 0, lightWindow, { c: "h" })}${d.g("strips", 320, 52, `<rect x="-200" y="-46" width="400" height="92" rx="14" fill="#fff"/>${[[23, "#f0c75e"], [24, "#8fc1ff"], [25, "#9fd3a8"]].map(([n, f], k) => `${d.text(-166, -16 + k * 27, String(n), { size: 22, w: 800 })}${hours(-138, -33 + k * 27, n, 13, f)}`).join("")}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "A day has twenty-four hours. My grandfather's watch says so!", cap: "A day has 24 hours. My grandfather's watch says so!", gap: 0.8, do: (s) => { s.look("tanay", 1.2); s.move("watch", 62, -46, 1.2); s.show("t24"); } },
          { by: "madhavi", say: "And on the night when we change the clocks in spring?", gap: 0.8, do: (s) => { s.hide("t24"); s.show("night"); s.cam(270, 200, 1.06); } },
          { by: "tanay", say: "Then it's twenty-three! And in autumn it's twenty-five. Poor watch.", cap: "Then it's 23! And in autumn it's 25. Poor watch.", gap: 0.8, do: (s) => { s.cam(); s.hide("night"); s.show("strips"); s.move("watch", 0, 8, 0.9); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "The next clock change is coming"),
        lines: [
          { say: "Now you. The daily window can't change its length. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Move the start time by hand, twice a year" },
            { l: "B", t: "Load by hour, and close a day when all its hours are there" },
            { l: "C", t: "Never touch it, and always use 24 hours in world time" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That's how the mistake came in. The old and the new window don't fit together. B is better: count real hours.",
            B: "Good choice! A calendar says how many hours the day has. The job only counts.",
            C: "It's simple. But then every summer day is wrong by one hour. B is better: it's right on all days." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe8d8", "#d8c7a4", { sky: "" })}${tall(d, 72, 250, 1)}${d.text(170, 50, "March", { size: 24, w: 800, a: "start" })}${hours(170, 112, 23, 9, "#f0c75e", 24)}${hours(381, 112, 24, 9, "#8fc1ff", 24)}${d.text(272, 162, "Day: 23 hours", { size: 18, w: 700 })}${d.text(489, 162, "Next day", { size: 18, w: 700 })}${d.text(170, 240, "October", { size: 24, w: 800, a: "start" })}${hours(170, 302, 25, 9, "#9fd3a8", 24)}${hours(399, 302, 24, 9, "#8fc1ff", 24)}${d.text(281, 352, "Day: 25 hours", { size: 18, w: 700 })}${d.text(507, 352, "Next day", { size: 18, w: 700 })}${d.g("f1", 0, 0, frame(d, 170, 74, 214), { c: "h" })}${d.g("f3", 0, 0, frame(d, 170, 264, 214), { c: "h" })}${d.g("f2", 0, 0, `${frame(d, 381, 66, 214)}<rect x="379" y="108" width="11" height="32" rx="3" fill="none" stroke="#c0504d" stroke-width="4"/>${d.text(384, 190, "twice", { size: 20, w: 800, fill: "#a8332f" })}`, { c: "h" })}${d.g("f4", 0, 0, `${frame(d, 399, 264, 214)}<rect x="383" y="298" width="15" height="32" rx="3" fill="none" stroke="#c0504d" stroke-width="4"/>${d.text(391, 380, "hole", { size: 20, w: 800, fill: "#a8332f" })}`, { c: "h" })}${d.rule("An hour is always an hour.", "A day is what the calendar says.")}`,
        lines: [
          { say: "The window has a fixed length. But the day of the people changes its length.", gap: 0.4, do: (s) => { s.show("f1", "f3"); } },
          { say: "So the moved windows lie over each other in spring. In autumn, they leave a hole.", gap: 0.4, do: (s) => { s.show("f2", "f4"); } },
          { say: "An hour is always an hour. A day is what the calendar says.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => flow(d, `${d.node("cal", 396, 300, "Calendar", { icon: "📅", c: "h" })}${d.g("chi", 0, 0, d.who("chitralekha", 76, 334, 0.9))}${d.sign("sun", 396, 362, "Sunday: 23 hours", { size: 20, fill: "#ffd54a" })}${d.sign("all", 396, 86, "23 of 23: close the day", { size: 20 })}${d.then("Before: always 24", "After: 23, 24 or 25", 362)}${d.sign("price", 320, 40, "The price: a calendar to maintain", { size: 21, fill: "#ffd54a" })}`, 396),
        lines: [
          { by: "chitralekha", say: "We load each hour in world time. An hour never changes.", gap: 0.4, do: (s) => { s.move("wc", -161, 0); s.send([[84, 149], [232, 149], [396, 149]], { t: "01", wait: 800, ms: 1200 }); s.send([[84, 149], [232, 149], [396, 149]], { t: "02", wait: 2100, ms: 1200 }); } },
          { by: "chitralekha", say: "The calendar knows which hours belong to which day.", gap: 0.4, do: (s) => { s.show("cal", "sun"); } },
          { by: "chitralekha", say: "At half past one at night, the job asks: are all hours here?", cap: "At 01:30, the job asks: are all hours here?", gap: 0.4, do: (s) => { s.show("all"); s.on("s", "hot"); } },
          { say: "If not, it waits and tries again. It never adds up half a day.", gap: 0.4, do: (s) => { s.hide("sun", "chi"); s.show("before", "after"); } },
          { say: "The price: more small runs, and a calendar that needs care.", gap: 0.4, do: (s) => { s.hide("all"); s.show("price"); s.on("cal", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["A window with a fixed length", "can't follow a day that changes."], "Work by the hour. The calendar says the day.", "Close a day only when it's complete.", `${tall(d, 62, 214, 0.95)}${d.person("gf", 146, 262, { style: "short", hair: "#e9e6e0", moustache: "#f2efe9", cloth: "#7a5134", skin: "#b97a4b", glasses: true, s: 0.95 })}${d.table(318)}${calendar(150, 326, 0.7)}`))}${d.g("look", 0, 0, `${living(d, `${tall(d, 500, 250, 1)}<g transform="translate(200 214)">${chairBack}${chairFront}</g><path d="M326 318L246 326V342Z" fill="#ffe9a0" fill-opacity=".7"/>${d.g("search", 0, 0, `<g transform="rotate(-38 400 320)">${gf(d, 400, 296, 1.15)}</g><g transform="translate(342 322)"><circle r="17" fill="#ffd54a" fill-opacity=".9"/><rect x="-6" y="-9" width="22" height="18" rx="4" fill="#56657a"/></g>`)}`, "#2f3a66")}${d.sign("lost", 320, 70, "Lost: one hour, since March", { size: 24 })}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A window with a fixed length can't follow a day that changes.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So work by the hour, and let a calendar say what a day is.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And close the day only when it's complete. What does grandfather say?", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "He says somebody stole an hour. He's looking for it since March!", gap: 0.8, do: (s) => { s.hide("les"); s.show("look", "lost"); s.move("search", -22, 0); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.move("search", 0, 0); s.cam(320, 210, 1.05); } },
        ] },
    ] };
})();
