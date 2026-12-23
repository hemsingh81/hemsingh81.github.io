/* The film of Case 9 of The Security Case Files: the mug with the blue duck */
(() => {
  const T = window.LabFilm.people({ supervisor: ["w1", "The night supervisor", { style: "long", hair: "#1f1b1a", cloth: "#a8443a", skin: "#b97a4b" }] });
  const duck = `<path d="M-26 2Q-28 26 0 26Q28 26 30 0Q18 10 8 4Q18 -2 16 -14Q12 -26 -2 -24Q-16 -22 -12 -6Q-22 -6 -26 2Z" fill="#3b78c2"/><path d="M-12 -16l-14 4l13 6z" fill="#f2a33a"/><circle cx="-2" cy="-16" r="2.6" fill="#fff"/>`;
  // The white mug. x, y = its bottom; 120 wide and 130 high
  const mug = (d, id, x, y, s = 1, extra = "", num = true) => d.g(id, x, y, `<ellipse cx="0" cy="2" rx="70" ry="8" fill="#0003"/><path d="M58 -108q50 8 6 70" stroke="#eef2f6" stroke-width="16" fill="none"/><path d="M-60 -130H60V-16Q60 0 40 0H-40Q-60 0 -60 -16Z" fill="#fbfcfd"/><ellipse cx="0" cy="-130" rx="60" ry="9" fill="#d7dfe7"/><g transform="translate(0 -84) scale(1.2)">${duck}</g>${num ? d.text(0, -20, "0417", { size: 28, w: 800, fill: "#2a5b99" }) : ""}${extra}`, { s });
  const steam = (x, y) => `<g stroke="#ffffffaa" stroke-width="6" fill="none" stroke-linecap="round">${[-20, 6, 30].map((k) => `<path d="M${x + k} ${y}q-12 -14 0 -26t0 -26"><animate attributeName="opacity" values=".2;.9;.2" dur="3.4s" repeatCount="indefinite"/></path>`).join("")}</g>`;
  const plain = (x, col) => `<path d="M${x} 158h34v32q0 6 -6 6h-22q-6 0 -6 -6z" fill="${col}"/><path d="M${x + 34} 166q14 2 0 18" stroke="${col}" stroke-width="5" fill="none"/>`;
  const kitchen = (d, sky) => `${d.room("#8d93ad", "#676c89", { sky })}<path d="M20 196H450" stroke="#7a4b2a" stroke-width="10"/>`;
  const card = (d, id, x, y, s = 1) => d.g(id, x, y, `<rect x="-62" y="-36" width="124" height="72" rx="10" fill="#fffdf6" stroke="#c9a86a" stroke-width="4"/>${d.text(0, 13, "0417", { size: 36, w: 800, fill: "#2a5b99" })}`, { s });
  const talkBack = (d) => d.tala("#bfe0f2");

  window.LabFilm.films["lock-c09"] = {
    title: "The mug with the blue duck",
    cast: { ...T },
    scenes: [
      { name: "The mug", draw: (d) => `${kitchen(d, "#2c3f7a")}${d.g("clk", 556, 72, `<rect x="-42" y="-20" width="84" height="40" rx="8" fill="#12182e"/>${d.text(0, 8, "02:10", { size: 24, w: 800, fill: "#ffd98a" })}`, { c: "h" })}
          ${plain(30, "#e8a33d")}${plain(92, "#7fb8a4")}${plain(154, "#c9b6d6")}${plain(380, "#d98a6a")}${plain(430, "#9fb3c4")}
          <path d="M520 326v-70q0 -20 30 -20t30 20v70z" fill="#c9d1da"/><path d="M580 260q30 6 0 40" stroke="#39434f" stroke-width="9" fill="none"/><path d="M520 262l-20 -14" stroke="#c9d1da" stroke-width="10"/>${d.table(326, "#6d5138")}
          ${d.g("glow", 300, 306, `<ellipse rx="66" ry="28" fill="#8fc1ff" opacity=".55"/>`, { c: "h" })}${mug(d, "mug", 300, 328, 1.05)}<g transform="translate(-60 0)">${d.title("The mug", "with the blue duck", 60)}</g>`,
        lines: [
          { say: "This mug belongs to a colleague. He left the company in March.", gap: 0.6 },
          { say: "But in August, his number is still at work. Every night.", gap: 0.9, do: (s) => { s.hide("t1", "t2"); s.cam(400, 200, 1.2); s.show("clk", "glow"); } },
        ] },
      { name: "Trucks turned away", draw: (d) => `${talkBack(d)}${d.g("ppl", 0, 0, d.who("shrinivas", 170, 262, 1.3) + d.who("damayanti", 470, 262, 1.3))}${d.table()}${d.g("tea", 0, 0, d.cups(290, 330))}
          ${d.sign("away", 320, 70, "46 trucks sent away", { size: 26, fill: "#ffd54a" })}
          ${d.g("yard", 0, 0, `<rect width="640" height="400" fill="#cfe3ee"/><path d="M0 300H640V400H0Z" fill="#c9b37e"/><path d="M400 300V150q75 -60 150 0v150z" fill="#b8794a"/><path d="M394 152q81 -72 162 0" stroke="#7a4b2a" stroke-width="10" fill="none"/>
            <g stroke="#5f6b78" stroke-width="8"><path d="M330 240H446M330 270H446M338 230v70M380 230v70M422 230v70"/></g><path d="M40 270v-70h130v70z" fill="#f2c14e"/><path d="M170 270v-52h40l22 26v26z" fill="#d9822b"/><path d="M182 228h24l12 16h-36z" fill="#cfe3ee"/><circle cx="76" cy="280" r="20" fill="#2d3846"/><circle cx="196" cy="280" r="20" fill="#2d3846"/>
            <rect x="196" y="66" width="248" height="46" rx="10" fill="#fff"/>${d.text(320, 97, "Limit: 4,000 tonnes", { size: 23, w: 800 })}`, { c: "h" })}${card(d, "card", 320, 120)}`.replace('data-id="card" class=""', 'data-id="card" class="h"'),
        lines: [
          { by: "shrinivas", say: "Nine grain stores had wrong limits. Forty-six trucks were sent away!", cap: "Nine grain stores had wrong limits. 46 trucks were sent away!", gap: 0.6, do: (s) => { s.show("away"); s.cam(250, 180, 1.15); } },
          { say: "A limit says how much grain a store may take. Too low, and the gate stays closed.", gap: 0.5, do: (s) => { s.hide("away", "ppl", "tea"); s.show("yard"); s.cam(); } },
          { by: "shrinivas", say: "One account did it, number oh four one seven. It belongs to...", cap: "One account did it, number 0417. It belongs to...", gap: 0.5, do: (s) => { s.hide("yard"); s.show("ppl", "tea", "card"); } },
          { by: "damayanti", say: "Please don't tell me. You have a number, and not a person.", gap: 0.8, do: (s) => s.cam(440, 200, 1.35) },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e6dccd"/><path d="M0 320H640V400H0Z" fill="#cdbca3"/>
          <rect x="24" y="70" width="230" height="220" rx="14" fill="#fff"/><rect x="24" y="70" width="230" height="38" rx="12" fill="#46698a"/>${d.text(139, 96, "Staff chat", { size: 18, w: 800, fill: "#fff" })}
          ${d.g("msg", 139, 180, `<rect x="-100" y="-40" width="200" height="80" rx="14" fill="#e7f0f8"/>${d.text(0, -6, "We all know", { size: 22, w: 700 })}${d.text(0, 24, "who it was", { size: 22, w: 700 })}`, { c: "h" })}
          ${card(d, "card", 326, 180)}
          ${d.g("line", 0, 0, `<path d="M410 250L466 110L522 250L578 110" stroke="#b0552f" stroke-width="5" fill="none"/>${[[410, 278, "4,000"], [466, 94, "7,500"], [522, 278, "4,000"], [578, 94, "7,500"]].map(([x, y, t]) => d.text(x, y, t, { size: 18, w: 800 })).join("")}`, { c: "h" })}
          ${d.g("q", 500, 345, d.text(0, 0, "?", { size: 58, w: 800, fill: "#b0552f" }), { c: "h" })}`,
        lines: [
          { say: "In the staff chat, somebody wrote: we all know who it was.", gap: 0.5, do: (s) => { s.show("msg"); s.cam(210, 190, 1.25); } },
          { say: "But on some nights, the same account makes the limits right again. Why would he do that?", gap: 1, do: (s) => { s.cam(); s.show("line", "q"); } },
        ] },
      { name: "How accounts work", draw: (d) => d.system({ st: [1, 1, "Staff list", "📋"], ac: [1, 3, "Account", "👤"], li: [2.5, 3, "Limits"], ga: [4, 3, "Gates", "🚪"] }, ["ac>li", "li>ga"],
          `${d.sign("hand", 130, 168, "31 systems, by hand", { size: 19, fill: "#ffd54a" })}${d.bars("cnt", 180, 289, 320, [["His accounts: 23", 23, "23", "#8fc1ff"], ["Closed: 1", 1, "1", "#ffd54a"]])}`),
        lines: [
          { say: "The company has thirty-one systems. Each one has its own accounts, made by hand.", cap: "The company has 31 systems. Each one has its own accounts, made by hand.", gap: 0.5, do: (s) => { s.show("hand"); s.on("ac", "hot"); } },
          { say: "An account changes a limit, and a gate opens or closes.", gap: 0.5, do: (s) => { s.off("ac", "hot"); s.go("ac", "li", { t: "limit" }); s.go("li", "ga", { t: "open", fill: "#7fe0b0", wait: 1500 }); } },
          { say: "The colleague had accounts in twenty-three systems. On his last day, one was closed.", cap: "The colleague had accounts in 23 systems. On his last day, one was closed.", gap: 0.7, do: (s) => { s.hide("hand"); s.show("cnt"); } },
        ] },
      { name: "The team", draw: (d) => `${talkBack(d)}${d.who("somnath", 100, 262, 1.12)}${d.who("trivikram", 246, 262, 1.12)}${d.who("shrinivas", 394, 262, 1.12)}${d.who("padmaja", 540, 262, 1.12)}${d.table()}${d.cups(312, 460)}
          ${d.g("book", 130, 330, `<rect x="-34" y="-26" width="60" height="46" rx="5" fill="#c23b3b"/><path d="M-22 -26v46" stroke="#fff8" stroke-width="3"/>`, { c: "h" })}
          ${d.g("board", 320, 66, `<rect x="-150" y="-46" width="300" height="96" rx="12" fill="#2d3846"/>${d.text(0, -8, "Password: unknown", { size: 23, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("job", 320, 96, d.text(0, 0, "Automatic job: unknown", { size: 21, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { by: "somnath", say: "He waited for the harvest, to hurt them most!", gap: 0.5, do: (s) => { s.show("book"); s.cam(130, 260, 1.4); } },
          { by: "trivikram", say: "Who else has his password?", gap: 0.5, do: (s) => s.cam(250, 225, 1.4) },
          { by: "shrinivas", say: "Nobody. Of course.", gap: 0.6, do: (s) => s.cam(394, 225, 1.45) },
          { by: "trivikram", say: "That's an opinion. I'll write \"unknown\".", gap: 0.6, do: (s) => { s.show("board"); s.cam(290, 170, 1.15); } },
          { by: "padmaja", say: "And is anything automatic running under this number?", gap: 0.9, do: (s) => { s.show("job"); s.cam(430, 190, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 20, "19:20, and at 2:00 it may happen again"),
        lines: [
          { say: "Now you. Tonight, the account may write again. And the gates open at five. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Close the account everywhere, and tell the staff that the problem is solved" },
            { l: "B", t: "Call the colleague tonight, and ask him to explain the 212 changes" },
            { l: "C", t: "Let nobody sign in with it, let new limits wait for a check, save the logs, and accuse no one" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "On his last day, that was right. Now you don't know what hangs on it, and gates may stay closed. C is better: nobody signs in, and new limits wait for a check. Nobody is accused.",
            B: "If he didn't do it, he can't explain it. You'd accuse him before you've read your own logs. C is better: nobody signs in, and new limits wait for a check. Nobody is accused.",
            C: "Good choice! Two planners check the numbers, and lose a night's sleep. But the gates open, the logs are safe, and nobody has been judged." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#1c2650"/>${d.g("tl", 0, 0, `<path d="M130 170H610" stroke="#8fa0c8" stroke-width="4"/>${[["02:00", 160], ["02:10", 232], ["03:00", 390], ["04:00", 580]].map(([t, x]) => `<path d="M${x} 162v16" stroke="#8fa0c8" stroke-width="4"/>${d.text(x, 206, t, { size: 20, w: 700, fill: "#fff" })}`).join("")}
          ${mug(d, "mug", 64, 240, 0.6)}${Array.from({ length: 6 }, (_, k) => d.g("dot" + k, 232, 144 - k * 23, `<circle r="10" fill="#6fb4ff"/>`, { c: "h" })).join("")}`)}
          ${d.g("kal", 0, 0, d.who("kalindi", 440, 374, 1.2), { c: "h" })}
          ${d.g("bot", 340, 100, `<rect x="-42" y="-46" width="84" height="72" rx="18" fill="#9fc7d8"/><circle cx="-16" cy="-18" r="7" fill="#1c2650"/><circle cx="16" cy="-18" r="7" fill="#1c2650"/><path d="M-16 4q16 12 32 0" stroke="#1c2650" stroke-width="4" fill="none"/><path d="M0 -46v-16" stroke="#9fc7d8" stroke-width="5"/><circle cy="-66" r="7" fill="#ffd54a"/>
            <rect x="58" y="-34" width="112" height="48" rx="6" fill="#fffdf6"/>${d.text(114, -3, "Old sizes", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("kit", 0, 0, `${kitchen(d, "#bfe0f2")}${d.table(326, "#6d5138")}${steam(200, 180)}${mug(d, "mug2", 200, 328, 1.05)}`, { c: "h" })}
          ${d.g("sup", 0, 0, d.who("supervisor", 446, 262, 1.35) + `<path d="M366 270v40" stroke="#eee" stroke-width="2"/><rect x="348" y="306" width="36" height="40" rx="5" fill="#f4e4c4" stroke="#a8743f" stroke-width="3"/>`, { c: "h" })}
          ${d.rule("An account isn't a person.", "Ask who's really there.")}`,
        lines: [
          { say: "The log shows two rhythms. The first writes at ten past two. Every night, never late.", cap: "The log shows two rhythms. The first writes at 02:10. Every night, never late.", gap: 0.5, do: (s) => { s.show("dot0", "dot1", "dot2", "dot3", "dot4", "dot5"); s.cam(280, 130, 1.25); } },
          { by: "kalindi", say: "No human being is that punctual.", gap: 0.8, do: (s) => { s.cam(); s.show("kal"); } },
          { say: "It's a small night job. He'd built it to help, and it ran under his account. With old numbers.", gap: 0.6, do: (s) => { s.hide("kal"); s.show("bot"); s.cam(360, 130, 1.2); } },
          { say: "And the second rhythm? In the morning, the duck mug is still warm!", gap: 0.9, do: (s) => { s.cam(); s.hide("tl", "bot"); s.show("kit"); } },
          { by: "supervisor", say: "My own mug broke, so I use his. And at night, I repair the wrong limits.", gap: 0.8, do: (s) => { s.show("sup"); s.cam(380, 220, 1.12); } },
          { say: "An account isn't a person. Ask who's really there.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ st: [1, 1, "Staff list", "📋"], ac: [1, 3, "Accounts", "👤"], li: [2.5, 3, "Limits"], ga: [4, 3, "Gates", "🚪"], nj: [1.6, 4, "Night job", "🤖", { c: "h" }], su: [3.4, 4, "Supervisor", "", { c: "h" }] }, ["st>ac", "ac>li", "li>ga", "nj>li", "su>li"],
          `${d.then("Before: 388", "Now: 6", 116)}${d.sign("price", 400, 110, "The price: 3 minutes", { size: 23 })}
          ${d.g("shr", 0, 0, talkBack(d) + d.who("shrinivas", 320, 262, 1.4) + d.table() + `<rect x="180" y="300" width="100" height="56" rx="7" fill="#d2452f"/><path d="M180 318h100M230 300v56" stroke="#ffd54a" stroke-width="6"/>` + mug(d, "m3", 436, 360, 0.55, "", false), { c: "h" })}`)
          .replace(/data-id="st-ac" class="wire "/, 'data-id="st-ac" class="wire h"'),
        lines: [
          { say: "Now the staff list opens and closes the accounts.", gap: 0.5, do: (s) => { s.show("st-ac"); s.go("st", "ac", { t: "leaves" }); } },
          { say: "The night job has its own name, and the supervisor has her own small right.", gap: 0.5, do: (s) => s.show("nj", "su") },
          { say: "Accounts without an owner: before, three hundred and eighty-eight. Now six.", cap: "Accounts without an owner: before, 388. Now 6.", gap: 0.6, do: (s) => { s.show("before", "after"); } },
          { say: "The price: administrators wait about three minutes for a right on loan.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
          { by: "shrinivas", say: "And I visited him, with sweets, and said sorry. He got his money too.", gap: 0.9, do: (s) => { s.hide("price"); s.show("shr"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "A number isn't a name", "One account, one owner", "Ask first who's drinking",
          `${steam(104, 156)}${mug(d, "mug", 104, 326, 1.2, d.g("red", 0, -32, d.text(0, -4, "ask first", { size: 14, w: 800, fill: "#c23b3b" }) + d.text(0, 14, "who's drinking", { size: 14, w: 800, fill: "#c23b3b" }), { c: "h" }), false)}`),
        lines: [
          { by: "damayanti", say: "The log said a number. People heard a name.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "Give every person and every job their own account, with an end.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "The colleague has painted a new line on his mug: ask first who's drinking.", gap: 0.9, do: (s) => { s.show("l3", "red"); s.cam(300, 215, 1.05); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ],
  };
})();
