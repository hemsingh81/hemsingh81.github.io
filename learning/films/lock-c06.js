/* The film of Case 6 of The Security Case Files: the theatre where every light was green */
(() => {
  const T = window.LabFilm.team;
  const KEEPER = { style: "cap", hair: "#e4e4e4", moustache: "#eeeeee", cloth: "#7c2230", trim: "#e8c56a", skin: "#a3683d" };
  const LADY = { style: "knot", hair: "#b9b6b2", cloth: "#6f8f6a", shawl: "#e6d6ae", bindi: true, skin: "#b57a4c" };
  const gold = `<g fill="#f1cf6a"><circle cy="24" r="4"/><circle cy="40" r="4"/><circle cy="56" r="4"/></g>`;
  const keeper = (d, id, x, y, s, c = "") => d.g("g" + id, x, y, d.person(id, 0, 0, { ...KEEPER, s }) + `<g transform="scale(${s})">${gold}</g>`, { c });
  const walker = (d, id, x, col) => d.g(id, x, 300, `<circle cy="-34" r="10" fill="#b97a4b"/><path d="M-13 16V-10Q-12 -22 0 -22Q12 -22 13 -10V16Z" fill="${col}"/><path d="M-6 16v18M6 16v18" stroke="#3a302b" stroke-width="6" stroke-linecap="round"/>`, { c: "slow" });
  const ticket = (d, id, x, y, t = "K12", c = "h", s = 1) => d.g(id, x, y, `<rect x="-62" y="-36" width="124" height="72" rx="8" fill="#fff6dd" stroke="#c9973a" stroke-width="3"/>${d.text(-20, 9, t, { size: 26, w: 800 })}<g fill="#22303c">${[[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [3, 1], [3, 3], [1, 3]].map(([a, b]) => `<rect x="${24 + a * 7}" y="${-14 + b * 7}" width="6" height="6"/>`).join("")}</g>`, { c, s });
  const popcorn = `<g transform="translate(52 190)"><rect x="-34" y="-50" width="68" height="78" rx="6" fill="#cfe8efaa" stroke="#b5332e" stroke-width="5"/><g fill="#fff1bd">${[[-18, 14], [-2, 18], [15, 13], [-10, 2], [8, 4], [20, 20], [-22, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join("")}</g><path d="M-42 -50Q0 -82 42 -50Z" fill="#b5332e"/><rect x="-38" y="28" width="76" height="60" fill="#b5332e"/></g>`;
  const hall = (d, back = false) => d.room("#efe0c8", "#cdb08a", { sky: "#f3b47a", extra: `${popcorn}<rect x="140" y="30" width="70" height="92" rx="4" fill="#7d5a94"/><circle cx="175" cy="66" r="18" fill="#ffd54a"/><rect x="236" y="30" width="70" height="92" rx="4" fill="#3d6f8e"/><path d="M250 100l22 -46l22 46Z" fill="#fff6dd"/>` });
  // The green punch: a crocodile with one eye. The upper jaw (id + "j") closes
  const croc = (d, id, x, y, s = 1, card = "", c = "") => d.g(id, x, y, `<path d="M-100 6Q-112 40 -60 36L82 30Q96 28 94 18L-40 8Z" fill="#2f8a4e"/><path d="M-30 8l9 -13l9 13l9 -13l9 13l9 -13l9 13l9 -13l9 13l9 -13l9 13" fill="#fff"/>${card}${d.g(id + "j", 0, 0, `<path d="M-100 6Q-108 -40 -62 -44Q-44 -66 -24 -40L78 -26Q102 -20 94 -4L-40 0Z" fill="#43a862"/><path d="M-30 -1l9 12l9 -12l9 12l9 -12l9 12l9 -13l9 12l9 -13l9 12l9 -13" fill="#fff"/><circle cx="-46" cy="-40" r="10" fill="#fff"/><circle cx="-43" cy="-40" r="5" fill="#1d1a19"/><path d="M-80 -30l14 10M-66 -30l-14 10" stroke="#1d5c34" stroke-width="4" stroke-linecap="round"/><circle cx="82" cy="-18" r="4" fill="#1d5c34"/>`, { c: "slow" })}`, { s, c });
  const sys = (d, extra, more = {}) => d.system({ off: [1, 2, "Ticket office"], vis: [2, 2, "Visitor"], gate: [3, 2, "Gate"], green: [4, 2, "Green light"], ...more }, ["off>vis", "vis>gate", "gate>green", ...(more.used ? ["gate>used"] : [])], extra);
  const O = [92, 158], V = [244, 158], G = [396, 158];
  const dots = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-30" y="-30" width="60" height="60" rx="6" fill="#fff"/><g fill="#22303c">${[0, 1, 2, 3, 4].flatMap((a) => [0, 1, 2, 3, 4].filter((b) => (a * 3 + b * 5) % 4 < 2).map((b) => `<rect x="${-23 + a * 10}" y="${-23 + b * 10}" width="8" height="8"/>`)).join("")}</g>`, { c });
  const gate = (d, x) => `<path d="M${x - 62} 320V130Q${x} 90 ${x + 62} 130V320" stroke="#8a5a35" stroke-width="14" fill="none"/>`;
  const glow = (d, id, x, y, c = "") => d.g(id, x, y, `<circle r="30" fill="#35c46a44"/><circle r="17" fill="#35c46a" class="fl-lamp"/>`, { c });

  window.LabFilm.films["lock-c06"] = {
    title: "The theatre where every light was green",
    cast: { ...T },
    scenes: [
      { name: "The theatre", draw: (d) => `<rect width="640" height="400" fill="#4b3a6e"/><path d="M0 190H640V400H0Z" fill="#b5675a"/><path d="M0 250H640V400H0Z" fill="#6b4a4a"/>
          <rect x="130" y="130" width="300" height="130" fill="#3a1f2a"/><path d="M130 130H278Q262 200 278 260H130ZM282 130H430V260H282Q298 200 282 130Z" fill="#b5332e"/><rect x="118" y="118" width="324" height="22" rx="6" fill="#8a2621"/>
          <path d="M0 112Q160 150 320 112Q480 150 640 112" stroke="#2a2030" stroke-width="2" fill="none"/>${Array.from({ length: 15 }, (_, k) => `<circle cx="${20 + k * 43}" cy="${121 + 13 * Math.abs(Math.sin((k + 0.5) * Math.PI / 7.5))}" r="5" fill="#ffd98a" class="fl-lamp" style="--d:${k * 0.21}s"/>`).join("")}
          ${[0, 1, 2].map((r) => Array.from({ length: 9 }, (_, k) => `<path d="M${40 + k * 48} ${322 + r * 30}v-14q0 -8 8 -8h18q8 0 8 8v14Z" fill="#8a3f4f"/>`).join("")).join("")}
          ${d.g("tt", 0, 0, d.text(320, 46, "The theatre", { size: 40, w: 800, fill: "#fff" }) + d.text(320, 92, "where every light was green", { size: 38, w: 800, fill: "#ffd54a" }))}
          ${walker(d, "p1", 505, "#3d6f8e")}${walker(d, "p2", 470, "#c9973a")}${gate(d, 560)}${glow(d, "light", 560, 140)}
          ${d.g("seat", 0, 0, `<rect x="40" y="130" width="400" height="260" rx="16" fill="#2a1c30ee"/>${d.person("lady", 170, 278, { ...LADY, s: 1.15 })}<path d="M222 200V330M192 208Q222 168 252 208Z" stroke="#3d4a7a" stroke-width="6" fill="#4a5a94"/><path d="M96 292h50l-6 56h-38Z" fill="#e8c98a"/><g fill="#a9713f">${[[110, 292], [122, 286], [134, 293]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="6"/>`).join("")}</g><path d="M90 348H250V372H90Z" fill="#8a3f4f"/><rect x="140" y="345" width="62" height="32" rx="6" fill="#ffd54a"/>${d.text(171, 368, "K12", { size: 21, w: 800 })}${d.who("ratnakar", 350, 278, 1.15)}`, { c: "h" })}`,
        lines: [
          { say: "A summer evening, and an open-air theatre. At the gates, every light is green.", gap: 0.5, do: (s) => { s.move("p1", 90, 0); s.move("p2", 80, 0); } },
          { say: "Ratnakar finds his seat. A lady with peanuts is already in it.", gap: 0.9, do: (s) => { s.hide("tt", "p1", "p2"); s.show("seat"); s.cam(260, 270, 1.35); } },
        ] },
      { name: "The entrance hall", draw: (d) => `${hall(d)}${keeper(d, "keeper", 400, 196, 0.75)}${d.who("ratnakar", 130, 262, 1.2)}${d.who("urvashi", 320, 262, 1.2)}${d.who("damayanti", 520, 262, 1.2)}${d.table()}
          ${ticket(d, "t1", 205, 342)}${ticket(d, "t2", 435, 342)}
          ${d.num("n", 320, 80, "212", "people without a seat")}
          ${d.g("radios", 320, 286, [-74, 74].map((x) => `<rect x="${x - 15}" y="-20" width="30" height="48" rx="6" fill="#39434f"/><path d="M${x + 7} -20v-20" stroke="#39434f" stroke-width="5"/><circle cx="${x}" cy="-4" r="6" fill="#35c46a"/>`).join(""), { c: "h" })}`,
        lines: [
          { by: "ratnakar", say: "That's my seat. But her ticket says the same, and her light was green too.", gap: 0.6, do: (s) => { s.show("t1", "t2"); s.cam(); } },
          { say: "Soon, two hundred and twelve people stand in the hall, with blankets and without seats.", cap: "Soon, 212 people stand in the hall, with blankets and without seats.", gap: 0.6, do: (s) => { s.hide("t1", "t2"); s.show("n"); } },
          { by: "urvashi", say: "The tickets are safe! They're encrypted. Nobody can read them.", gap: 0.7, do: (s) => { s.hide("n"); s.show("radios"); s.look("urvashi", 1.5); } },
          { by: "damayanti", say: "I believe you. And what did we trust them to say?", gap: 1, do: (s) => s.look("damayanti", 1.5) },
        ] },
      { name: "The puzzle", draw: (d) => `${d.grid()}<rect x="30" y="36" width="370" height="270" rx="14" fill="#ffffff14"/><rect x="120" y="48" width="190" height="14" rx="7" fill="#b5332e"/>
          ${[0, 1, 2, 3, 4, 5].flatMap((r) => Array.from({ length: 11 }, (_, k) => `<rect x="${52 + k * 31}" y="${84 + r * 34}" width="23" height="24" rx="5" fill="${(k * 3 + r * 7) % 9 < 2 ? "#e8f0fa" : "#5b8fd9"}"/>`)).join("")}
          ${d.sign("a", 520, 120, "Sold twice: 0", { fill: "#c9f2d6", size: 24 })}${d.sign("b", 520, 190, "Scanners: fine", { fill: "#c9f2d6", size: 24 })}
          ${d.g("people", 0, 0, [["#c9973a", 450], ["#a6583c", 500], ["#7d5a94", 550], ["#2f7f7c", 600]].map(([col, x]) => `<g transform="translate(${x} 270)"><circle cy="-34" r="11" fill="#b97a4b"/><path d="M-15 24V-10Q-14 -22 0 -22Q14 -22 15 -10V24Z" fill="${col}"/><rect x="-4" y="-6" width="24" height="15" rx="3" fill="#35c46a"/></g>`).join("") + d.text(525, 180, "?", { size: 76, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "No seat was sold twice. No scanner is broken.", gap: 0.7, do: (s) => s.show("a", "b") },
          { say: "So how can so many people have a green light and no seat?", gap: 1, do: (s) => { s.hide("a", "b"); s.show("people"); } },
        ] },
      { name: "How a ticket works", draw: (d) => sys(d, `${d.sign("seat", 92, 90, "K12", { size: 22 })}${dots(d, "code", 92, 240)}${d.g("key", 396, 244, `<circle cx="-18" r="13" fill="none" stroke="#f1cf6a" stroke-width="8"/><path d="M-5 0H34M24 0v13M34 0v13" stroke="#f1cf6a" stroke-width="8"/>`, { c: "h" })}`),
        lines: [
          { say: "The office hides the seat number in a secret code.", gap: 0.5, do: (s) => { s.show("seat"); s.send([[92, 90], O], { t: "K12", wait: 300, ms: 1100 }); s.show("code"); } },
          { say: "The visitor brings the code to the gate.", gap: 0.5, do: (s) => { s.hide("code"); s.send([V, G], { t: "▦ code", fill: "#fff", wait: 300, ms: 1600 }); } },
          { say: "The gate tries to open it. If it opens, the light is green.", gap: 0.8, do: (s) => { s.show("key"); s.on("key", "shake"); s.on("green", "hot"); s.send([G, [548, 158]], { t: "OK", fill: "#c9f2d6", wait: 1600, ms: 1100 }); } },
        ] },
      { name: "The team talks", draw: (d) => `${hall(d)}${d.who("somnath", 92, 262, 1.1)}${d.who("ratnakar", 244, 262, 1.1)}${d.who("urvashi", 396, 262, 1.1)}${d.who("kalindi", 548, 262, 1.1)}${d.table()}
          ${d.g("watch", 244, 350, `<circle r="20" fill="#fffaf0" stroke="#56657a" stroke-width="6"/><path d="M0 0V-12M0 0L9 5" stroke="#22303c" stroke-width="3"/>`, { c: "h" })}
          ${d.num("n", 396, 80, "10 x", "seat K12")}${d.g("drop", 0, 0, croc(d, "croc", 320, 346, 0.9), { c: "h" })}`,
        lines: [
          { by: "somnath", say: "Somebody has stolen the key from a phone!", gap: 0.7, do: (s) => s.look("somnath", 1.5) },
          { by: "ratnakar", say: "Please count. How often did seat K twelve come in?", cap: "Please count. How often did K12 come in?", gap: 0.6, do: (s) => { s.show("watch"); s.cam(260, 270, 1.45); } },
          { by: "urvashi", say: "We don't count that. Wait... ten times!", gap: 0.9, do: (s) => { s.hide("watch"); s.cam(); s.show("n"); } },
          { by: "kalindi", say: "And who looks at used tickets, please?", gap: 0.7, do: (s) => { s.hide("n"); s.look("kalindi", 1.5); } },
          { by: "urvashi", say: "Well. The crocodile did.", gap: 1, do: (s) => { s.cam(340, 260, 1.3); s.show("drop"); s.move("crocj", 0, 9); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 42, "19:42, and the play starts at 20:00"),
        lines: [
          { say: "Now you. The play starts in eighteen minutes, and it's getting dark. What do you do first?", cap: "Now you. The play starts in 18 minutes, and it's getting dark. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Stop the entry, and compare each identity card with the list of buyers" },
            { l: "B", t: "Give all gates one shared list of sold and used tickets, and find free seats for the people in the hall" },
            { l: "C", t: "Change the secret key at once, and send it to all scanners" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It might find the right buyers. But it takes hours, and most tickets were bought for friends. B is better: one shared list for all gates. And the people in the hall get free seats.",
            B: { say: "Good choice! It takes nine minutes. Each ticket now opens a gate once. And two hundred and twenty seats are free, so everybody can sit down.", cap: "Good choice! It takes 9 minutes. Each ticket opens a gate once. And 220 seats are free." },
            C: "Then all real tickets on their way would see red. And a copy is a real code, so a new key can't tell them apart. B is better: one shared list for all gates. And the people in the hall get free seats." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#1f2b52"/><path d="M0 320H640V400H0Z" fill="#2b3a68"/>
          ${d.g("gatebox", 0, 0, gate(d, 530) + glow(d, "light", 530, 138))}
          ${d.g("fan", 130, 220, Array.from({ length: 10 }, (_, k) => `<g transform="rotate(${(k - 4.500) * 9} 0 90)"><rect x="-46" y="-36" width="92" height="64" rx="7" fill="#fff6dd" stroke="#c9973a" stroke-width="3"/></g>`).join(""), { c: "h" })}
          ${ticket(d, "one", 130, 220, "K12", "")}${ticket(d, "c13", 250, 220, "C13")}${ticket(d, "c14", 250, 220, "C14")}
          ${d.g("big", 0, 0, croc(d, "croc", 290, 210, 1.7) + d.g("moon", 440, 232, `<rect x="-44" y="-28" width="88" height="56" rx="7" fill="#fff6dd" stroke="#c9973a" stroke-width="3"/><path d="M8 -16A18 18 0 1 0 8 16A24 24 0 0 1 8 -16Z" fill="#1f2b52"/>`, { c: "h slow" }), { c: "h" })}
          ${d.g("old", 0, 0, d.who("urvashi", 450, 262, 1.3) + keeper(d, "keeper", 180, 262, 1.3) + croc(d, "belt", 186, 340, 0.45) + d.table(344), { c: "h" })}
          ${d.rule("Unreadable isn't genuine.", "And genuine isn't unused.")}`,
        lines: [
          { say: "A copy of a real ticket opens like the real one. The gate never remembers.", gap: 0.6, do: (s) => { s.hide("one"); s.show("fan"); Array.from({ length: 10 }, (_, k) => s.send([[130, 220], [530, 220]], { t: "K12 ✓", fill: k % 2 ? "#c9f2d6" : "#fff6dd", wait: k * 450, ms: 1300 })); } },
          { say: "Forty-one other codes were changed, for other seats. The gate didn't notice.", cap: "41 other codes were changed, for other seats. The gate didn't notice.", gap: 0.8, do: (s) => { s.hide("fan", "one"); s.show("c13"); s.hide("c13"); s.show("c14"); s.on("light", "hop"); } },
          { say: "And the crocodile? For thirty-one years, it bit a small moon into every used ticket.", cap: "And the crocodile? For 31 years, it bit a small moon into every used ticket.", gap: 0.8, do: (s) => { s.hide("c14", "gatebox"); s.show("big", "moon"); s.move("crocj", 0, 12); s.move("moon", 30, 80); } },
          { by: "urvashi", say: "We thought it was only the doorkeeper's habit.", gap: 0.9, do: (s) => { s.hide("big"); s.show("old"); } },
          { say: "Unreadable isn't genuine. And genuine isn't unused.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.g("moon", 396, 204, `<path d="M6 -12A13 13 0 1 0 6 12A17 17 0 0 1 6 -12Z" fill="#ffe9a8"/>`, { c: "h" })}${d.then("Before: 212", "Now: 0", 355)}${d.sign("price", 250, 355, "0.8 → 1.1 seconds", { fill: "#ffd54a", size: 23 })}${d.sign("card", 470, 355, "Re-entry", { fill: "#c9f2d6", size: 23 })}`, { used: [3, 3, "Used list", "", { c: "h" }] }),
        lines: [
          { say: "Now the office signs every ticket. If one letter changes, the gate says no.", gap: 0.6, do: (s) => { s.send([O, V, G], { t: "K12 ✍", fill: "#fff6dd", ms: 1200 }); s.send([O, V, G], { t: "K13 ✍", fill: "#ffb3b5", wait: 3600, ms: 1100, stop: true }); } },
          { say: "And all gates share one list. Each ticket opens a gate once.", gap: 0.6, do: (s) => { s.show("used"); s.send([G, [396, 246]], { t: "☾", fill: "#ffe9a8", wait: 900, ms: 1300 }); } },
          { say: "Nine evenings later, nobody stands without a seat.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: a scan takes a little longer. And tea in the break needs a card to come back.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price", "card"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "From us? Unchanged? Unused?", "What did the old thing do?", "The crocodile is back", croc(d, "croc", 108, 240, 0.8, `<rect x="-6" y="20" width="96" height="40" rx="6" fill="#c9f2d6" stroke="#2f7d57" stroke-width="2"/>${d.text(42, 47, "Re-entry", { size: 19, w: 800 })}`) + d.g("bite", 186, 272, `<path d="M4 -9A10 10 0 1 0 4 9A13 13 0 0 1 4 -9Z" fill="#f6e7cf"/>`, { c: "h" })),
        lines: [
          { by: "damayanti", say: "Ask three things. Is it from us? Is it unchanged? Is it unused?", gap: 0.7, do: (s) => s.show("l1") },
          { say: "And before you replace something old, ask what it does.", gap: 0.7, do: (s) => s.show("l2") },
          { say: "The crocodile is back at work. It bites the cards, better than ever.", gap: 0.8, do: (s) => { s.show("l3", "bite"); s.move("crocj", 0, 10); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.05) },
        ] },
    ],
  };
})();
