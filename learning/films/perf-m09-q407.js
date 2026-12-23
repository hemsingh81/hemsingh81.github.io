/* The film of question 407 of perf-m09: sixty-four guests and one page */
(() => {
  const T = window.LabFilm.team;
  const plant = `<path d="M26 326L34 284H74L82 326Z" fill="#a6583c"/><g fill="#4f7a55"><ellipse cx="38" cy="258" rx="12" ry="30" transform="rotate(-24 38 258)"/><ellipse cx="55" cy="244" rx="13" ry="40"/><ellipse cx="72" cy="260" rx="12" ry="30" transform="rotate(26 72 260)"/></g>`;
  // the interview room, the same in every film
  const interview = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 386)}`;
  const hand = (x, y, fill = "#b67a4c") => `<ellipse cx="${x}" cy="${y}" rx="13" ry="10" fill="${fill}"/>`;
  const pen = (x, col) => `<g transform="translate(${x} 0)"><rect x="-4" y="-42" width="8" height="52" rx="3" fill="${col}"/><path d="M-4 10L0 22L4 10Z" fill="#3b2416"/></g>`;
  const pens = `${pen(-18, "#3b6ea5")}${pen(-6, "#d2452f")}${pen(6, "#4f7a55")}${pen(18, "#7d5a94")}<rect x="-25" y="-22" width="50" height="11" rx="5" fill="#ffd54a"/><path d="M22 -17l15 -10v18z" fill="#ffd54a"/>`;
  const scrawl = `<rect x="-58" y="-30" width="116" height="60" rx="4" fill="#fff" stroke="#0002" stroke-width="2"/>${["#3b6ea5", "#d2452f", "#4f7a55", "#7d5a94"].map((c, k) => `<path d="M-46 ${-18 + k * 11}q10 -12 20 0t20 0t18 2t20 -4" stroke="${c}" stroke-width="3" fill="none"/>`).join("")}`;
  const openBook = `<path d="M0 6Q48 -14 100 4V74Q48 58 0 78ZM0 6Q-48 -14 -100 4V74Q-48 58 0 78Z" fill="#fffdf6" stroke="#8a2f3f" stroke-width="6"/><path d="M-82 18q34 -8 66 2M-82 34q34 -8 66 2M-82 50q34 -8 50 0M18 20q32 -10 66 -2" stroke="#9fb3c4" stroke-width="4" fill="none"/>`;
  const onePen = `<path d="M26 56L62 2" stroke="#2a2350" stroke-width="7" stroke-linecap="round"/>`;
  const garland = (y) => `<path d="M0 ${y}Q80 ${y + 34} 160 ${y}T320 ${y}T480 ${y}T640 ${y}" stroke="#4f7a55" stroke-width="3" fill="none"/>${Array.from({ length: 33 }, (_, k) => `<circle cx="${k * 20}" cy="${y + 17 * Math.abs(Math.sin((k * 20 / 160) * Math.PI))}" r="6" fill="${k % 2 ? "#f0a02f" : "#ffd54a"}"/>`).join("")}`;
  const guest = (d, k, x, y, s) => d.person("g" + k, x, y, { s, style: ["short", "plait", "side", "knot", "curly", "bob"][k % 6], cloth: ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94", "#b0812f", "#2f7f7c", "#94485f"][k % 7], skin: ["#b97a4b", "#a96b3d", "#c58a5a"][k % 3], bindi: k % 6 === 1 || k % 6 === 3 });
  const lamps = (d) => [40, 600].map((x, k) => `<path d="M${x} 0V150" stroke="#c99a3a" stroke-width="3"/><circle cx="${x}" cy="164" r="30" fill="#ffd98a44"/>${d.lamp("h" + k, x, 164, true, 0.1)}<path d="M${x - 16} 160h32l-6 18h-20z" fill="#c99a3a"/><path d="M${x} 138q11 14 0 22q-11 -8 0 -22Z" fill="#ffd54a"/>`).join("");
  const think = (d, id, inner) => d.g(id, 320, 74, `<rect x="-116" y="-56" width="232" height="112" rx="44" fill="#fff" stroke="#0002" stroke-width="2"/><circle cx="76" cy="66" r="8" fill="#fff"/><circle cx="94" cy="80" r="5" fill="#fff"/>${inner}`, { c: "h" });
  const can = (x, y, w, h) => `<g transform="translate(${x} ${y})"><path d="M${-w} ${-h}V${h}C${-w} ${h + w / 2} ${w} ${h + w / 2} ${w} ${h}V${-h}Z" fill="#8fabcf"/><ellipse cy="${-h}" rx="${w}" ry="${w / 3}" fill="#cfe0f4"/></g>`;
  const links = (d, extra) => d.system({ pay: [1, 2, "Payments", "", { w: 140 }], work: [2.5, 2, "Workers", "", { w: 140 }], db: [4, 2, "Database", "", { drum: true }] }, ["pay>work", "work>db"], extra);
  const small = (d, id, x, y, k) => d.person(id, x, y, { s: 0.42, style: ["short", "side", "curly"][k % 3], cloth: ["#e0a93a", "#d9735a", "#5fae8a"][k % 3], skin: "#b97a4b" });

  window.LabFilm.films["perf-m09-q407"] = { title: "Sixty-four guests and one page", cast: { ...T },
    scenes: [
      { name: "The guest book", draw: (d) => `<rect width="640" height="400" fill="#7a3b4a"/><path d="M0 290H640V400H0Z" fill="#5c2c38"/>${garland(8)}${lamps(d)}
          ${d.g("back", 0, 0, [96, 176, 248, 392, 464, 544].map((x, k) => guest(d, k, x, 230 + (k % 2) * 8, 0.75)).join(""))}
          <path d="M180 306H460L470 400H170Z" fill="#c0564a"/>
          ${d.g("book", 320, 270, `${openBook}${onePen}`)}
          ${d.g("front", 0, 0, [72, 146, 496, 570].map((x, k) => guest(d, k + 2, x, 330 + (k % 2) * 14, 0.85)).join(""))}
          ${d.title("Sixty-four guests", "and one page", 62)}`,
        lines: [
          { say: "Every guest wants to write in this book. It has one open page, and one pen.", gap: 0.8, do: (s) => s.cam(320, 200, 1.04) },
        ] },
      { name: "The interview room", draw: (d) => `${interview(d)}
          ${d.sign("q", 250, 80, "4 x the workers, but slower", { size: 27 })}
          ${d.g("mypens", 398, 286, `${pens}${hand(4, -2)}`, { c: "h" })}
          ${d.g("paper", 322, 350, scrawl, { c: "h" })}
          ${d.g("turned", 236, 262, `<g transform="rotate(178)">${scrawl}</g>${hand(-54, 14, "#c08a5a")}${hand(54, 14, "#c08a5a")}`, { c: "h" })}`,
        lines: [
          { by: "madhavi", say: "A night job got four times more workers. Now it takes longer. Why?", gap: 0.8, do: (s) => { s.show("q"); s.look("madhavi", 1.12); } },
          { by: "tanay", say: "That can't be! Look, with four pens I write four times faster.", gap: 0.8, do: (s) => { s.hide("q"); s.cam(340, 250, 1.08); s.show("mypens", "paper"); } },
          { by: "madhavi", say: "And can you read it?", gap: 0.8, do: (s) => { s.hide("paper"); s.show("turned"); s.cam(300, 230, 1.08); } },
        ] },
      { name: "The bank at night", draw: (d) => `${d.room("#3a4468", "#2b3352", { sky: "#1c2140", extra: `<circle cx="578" cy="52" r="15" fill="#ffe9b0"/><circle cx="571" cy="47" r="13" fill="#1c2140"/>` })}
          ${d.who("chitralekha", 290, 262, 1.2)}${d.table(326, "#7d5a44")}
          ${d.g("piles", 90, 326, [[-42, 9], [20, 6]].map(([x, n]) => Array.from({ length: n }, (_, k) => `<rect x="${x + (k % 2) * 4}" y="${-12 - k * 11}" width="54" height="10" rx="2" fill="#f4efe2" stroke="#0003"/>`).join("")).join(""))}
          <path d="M372 318h22l-3 22h-16z" fill="#fff"/><path d="M394 323q12 4 0 12" stroke="#fff" stroke-width="3" fill="none"/>
          ${d.g("mbook", 488, 300, `<rect x="-62" y="-34" width="124" height="60" rx="6" fill="#2f7d57"/><rect x="-54" y="-26" width="108" height="44" rx="3" fill="#fffdf6"/>${d.text(0, 3, "Matched", { size: 21, w: 800 })}`)}
          ${d.g("early", 566, 184, `<g transform="scale(1.1)">${d.wallClock(0, 0, 23, 0)}</g>`)}${d.g("latec", 566, 184, `<g transform="scale(1.1)">${d.wallClock(0, 0, 1, 50)}</g>`, { c: "h" })}
          ${d.sign("s16", 300, 58, "16 workers: 2 hours", { size: 25 })}${d.sign("s64", 300, 58, "64 workers: ?", { size: 25, fill: "#ffd54a" })}
          ${d.g("plate", 188, 360, `<ellipse rx="46" ry="15" fill="#fff"/><ellipse rx="28" ry="8" fill="#dfe4ea"/><path d="M-60 -10v22M60 -10v22" stroke="#e8eef7" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}`,
        lines: [
          { say: "Every night, a bank matches its card payments. It writes ninety million rows into one table.", cap: "Every night, a bank matches its card payments. It writes 90 million rows into one table.", do: (s) => { [0, 500, 1000, 1500].forEach((w) => s.send([[100, 240], [290, 110], [488, 284]], { t: "row", fill: "#fffdf6", wait: w, ms: 1500 })); s.cam(320, 215, 1.04); } },
          { by: "chitralekha", say: "Sixteen workers needed two hours. So we took sixty-four, and I planned an early breakfast.", cap: "16 workers needed 2 hours. So we took 64 workers, and I planned an early breakfast.", gap: 0.8, do: (s) => { s.cam(); s.show("s16"); s.hide("s16"); s.show("s64"); } },
          { by: "chitralekha", say: "They needed two hours and fifty minutes. Breakfast was late too.", cap: "They needed 2 hours 50 minutes. Breakfast was late too.", gap: 0.8, do: (s) => { s.hide("s64", "early"); s.show("latec", "plate"); s.cam(320, 215, 1.04); } },
        ] },
      { name: "The puzzle", draw: (d) => links(d, `
          ${d.g("list", 548, 282, `<rect x="-62" y="-66" width="124" height="132" rx="9" fill="#fffdf6"/>${["1", "2", "3", "…"].map((t, k) => d.text(0, -40 + k * 27, t, { size: 21, w: 800 })).join("")}`, { c: "h" })}
          ${d.g("newrow", 548, 372, `<rect x="-62" y="-18" width="124" height="34" rx="7" fill="#ffd54a"/>${d.text(0, 6, "new row", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("busy", 548, 250, `<rect x="-72" y="-22" width="144" height="34" rx="9" fill="#ffffff33"/><rect x="-72" y="-22" width="65" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 44, "45% busy", { size: 24, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("queue", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => small(d, "q" + k, 180 + k * 58, 366, k)).join(""), { c: "h" })}`),
        lines: [
          { say: "The workers take the payments, compare them, and write the matches down.", do: (s) => s.send([[92, 158], [320, 158], [548, 158]], { t: "match", ms: 2200 }) },
          { say: "Each new row gets the next number. So it goes to the end of the table.", do: (s) => { s.show("list", "newrow"); s.send([[320, 158], [548, 158], [548, 372]], { t: "4", ms: 1400 }); } },
          { say: "The database is only forty-five percent busy. So why is everybody waiting?", cap: "The database is only 45% busy. So why is everybody waiting?", gap: 0.8, do: (s) => { s.hide("list", "newrow"); s.show("busy", "queue"); } },
        ] },
      { name: "Back in the room", draw: (d) => `${interview(d)}
          ${think(d, "bigger", `${can(-60, 8, 20, 14)}<path d="M-22 0h30M0 -9l10 9l-10 9" stroke="#22303c" stroke-width="5" fill="none"/>${can(58, 4, 40, 28)}`)}
          ${think(d, "hall", `<path d="M-88 46V-16L0 -50L88 -16V46Z" fill="#c0564a"/><path d="M-70 46V-8L0 -34L70 -8V46Z" fill="#ffe9c4"/><g transform="translate(0 14) scale(.28)">${openBook}</g>`)}
          ${d.g("mypens", 398, 286, `${pens}${hand(4, -2)}`)}
          ${d.g("paper", 322, 350, scrawl)}`,
        lines: [
          { by: "tanay", say: "Then the database is too small. I'd buy a bigger one!", gap: 0.8, do: (s) => s.show("bigger") },
          { by: "madhavi", say: "It's more than half idle. Does a bigger hall help the wedding guests?", gap: 0.8, do: (s) => { s.hide("bigger"); s.show("hall"); } },
          { by: "tanay", say: "No... they all wait for the same page!", cap: "No… they all wait for the same page!", gap: 0.8, do: (s) => { s.hide("hall"); s.cam(400, 285, 1.55); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(23, 30, "23:30, and the job must finish before morning"),
        lines: [
          { say: "Now you. The job starts again tonight. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Buy a bigger database with more power" },
            { l: "B", t: "Go back to the number of workers that was fastest" },
            { l: "C", t: "Take even more workers, so that the work is shared better" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "You'd pay for it every month. And more workers could push for the same page at once. B is better: use fewer workers first.",
            B: "Good choice! It costs nothing, and the two-hour night is back. Then you've time for the real repair.",
            C: { say: "It sounds logical. But forty-eight extra workers only made the queue longer. B is better: use fewer workers first.", cap: "It sounds logical. But 48 extra workers only made the queue longer. B is better: use fewer workers first." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#7a3b4a"/><path d="M0 150H640V400H0Z" fill="#c0564a"/>${garland(6)}
          ${d.g("page", 320, 190, `<g transform="scale(1.9)">${openBook}</g><path d="M52 92L104 14" stroke="#2a2350" stroke-width="11" stroke-linecap="round"/>`)}
          ${d.g("hands", 0, 0, [[40, 400, 362, 322, "#b97a4b", "#3d6f8e"], [180, 400, 378, 306, "#a96b3d", "#b0812f"], [330, 400, 392, 292, "#c58a5a", "#4f7a55"], [520, 400, 406, 298, "#94592f", "#7d5a94"], [640, 350, 420, 280, "#b97a4b", "#2f7f7c"], [640, 190, 430, 252, "#c58a5a", "#94485f"], [0, 300, 356, 308, "#a96b3d", "#5c6f9e"]].map(([a, b, x, y, skin, sleeve]) => `<path d="M${a} ${b}L${x} ${y}" stroke="${skin}" stroke-width="22" stroke-linecap="round"/><path d="M${a} ${b}L${(a + x) / 2} ${(b + y) / 2}" stroke="${sleeve}" stroke-width="30" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="15" fill="${skin}"/>`).join(""))}
          ${d.sign("last", 320, 110, "Last page: one at a time", { size: 28, fill: "#ffd54a" })}
          ${d.g("chart", 320, 200, `<rect x="-270" y="-120" width="540" height="240" rx="16" fill="#22303c"/>${d.bars("b", -230, -66, 460, [["16 workers", 12500, "12,500", "#8fc1ff"], ["64 workers", 8800, "8,800", "#ffd166"]], { c: "" })}${d.text(0, 90, "rows a second", { size: 20, w: 700, fill: "#fff" })}`, { c: "h" })}
          ${d.rule("One page has one queue.", "More workers only make it longer.")}`,
        lines: [
          { say: "Every new row goes to the last page. Only one worker can write there at a time.", do: (s) => { s.show("last"); s.cam(330, 210, 1.1); } },
          { say: "With sixteen workers, twelve and a half thousand rows a second. With sixty-four, only about eight thousand eight hundred.", cap: "With 16 workers, 12,500 rows a second. With 64 workers, only about 8,800 rows a second.", do: (s) => { s.cam(); s.hide("last"); s.show("chart"); } },
          { say: "One page has one queue. More workers only make it longer.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => links(d, `
          ${d.g("n16", 320, 92, `<rect x="-30" y="-24" width="60" height="44" rx="10" fill="#ffd54a"/>${d.text(0, 7, "16", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.who("chitralekha", 84, 320, 0.82)}
          ${d.g("cmp", 0, 0, d.sign("was", 390, 248, "Before: 2 h 50 min", { size: 27, fill: "#ffc4b8", c: "" }) + d.sign("now", 390, 322, "Now: 2 h", { size: 27, fill: "#a9ecc4", c: "" }), { c: "h" })}
          ${d.g("carry", 320, 290, `${d.person("carrier", 0, 0, { s: 0.85, cloth: "#e0a93a", style: "short" })}${Array.from({ length: 6 }, (_, k) => `<rect x="${-40 + (k % 2) * 4}" y="${40 - k * 10}" width="76" height="9" rx="2" fill="#fffdf6" stroke="#0004"/>`).join("")}${hand(-40, 46, "#b97a4b")}${hand(42, 46, "#b97a4b")}`, { c: "h" })}
          ${d.g("sixteen", 414, 288, `<rect x="-206" y="-72" width="412" height="146" rx="14" fill="#dfe8f5"/>${Array.from({ length: 16 }, (_, k) => `<g transform="translate(${-178 + (k % 8) * 51} ${-42 + Math.floor(k / 8) * 70})"><circle r="9" cy="-10" fill="${["#b97a4b", "#a96b3d", "#c58a5a"][k % 3]}"/><path d="M-13 12q13 -22 26 0z" fill="${["#e0a93a", "#d9735a", "#5fae8a", "#5c6f9e"][k % 4]}"/><rect x="-17" y="10" width="34" height="28" rx="3" fill="#fff" stroke="#3b6ea5" stroke-width="2"/><path d="M-10 18h20M-10 25h20M-10 32h13" stroke="#9fb3c4" stroke-width="2.5"/></g>`).join("")}`, { c: "h" })}
          ${d.sign("price", 320, 34, "The price: slower reading in order", { size: 20, fill: "#ffd1a8" })}`),
        lines: [
          { by: "chitralekha", say: "Tonight, sixteen workers again. And two hours again.", cap: "Tonight, 16 workers again. And 2 hours again.", do: (s) => { s.show("n16", "cmp"); } },
          { by: "chitralekha", say: "Then each worker brings a full page of rows, and not one row each time.", do: (s) => { s.hide("cmp"); s.show("carry"); s.send([[320, 158], [548, 158]], { t: "full page", ms: 1800 }); } },
          { say: "If that isn't enough, we open the book at sixteen places.", cap: "If that isn't enough, we open the book at 16 places.", do: (s) => { s.hide("carry"); s.show("sixteen"); } },
          { say: "The price: reading everything in order gets slower. And a half-finished stack needs care.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["First ask what everybody", "is waiting for."], "", "Share that place, then buy power.", `
          ${d.who("tanay", 74, 262, 0.82)}${d.who("madhavi", 160, 262, 0.78)}
          ${d.g("bundle", 78, 354, `<g transform="rotate(90)">${pens}</g>`)}
          ${d.g("loose", 78, 356, `<g transform="rotate(90)">${pen(-22, "#d2452f")}${pen(0, "#4f7a55")}${pen(22, "#7d5a94")}</g><path d="M-30 30q16 -14 30 0t30 -2" stroke="#ffd54a" stroke-width="6" fill="none"/>`, { c: "h" })}
          ${d.g("one", 66, 312, `<g transform="rotate(35)">${pen(0, "#3b6ea5")}</g>${hand(2, -4)}`, { c: "h" })}
          ${d.g("gift", 166, 312, `<g transform="scale(.42) translate(0 -30)">${openBook}</g>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "First ask what everybody is waiting for.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Then share that place, before you buy more power.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "madhavi", say: "Very good. Please sign our guest book. One pen is enough.", gap: 0.8, do: (s) => { s.show("gift"); s.move("gift", -30, 4, 1.15); s.hide("bundle"); s.show("loose", "one"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
