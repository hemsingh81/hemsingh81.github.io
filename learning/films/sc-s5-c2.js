/* The film of Scale Chronicles 5.2: old news from the scoreboard */
(() => {
  const T = window.LabFilm.team;
  const safe = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-36" y="-62" width="72" height="60" rx="8" fill="#c9a24a"/><rect x="-36" y="-62" width="72" height="60" rx="8" fill="url(#fl-down)"/><rect x="-28" y="-54" width="56" height="44" rx="4" fill="none" stroke="#8c6a22" stroke-width="3"/><circle cx="-8" cy="-32" r="11" fill="#f1d98c" stroke="#7a5a18" stroke-width="3"/><path d="M-8 -32v-8M14 -40v18" stroke="#7a5a18" stroke-width="4" stroke-linecap="round"/><path d="M-26 -2v6M26 -2v6" stroke="#7a5a18" stroke-width="8"/>`, { c });
  const why = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const room = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const boy = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-7 20L-10 46M7 20L10 46" stroke="#3d4a5c" stroke-width="8" stroke-linecap="round"/><path d="M-16 24q0 -36 16 -36t16 36z" fill="#d9772f"/><circle cy="-24" r="13" fill="#bd8050"/><path d="M-13 -27q2 -18 13 -14q14 -2 13 14q-13 -8 -26 0z" fill="#1f1b1a"/><circle cx="-5" cy="-23" r="1.8" fill="#222"/><circle cx="5" cy="-23" r="1.8" fill="#222"/><path d="M-5 -17q5 4 10 0" stroke="#6b2a22" stroke-width="2" fill="none"/><rect x="6" y="-4" width="24" height="28" rx="3" fill="#22303c"/><text x="18" y="17" font-size="18" font-weight="800" text-anchor="middle" fill="#fff">9</text>`, { c });
  // the board: its top left corner is at x, y
  const board = (d, x, y, a, b) => `<path d="M${x + 30} ${y + 130}v${330 - y - 130}M${x + 190} ${y + 130}v${330 - y - 130}" stroke="#6b4a32" stroke-width="12"/><rect x="${x}" y="${y}" width="220" height="140" rx="8" fill="#8a5f30"/><rect x="${x + 10}" y="${y + 10}" width="200" height="120" rx="5" fill="#2c4a3a"/>${d.text(x + 110, y + 52, a, { size: 26, w: 700, fill: "#f4eeda" })}${d.text(x + 110, y + 108, b, { size: 46, w: 800, fill: "#ffd54a" })}
    <path d="M${x - 34} 330L${x - 14} ${y + 20}M${x - 4} 330L${x + 6} ${y + 20}${Array.from({ length: 6 }, (_, k) => `M${x - 30 + k * 3} ${300 - k * 30}h28`).join("")}" stroke="#b5834a" stroke-width="5" fill="none"/>`;
  const ground = (d) => `<rect width="640" height="400" fill="#f0c9a0"/><path d="M0 230H640V400H0Z" fill="#8fae6a"/><path d="M0 330H640V400H0Z" fill="#7d9c5a"/><circle cx="250" cy="180" r="30" fill="#ffe2a8"/>`;
  const trees = () => `<path d="M46 300V236M112 300V250" stroke="#6b4a32" stroke-width="10"/><circle cx="46" cy="214" r="36" fill="#4f7a55"/><circle cx="112" cy="232" r="30" fill="#5c8a62"/><path d="M30 352h170v10H30zM44 362v18M186 362v18" fill="#8a5f30" stroke="#8a5f30" stroke-width="6"/>${[48, 82, 116, 150, 182].map((x, k) => `<path d="M${x - 14} 352q0 -28 14 -28t14 28z" fill="${["#94485f", "#3d6f8e", "#b0812f", "#7d5a94", "#2f7f7c"][k]}"/><circle cx="${x}" cy="314" r="11" fill="#bd8050"/>`).join("")}`;
  const bundle = (d, id, x, y) => d.g(id, x, y, `<rect x="-46" y="-17" width="92" height="34" rx="4" fill="#9fd09a" stroke="#4f7a55" stroke-width="2"/><path d="M-30 -17v34M30 -17v34" stroke="#f0c75e" stroke-width="6"/>${d.text(0, 7, "15,000", { size: 18, w: 800 })}`, { c: "h" });
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="22" fill="#35c46a"/><path d="M-10 1l7 8l14 -16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const slip = (d, id, x, y) => d.g(id, x, y, `<rect x="-36" y="-12" width="72" height="24" rx="3" fill="#fffdf6" stroke="#a89060" stroke-width="2"/>${d.text(0, 6, "Payslip", { size: 16, w: 700 })}`, { c: "h" });

  window.LabFilm.films["sc-s5-c2"] = { title: "Old news from the scoreboard", cast: { ...T },
    scenes: [
      { name: "The scoreboard", draw: (d) => `${ground(d)}${trees()}${board(d, 380, 160, "Runs", "118")}${boy(d, "boy", 366, 214)}${d.title("Old news from", "the scoreboard", 62).replace(/#fff"/, '#3b2a20"').replace("#ffd54a", "#7a3558")}`,
        lines: [ { say: "This boy changes the numbers at a cricket match. He's quick, but always a little behind.", gap: 0.8 } ] },
      { name: "Salary morning", draw: (d) => `${room(d)}
          ${d.who("padma", 130, 262, 1.22)}${d.who("jaya", 320, 262, 1.22)}${d.who("ketan", 510, 262, 1.22)}
          ${d.g("arms", 510, 299, `<path d="M-52 -4Q-10 26 36 -6M52 -4Q10 26 -36 -6" stroke="#3a0c1c" stroke-width="24" fill="none" stroke-linecap="round"/><path d="M-52 -4Q-10 26 36 -6M52 -4Q10 26 -36 -6" stroke="#94485f" stroke-width="19" fill="none" stroke-linecap="round"/><path d="M-52 -4Q-10 26 36 -6" stroke="#0003" stroke-width="3" fill="none"/><circle cx="38" cy="-7" r="9" fill="#bd8050"/><circle cx="-38" cy="-7" r="9" fill="#bd8050"/>`, { c: "h" })}
          ${d.table()}${safe(d, "safe", 130, 382)}
          ${d.g("screen", 240, 68, `<rect x="-176" y="-36" width="352" height="72" rx="8" fill="#20303f" stroke="#39434f" stroke-width="7"/>${d.text(0, 8, "Salary day: 180,000 riders", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("clock", 460, 68, d.wallClock(0, 0, 9, 0), { c: "h" })}
          ${d.sign("below", 320, 358, ["Below zero:", "205 riders"], { fill: "#fffdf6", size: 20 })}
          ${d.sign("desk", 510, 358, "Fraud and risk", { fill: "#ffd54a", size: 18 })}`,
        lines: [
          { say: "Kosh has grown. Today it pays the salaries of a hundred and eighty thousand riders.", cap: "Kosh has grown. Today it pays the salaries of 180,000 riders.", do: (s) => s.show("screen") },
          { by: "padma", say: "They can take out their money in seconds. I promised it.", do: (s) => { s.show("clock"); s.cam(250, 180, 1.03); } },
          { by: "jaya", say: "Two hundred riders are already below zero. Below zero, on salary day!", cap: "205 riders are already below zero. Below zero, on salary day!", gap: 0.8, do: (s) => { s.cam(320, 180, 1.03); s.show("below"); } },
          { by: "ketan", say: "Everything strange is fraud, until proven boring.", gap: 0.8, do: (s) => { s.cam(400, 180, 1.03); s.show("arms", "desk"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          ${d.phone("ph", 250, 170, d.text(0, -30, "Your money:", { size: 15 }) + d.text(0, 2, "₹18,000", { size: 22, w: 800 }), { s: 1.5 })}
          <g transform="translate(500 288)"><path d="M-60 -38Q-78 44 -40 46H40Q78 44 60 -38Z" fill="#a5365f"/><path d="M-60 -38Q0 -12 60 -38Q0 -62 -60 -38Z" fill="#5a1c34"/><path d="M-62 -40Q0 -66 62 -40" stroke="#e8c268" stroke-width="7" fill="none"/><circle cy="-56" r="7" fill="#e8c268"/></g>
          ${bundle(d, "b1", 250, 250)}${bundle(d, "b2", 250, 250)}
          ${tick(d, "ok1", 128, 130)}${tick(d, "ok2", 128, 200)}
          ${d.sign("real", 250, 356, "Really: minus 12,000", { fill: "#ffd9d2", size: 21 })}`,
        lines: [
          { say: "One rider had eighteen thousand rupees. He took out fifteen thousand. Twice!", cap: "One rider had ₹18,000. He took out ₹15,000. Twice!", gap: 0.8, do: (s) => { s.show("b1"); s.move("b1", 250, -60); s.show("b2"); s.move("b2", 250, -102); } },
          { say: "Kosh checked his money both times. Both times, the answer was yes. Why?", gap: 1, do: (s) => { s.show("ok1", "ok2", "real"); } },
        ] },
      { name: "How Kosh reads", draw: (d) => d.system({ riders: [1, 2, "Riders", "", { c: "h" }], kosh: [2, 2, "Kosh", "", { c: "h" }], main: [3, 2, "Main database", "", { drum: true, c: "h" }], copy: [4, 2, "Copy", "", { drum: true, c: "h" }] }, ["riders>kosh", "kosh>main", "main>copy"],
          `<path data-id="ask" class="wire h" fill="none" d="M244 186V290H548V202"/>`),
        lines: [
          { say: "The main database writes down every rupee that moves.", do: (s) => { s.show("riders", "kosh", "main"); s.go("kosh", "main", { t: "minus 15,000", wait: 900 }); } },
          { say: "A copy repeats everything, a little later.", do: (s) => { s.show("copy"); s.go("main", "copy", { t: "minus 15,000", wait: 700, ms: 2600 }); } },
          { say: "To save work, Kosh asks only the copy. Also this: is there enough money?", gap: 0.8, do: (s) => { s.show("ask"); s.send([[244, 186], [244, 290], [548, 290], [548, 204]], { t: "enough?" }); s.send([[548, 204], [548, 290], [244, 290], [244, 186]], { t: "yes", fill: "#c9f2d6", wait: 3000 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["ketan", "mallika", "vimala", "subhash"], { tea: false, extra: `
          ${d.g("two", 92, 72, `<rect x="-58" y="-48" width="116" height="96" rx="6" fill="#fffdf6" stroke="#c9b48c" stroke-width="2"/>${d.text(0, -10, "15,000", { size: 24, w: 800 })}${d.text(0, 28, "15,000", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.g("slow", 244, 76, `<rect x="-74" y="-52" width="148" height="104" rx="6" fill="#fffdf6" stroke="#c9b48c" stroke-width="2"/>${d.text(0, -22, "Slow copy:", { size: 20, w: 800 })}${d.text(0, 8, "statements", { size: 18 })}${d.text(0, 32, "late", { size: 18 })}`, { c: "h" })}
          ${why(d, "book", 548, 354, "", "h")}${d.cups(160, 312)}` }),
        lines: [
          { by: "ketan", say: "Two withdrawals in seconds. They're thieves! Freeze their accounts.", cap: "Two withdrawals in seconds. They're thieves! Freeze their accounts.", do: (s) => { s.cam(230, 180, 1.05); s.show("two"); } },
          { by: "mallika", say: "The copy is slow today. But my notes say: only the statements come late.", do: (s) => { s.hide("two"); s.cam(270, 180, 1.05); s.show("slow"); } },
          { by: "vimala", say: "And which database did we ask, before we paid those riders?", gap: 0.8, do: (s) => { s.hide("slow"); s.look("vimala", 1.2); } },
          { by: "subhash", say: "The copy. And the next step doesn't check again. I wrote that.", gap: 0.8, do: (s) => { s.look("subhash", 1.2); s.show("book"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 44, "9:44, and more riders tap every minute"),
        lines: [
          { say: "Now you. Kosh is paying out money that it doesn't have. What do you do?", ask: [{ l: "A", t: "Stop all instant payouts, until the check asks the main database" }, { l: "B", t: "Freeze the accounts of all riders below zero" }, { l: "C", t: "Give the copy a bigger machine" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! Fourteen thousand riders wait forty-eight minutes, and they're angry. But no more wrong money leaves.", cap: "Good choice! 14,000 riders wait 48 minutes, and they're angry. But no more wrong money leaves." },
            B: "Most of them are honest. And the next rider still gets the same wrong yes. A is better: stop the payouts, and repair the check.",
            C: "A bigger copy is still a copy. It can fall behind again. A is better: stop the payouts, and repair the check." } },
        ] },
      { name: "The cause", draw: (d) => `${ground(d)}${board(d, 390, 140, "Money", "₹18,000")}${boy(d, "boy", 376, 210)}
          ${[0, 1, 2].map((k) => `<rect x="${344}" y="${226 - k * 6}" width="34" height="6" fill="#fffdf6" stroke="#a89060"/>`).join("")}
          ${slip(d, "p1", 300, 214)}${slip(d, "p2", 300, 188)}${slip(d, "p3", 300, 162)}
          <g transform="translate(80 252)"><path d="M-12 40V78M12 40V78" stroke="#3d4a5c" stroke-width="11" stroke-linecap="round"/><path d="M-30 46q0 -66 30 -66t30 66z" fill="#fbfaf4" stroke="#c9c4b4" stroke-width="2"/><circle cy="-40" r="21" fill="#a96b3d"/><path d="M-27 -52q27 -34 54 0z" fill="#fbfaf4" stroke="#c9c4b4" stroke-width="2"/><g class="ueyes" data-id="look"><circle cx="-7" cy="-40" r="2.6" fill="#222"/><circle cx="7" cy="-40" r="2.6" fill="#222"/></g><path d="M-9 -30q9 -5 18 0" stroke="#4a3020" stroke-width="4" fill="none"/></g>
          <path d="M124 292h104M136 292v48M216 292v48" stroke="#8a5f30" stroke-width="9"/><g transform="translate(176 268)"><path d="M-48 -18Q-24 -26 0 -18Q24 -26 48 -18V20Q24 12 0 20Q-24 12 -48 20Z" fill="#fffdf6" stroke="#8c3f4a" stroke-width="4"/>${d.text(0, 7, "₹3,000", { size: 21, w: 800 })}</g>
          ${d.sign("behind", 244, 92, "29.6 seconds behind", { fill: "#ffd54a", size: 22 })}
          ${d.phone("ph", 290, 206, d.text(0, 6, "₹18,000", { size: 21, w: 800 }), { s: 0.8, c: "h" })}
          ${d.g("tap", 290, 248, `<circle r="20" fill="none" stroke="#7a3558" stroke-width="4"/><path d="M4 8q14 14 10 40" stroke="#bd8050" stroke-width="15" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("mal", 0, 0, d.who("mallika", 298, 320, 1.02), { c: "h" })}
          ${d.rule("Old numbers are fine for looking.", "Never for deciding.")}`,
        lines: [
          { say: "The copy is our boy. And this morning, he also had to prepare all the payslips.", do: (s) => { s.cam(350, 210, 1.06); s.show("p1", "p2", "p3"); } },
          { say: "So the copy was up to thirty seconds behind.", cap: "So the copy was up to 29.6 seconds behind.", do: (s) => { s.cam(); s.show("behind"); } },
          { say: "The rider saw the old number too. He thought it had failed, and tapped again.", gap: 0.8, do: (s) => { s.hide("behind", "p1", "p2", "p3"); s.show("ph", "tap"); s.move("tap", 0, 0, 1.35); s.hide("tap"); s.show("tap"); } },
          { by: "mallika", say: "The copy isn't lying. It's just telling us old news.", gap: 0.8, do: (s) => { s.hide("ph", "tap"); s.show("mal"); s.move("look", 4, -2); } },
          { say: "Old numbers are fine for looking. Never for deciding.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ riders: [1, 2, "Riders"], kosh: [2, 2, "Kosh"], aside: [3, 2, "Set aside", "", { c: "h" }], main: [4, 2, "Main database", "", { drum: true }], copy: [4, 3.4, "Copy", "", { drum: true }] }, ["riders>kosh", "kosh>copy"], `
          <path class="wire" data-id="km" d="M292 158H475"/>
          ${d.g("lk", 372, 254, d.text(0, 0, "look", { size: 18, fill: "#cfe0f2" }))}
          ${d.g("aside2", 396, 158, `<rect x="-62" y="-27" width="124" height="54" rx="12" fill="#f4f7fb"/>${d.text(0, 7, "Set aside", { size: 18.5, w: 700 })}`, { c: "h" })}
          ${d.g("kept", 244, 214, `<rect x="-38" y="-16" width="76" height="32" rx="7" fill="#c9f2d6"/>${d.text(0, 6, "15,000", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.sign("mins", 396, 80, "15 minutes", { fill: "#ffd54a", size: 20 })}
          ${d.sign("price", 220, 336, ["The price:", "one more thing to watch"], { size: 19 })}
          ${d.then("Before: 1,140 below zero", "Test: 0", 358)}`),
        lines: [
          { say: "Now every question about money goes to the main database.", do: (s) => s.send([[244, 158], [468, 158]], { t: "enough?", ms: 1500 }) },
          { say: "The first tap sets the money aside at once. The second tap gets an honest no.", gap: 0.8, do: (s) => { s.show("aside2", "kept"); s.move("kept", 152, 0); s.send([[244, 214], [320, 214]], { t: "15,000", wait: 2200, stop: true }); } },
          { say: "The price: money that's set aside and forgotten must go back after fifteen minutes.", cap: "The price: money that's set aside and forgotten must go back after 15 minutes.", do: (s) => s.show("mins", "price") },
          { say: "The team plays the salary morning again. Not one account falls below zero.", do: (s) => { s.hide("price", "mins", "kept"); s.show("before", "after"); } },
        ] },
      { name: "What we learned", draw: (d) => d.lesson("What we learned", ["The question and the payment", "belong in the same place."], "Nearly all were honest. So it was boring. Mostly.", "The umpire looks in the book.", `
          <path d="M46 190v128M128 190v128" stroke="#6b4a32" stroke-width="8"/><rect x="24" y="110" width="126" height="90" rx="6" fill="#8a5f30"/><rect x="31" y="117" width="112" height="76" rx="4" fill="#2c4a3a"/>${d.text(87, 142, "Runs", { size: 18, fill: "#f4eeda" })}${d.text(87, 180, "118", { size: 32, w: 800, fill: "#ffd54a", id: "runs" })}
          <path d="M160 318V150M188 318V150M160 180h28M160 210h28M160 240h28M160 270h28" stroke="#b5834a" stroke-width="5"/>
          ${boy(d, "boy", 162, 150)}${why(d, "book", 100, 340, "40 pages")}
          ${d.g("plate", 176, 160, `<rect x="-30" y="-20" width="60" height="40" rx="4" fill="#22303c"/>${d.text(0, 10, "119", { size: 28, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`),
        lines: [
          { by: "vimala", say: "The question and the payment belong in the same place.", gap: 0.8, do: (s) => s.show("l1") },
          { by: "ketan", say: "Nearly all of them were honest. So it was boring. Mostly.", cap: "1,103 of 1,140 were honest. So it was boring. Mostly.", gap: 0.8, do: (s) => s.show("l2") },
          { say: "And the boy? He still does his work. But the umpire looks in the book.", do: (s) => { s.show("l3", "plate"); s.hide("runs"); s.move("plate", -89, 10); s.on("boy", "hop"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(330, 200, 1.04) },
        ] },
    ] };
})();
