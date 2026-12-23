/* The film of Scale Chronicles 5.3: the most important two rupees */
(() => {
  const T = window.LabFilm.team;
  const safe = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-36" y="-62" width="72" height="60" rx="8" fill="#c9a24a"/><rect x="-36" y="-62" width="72" height="60" rx="8" fill="url(#fl-down)"/><rect x="-28" y="-54" width="56" height="44" rx="4" fill="none" stroke="#8c6a22" stroke-width="3"/><circle cx="-8" cy="-32" r="11" fill="#f1d98c" stroke="#7a5a18" stroke-width="3"/><path d="M-8 -32v-8M14 -40v18" stroke="#7a5a18" stroke-width="4" stroke-linecap="round"/><path d="M-26 -2v6M26 -2v6" stroke="#7a5a18" stroke-width="8"/>`, { c });
  const why = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const room = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  // the running joke: a coin with a small friendly face
  const coin = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<circle r="80" fill="#e2ac2f"/><circle r="80" fill="url(#fl-down)"/><circle r="66" fill="#f4c94a" stroke="#b9861a" stroke-width="4"/>
    ${d.g("open", 0, 0, `<circle cx="-22" cy="-22" r="12" fill="#fff"/><circle cx="22" cy="-22" r="12" fill="#fff"/>${d.g("pupils", 0, 0, `<circle cx="-22" cy="-21" r="6" fill="#3b2416"/><circle cx="22" cy="-21" r="6" fill="#3b2416"/>`)}`)}
    ${d.g("shut", 0, 0, `<path d="M-34 -22q12 10 24 0M10 -22q12 10 24 0" stroke="#3b2416" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
    <path d="M-16 0q16 13 32 0" stroke="#6b3a12" stroke-width="5" fill="none" stroke-linecap="round"/>${d.text(0, 46, "₹2", { size: 36, w: 800, fill: "#6b4a08" })}
    ${d.g("cap", 0, 0, `<path d="M-52 -62Q-10 -130 52 -92Q70 -82 72 -54Q58 -74 52 -62Q0 -90 -52 -62Z" fill="#5b7fc4"/><circle cx="72" cy="-50" r="10" fill="#fff"/><path d="M-52 -62Q0 -90 52 -62" stroke="#dbe6fa" stroke-width="9" fill="none"/>`, { c: "h" })}`, { s, c });
  const cushion = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-110 0Q0 -30 110 0Q128 26 100 34Q0 48 -100 34Q-128 26 -110 0Z" fill="#b23a48"/><circle cx="-110" cy="4" r="7" fill="#f0c75e"/><circle cx="110" cy="4" r="7" fill="#f0c75e"/></g>`;
  const small = (x, y, k) => `<g transform="translate(${x} ${y})"><path d="M-13 30q0 -36 13 -36t13 36z" fill="${["#94485f", "#3d6f8e", "#b0812f", "#7d5a94", "#2f7f7c", "#a6583c"][k % 6]}"/><circle cy="-14" r="10" fill="${["#bd8050", "#a96b3d", "#c58a5a"][k % 3]}"/><path d="M-10 -15q0 -13 10 -11q10 -2 10 11q-10 -7 -20 0z" fill="#241a18"/></g>`;
  const screen = (d, id, t, fill, c = "h") => d.g(id, 240, 68, `<rect x="-176" y="-36" width="352" height="72" rx="8" fill="#20303f" stroke="#39434f" stroke-width="7"/>${d.text(0, 8, t, { size: 22, w: 800, fill })}`, { c });
  const chip = (d, id, x, y, t, fill, c = "h", w = 100) => d.g(id, x, y, `<rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="6" fill="${fill}" stroke="#0003"/>${d.text(0, 6, t, { size: 16, w: 800 })}`, { c });
  const roll = (d) => d.g("roll", 578, 92, `<rect x="-42" y="0" width="84" height="150" fill="#fffdf6"/><rect x="-50" y="-12" width="100" height="24" rx="12" fill="#d9c090"/><ellipse cy="150" rx="42" ry="9" fill="#efe4c8"/>${d.text(0, 36, "Fees", { size: 20, w: 800 })}${[0, 1, 2, 3].map((k) => d.g("f" + k, 0, 58 + k * 24, `<circle cx="-24" r="8" fill="#e2ac2f"/><path d="M-10 0h38" stroke="#9fb3c4" stroke-width="5"/>`, { c: "h" })).join("")}`);
  const way = [[92, 158], [244, 158], [396, 158], [500, 158]];

  window.LabFilm.films["sc-s5-c3"] = { title: "The most important two rupees", cast: { ...T },
    scenes: [
      { name: "The coin", draw: (d) => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 290H640V400H0Z" fill="#c9a57a"/><path d="M28 290V150H64V290M118 290V150H154V290" fill="#fff6e2"/>
          <rect x="556" y="160" width="62" height="130" rx="6" fill="#8a5f30"/><circle cx="568" cy="228" r="5" fill="#f0c75e"/>
          ${[0, 1, 2, 3, 4, 5].map((k) => small(540 - k * 24, 262 + k * 3, k)).join("")}
          ${cushion(320, 344)}${coin(d, "coin", 320, 252, 1.05)}
          ${d.title("The most important", "two rupees", 66).replace(/#fff"/, '#3b2a20"').replace("#ffd54a", "#7a3558")}`,
        lines: [ { say: "This is a fee of two rupees. This morning, it's the most important customer in the bank.", cap: "This is a fee of ₹2. This morning, it's the most important customer in the bank.", gap: 0.8 } ] },
      { name: "Salary day", draw: (d) => `${room(d, `<g stroke="#ffffffaa" stroke-width="5" fill="none"><path d="M16 0V326M150 140V326M300 140V326M450 140V326M624 140V326M0 140H640"/></g>`)}
          ${d.who("padma", 130, 262, 1.22)}${d.who("mallika", 320, 262, 1.22)}${d.who("arvind", 510, 262, 1.22)}${d.table()}
          ${safe(d, "safe", 110, 384)}${d.g("hand", 110, 318, `<path d="M-42 -14Q-30 0 -8 0" stroke="#b0812f" stroke-width="17" fill="none" stroke-linecap="round"/><ellipse cx="4" cy="2" rx="14" ry="9" fill="#a96b3d"/>`, { c: "h" })}
          ${d.g("glow", 214, 354, `<circle r="44" fill="#ffe9a899"/>`, { c: "h" })}${d.phone("ph", 214, 354, "", { s: 0.42, c: "h" })}
          ${screen(d, "s1", "Salary day: 920,000 people", "#fff")}${screen(d, "s2", "71 of 100 fail", "#ffc4b8")}
          ${d.g("clock", 461, 68, d.wallClock(0, 0, 9, 1), { c: "h" })}${d.cups(400)}`,
        lines: [
          { say: "It's salary day again. This time, nine hundred and twenty thousand people are waiting.", cap: "It's salary day again. This time, 920,000 people are waiting.", do: (s) => s.show("s1") },
          { by: "mallika", say: "One minute after nine. Most people can't even open the app!", gap: 0.8, do: (s) => { s.hide("s1"); s.show("s2", "clock"); s.cam(320, 180, 1.03); } },
          { by: "padma", say: "Tell me a time, not a theory.", gap: 0.8, do: (s) => { s.cam(230, 190, 1.04); s.show("hand", "glow", "ph"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}<path d="M0 360H640V400H0Z" fill="#b89a75"/>
          <g transform="translate(360 190)"><path d="M-110 -90V90C-110 124 110 124 110 90V-90Z" fill="#dfe8f5"/><path d="M-110 -90V90C-110 124 110 124 110 90V-90Z" fill="url(#fl-down)"/><ellipse cy="-90" rx="110" ry="28" fill="#f7faff" stroke="#b9c8dd" stroke-width="3"/>${d.text(0, -10, "Database", { size: 28, w: 800 })}<circle cx="0" cy="44" r="16" fill="#35c46a" class="fl-lamp"/></g>
          ${d.g("busy", 360, 332, `<rect x="-100" y="-12" width="200" height="24" rx="12" fill="#fff"/><rect x="-100" y="-12" width="46" height="24" rx="12" fill="#35c46a"/>${d.text(0, 44, "23% busy", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.phone("ph", 100, 190, `${d.g("door", 0, 0, `<rect x="-26" y="-60" width="52" height="86" rx="4" fill="#a8743f"/><circle cx="16" cy="-16" r="4" fill="#f0c75e"/>`)}${small(0, 36, 1)}${d.g("wait", 0, 0, `<rect x="-44" y="-70" width="88" height="112" fill="#eef4fa"/><circle cy="-36" r="18" fill="none" stroke="#c9d6e4" stroke-width="7"/><path d="M0 -54A18 18 0 0 1 18 -36" stroke="#3b6ea5" stroke-width="7" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 0 -36" to="360 0 -36" dur="2s" repeatCount="indefinite"/></path>${d.text(0, 20, "Please wait", { size: 15, w: 700 })}`, { c: "h" })}`, { s: 1.25 })}`,
        lines: [
          { say: "The database is the biggest that Kosh has ever had. And it's nearly free.", do: (s) => s.show("busy") },
          { say: "So why does everybody wait? Even people who only want to log in?", gap: 1, do: (s) => { s.cam(260, 210, 1.04); s.show("wait"); } },
        ] },
      { name: "How a payout works", draw: (d) => d.system({ riders: [1, 2, "Riders", "", { c: "h" }], kosh: [2, 2, "Kosh", "", { c: "h" }], lines: [3, 2, "Lines", "", { c: "h" }], db: [4, 2, "Database", "", { drum: true, h: 170, c: "h" }] }, ["riders>kosh", "kosh>lines", "lines>db"],
          `${d.g("n2000", 396, 222, d.text(0, 0, "2,000", { size: 24, w: 800, fill: "#ffd54a" }), { c: "h" })}${chip(d, "row1", 548, 196, "Rider", "#c9f2d6")}${chip(d, "row2", 548, 226, "All fees", "#ffd54a")}`),
        lines: [
          { say: "Kosh has two thousand lines to its database. Every request needs one of them.", cap: "Kosh has 2,000 lines to its database. Every request needs one of them.", do: (s) => s.show("riders", "kosh", "lines", "db", "n2000") },
          { say: "A rider takes out money. The database changes the rider's own row.", do: (s) => { s.send(way, { t: "payout" }); s.show("row1"); } },
          { say: "And since this morning, it also adds a fee of two rupees.", cap: "And since this morning, it also adds a fee of ₹2.", gap: 0.8, do: (s) => { s.send(way, { t: "₹2" }); s.show("row2"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, d.g("servers", 0, 0, [0, 1].map((r) => [0, 1, 2, 3].map((k) => `<g transform="translate(${30 + k * 44} ${34 + r * 46})"><rect width="36" height="38" rx="5" fill="#46586a"/><path d="M6 11h24M6 20h24" stroke="#2c3947" stroke-width="4"/><circle cx="29" cy="30" r="3.5" fill="#35c46a"/></g>`).join("")).join(""), { c: "h" })), ["arvind", "ketan", "subhash", "vimala"], { extra: `
          ${d.sign("login", 244, 80, "Login failed", { fill: "#ffd9d2", size: 22 })}
          ${d.sign("board", 310, 76, "1,912 of 2,000: waiting", { fill: "#22303c", ink: "#ffd54a", size: 22 })}
          ${d.g("pen", 596, 262, `<path d="M0 40L12 -12" stroke="#3b6ea5" stroke-width="9" stroke-linecap="round"/><path d="M12 -12l3 -12" stroke="#22303c" stroke-width="5" stroke-linecap="round"/><circle cx="2" cy="32" r="11" fill="#c58a5a"/>`, { c: "h" })}` }),
        lines: [
          { by: "arvind", say: "The machine is free. I'll start eighty more servers!", cap: "The machine is free. I'll start 80 more servers!", gap: 0.8, do: (s) => { s.cam(200, 180, 1.05); s.show("servers"); } },
          { by: "ketan", say: "Or is somebody trying stolen passwords? Logins fail everywhere.", do: (s) => { s.hide("servers"); s.look("ketan", 1.1); s.show("login"); } },
          { by: "subhash", say: "Look: nearly all our lines are doing nothing. They only wait.", cap: "Look: 1,912 of our 2,000 lines do nothing. They only wait.", gap: 0.8, do: (s) => { s.hide("login"); s.cam(); s.show("board"); } },
          { by: "vimala", say: "Please, no more servers. What is everybody waiting for?", gap: 0.8, do: (s) => { s.look("vimala", 1.1); s.show("pen"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 5, "9:05, and 920,000 people want their salary"),
        lines: [
          { say: "Now you. Nearly every line to the database is waiting. What do you do first?", ask: [{ l: "A", t: "Start 80 more servers" }, { l: "B", t: "Buy the biggest database that you can get" }, { l: "C", t: "Pause the salaries, and stop every request that waits too long" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "More servers bring more people into the same queue. C is better: pause the salaries, and let nobody wait for long.",
            B: "This one is nearly free already. You'd pay for more of what you don't use. C is better: pause the salaries, and let nobody wait for long.",
            C: { say: "Good choice! The salaries come a hundred minutes late. But the lines are free, and people can log in again.", cap: "Good choice! The salaries come 100 minutes late. But the lines are free, and people can log in again." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e8dcc6"/><path d="M0 280H640V400H0Z" fill="#c4ac88"/>
          ${d.g("train", 320, 82, `<rect x="-170" y="-40" width="340" height="80" rx="18" fill="#3d6f8e"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-150 + k * 52}" y="-24" width="40" height="34" rx="6" fill="#dff0fa"/>`).join("")}<g transform="translate(-130 -2) scale(.6)">${small(0, 0, 0)}</g><g transform="translate(78 -2) scale(.6)">${small(0, 0, 3)}</g><circle cx="-110" cy="42" r="11" fill="#333"/><circle cx="110" cy="42" r="11" fill="#333"/>`)}
          ${[0, 1, 2].map((k) => `<rect x="${20 + k * 50}" y="180" width="40" height="62" rx="5" fill="#8a5f30"/><rect x="${25 + k * 50}" y="188" width="30" height="30" rx="3" fill="#dff0fa"/>`).join("")}
          <rect x="560" y="180" width="62" height="100" rx="5" fill="#46586a"/>${d.text(591, 208, "Exit", { size: 20, w: 800, fill: "#fff" })}
          <rect x="262" y="152" width="116" height="138" rx="10" fill="#8a5f30"/><rect x="274" y="196" width="92" height="84" rx="8" fill="#fff6e2"/>${d.text(320, 180, "Fee: ₹2", { size: 21, w: 800, fill: "#fff" })}
          ${coin(d, "coin", 320, 238, 0.46)}
          ${d.g("queue", 0, 0, [0, 1, 2, 3, 4, 5, 6].map((k) => small(318 + k * 36, 340, k)).join(""))}
          ${chip(d, "pay", 318, 308, "₹2", "#ffd54a", "h", 40)}
          ${d.g("more", 0, 0, [0, 1, 2, 3, 4, 5, 6].map((k) => small(36 + k * 36, 340, k + 2)).join("") + Array.from({ length: 16 }, (_, k) => small(22 + (k % 8) * 33, 208 + (k > 7) * 58, k + 1)).join("") + Array.from({ length: 6 }, (_, k) => small(398 + (k % 3) * 36, 232 + (k > 2) * 52, k)).join(""), { c: "h" })}
          ${d.g("chart", 320, 76, `<rect x="-180" y="-66" width="360" height="134" rx="14" fill="#fffdf6"/>${d.bars("b", -160, -40, 250, [["Served in a second", 312, "312", "#8fd6a5"], ["Arrive in a second", 1600, "1,600", "#ffb3a7"]], { c: "", ink: "#22303c" })}`, { c: "h" })}
          ${d.g("sub", 0, 0, d.who("subhash", 90, 328, 1.05) + why(d, "book", 168, 374), { c: "h" })}
          ${d.g("vim", 0, 0, d.who("vimala", 488, 328, 1.05), { c: "h" })}
          ${d.rule("First find the queue.", "Then talk about machines.")}`,
        lines: [
          { say: "Every payout adds two rupees to the same single row. It's like one counter in a big station.", cap: "Every payout adds ₹2 to the same single row. It's like one counter in a big station.", do: (s) => { s.cam(330, 260, 1.12); s.show("pay"); s.move("pay", 94, -48); s.move("queue", -20, 0); } },
          { say: "It serves three hundred people in a second. But sixteen hundred arrive.", cap: "It serves 312 people in a second. But 1,600 arrive.", do: (s) => { s.cam(); s.hide("pay", "train"); s.show("chart"); } },
          { say: "And everybody in the queue keeps a line. In about one second, all lines are gone.", cap: "And everybody in the queue keeps a line. In 1.2 seconds, all lines are gone.", gap: 0.8, do: (s) => { s.hide("chart"); s.show("train", "more"); } },
          { by: "subhash", say: "So this fee is our most important customer?", gap: 0.8, do: (s) => { s.show("sub"); s.move("pupils", -7, 4); } },
          { by: "vimala", say: "It's the only customer that never sleeps. And nobody ever reads that number!", gap: 0.8, do: (s) => { s.show("vim"); s.move("pupils", 7, 4); s.hide("open"); s.show("shut"); s.hide("shut"); s.show("open"); } },
          { say: "First find the queue. Then talk about machines.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ riders: [1, 2, "Riders"], kosh: [1.82, 2, "Kosh"], lines: [2.64, 2, "Lines"], db: [3.45, 2, "Database", "", { drum: true }] }, ["riders>kosh", "kosh>lines", "lines>db"], `
          ${roll(d)}
          ${d.sign("old", 520, 318, ["Sum:", "10 seconds old"], { size: 20 })}
          ${d.g("jy", 0, 0, d.who("jaya", 110, 330, 1.05) + `<g transform="translate(178 346)"><path d="M-15 -26h30l-5 44h-20z" fill="#ffffff88" stroke="#fff" stroke-width="3"/><path d="M-13 -12h26l-4 28h-18z" fill="#b86a2c"/><circle cx="-12" cy="6" r="10" fill="#b97a4b"/></g>`, { c: "h" })}
          ${d.then("Wait before: 4.8 s", "Test: 0.003 s", 340)}`),
        lines: [
          { say: "Now each fee is just a new line on a list. Nobody waits for it.", do: (s) => { [0, 1, 2].forEach((k) => s.send([[475, 158], [554, 150 + k * 24]], { t: "₹2", wait: k * 700, ms: 700 })); s.show("f0", "f1", "f2"); } },
          { say: "The salaries had a queue too. Now they go in groups of a thousand.", cap: "The salaries had a queue too. Now they go in groups of 1,000.", do: (s) => s.send([[217, 158], [341, 158], [465, 158]], { t: "✉ 1,000 salaries", ms: 1500 }) },
          { say: "The price: the sum of the fees is always a few seconds old.", cap: "The price: the sum of the fees is always about 10 seconds old.", do: (s) => { s.show("old", "f3"); } },
          { by: "jaya", say: "That's fine. It's still faster than I can drink my tea.", gap: 0.8, do: (s) => s.show("jy") },
          { say: "In the test, the longest waits fall from five seconds to almost nothing.", cap: "In the test, the longest waits fall from 4.8 seconds to 0.003.", do: (s) => { s.hide("jy", "old"); s.show("before", "after"); } },
        ] },
      { name: "What we learned", draw: (d) => d.lesson("What we learned", "Don't lock what nobody reads.", "A long queue may not need a bigger machine.", "And now the little coin can sleep.", `
          ${cushion(104, 262, 0.7)}${coin(d, "coin", 104, 206, 0.72)}${why(d, "book", 104, 338, "95 pages")}
          ${d.g("zzz", 158, 108, d.text(0, 0, "Zzz", { size: 30, w: 800, fill: "#5b7fc4" }), { c: "h" })}`),
        lines: [
          { by: "vimala", say: "Don't lock what nobody reads.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "A long queue doesn't always need a bigger machine.", do: (s) => s.show("l2") },
          { say: "And the little coin? Now it can finally sleep.", gap: 0.8, do: (s) => { s.show("l3", "shut", "cap", "zzz"); s.hide("open"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(330, 200, 1.04) },
        ] },
    ] };
})();
