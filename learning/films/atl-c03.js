/* The film of Chapter 3 of The Architecture Atlas: one rule in four places */
(() => {
  const T = window.LabFilm.team;
  // Interest, the office cat; her feet are at 0 0
  const cat = (w = 1) => `<path d="M${62 * w} -20Q${110 * w} -18 ${96 * w} -66" stroke="#8d8a92" stroke-width="16" fill="none" stroke-linecap="round"/><ellipse cy="-44" rx="${74 * w}" ry="46" fill="#9d9aa3"/><ellipse cy="-28" rx="${44 * w}" ry="28" fill="#d9d6dd"/><g transform="translate(${-30 * w} -96)"><path d="M-34 -6L-30 -44L-6 -26ZM34 -6L30 -44L6 -26Z" fill="#9d9aa3"/><ellipse rx="38" ry="32" fill="#a9a6af"/><path d="M-20 -6q8 7 16 0M4 -6q8 7 16 0" stroke="#3a3640" stroke-width="3" fill="none"/><path d="M-4 6h8l-4 5z" fill="#d97b86"/><path d="M-10 14q10 8 20 0M-18 9l-28 -4M-18 15l-28 6M18 9l28 -4M18 15l28 6" stroke="#3a3640" stroke-width="2" fill="none"/></g><ellipse cx="${-28 * w}" cy="-4" rx="18" ry="9" fill="#d9d6dd"/><ellipse cx="${28 * w}" cy="-4" rx="18" ry="9" fill="#d9d6dd"/>`;
  const chair = (x) => `<g stroke="#7a4b2a" stroke-width="10" fill="none"><path d="M${x - 46} 300V372M${x + 46} 300V372M${x - 46} 300V210"/></g><rect x="${x - 54}" y="292" width="108" height="16" rx="6" fill="#a8743f"/>`;
  const notice = (d, id, x, y, lines, c = "h") => d.g(id, x, y, `<rect x="-68" y="-44" width="136" height="88" rx="6" fill="#fffdf6" stroke="#cdb58a" stroke-width="3"/><circle cy="-34" r="5" fill="#c0564b"/>${lines.map((l, k) => d.text(0, 2 + k * 24 + (lines.length === 1 ? 10 : -2), l, { size: 17, w: 800 })).join("")}`, { c });
  const paper = (d, id, x, y, t, fill = "#fff1cf", c = "h") => d.g(id, x, y, `<rect x="-42" y="-13" width="84" height="26" rx="5" fill="${fill}" stroke="#0004" stroke-width="2"/>${d.text(0, 6, t, { size: 16, w: 800 })}`, { c });
  const moon = `<g transform="translate(184 232)"><circle r="17" fill="#ffe9b0"/><circle cx="-8" cy="-5" r="15" fill="#1d3550"/></g>`;
  const boxes = { a: [1, 1, "App", "📱"], s: [2, 1, "Service"], k: [4, 2, "Loan book", "📒"], c: [1, 2, "Bank counter"], db: [2, 2, "Database"], n: [1, 3, "Night job"] };
  const lines = ["a>s", "s>k", "c>db", "db>k", "n>k"];
  const P = [["p1", 92, 104], ["p2", 244, 104], ["p3", 244, 192], ["p4", 92, 280]];

  window.LabFilm.films["atl-c03"] = { title: "One rule in four places", cast: { ...T },
    scenes: [
      { name: "Four notices", draw: (d) => `${d.room("#f1e2c6", "#c9a878")}
          ${notice(d, "n1", 90, 100, ["Once a day"])}${notice(d, "n2", 238, 100, ["Twice a day"])}${notice(d, "n3", 386, 100, ["Never feed", "the cat"])}${notice(d, "n4", 540, 160, ["Poor cat,", "please feed"])}
          ${chair(268)}${chair(372)}${d.g("cat", 320, 292, cat(1.15))}
          ${d.g("bowl", 520, 362, `<path d="M-34 -14H34L24 8H-24Z" fill="#c0564b"/><ellipse cy="-14" rx="34" ry="8" fill="#8f6a3a"/>`)}`,
        lines: [
          { say: "This is Interest, the office cat. Four notices say how often she may eat.", gap: 0.4, do: (s) => s.show("n1", "n2", "n3", "n4") },
          { say: "Which one does she follow? All of them, of course.", gap: 0.9, do: (s) => s.move("cat", 110, 50, 1.2) },
        ] },
      { name: "A kinder fee", draw: (d) => `${d.naksha()}${d.who("bhargavi", 140, 262, 1.3)}${d.who("nachiket", 325, 262, 1.2)}${d.who("gargi", 505, 262, 1.25)}
          <path d="M108 292l12 -6M130 312l13 3M164 288l10 8M112 318l9 -9M168 314l12 -5M148 298l8 -10" stroke="#f4f1f6" stroke-width="2.5" stroke-linecap="round"/>${d.table()}${d.cups(232, 420)}
          ${d.sign("free", 210, 80, "Days 1 to 7: free", { size: 26, fill: "#e3f6e6" })}${d.num("n23", 320, 80, "23", "working days")}`,
        lines: [
          { say: "Bhargavi comes from a company that gives loans to students.", gap: 0.4, do: (s) => s.cam(180, 220, 1.35) },
          { by: "bhargavi", say: "Our late fee got kinder. The first seven days are free now.", gap: 0.4, do: (s) => { s.cam(); s.show("free"); } },
          { by: "bhargavi", say: "Two sentences! It took us twenty-three working days.", cap: "It took us 23 working days.", gap: 0.7, do: (s) => { s.hide("free"); s.show("n23"); } },
          { by: "nachiket", say: "You need clean architecture. Everywhere! I read about it on Monday.", gap: 0.6, do: (s) => { s.hide("n23"); s.cam(330, 220, 1.4); } },
          { by: "gargi", say: "And what did you read last Monday?", gap: 0.9, do: (s) => s.cam(470, 220, 1.4) },
        ] },
      { name: "Two photos", draw: (d) => `${d.room("#f1e2c6", "#c9a878")}${d.table(300)}
          <g stroke="#0002"><rect x="24" y="352" width="120" height="20" rx="3" fill="#4c86b8"/><rect x="32" y="332" width="108" height="20" rx="3" fill="#c0564b"/><rect x="28" y="312" width="112" height="20" rx="3" fill="#6f9e52"/></g>
          <path d="M556 330h44l-5 44h-34z" fill="#fff"/><path d="M600 340q18 6 -4 22" stroke="#fff" stroke-width="7" fill="none"/>
          ${[["l", 205, "4 days late", "fee ₹0", "#1e7a45"], ["r", 435, "Late fee", "₹100", "#a4432f"]].map(([k, x, a, b, ink]) => d.phone("ph" + k, x, 168, d.g("in" + k, 0, 0, `${d.text(0, -34, k === "l" ? "App" : "Message", { size: 16, w: 700, fill: "#5a6b7c" })}${d.text(0, 6, a, { size: 16, w: 800 })}${d.text(0, 38, b, { size: 22, w: 800, fill: ink })}`, { c: "h" }), { s: 1.35, glass: "#dfe6ee" })).join("")}
          ${d.g("q", 320, 176, d.text(0, 0, "?", { size: 80, w: 800, fill: "#b0772f" }), { c: "h" })}
          ${d.g("green", 320, 346, `<rect x="-104" y="-24" width="208" height="48" rx="12" fill="#22303c"/>${[-72, -36, 0, 36, 72].map((x) => `<circle cx="${x}" r="11" fill="#35c46a"/>`).join("")}`, { c: "h" })}`,
        lines: [
          { say: "Then a student sends two photos, from the same morning.", gap: 0.4, do: (s) => s.cam(320, 190, 1.1) },
          { say: "The app says: four days late, no fee.", cap: "The app says: 4 days late, no fee.", gap: 0.4, do: (s) => { s.show("inl"); s.cam(230, 180, 1.3); } },
          { say: "A message says: one hundred rupees booked.", cap: "A message says: ₹100 booked.", gap: 0.6, do: (s) => { s.show("inr"); s.cam(410, 180, 1.3); } },
          { say: "All tests are green. So why are there two fees?", gap: 1, do: (s) => { s.cam(); s.show("q", "green"); } },
        ] },
      { name: "Three ways to pay", draw: (d) => `${d.system(boxes, lines)}${d.g("moon", 0, 0, moon, { c: "h" })}${paper(d, "fee", 548, 200, "Fee")}`,
        lines: [
          { say: "A student can pay in the app, or at a bank counter.", gap: 0.4, do: (s) => { s.go("a", "s", { t: "pay" }); s.go("s", "k", { t: "pay", wait: 1500 }); s.go("c", "db", { t: "pay", wait: 3000 }); s.go("db", "k", { t: "pay", wait: 4500 }); } },
          { say: "Or a night job asks the bank for the money.", gap: 0.4, do: (s) => { s.show("moon"); s.go("n", "k", { t: "pay" }); } },
          { say: "If the money comes late, a fee goes into the same book.", gap: 0.6, do: (s) => { s.show("fee"); s.on("k", "hot"); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.naksha()}${d.who("bhargavi", 70, 262, 1)}${d.who("lopamudra", 200, 262, 1)}${d.who("tukaram", 330, 262, 1)}${d.who("gargi", 460, 262, 1)}${d.table()}
          ${d.g("cat", 572, 358, cat(0.75))}
          ${d.g("row", 210, 362, `<rect x="-112" y="-30" width="224" height="62" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, -7, "Loan book", { size: 17, w: 700, fill: "#8a6a3a" })}${d.text(0, 21, "Night job: ₹100", { size: 21, w: 800 })}`, { c: "h" })}
          ${[0, 1, 2, 3].map((k) => d.g("s" + k, 372 + k * 62, 96 + (k % 2) * 22, `<rect x="-26" y="-32" width="52" height="64" rx="4" fill="#fffdf6" stroke="#cdb58a" stroke-width="3"/><path d="M-15 -12h30M-15 2h30M-15 16h20" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })).join("")}`,
        lines: [
          { by: "bhargavi", say: "The service calculates fees. I've seen the code!", gap: 0.4, do: (s) => s.cam(130, 230, 1.45) },
          { by: "lopamudra", say: "But the service didn't write this row. The night job did.", gap: 0.5, do: (s) => { s.show("row"); s.cam(220, 280, 1.3); } },
          { by: "tukaram", say: "Who looks after the night job?", gap: 0.7, do: (s) => { s.hide("row"); s.cam(320, 230, 1.45); } },
          { by: "bhargavi", say: "Nobody. Why? It has never broken.", gap: 0.8, do: (s) => s.cam(120, 225, 1.5) },
          { by: "gargi", say: "So how many places know the rule?", gap: 1, do: (s) => { s.cam(440, 180, 1.3); s.show("s0", "s1", "s2", "s3"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, and the night job runs at 02:10"),
        lines: [
          { say: "Now you. Tonight the job runs again, for three hundred and eighty students. What do you do?", cap: "Now you. Tonight the job runs again, for 380 students. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Correct the numbers in the night job today, and let it run as usual" },
            { l: "B", t: "Let the job take the money tonight but book no fees. Work them out later from one rule" },
            { l: "C", t: "Stop the night job, and move the whole system to a clean architecture" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It would probably work. But the rule still has four homes. B is better: book no fees tonight, and use one rule later.",
            B: "Good choice! Taking the money is urgent, the fee isn't. One switch makes tonight safe.",
            C: "Then the students miss their second try. And the big move takes months. B is better: book no fees tonight, and use one rule later." } },
        ] },
      { name: "The cause", draw: (d) => `${d.system(boxes, lines)}${P.map(([id, x, y]) => paper(d, id, x, y, "Fee rule")).join("")}
          ${P.slice(0, 3).map(([id, x, y]) => paper(d, id + "g", x, y, "Fee rule", "#a9ecc4")).join("")}${paper(d, "p4o", 92, 280, "Penalty", "#ffb76b")}
          ${d.num("n1260", 420, 310, "1,260", "wrong fees")}
          ${d.rule("A rule needs one home and one name.", "Then it can have many doors.")}`,
        lines: [
          { say: "Here's the cause. The rule was written in four places.", gap: 0.5, do: (s) => s.show("p1", "p2", "p3", "p4") },
          { say: "Three got the new rule. The night job called it \"penalty\", so nobody found it.", gap: 0.7, do: (s) => { s.hide("p1", "p2", "p3", "p4"); s.show("p1g", "p2g", "p3g", "p4o"); } },
          { say: "So one thousand two hundred and sixty students got a wrong fee.", cap: "So 1,260 students got a wrong fee.", gap: 0.7, do: (s) => s.show("n1260") },
          { say: "A rule needs one home and one name. Then it can have many doors.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ ...boxes, f: [3, 3, "Fees", "⚖️", { fill: "#ffd54a", c: "h" }] }, lines, "", d.grid() + `${d.wire("a-f", 118, 92, 372, 224, "h")}${d.wire("db-f", 292, 180, 360, 226, "h")}${d.wire("n-f", 142, 246, 346, 246, "h")}`)}
          ${P.map(([id, x, y]) => paper(d, id, x, y, "Fee rule", "#a9ecc4", "")).join("")}
          ${d.person("stu", 556, 300, { style: "plait", cloth: "#3f8f8a", skin: "#b97a4b", bindi: true, s: 0.7 })}
          ${d.then("Before: 23 days", "Now: 3 days", 364)}
          ${d.sign("price", 320, 364, "The price: no service, no answer", { size: 22, fill: "#ffe1cf" })}`,
        lines: [
          { say: "First, everybody gets the money back. Then the rule moves into one home.", gap: 0.5, do: (s) => { s.send([[548, 158], [556, 290]], { t: "₹100", ms: 1400 }); s.show("f"); P.forEach(([id, x, y]) => { s.move(id, 396 - x, 246 - y, 0.4); s.hide(id); }); } },
          { say: "Now all the others ask. They don't calculate.", gap: 0.5, do: (s) => { s.show("a-f", "db-f", "n-f"); ["a", "db", "n"].forEach((b, k) => s.go(b, "f", { t: "fee?", wait: k * 500 })); } },
          { say: "The next new rule is live in three days, not twenty-three.", cap: "The next new rule is live in 3 days, not 23.", gap: 0.6, do: (s) => s.show("before", "after") },
          { say: "The price: when the service is down, the bank counters can't ask.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.on("db-f", "dead"); s.on("f", "dead"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", "One rule, one home, one name.", "All others ask.", "Search for the rule, not its name.", `
          ${d.g("glow", 104, 130, `<rect x="-86" y="-52" width="172" height="104" rx="16" fill="#ffd54a"/>`, { c: "h" })}${notice(d, "ask", 104, 130, ["Please ask", "the hall"], "")}
          ${d.g("front", 104, 316, cat(0.8))}
          ${d.g("back", 104, 316, `<path d="M40 -10Q96 -8 82 -58" stroke="#8d8a92" stroke-width="14" fill="none" stroke-linecap="round"/><ellipse cy="-42" rx="50" ry="44" fill="#9d9aa3"/><path d="M-30 -90L-28 -126L-6 -108ZM30 -90L28 -126L6 -108Z" fill="#9d9aa3"/><ellipse cy="-90" rx="34" ry="28" fill="#a9a6af"/>`, { c: "h" })}`),
        lines: [
          { by: "gargi", say: "One rule, one home, one name.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "bhargavi", say: "Three of our notices now say: please ask the hall.", gap: 0.8, do: (s) => s.show("l2", "glow") },
          { say: "The cat has lost a kilo. She isn't speaking to anybody.", gap: 0.8, do: (s) => { s.show("l3", "back"); s.hide("front"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
