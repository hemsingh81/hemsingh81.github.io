/* The film of question 4 of Solution Architect module 1: the label on the lunch box */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(62 326)"><path d="M0 -38C-34 -60 -30 -100 -8 -84C-12 -124 20 -124 10 -84C34 -102 40 -62 4 -38Z" fill="#5d8f62"/><path d="M-22 -38H22L16 0H-16Z" fill="#b5653f"/></g>`;
  const interview = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(132, 498) + extra });
  // A steel lunch box; the label can be left off and drawn on its own
  const steel = `<path d="M-30 -52Q-30 -72 0 -72Q30 -72 30 -52" stroke="#7d8894" stroke-width="7" fill="none"/><rect x="-78" y="-52" width="156" height="24" rx="10" fill="#aeb9c4"/><rect x="-72" y="-30" width="144" height="84" rx="14" fill="#d5dde5" stroke="#8c99a6" stroke-width="3"/><path d="M-72 6H72" stroke="#8c99a6" stroke-width="3"/><path d="M-60 -20V44" stroke="#fff" stroke-width="7" stroke-linecap="round"/><rect x="-84" y="-34" width="12" height="30" rx="4" fill="#7d8894"/><rect x="72" y="-34" width="12" height="30" rx="4" fill="#7d8894"/>`;
  const paper = (d, t) => `<rect x="-72" y="-2" width="144" height="32" rx="5" fill="#fff6dc" stroke="#c9a96a" stroke-width="2"/>${t ? d.text(0, 20, t, { size: 19, w: 800 }) : `<path d="M-40 9h80M-30 20h60" stroke="#b9a37a" stroke-width="4" stroke-linecap="round"/>`}`;
  const tin = (d, id, x, y, s, t, c = "") => d.g(id, x, y, `<g transform="scale(${s})">${steel}${t === null ? "" : paper(d, t)}</g>`, { c });
  const small = (d, id, x, y, t) => d.g(id, x, y, `<g transform="scale(.56)">${steel}<rect x="-50" y="-4" width="100" height="44" rx="6" fill="#fff6dc"/>${d.text(0, 28, t, { size: 32, w: 800 })}</g>`, { c: "h slow" });
  const bank = (d) => `${d.room("#35405e", "#262f47", { sky: "#1c2140", extra: `<path d="M504 116V92L528 76L552 92V116ZM556 116V66H584V116ZM586 116V88L608 74V116Z" fill="#0b0f22"/><g fill="#ffd98a"><rect x="522" y="96" width="8" height="10"/><rect x="566" y="78" width="8" height="10"/></g>` })}`;
  const map = (d, extra = "") => d.system({ stg: [2.2, 1.4, "Staging", "🧪"], prod: [2.2, 3.5, "Production", "🏦"], test: [4, 1.4, "Test data", "", { drum: true }], real: [4, 3.5, "Real data", "", { drum: true }] }, ["stg>test", "prod>real"], extra);

  window.LabFilm.films["sa-m01-q4"] = { title: "The label on the lunch box", cast: { ...T },
    scenes: [
      { name: "The two boxes", draw: (d) => `<rect width="640" height="400" fill="#2f3457"/><rect x="510" y="30" width="104" height="100" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><circle cx="566" cy="74" r="22" fill="#ffe9b0"/><circle cx="556" cy="68" r="19" fill="#1c2140"/>
          <path d="M40 304H600V322H40Z" fill="#a8743f"/><path d="M80 322v40l34 -40M560 322v40l-34 -40" stroke="#7a4b2a" stroke-width="8" fill="none"/>
          ${tin(d, "a", 180, 250, 1, "", "slow")}${tin(d, "b", 460, 250, 1, "", "slow")}${d.title("The label", "on the lunch box", 70)}`,
        lines: [
          { say: "Two steel lunch boxes look the same. One night, they change places.", gap: 0.8, do: (s) => { s.move("a", 280, 0); s.move("b", -280, 0); } },
        ] },
      { name: "The question", draw: (d) => interview(d, `${d.g("lunch", 430, 300, `<g transform="scale(.85)">${steel}<g data-id="ref" class="h">${paper(d, "Refill at home")}</g></g><g data-id="hands"><ellipse cx="-68" cy="18" rx="11" ry="14" fill="#b67a4c"/><ellipse cx="68" cy="18" rx="11" ry="14" fill="#b67a4c"/></g>`)}${d.sign("fail", 220, 52, ["Payments failed:", "4 minutes"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Rohan has an interview today. His lunch is a bit nervous too.", gap: 0.8, do: (s) => { s.look("tanay", 1.3); s.on("lunch", "shake"); } },
          { by: "madhavi", say: "Every night, a bank swaps its test copy into production. After one swap, payments fail for four minutes. Why?", cap: "Every night, a bank swaps its test copy into production. After one swap, payments fail for 4 minutes. Why?", gap: 0.8, do: (s) => { s.off("lunch", "shake"); s.cam(260, 190, 1.12); s.show("fail"); } },
          { by: "tanay", say: "May I put down my lunch first?", gap: 0.8, do: (s) => { s.hide("fail"); s.cam(330, 250, 1.3); s.hide("hands"); s.move("lunch", -110, 40); s.show("ref"); } },
        ] },
      { name: "The swap", draw: (d) => `${bank(d)}${d.who("chitralekha", 260, 262, 1.3)}${d.table()}${d.cups(110)}
          ${d.laptop("lap", 500, 290, `<g data-id="ok">${d.text(0, -6, "New version", { size: 22, w: 800, fill: "#fff" })}${d.text(0, 24, "is in", { size: 22, w: 800, fill: "#7df0a8" })}</g><g data-id="warn" class="h">${d.text(0, -12, "Connected to:", { size: 20, w: 700, fill: "#fff" })}${d.text(0, 22, "test database", { size: 25, w: 800, fill: "#ffc1b8" })}</g>`)}
          ${d.lamp("l1", 456, 188, true)}${d.lamp("l2", 500, 188, true)}${d.lamp("l3", 544, 188, true)}
          ${d.g("tea", 100, 120, `<ellipse rx="66" ry="46" fill="#fffdf6"/><circle cx="62" cy="36" r="9" fill="#fffdf6"/><circle cx="80" cy="50" r="5" fill="#fffdf6"/><path d="M-22 -6H18L14 24Q-2 32 -18 24Z" fill="#c96f4a"/><path d="M18 0q20 0 -2 18" stroke="#c96f4a" stroke-width="5" fill="none"/><path d="M-12 -30q8 8 0 18M6 -30q8 8 0 18" stroke="#9aa7b4" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" })}`,
        lines: [
          { say: "Now we're at the bank. The new version is in, and every lamp is green.", gap: 0.4, do: (s) => { s.hide("l1", "l2", "l3"); s.show("l1", "l2", "l3"); } },
          { by: "chitralekha", say: "All green! I was already thinking of tea.", gap: 0.8, do: (s) => { s.cam(); s.show("tea"); } },
          { say: "Then the payments stop. The errors name a database, and it's the one for tests.", gap: 0.8, do: (s) => { s.hide("tea", "ok", "l1", "l2", "l3"); s.show("warn"); s.cam(440, 260, 1.4); } },
        ] },
      { name: "The puzzle", draw: (d) => map(d, `${d.sign("cust", 280, 357, "for customers", { size: 18, fill: "#ffd54a" })}${d.sign("next", 280, 56, "next version", { size: 18, fill: "#ffd54a" })}
          ${d.sign("hello", 110, 44, "Hello?", { fill: "#dff5e3" })}${d.sign("yes", 110, 174, "Yes!", { fill: "#dff5e3" })}
          ${small(d, "new", 118, 108, "new")}${small(d, "old", 118, 290, "old")}`),
        lines: [
          { by: "chitralekha", say: "The new app is healthy. So why does it talk to the test database?", gap: 0.8 },
          { say: "There are two places. Production is for customers, and staging is for the next version.", gap: 0.4, do: (s) => { s.show("cust", "next"); s.on("prod", "hot"); } },
          { say: "Before the swap, the new copy is warmed up. It only has to answer one call.", gap: 0.4, do: (s) => { s.off("prod", "hot"); s.on("stg", "hot"); s.show("new", "old", "hello", "yes"); s.send([[60, 108], [280, 108]], { t: "Hello?", fill: "#c9f2d6" }); s.send([[280, 108], [60, 108]], { t: "Yes!", fill: "#c9f2d6", wait: 1400 }); } },
          { say: "It answers. Then the two copies change places.", gap: 0.8, do: (s) => { s.off("stg", "hot"); s.hide("hello", "yes"); s.move("new", 0, 182); s.move("old", 0, -182); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${tin(d, "one", 250, 342, 0.85, "Refill at home", "slow")}${tin(d, "two", 390, 342, 0.85, "", "h slow")}`),
        lines: [
          { by: "tanay", say: "Maybe the warm-up was too short?", gap: 0.8, do: (s) => s.cam(320, 240, 1.15) },
          { by: "madhavi", say: "The app was warm, and it ran well. So what moved together with it?", gap: 0.8, do: (s) => s.cam(240, 250, 1.25) },
          { by: "tanay", say: "My label! It says \"Refill at home\". If the box moves, the label moves too.", gap: 0.8, do: (s) => { s.cam(320, 260, 1.25); s.show("two"); s.move("one", 140, 0); s.move("two", -140, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(23, 2, "23:02, and payments are failing"),
        lines: [
          { say: "Now you. Payments fail, and customers are waiting. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Swap the same two copies back" },
            { l: "B", t: "Warm up longer, and swap again" },
            { l: "C", t: "Correct the address by hand" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! The last good version comes back. Then check the payments that were in progress, because old copies restart.", cap: "Good choice! The last good version comes back. Then check the payments in progress, because old copies restart." },
            B: { say: "Many people say this. But the app was warm already. It would be warm again, with the wrong address. A is better: swap back first.", cap: "Many say this. But the app was warm already. It would be warm again, with the wrong address. A is better: swap back first." },
            C: { say: "That can work once. But customers wait while you search, and the next release can bring it back. A is better: swap back first.", cap: "That can work once. But customers wait while you search, and the next release can bring it back. A is better: swap back first." } } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}<path d="M40 300H600V316H40Z" fill="#a8743f"/><path d="M80 316v36l30 -36M560 316v36l-30 -36" stroke="#7a4b2a" stroke-width="8" fill="none"/>
          ${d.g("glow", 180, 258, `<rect x="-80" y="-28" width="160" height="56" rx="12" fill="#ffd54a"/>`, { c: "h" })}
          ${tin(d, "p", 180, 244, 1, "Test database")}${tin(d, "q", 460, 244, 1, "")}
          ${d.sign("sp", 180, 346, "Production", { c: "", size: 22 })}${d.sign("ss", 460, 346, "Staging", { c: "", size: 22 })}
          ${d.g("tick", 320, 90, `<rect x="-90" y="-30" width="180" height="60" rx="12" fill="#fffdf6"/><rect x="-70" y="-15" width="30" height="30" rx="5" fill="none" stroke="#22303c" stroke-width="4"/>${d.text(22, 9, "Sticky?", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.g("green", 298, 252, `<circle r="20" fill="#35c46a"/>${d.text(0, 7, "OK", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.rule("Warm means: it's running.", "It doesn't mean: it's right.")}`,
        lines: [
          { say: "Here's the cause. Settings move with the app, unless you mark them as sticky.", gap: 0.4, do: (s) => { s.show("glow"); s.cam(320, 250, 1.08); } },
          { say: "Most likely, the release had a new address, and nobody marked it.", gap: 0.4, do: (s) => { s.cam(); s.show("tick"); } },
          { say: "And the warm-up was happy, because any answer was good enough.", gap: 0.5, do: (s) => { s.hide("tick"); s.show("green"); s.cam(320, 240, 1.08); } },
          { say: "Warm means: it's running. It doesn't mean: it's right.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => map(d, `${d.sign("tt", 280, 56, "Address: test data", { size: 18, c: "" })}${d.sign("tr", 280, 357, "Address: real data", { size: 18, c: "" })}
          ${d.sign("stick", 280, 222, "Sticky: stays here", { size: 20, fill: "#ffd54a" })}
          ${small(d, "app", 118, 108, "new")}
          ${d.sign("ask", 110, 180, "Which database?", { size: 18, fill: "#dff5e3" })}${d.sign("ans", 110, 222, "Test!", { size: 18, fill: "#ffe3dd" })}
          ${d.sign("stop", 430, 198, "Swap stopped", { size: 24, fill: "#ffd54a" })}
          ${d.then("Before: 4 minutes of errors", "Now: a wrong swap stops", 200)}
          ${d.sign("price", 320, 200, "The price: some releases wait", { size: 22, fill: "#ffd1a8" })}`),
        lines: [
          { by: "chitralekha", say: "First, the address stays with the place, and not with the app.", gap: 0.4, do: (s) => { s.show("stick"); s.on("prod", "hot"); } },
          { by: "chitralekha", say: "Then the warm-up asks: which database is this? A wrong answer stops the swap.", gap: 0.4, do: (s) => { s.off("prod", "hot"); s.hide("stick"); s.show("app", "ask", "ans", "stop"); s.send([[280, 108], [120, 180]], { t: "Which?", fill: "#c9f2d6" }); s.send([[120, 215], [430, 198]], { t: "Test!", fill: "#ffc1b8", wait: 1400 }); } },
          { say: "Before, any answer was fine. Now, it must be the right database.", gap: 0.4, do: (s) => { s.hide("app", "ask", "ans", "stop"); s.show("before", "after"); } },
          { say: "The price: a slow database can stop a release. For payments, that's a good price.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Make every address sticky", "Check: right, not only awake", "Swap back first, then search", `
          <g transform="translate(178 318)"><rect x="-21" y="-38" width="42" height="38" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-9 -38L0 -58L9 -38Z" fill="#e58a3a"/>${d.text(0, -13, "Glue", { size: 16, w: 800 })}</g>
          ${d.g("bx", 90, 273, `<g transform="scale(.83)">${steel}</g>`, { c: "slow" })}${d.g("tag", 90, 273, `<g transform="scale(.83)">${paper(d, "Refill at home")}</g>`)}`),
        lines: [
          { by: "tanay", say: "Settings travel with the app, so I make every address sticky.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "The warm-up must check that the app is right, not only awake.", gap: 0.5, do: (s) => s.show("l2") },
          { say: "And Rohan's label is now glued to the table. The table can be refilled at home.", gap: 0.8, do: (s) => { s.show("l3"); s.move("bx", 0, -130); s.move("tag", 0, 58); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
