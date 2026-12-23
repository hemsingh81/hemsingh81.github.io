/* The film of Case 10 of The Security Case Files: the yellow sock that said brrrp */
(() => {
  const T = window.LabFilm.people({ analyst: ["m6", "The analyst on duty", { style: "short", hair: "#1f1b1a", cloth: "#8fbf8a", skin: "#a96b3d" }] });
  const sock = (x, y) => `<path d="M${x - 16} ${y - 52}h30v34q0 8 10 12q20 8 12 22q-10 14 -34 2q-20 -10 -18 -28z" fill="#f2c14e"/><path d="M${x - 16} ${y - 44}h30M${x - 16} ${y - 36}h30" stroke="#c9922a" stroke-width="4"/>`;
  // The jam jar with the sock. x, y = its bottom
  const jar = (d, id, x, y, s = 1) => d.g(id, x, y, `<ellipse cx="0" cy="2" rx="52" ry="6" fill="#0004"/>${sock(0, -34)}<rect x="-46" y="-108" width="92" height="108" rx="20" fill="#bfe6f04d" stroke="#d9f1f7" stroke-width="4"/><rect x="-36" y="-122" width="72" height="18" rx="5" fill="#c0533a"/><path d="M-32 -86v56" stroke="#fff8" stroke-width="6" stroke-linecap="round"/>`, { s });
  const list = (d, id, x, y) => `<rect x="24" y="96" width="178" height="190" rx="12" fill="#2d3846"/><rect x="34" y="106" width="158" height="170" rx="6" fill="#17202c"/><clipPath id="sk-clip"><rect x="34" y="106" width="158" height="170"/></clipPath><g clip-path="url(#sk-clip)">${d.g(id, x, y, Array.from({ length: 14 }, (_, k) => `<rect x="-66" y="${k * 26}" width="${90 + (k * 37) % 42}" height="12" rx="5" fill="#5d7391"/>`).join(""))}</g>`;
  const small = (d) => `<rect width="640" height="400" fill="#4a3f46"/><path d="M0 300H640V400H0Z" fill="#35292f"/><circle cx="320" cy="90" r="220" fill="#ffd98a1f"/><path d="M320 0v40M290 62q0 -24 30 -24t30 24z" stroke="#e8a33d" stroke-width="4" fill="#e8a33d"/>`;
  const shelf = (x1, x2, y) => `<path d="M${x1} ${y}H${x2}" stroke="#a8743f" stroke-width="12"/>`;
  const sys = (d, extra) => d.system({ ac: [1, 2, "Accounts", "👤"], cu: [2.1, 2, "Customer data"], lo: [3.2, 2, "Logs", "📜"], ru: [4, 2, "Rules", "📏"], de: [4, 3.6, "Desk", "🔔"] }, ["ac>cu", "cu>lo", "lo>ru", "ru>de"], extra);

  window.LabFilm.films["lock-c10"] = {
    title: "The yellow sock that said brrrp",
    cast: { ...T },
    scenes: [
      { name: "The sock", draw: (d) => `${small(d)}${list(d, "rows", 110, 116)}${shelf(240, 520, 300)}${jar(d, "jar", 380, 294, 1.35)}
          ${d.bubble("br", 516, 160, "Brrrp", { fill: "#ffe9a8" })}${d.title("The yellow sock", "that said brrrp", 46)}`,
        lines: [
          { say: "In a small room, a yellow sock lives in a jam jar. And it speaks.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.show("br"); s.cam(410, 220, 1.35); } },
          { say: "It speaks all day, and all night. Remember this sock.", gap: 0.8, do: (s) => { s.hide("br"); s.cam(); const e = document.querySelector('.fl-stage [data-id="rows"]'); if (e) e.classList.add("slow"); s.move("rows", 0, -150); } },
        ] },
      { name: "Strange calls", draw: (d) => `${d.tala()}${d.who("suvarna", 130, 262, 1.3)}${d.who("ratnakar", 510, 262, 1.3)}${d.table()}${d.cups(230, 390)}
          ${d.phone("ph", 320, 210, `${d.text(0, -30, "Pay now!", { size: 20, w: 800, fill: "#b0332b" })}${d.text(0, 20, "Bill: exact", { size: 16, w: 700 })}`, { c: "h" })}
          ${d.num("n17", 320, 150, "17", "customers paid")}`,
        lines: [
          { by: "suvarna", say: "Strangers phone our customers. They know the exact amount of the last bill!", gap: 0.6, do: (s) => { s.show("ph"); s.cam(260, 210, 1.15); } },
          { by: "suvarna", say: "Seventeen people have paid.", cap: "17 people have paid.", gap: 0.7, do: (s) => { s.hide("ph"); s.show("n17"); } },
          { by: "ratnakar", say: "And did an alarm ring?", gap: 0.8, do: (s) => { s.hide("n17"); s.cam(470, 200, 1.35); } },
          { by: "suvarna", say: "No. We have the best tool, and somebody at the desk. Nothing rang.", gap: 0.7, do: (s) => s.cam(170, 200, 1.35) },
        ] },
      { name: "The puzzle", draw: (d) => `${small(d)}${d.visitor("vis", 250, 280, 1.2)}
          <rect x="30" y="80" width="200" height="220" rx="8" fill="#fffdf6"/>${d.text(130, 116, "Report", { size: 20, w: 700, fill: "#8a6a3a" })}<path d="M54 130H206" stroke="#e2cfa8" stroke-width="3"/>
          ${d.g("r1", 130, 180, d.text(0, 0, "214 rules", { size: 30, w: 800 }), { c: "h" })}${d.g("r2", 130, 240, d.text(0, 0, "100% handled", { size: 24, w: 800, fill: "#1d7a45" }), { c: "h" })}
          ${shelf(390, 610, 270)}${jar(d, "jar", 500, 264, 1.1)}${d.g("q", 305, 120, d.text(0, 0, "?", { size: 70, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Two hundred and fourteen rules watch this company. The report says: everything handled.", cap: "214 rules watch this company. The report says: everything handled.", gap: 0.6, do: (s) => { s.show("r1", "r2"); s.cam(220, 200, 1.2); } },
          { say: "So how did somebody read the bills, and nobody noticed?", gap: 1, do: (s) => { s.cam(); s.show("vis", "q"); s.move("vis", 90, 0); s.on("jar", "shake"); } },
        ] },
      { name: "How the alarm works", draw: (d) => sys(d, d.g("an", 420, 0, d.who("analyst", 0, 348, 0.7) + `<path d="M-70 348h140v10h-140z" fill="#a8743f"/><path d="M36 326h20l-3 22h-14z" fill="#fff"/><path d="M56 331q10 4 -2 11" stroke="#fff" stroke-width="3" fill="none"/>`, { c: "h" })),
        lines: [
          { say: "Accounts read customer data. Every read is written into a log.", gap: 0.5, do: (s) => { s.go("ac", "cu", { t: "read" }); s.go("cu", "lo", { t: "line", wait: 1500 }); } },
          { say: "The rules read the log. If something looks strange, an alarm goes to the desk.", gap: 0.5, do: (s) => { s.go("lo", "ru", { t: "line" }); s.go("ru", "de", { t: "alarm", fill: "#ffc1a8", wait: 1500 }); s.on("de", "hot"); } },
          { say: "One person sits there, day and night.", gap: 0.7, do: (s) => { s.show("an"); s.cam(470, 300, 1.35); } },
        ] },
      { name: "The team", draw: (d) => `${small(d)}${shelf(120, 260, 112)}${jar(d, "jar", 190, 106, 0.75)}${d.who("somnath", 100, 262, 1.12)}${d.who("kalindi", 246, 262, 1.12)}${d.who("damayanti", 394, 262, 1.12)}${d.who("analyst", 540, 262, 1.12)}
          <path d="M516 218q24 16 48 0" stroke="#2d3846" stroke-width="7" fill="none"/><circle cx="514" cy="216" r="9" fill="#2d3846"/><circle cx="566" cy="216" r="9" fill="#2d3846"/>
          ${d.g("red", 540, 0, `<g fill="#e5484d" opacity=".45"><circle cx="-23" cy="194" r="9"/><circle cx="23" cy="194" r="9"/></g>`, { c: "h" })}${d.table()}${d.cups(170, 312, 460)}${d.bubble("br", 300, 60, "Brrrp", { fill: "#ffe9a8" })}`,
        lines: [
          { by: "somnath", say: "No alarm at all? Then the visitor is a genius!", gap: 0.5, do: (s) => s.cam(150, 220, 1.4) },
          { by: "kalindi", say: "May I ask what's in the sock, please?", gap: 0.8, do: (s) => { s.show("br"); s.cam(240, 150, 1.35); } },
          { by: "analyst", say: "The buzzer.", gap: 0.9, do: (s) => { s.hide("br"); s.show("red"); s.cam(530, 220, 1.5); } },
          { by: "damayanti", say: "And when it rings, what should you do?", gap: 0.6, do: (s) => s.cam(394, 220, 1.45) },
          { by: "analyst", say: "Close the alarm.", gap: 0.7, do: (s) => s.cam(530, 220, 1.5) },
          { by: "damayanti", say: "And before that?", gap: 0.8, do: (s) => s.cam(394, 215, 1.65) },
          { by: "analyst", say: "Find a reason to close it.", gap: 1, do: (s) => s.cam() },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 30, "10:30, and the visitor may come at 20:00"),
        lines: [
          { say: "Now you. One partner account read all these bills. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Set all 214 rules to a more sensitive level" },
            { l: "B", t: "Switch off the noisy rules at once" },
            { l: "C", t: "Save a copy of the logs, close the partner account, and follow what it did" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then the list moves twice as fast, and the important alarm is hidden again. C is better: save the logs, and close the one account.",
            B: "It's the right idea at the wrong moment. You might switch off the only witness, and the account is still open. C is better: save the logs, and close the one account.",
            C: { say: "Good choice! The harm stops tonight, and the traces are safe. The price: tomorrow, the partner's sixty meter readers need their list in another way.", cap: "Good choice! The harm stops tonight, and the traces are safe. The price: tomorrow, the partner's 60 meter readers need their list in another way." } } },
        ] },
      { name: "The cause", draw: (d) => `${small(d)}${d.g("pile", 250, 330, Array.from({ length: 54 }, (_, k) => { const row = Math.floor(k / 9), x = -190 + (k % 9) * 45 + (row % 2) * 14 + row * 4, y = -row * 34; return `<rect x="${x}" y="${y - 30}" width="42" height="30" rx="4" fill="${k % 2 ? "#c3c9d1" : "#aab2bc"}" transform="rotate(${(k * 7) % 9 - 4} ${x + 21} ${y - 15})"/>`; }).join(""))}
          ${d.g("one", 232, 212, `<rect x="-50" y="-30" width="100" height="58" rx="7" fill="#f29b38"/>${d.text(0, 8, "20:14", { size: 26, w: 800, fill: "#3d2200" })}`, { c: "h" })}
          ${d.g("stamp", 232, 212, `<rect x="-62" y="-36" width="124" height="72" rx="8" fill="#c3c9d1" stroke="#7d8995" stroke-width="3"/>${d.text(0, -5, "Known,", { size: 24, w: 800, fill: "#8c2f27" })}${d.text(0, 24, "bill run", { size: 24, w: 800, fill: "#8c2f27" })}`, { c: "h" })}
          ${shelf(490, 620, 330)}${jar(d, "jar", 555, 324, 0.9)}${d.sign("week", 250, 66, "4,112 alarms in a week", { size: 27, fill: "#ffd54a" })}
          ${d.g("dam", 0, 0, d.who("damayanti", 110, 340, 1.5), { c: "h" })}${d.rule("A bell isn't a person who comes.", "Decide first what somebody should do.").replace(/font-size="30"/g, 'font-size="28"')}`,
        lines: [
          { say: "The alarm did ring. Two minutes after the visitor came!", gap: 0.8, do: (s) => { s.show("one"); s.cam(240, 220, 1.4); } },
          { say: "But it was one of four thousand one hundred and twelve that week.", cap: "But it was one of 4,112 that week.", gap: 0.7, do: (s) => { s.cam(); s.show("week"); } },
          { say: "This rule rang every night for the normal bill run. So a person closed it, after eleven seconds.", cap: "This rule rang every night for the normal bill run. So a person closed it, after 11 seconds.", gap: 0.7, do: (s) => { s.hide("week", "one"); s.show("stamp"); s.cam(240, 220, 1.45); } },
          { by: "damayanti", say: "The tool worked, and the person worked. But nobody had said what each alarm wants from us.", gap: 0.8, do: (s) => { s.show("dam"); s.cam(180, 260, 1.15); } },
          { say: "A bell isn't a person who comes. Decide first what somebody should do.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.g("plan", 430, 300, `<rect x="-52" y="-58" width="104" height="116" rx="7" fill="#fffdf6"/>${["Owner", "Question", "Plan"].map((t, k) => d.text(0, -26 + k * 33, t, { size: 19, w: 800 })).join("")}`, { c: "h" })}
          ${d.g("honey", 244, 202, `<rect x="-42" y="-18" width="84" height="36" rx="7" fill="#f2b53a"/><circle cx="-24" cy="-4" r="6" fill="#5b3c0a"/><path d="M-34 12q10 -14 20 0M-6 -5h36M-6 7h28" stroke="#5b3c0a" stroke-width="3" fill="none"/>`, { c: "h" })}
          ${d.bars("cnt", 110, 270, 330, [["Before: 4,112", 4112, "4,112", "#8fc1ff"], ["Now: 63", 63, "63", "#ffd54a"]])}
          ${d.then("Before: 10 days", "Now: 9 minutes", 372)}${d.sign("off", 290, 302, "188 rules off, on paper", { size: 23, fill: "#ffd54a" })}`),
        lines: [
          { say: "Now there are only twenty-six rules. Each has an owner, a question and a short plan.", cap: "Now there are only 26 rules. Each has an owner, a question and a short plan.", gap: 0.5, do: (s) => { const e = [...document.querySelectorAll('.fl-stage [data-id="ru"] text')].pop(); if (e) e.textContent = "26 rules"; s.on("ru", "hot"); s.show("plan"); } },
          { say: "And one customer is made up. If anybody touches her record, it rings.", gap: 0.5, do: (s) => { s.off("ru", "hot"); s.hide("plan"); s.show("honey"); s.go("cu", "de", { t: "alarm", fill: "#ffc1a8", wait: 800 }); s.on("de", "hot"); } },
          { say: "Alarms in a week: before, four thousand one hundred and twelve. Now sixty-three.", cap: "Alarms in a week: before, 4,112. Now 63.", gap: 0.6, do: (s) => { s.off("de", "hot"); s.show("cnt"); } },
          { say: "In a test, a person acted after nine minutes. Before, it took ten days.", gap: 0.6, do: (s) => { s.hide("cnt"); s.show("before", "after"); } },
          { say: "The price: a hundred and eighty-eight rules are off. These blind spots are written down.", cap: "The price: 188 rules are off. These blind spots are written down.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("off"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "Few bells, clear plans", "How many helped?", "The sock is retired",
          `<circle cx="100" cy="108" r="9" fill="#7a4b2a"/><g fill="none" stroke="#b08a3e" stroke-width="13" stroke-linecap="round"><circle cx="100" cy="150" r="28"/><path d="M100 178V286M100 260h28M100 284h22"/></g>${d.g("sock", 92, 178, sock(0, 0))}
          ${d.g("chair", 172, 314, `<path d="M-20 -62v62M-20 -30h36v30" stroke="#8a5a35" stroke-width="8" fill="none" stroke-linecap="round"/>`, { s: 0.9, c: "h" })}`),
        lines: [
          { by: "damayanti", say: "Few bells. And for each bell, somebody who stands up.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "Count your alarms. Then count how many of them helped.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "suvarna", say: "The buzzer has no sock now. The first time, he stood up so fast that his chair fell over.", gap: 0.9, do: (s) => { s.show("l3", "chair"); setTimeout(() => { const e = document.querySelector('.fl-stage [data-id="chair"]'); if (e) e.style.transform = "rotate(80deg)"; }, 1400); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 215, 1.05) },
        ] },
    ],
  };
})();
