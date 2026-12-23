/* The film of Case 12 of The Security Case Files: the flying bed and the polite sign */
(() => {
  const T = window.LabFilm.team;
  const cabin = (d, id, x, y, col) => d.g(id, x, y, `<path d="M0 0v22" stroke="#39434f" stroke-width="5"/><circle cy="52" r="32" fill="${col}"/><rect x="-22" y="38" width="44" height="22" rx="10" fill="#e9f5fa"/>`);
  const flowers = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-30 0h60l-8 30h-44z" fill="#a8743f"/>${[[-22, -6, "#e2703a"], [-6, -16, "#f2c14e"], [10, -8, "#d25b7a"], [24, -4, "#e2703a"], [2, -2, "#8c5fb0"]].map(([a, b, c]) => `<circle cx="${a}" cy="${b}" r="10" fill="${c}"/><circle cx="${a}" cy="${b}" r="3" fill="#fff3c9"/>`).join("")}</g>`;
  const river = `<rect width="640" height="400" fill="#f6dcc4"/><circle cx="520" cy="70" r="36" fill="#fff0c2"/><path d="M0 190Q120 130 260 186T640 170V400H0Z" fill="#b9c9a8"/><path d="M0 250H640V400H0Z" fill="#8fbcd0"/><g stroke="#ffffff77" stroke-width="4" stroke-linecap="round">${[[60, 290], [190, 340], [330, 280], [470, 360], [560, 300], [260, 384]].map(([x, y]) => `<path d="M${x} ${y}h44"/>`).join("")}</g><path d="M0 74L640 112" stroke="#39434f" stroke-width="4"/>`;
  const guest = (x, col) => `<circle cx="${x}" cy="-44" r="12" fill="#a96b3d"/><path d="M${x - 15} 0q0 -32 15 -32t15 32z" fill="${col}"/>`;
  const tuba = `<g stroke="#e8b83a" stroke-width="8" fill="none" stroke-linecap="round"><path d="M12 -20q22 8 22 -20v-18"/></g><path d="M22 -74h24l-8 20h-8z" fill="#e8b83a"/>`;
  const station = (d) => `<rect width="640" height="400" fill="#efe0cc"/><path d="M0 250H640V400H0Z" fill="#cfae8c"/><rect x="190" y="34" width="260" height="150" rx="10" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="8"/><path d="M194 150h252v30H194z" fill="#8fbcd0"/><path d="M194 62L446 78" stroke="#39434f" stroke-width="3"/>`;
  const radio = (x, y) => `<rect x="${x}" y="${y}" width="22" height="40" rx="5" fill="#2d3846"/><path d="M${x + 6} ${y}v-18" stroke="#2d3846" stroke-width="4"/>`;
  // The wooden elephant, x, y = between its feet
  const ele = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-52 -18v18h18v-20M-6 -20v20h18v-20M22 -20v20h18v-24" fill="#9a6432"/><ellipse cx="-8" cy="-44" rx="52" ry="34" fill="#b57b43"/><circle cx="40" cy="-64" r="28" fill="#b57b43"/><path d="M58 -66q28 6 20 40q-4 12 -14 4" stroke="#b57b43" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M26 -82q-26 4 -12 40q16 6 24 -12z" fill="#9a6432"/><path d="M42 -70q6 -6 12 0" stroke="#2d1c0e" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M48 -50q10 6 16 0" stroke="#2d1c0e" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-58 -50q-14 8 -8 24" stroke="#9a6432" stroke-width="6" fill="none"/>`, { s, c });
  const garland = (x, y) => `<g transform="translate(${x} ${y})">${Array.from({ length: 11 }, (_, k) => `<circle cx="${-45 + k * 9}" cy="${Math.round(22 * Math.sin((k / 10) * Math.PI))}" r="7" fill="${k % 2 ? "#f2a33a" : "#e2703a"}"/>`).join("")}</g>`;
  const oldKey = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-12 -26q12 -18 24 0" stroke="#e8e2d6" stroke-width="3" fill="none"/><g stroke="#1d1a19" stroke-width="9" fill="none" stroke-linecap="round"><circle cy="-10" r="16"/><path d="M0 8v56M0 48h18M0 63h14"/></g>`, { c });

  window.LabFilm.films["lock-c12"] = {
    title: "The flying bed and the polite sign",
    cast: { ...T },
    scenes: [
      { name: "The flying bed", draw: (d) => `${river}${cabin(d, "c1", 140, 82, "#e2703a")}${cabin(d, "c2", 300, 92, "#4cc3b0")}${cabin(d, "c3", 440, 100, "#8c5fb0")}
          <path d="M0 330H172V400H0Z" fill="#a8743f"/><path d="M14 330V236H150V330" fill="#f3e2c4"/><path d="M4 236L82 196L160 236Z" fill="#c0533a"/>${flowers(40, 320)}${flowers(130, 320)}
          <path d="M430 340H640V400H430Z" fill="#a8743f"/><g transform="translate(0 340)">${guest(466, "#7d5a94")}${guest(506, "#4f7a55")}${guest(556, "#a6583c")}<g transform="translate(556 0)">${tuba}</g></g>
          ${d.g("welcome", 82, 270, `<rect x="-60" y="-24" width="120" height="44" rx="8" fill="#fff"/>${d.text(0, 7, "Welcome", { size: 24, w: 800, fill: "#1d7a45" })}`)}
          ${d.sign("closed", 200, 270, ["Closed today.", "Please go home"], { size: 27 })}${d.g("tt", 0, 0, `<rect x="112" y="294" width="416" height="100" rx="14" fill="#2b2350" fill-opacity=".9"/>${d.title("The flying bed", "and the polite sign", 336)}`)}`,
        lines: [
          { say: "A new ropeway floats over the river. Its name means the flying bed, from the fairy tales.", gap: 0.6, do: (s) => ["c1", "c2", "c3"].forEach((c, k) => { const e = document.querySelector(`.fl-stage [data-id="${c}"]`); if (e) e.classList.add("slow"); s.move(c, 90, 5); }) },
          { say: "Today, three hundred guests may try it. Then the music stops.", cap: "Today, 300 guests may try it. Then the music stops.", gap: 0.9, do: (s) => { s.hide("tt", "welcome"); s.show("closed"); s.cam(230, 250, 1.2); } },
        ] },
      { name: "Nobody pressed it", draw: (d) => `${station(d)}${cabin(d, "c1", 250, 66, "#e2703a")}${d.g("walk", 340, 180, `<g transform="scale(.8)">${guest(-30, "#7d5a94")}${guest(10, "#4f7a55")}${guest(56, "#a6583c")}<g transform="translate(56 0)">${tuba}</g></g>`)}
          ${d.who("indumati", 320, 270, 1.3)}<path d="M284 172q36 -44 72 0z" fill="#f2c14e"/><path d="M278 174h84" stroke="#d9a62e" stroke-width="8" stroke-linecap="round"/>${d.g("radio", 0, 0, radio(372, 262))}${flowers(60, 300)}${flowers(580, 300)}${d.table(326)}
          ${[[92, 80], [548, 80], [92, 180], [548, 180]].map(([x, y], k) => d.bubble("n" + k, x, y, "Nobody", { c: "h" })).join("")}
          ${d.g("list", 530, 196, `<rect x="-78" y="-112" width="156" height="226" rx="6" fill="#fffdf6" stroke="#c9a86a" stroke-width="3"/>${d.text(0, -78, "34 weak points", { size: 17, w: 800 })}${Array.from({ length: 9 }, (_, k) => `<path d="M-56 ${-52 + k * 18}h${80 + (k * 29) % 34}" stroke="#b8c2cc" stroke-width="5" stroke-linecap="round"/>`).join("")}`, { c: "h" })}`,
        lines: [
          { say: "The cabins are fine. But people believe a sign. The tuba goes home last.", gap: 0.6, do: (s) => { const e = document.querySelector('.fl-stage [data-id="walk"]'); if (e) e.classList.add("slow"); s.move("walk", 70, 0); s.cam(320, 130, 1.3); } },
          { by: "indumati", say: "Who pressed that?", gap: 0.8, do: (s) => { s.cam(330, 230, 1.45); s.move("radio", -16, -30); } },
          { say: "Four stations answer: nobody.", gap: 0.8, do: (s) => { s.cam(); s.show("n0", "n1", "n2", "n3"); } },
          { by: "indumati", say: "We open in nineteen days. I have a list of thirty-four weak points, and time for six repairs.", cap: "We open in 19 days. I have a list of 34 weak points, and time for 6 repairs.", gap: 0.7, do: (s) => { s.hide("n0", "n1", "n2", "n3"); s.show("list"); s.cam(400, 220, 1.15); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e6dccd"/><path d="M0 330H640V400H0Z" fill="#cdbca3"/><rect x="200" y="24" width="220" height="352" rx="8" fill="#fffdf6" stroke="#c9a86a" stroke-width="3"/>${d.text(310, 62, "34 weak points", { size: 22, w: 800 })}
          ${Array.from({ length: 10 }, (_, k) => `<circle cx="228" cy="${90 + k * 21}" r="5" fill="#c0533a"/><path d="M244 ${90 + k * 21}h${96 + (k * 41) % 60}" stroke="#b8c2cc" stroke-width="6" stroke-linecap="round"/>`).join("")}
          ${d.g("glass", 500, 110, `<circle r="48" fill="#bfe6f055" stroke="#5f6b78" stroke-width="10"/><path d="M34 36l42 46" stroke="#7a4b2a" stroke-width="16" stroke-linecap="round"/>`)}${d.g("q", 310, 356, d.text(0, 0, "?", { size: 60, w: 800, fill: "#b0552f" }), { c: "h" })}`,
        lines: [
          { say: "Good people worked on this list for three weeks.", gap: 0.5, do: (s) => s.move("glass", -170, 90) },
          { say: "But today's trouble isn't on it. Why not?", gap: 1, do: (s) => { s.move("glass", -190, 230); s.show("q"); s.cam(320, 290, 1.3); } },
        ] },
      { name: "How the signs work", draw: (d) => d.system({ st: [1, 2, "Staff", "👤"], cd: [2, 2, "Card door", "🚪"], sc: [3, 2, "Screens", "🖥️"], sv: [4, 2, "Sign server"], sg: [4, 3.6, "Signs", "🪧"] }, ["st>cd", "cd>sc", "sc>sv", "sv>sg"],
          [1, 2, 3].map((k) => d.g("t" + k, 92 + k * 152, 108, d.text(0, 0, "✔", { size: 34, w: 800, fill: "#8df5b4" }), { c: "h" })).join(""), d.grid("#3c6a94")),
        lines: [
          { say: "This is the drawing. Staff open a door with a card, and sit down at a screen.", gap: 0.5, do: (s) => { s.go("st", "cd", { t: "card" }); s.go("cd", "sc", { t: "card", wait: 1500 }); } },
          { say: "The screen talks to the sign server, and the server talks to all signs.", gap: 0.5, do: (s) => { s.go("sc", "sv", { t: "text", fill: "#7fe0b0" }); s.go("sv", "sg", { t: "text", fill: "#7fe0b0", wait: 1500 }); } },
          { say: "A locked door, a card, a password. It looks good.", gap: 0.9, do: (s) => s.show("t1", "t2", "t3") },
        ] },
      { name: "The team", draw: (d) => `${d.tala()}${d.g("dig", 576, 214, d.who("digambar", 0, 0, 0.62) + `<ellipse cx="-24" cy="32" rx="26" ry="6" fill="#c9d1da"/>`)}${d.who("trivikram", 96, 262, 1.1)}${d.who("indumati", 228, 262, 1.1)}${d.who("padmaja", 360, 262, 1.1)}${d.who("somnath", 488, 262, 1.1)}${d.table()}${d.cups(150, 290, 420)}
          ${d.sign("acct", 320, 62, "Account: maintenance", { size: 24, fill: "#ffd54a" })}
          ${d.g("photo", 320, 86, `<rect x="-110" y="-74" width="220" height="148" rx="6" fill="#fffdf6"/><rect x="-98" y="-62" width="196" height="124" fill="#cfe3ee"/>${[-70, -35, 0, 35, 70].map((x, k) => `<circle cx="${x}" cy="-10" r="14" fill="#b97a4b"/><path d="M${x - 18} 38q0 -34 18 -34t18 34z" fill="${["#7d5a94", "#4f7a55", "#a6583c", "#3d6f8e", "#b0812f"][k]}"/><path d="M${x - 6} -6q6 7 12 0" stroke="#3a1408" stroke-width="2.5" fill="none"/>`).join("")}<ellipse cx="0" cy="48" rx="56" ry="10" fill="#fff"/>${[-30, -12, 6, 24].map((x) => `<circle cx="${x + 3}" cy="44" r="8" fill="#f2c14e"/>`).join("")}`, { c: "h" })}
          ${d.g("back", 400, 334, `<rect x="-70" y="-22" width="140" height="76" rx="4" fill="#fffdf6" stroke="#c9a86a" stroke-width="3"/>${d.text(0, 22, "(empty)", { size: 18, w: 700, fill: "#8a6a3a" })}`, { c: "h" })}`,
        lines: [
          { by: "trivikram", say: "The change came from an account called \"maintenance\". Who's that?", gap: 0.6, do: (s) => { s.show("acct"); s.cam(220, 180, 1.2); } },
          { by: "indumati", say: "That's... everybody. Five people.", gap: 0.7, do: (s) => s.cam(228, 225, 1.45) },
          { by: "padmaja", say: "And which of the five was it?", gap: 0.6, do: (s) => s.cam(360, 225, 1.45) },
          { by: "indumati", say: "All five were eating sweets. I have a photo.", gap: 0.8, do: (s) => { s.hide("acct"); s.show("photo"); s.cam(300, 170, 1.15); } },
          { by: "somnath", say: "Can I ask something? What is not on the list?", gap: 1, do: (s) => { s.hide("photo"); s.show("back"); s.cam(440, 250, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 0, "14:00, and in 19 days it opens"),
        lines: [
          { say: "Now you. Thirty-four weak points, and time for six repairs. What do you do first?", cap: "Now you. 34 weak points, and time for 6 repairs. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Walk the real way today with the people who work there, correct the drawing, then choose the six" },
            { l: "B", t: "Begin at once with the six points that have the highest marks" },
            { l: "C", t: "Move the opening day, until all 34 points are closed" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! It costs one day of nineteen. But you see what isn't on the list at all.", cap: "Good choice! It costs 1 day of 19. But you see what isn't on the list at all." },
            B: "The marks only compare the points on the list. What closed the ropeway today would still be there. A is better: walk the real way first, then choose the six.",
            C: "It sounds responsible. But today's cause isn't one of the points. And no system ever opens with zero open points. A is better: walk the real way first, then choose the six." } },
        ] },
      { name: "The cause", draw: (d) => `${station(d)}<rect x="36" y="90" width="120" height="236" fill="#4a3a32"/><path d="M36 90l-26 18v236l26 -18z" fill="#a8743f"/><rect x="36" y="90" width="120" height="236" fill="none" stroke="#7a4b2a" stroke-width="8"/>
          <rect x="166" y="190" width="28" height="44" rx="6" fill="#2d3846"/><circle cx="180" cy="202" r="6" fill="#35c46a" class="fl-lamp"/>
          <path d="M340 300h250v14H340zM356 314v60h14v-60zM562 314v60h14v-60z" fill="#8a5a35"/>
          ${d.g("tab", 462, 300, `<rect x="-86" y="-12" width="172" height="24" rx="7" fill="#23282f"/><rect x="-66" y="-9" width="132" height="18" rx="4" fill="#cfe8ff"/>${d.text(0, 5, "Send to all", { size: 15, w: 800, fill: "#b0332b" })}`, { c: "h" })}
          ${d.g("el", 455, 298, `${ele(d, "body", 0, 0, 1.35)}${garland(22, -66)}${flowers(-78, -26)}${flowers(100, -26)}`, { c: "h" })}
          ${d.g("eve", 0, 0, `${d.tala("#e8a37a")}${d.table()}${d.who("damayanti", 130, 262, 1.3)}<rect x="256" y="96" width="368" height="236" rx="12" fill="#2d3846"/><rect x="266" y="106" width="348" height="216" rx="8" fill="#d9e4ec"/>
            <rect x="300" y="128" width="96" height="194" fill="#8a5a35"/><rect x="312" y="140" width="72" height="182" fill="#f3e2c4"/>
            ${d.g("tray", 450, 0, `${d.who("digambar", 0, 262, 1)}${[-58, -40, 34, 52].map((x) => `<path d="M${x} 262h16l-2 22h-12z" fill="#fff"/><path d="M${x + 2} 270h12l-1 12h-10z" fill="#b8732f"/>`).join("")}<circle cx="-42" cy="290" r="10" fill="#8f5630"/><circle cx="42" cy="290" r="10" fill="#8f5630"/>`)}
            <path d="M614 236Q570 250 530 232" stroke="#46698a" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="526" cy="231" r="11" fill="#a96b3d"/>
            ${d.g("cnt", 555, 140, `<rect x="-52" y="-22" width="104" height="36" rx="8" fill="#fff"/>${d.text(0, 3, "Case 1", { size: 19, w: 800, id: "case" })}`)}`, { c: "h" })}
          ${d.rule("We guarded what was in the drawing.", "We forgot what we trusted.").replace(/font-size="30"/g, 'font-size="28"')}`,
        lines: [
          { say: "They walk the real way, with the drawing in their hands. The locked door is open.", gap: 0.6, do: (s) => s.cam(150, 210, 1.4) },
          { say: "On a table stands the door stop: a wooden elephant. Somebody kind gave it flowers.", gap: 0.9, do: (s) => { s.show("el"); s.cam(455, 250, 1.35); } },
          { say: "And put it down on a tablet, signed in for all signs. The elephant pressed the button!", gap: 1, do: (s) => { s.show("tab"); s.move("el", 0, -16); setTimeout(() => s.move("el", 0, -4), 1500); } },
          { by: "damayanti", say: "That evening, I watched the film of our own door.", gap: 0.6, do: (s) => { s.cam(); s.show("eve"); } },
          { say: "Eleven cases. Each time, Digambar walks in with tea. And each time, one of us holds the door.", gap: 0.6, do: (s) => { s.cam(420, 215, 1.2); for (let k = 2; k <= 11; k++) setTimeout(() => s.set("case", "Case " + k), (k - 1) * 420); } },
          { say: "He did nothing wrong. But none of us had ever asked.", gap: 0.8, do: (s) => { s.set("case", "Case 11"); s.cam(450, 215, 1.6); } },
          { say: "We guarded what was in the drawing. We forgot what we trusted.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ st: [1, 2, "Staff", "👤"], cd: [2, 2, "Card door", "🚪"], sc: [3, 2, "Screens", "🖥️"], sv: [4, 2, "Sign server"], sg: [4, 3.6, "Signs", "🪧"], tb: [3, 3.6, "Tablet", "", { c: "h", fill: "#ffd54a" }] }, ["st>cd", "cd>sc", "sc>sv", "sv>sg", "tb>sv"],
          `${ele(d, "mini", 372, 285, 0.4, "h")}${d.sign("new", 150, 330, "+ 7 new points", { size: 23, fill: "#ffd54a" })}${d.g("h1", 396, 108, d.text(0, 0, "✋ yes", { size: 20, w: 800, fill: "#fff" }), { c: "h" })}${d.g("h2", 396, 210, d.text(0, 0, "✋ yes", { size: 20, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.then("Before: anybody", "Now: 2 people together", 372)}${d.sign("date", 160, 330, "4 open, with a date", { size: 23 })}`, d.grid("#3c6a94")),
        lines: [
          { say: "The walk finds seven new points. Now they're in the drawing.", cap: "The walk finds 7 new points. Now they're in the drawing.", gap: 0.5, do: (s) => { s.show("tb", "mini", "new"); } },
          { say: "Everybody has their own account. Two people must press the big button together.", gap: 0.5, do: (s) => { s.hide("new"); s.show("h1", "h2"); s.go("sc", "sv", { t: "yes", fill: "#7fe0b0", wait: 500 }); s.go("sc", "sv", { t: "yes", fill: "#7fe0b0", wait: 1300 }); } },
          { say: "Who can change all signs? Before, anybody who walks past, also an elephant.", gap: 0.8, do: (s) => { s.hide("h1", "h2"); s.show("before", "after"); } },
          { say: "The price: codes and closed doors cost each technician fifteen minutes a day. And four points stay open, with a date.", cap: "The price: codes and closed doors cost each technician 15 minutes a day. And 4 points stay open, with a date.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("date"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "Know whom you trust", "What isn't on the list?", "Walk the real way, every year",
          `<rect x="28" y="84" width="160" height="120" rx="8" fill="#96643c"/>${[0, 1, 2].map((k) => `<circle cx="${58 + k * 50}" cy="104" r="5" fill="#f1cf6a"/>`).join("")}<g stroke="#f1cf6a" stroke-width="5" fill="none"><circle cx="58" cy="122" r="9"/><path d="M58 131v30h9"/><circle cx="158" cy="122" r="9"/><path d="M158 131v30h9"/></g>
          ${ele(d, "el", 74, 316, 0.85)}${d.g("dig", 168, 318, d.who("digambar", 0, 0, 0.6), { c: "h" })}
          ${d.g("new", 108, 136, `<circle cy="-10" r="11" fill="none" stroke="#e8eef4" stroke-width="6"/><path d="M0 2v32h11M0 24h8" stroke="#e8eef4" stroke-width="6" fill="none"/>`, { c: "h" })}${oldKey(d, "old", 170, 250)}
          ${d.g("tag", 108, 222, `<rect x="-82" y="-18" width="164" height="34" rx="7" fill="#fff" stroke="#8a5a35" stroke-width="2"/>${d.text(0, 5, "That's only Digambar", { size: 15, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "trivikram", say: "Digambar, here's your own key. Front door only. Because now we know that we trust you.", gap: 0.6, do: (s) => s.show("dig", "new", "l1") },
          { by: "digambar", say: "That's very kind. But I've got one. It opens everything.", gap: 1, do: (s) => { s.hide("new"); s.show("old"); s.move("old", -62, -114); } },
          { say: "He's had it since nineteen ninety-eight. It was never on any list.", cap: "He's had it since 1998. It was never on any list.", gap: 0.9, do: (s) => s.show("tag", "l2") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.show("l3") },
        ] },
    ],
  };
})();
