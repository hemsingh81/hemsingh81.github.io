/* The interview film sre-interview-tier3-q48: the tap that dripped for three days */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const panel = (d, a, b) => `<rect x="70" y="10" width="500" height="104" rx="18" fill="#fff8ea"/>${d.title(a, b, 54).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}`;
  const tin = (d, id, x, y, extra = "", c = "") => d.g(id, x, y, `<path d="M-24 -26H24L19 26H-19Z" fill="#b9c4cc" stroke="#6d7c88" stroke-width="3"/><ellipse cy="-26" rx="24" ry="7" fill="#7fbbe0" stroke="#6d7c88" stroke-width="3"/><path d="M23 -14q22 4 -3 24" fill="none" stroke="#6d7c88" stroke-width="6"/>${extra}`, { c });
  const tap = (x, y) => `<g transform="translate(${x} ${y})"><path d="M90 0H20Q0 0 0 20V38" fill="none" stroke="#8fa0ad" stroke-width="22" stroke-linejoin="round"/><path d="M-15 36H15V48H-15Z" fill="#6d7c88"/><path d="M42 -10V-32M22 -34H62" stroke="#c0604a" stroke-width="10" stroke-linecap="round"/></g>`;
  const drip = `<path d="M0 -13C7 -3 10 2 10 6A10 10 0 0 1 -10 6C-10 2 -7 -3 0 -13Z" fill="#4f9fd0"/>`;
  const bell = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<path d="M-18 14Q-15 -20 0 -20Q15 -20 18 14Z" fill="#ffd54a" stroke="#a87a1e" stroke-width="2"/><rect x="-22" y="12" width="44" height="7" rx="3" fill="#e8b23d"/><circle cy="24" r="5" fill="#e8b23d"/>`, { c, s });
  const pipe = (d, id, y, w, col = "#8fc1ff", c = "h") => d.g(id, 0, 0, `<path d="M316 158C390 158 400 ${y} 478 ${y}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`, { c });
  const partners = { shops: [1, 2, "Shops", "🏪", { c: "h" }], pp: [2, 2, "PulsePay", "", { c: "h" }], p1: [4, 1, "Partner 1", "", { c: "h" }], p2: [4, 2, "Partner 2", "", { c: "h" }], p3: [4, 3, "Partner 3", "", { c: "h" }] };

  window.LabFilm.films["sre-interview-tier3-q48"] = { title: "The tap that drips for three days", cast: { ...T },
    scenes: [
      { name: "The tap", draw: (d) => `${d.room("#f3dfc0", "#d6b388", { sky: "" })}<g stroke="#0001" stroke-width="2">${[150, 190, 230].map((y) => `<path d="M0 ${y}H640"/>`).join("")}</g>
          <rect x="44" y="134" width="130" height="112" rx="6" fill="#f3a56a" stroke="#7a4b2a" stroke-width="8"/><circle cx="110" cy="200" r="22" fill="#ffe09a"/>
          ${d.g("night", 109, 190, `<rect x="-61" y="-52" width="122" height="104" fill="#2b3160"/><circle cx="14" cy="-8" r="18" fill="#ffe9b0"/><circle cx="6" cy="-13" r="16" fill="#2b3160"/>`, { c: "h" })}<path d="M109 134V246M44 190H174" stroke="#7a4b2a" stroke-width="4"/>
          ${tap(360, 180)}<path d="M0 340H640V400H0Z" fill="#a8743f"/><rect x="280" y="326" width="170" height="14" rx="6" fill="#8a5a35"/>
          ${tin(d, "cup", 360, 312)}${d.g("drop", 360, 244, drip)}
          ${d.g("plop", 446, 282, d.text(0, 0, "plop", { size: 30, w: 800, fill: "#2a6f97" }), { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("day" + k, 500 + k * 46, 200, `<circle r="20" fill="#2b3160"/>${d.text(0, 7, String(k + 1), { size: 20, w: 800, fill: "#ffe9b0" })}`, { c: "h" })).join("")}
          ${panel(d, "The tap that drips", "for three days")}`,
        lines: [
          { say: "Plop. Plop. A tap drips for three days, and nobody hears it.", gap: 0.8, do: (s) => { s.move("drop", 0, 40); s.show("plop", "night", "day0", "day1", "day2"); } },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${tin(d, "cup", 520, 304)}${d.sign("q", 320, 60, "2% of some payments", { size: 24 })}${d.g("look", 320, 100, `<circle r="80" fill="#fff" stroke="#bcaec6" stroke-width="5"/><ellipse rx="58" ry="52" fill="#b9c4cc"/><ellipse rx="48" ry="42" fill="#7fbbe0"/>${[[-20, -14], [12, -20], [22, 10], [-8, 18], [-26, 8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#4f9fd0"/>`).join("")}<circle cx="6" cy="0" r="9" fill="#e07a5f"/>`, { c: "h" })}`),
        lines: [
          { by: "madhavi", say: "For three days, two percent of some payments failed. And nobody noticed. How can that happen?", cap: "For three days, 2% of some payments failed. And nobody noticed. How can that happen?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.12); s.show("q"); } },
          { by: "tanay", say: "Our tap at home drips too. I put a cup under it. Problem solved!", gap: 0.8, do: (s) => { s.hide("q"); s.cam(440, 240, 1.3); s.move("cup", -6, -26, 1.15); } },
          { by: "madhavi", say: "Is it? Let's look into the cup.", gap: 0.8, do: (s) => { s.cam(); s.show("look"); } },
        ] },
      { name: "The green board", draw: (d) => `${d.room("#e6ece4", "#c3cbb8", { sky: "#cfe8f5" })}
          ${d.g("board", 152, 112, `<rect x="-124" y="-66" width="248" height="132" rx="10" fill="#bfe3c4" stroke="#6a9a74" stroke-width="7"/>${d.text(0, -14, "All payments", { size: 27, w: 800 })}${d.text(0, 30, "99.9% fine", { size: 34, w: 800, fill: "#2f7d57" })}`)}
          ${d.g("name", 362, 36, `<rect x="-70" y="-22" width="140" height="44" rx="10" fill="#fff"/>${d.text(0, 8, "PulsePay", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.who("chitralekha", 540, 254, 1.15)}${d.g("cust", 0, 0, d.person("cu", 330, 252, { style: "short", hair: "#2a211d", cloth: "#d08a3e", skin: "#b97a4b", s: 1.15 }) + `<rect x="344" y="284" width="52" height="34" rx="5" fill="#46698a"/><path d="M344 294h52" stroke="#ffd54a" stroke-width="6"/>`, { c: "h" })}${d.table(316)}<g transform="translate(500 340)"><path d="M0 0h24l-3 26h-18z" fill="#fff"/><path d="M3 6h18l-1 8h-16z" fill="#a85f2c"/></g>
          ${d.g("pos", 232, 338, `<rect x="-58" y="-40" width="116" height="92" rx="10" fill="#39434f"/><rect x="-48" y="-32" width="96" height="44" rx="4" fill="#dff0e4"/>${[-30, 0, 30].map((x) => `<circle cx="${x}" cy="30" r="7" fill="#aab4bf"/>`).join("")}`, { c: "h" })}
          ${d.g("no", 232, 328, `<rect x="-48" y="-22" width="96" height="44" rx="4" fill="#ffd9a8"/>${d.text(0, -2, "Not", { size: 17, w: 800 })}${d.text(0, 16, "possible", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("who", 330, 98, `<circle r="30" fill="#fff"/>${d.text(0, 13, "?", { size: 38, w: 800, fill: "#a8481f" })}`, { c: "h" })}`,
        lines: [
          { say: "We're at PulsePay. Shops use it for card payments.", gap: 0.4, do: (s) => { s.show("name", "pos"); } },
          { by: "chitralekha", say: "My board is green. What a lovely, boring week!", gap: 0.8, do: (s) => { s.cam(340, 160, 1.12); } },
          { say: "But now and then, a good card doesn't work. The customer goes red.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.05); s.show("cust", "no"); } },
          { say: "The board says that all is fine. The customer says no. Who's right?", gap: 0.8, do: (s) => { s.cam(); s.show("who"); } },
        ] },
      { name: "How a payment works", draw: (d) => d.system(partners, ["shops>pp"], `
          ${[1, 2, 3].map((k) => d.wire("w" + k, 316, 158, 478, 70 + (k - 1) * 88, "h")).join("")}
          ${pipe(d, "a", 70, 14)}${pipe(d, "b", 158, 14)}${pipe(d, "c", 246, 5, "#ffd54a")}
          ${d.g("five", 394, 242, d.text(0, 0, "5%", { size: 30, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.g("total", 397, 156, `<ellipse rx="56" ry="120" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="10 8"/>${d.text(0, -128, "Total", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("al", 244, 280, `<rect x="-62" y="-26" width="124" height="52" rx="12" fill="#f4f7fb"/>${d.text(12, 7, "Alarm", { size: 19, w: 700 })}${d.text(-38, 8, "🔔", { size: 20 })}`, { c: "h" })}
          ${d.sign("lim", 244, 350, "Allowed: 1 in 1,000", { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { say: "A payment comes from a shop. A partner takes it to the bank.", gap: 0.4, do: (s) => { s.show("shops", "pp", "p1", "p2", "p3", "w1", "w2", "w3"); s.send([[92, 158], [244, 158], [548, 70]], { t: "pay", wait: 1000 }); } },
          { say: "It's like water pipes. One small pipe has only five of a hundred payments.", cap: "It's like water pipes. One small pipe has only 5% of the payments.", gap: 0.4, do: (s) => { s.hide("w1", "w2", "w3"); s.show("a", "b", "c", "five"); } },
          { say: "The alarm looks at all the water together.", gap: 0.4, do: (s) => { s.show("al", "total"); } },
          { say: "One failed payment in a thousand is allowed. With many more, it wakes somebody up.", cap: "1 in 1,000 failed payments is allowed. With many more, it wakes somebody up.", gap: 0.8, do: (s) => { s.show("lim"); } },
        ] },
      { name: "Rohan's idea", draw: (d) => interview(d, `${tin(d, "cup", 462, 344)}
          ${[0, 1, 2, 3, 4].map((k) => bell(d, "m" + k, 200 + k * 60, 66 + (k % 2) * 26)).join("")}
          ${d.g("field", 0, 0, Array.from({ length: 48 }, (_, k) => `<g transform="translate(${20 + (k % 16) * 40} ${18 + Math.floor(k / 16) * 38}) scale(.5)"><path d="M-18 14Q-15 -20 0 -20Q15 -20 18 14Z" fill="#d9a12e"/><rect x="-22" y="12" width="44" height="7" fill="#a87a1e"/></g>`).join("") + [150, 190, 230, 270].map((y) => [24, 70, 570, 616].map((x) => `<g transform="translate(${x} ${y}) scale(.5)"><path d="M-18 14Q-15 -20 0 -20Q15 -20 18 14Z" fill="#d9a12e"/><rect x="-22" y="12" width="44" height="7" fill="#a87a1e"/></g>`).join("")).join(""), { c: "h" })}
          ${d.g("bed", 320, 84, `<rect x="-90" y="-52" width="180" height="104" rx="14" fill="#2f3566"/><path d="M-70 40V-10M70 40V12M-70 24H70" stroke="#8a5a35" stroke-width="9"/><rect x="-62" y="-6" width="44" height="24" rx="10" fill="#fff"/><circle cx="-40" cy="-4" r="20" fill="#b97a4b"/><path d="M-26 -4H70V24H-30Z" fill="#7d9ad0"/>${[-47, -33].map((x) => `<circle cx="${x}" cy="-9" r="5.5" fill="#fff"/><circle cx="${x}" cy="-9" r="2.5" fill="#1d1a19"/>`).join("")}`, { c: "h" })}
          ${d.num("n", 320, 66, "40,000", "shops")}
          ${d.g("house", 320, 80, `<path d="M-70 -20L0 -68L70 -20Z" fill="#a8583c"/><rect x="-56" y="-20" width="112" height="76" fill="#f6e3bf"/>${[[-40, -8], [14, -8], [-40, 24]].map(([x, y]) => `<rect x="${x}" y="${y}" width="26" height="22" fill="#e6c98a"/>`).join("")}<rect x="14" y="24" width="26" height="22" fill="#4f9fd0"/>${drip.replace("<path", '<path transform="translate(27 58)"')}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Then make the alarm stricter. It rings for every drop!", gap: 0.4, do: (s) => { s.cam(370, 190, 1.1); s.show("m0", "m1", "m2", "m3", "m4"); } },
          { by: "madhavi", say: "For every drop in the whole house? And who still sleeps?", gap: 0.8, do: (s) => { s.hide("m0", "m1", "m2", "m3", "m4"); s.cam(270, 190, 1.1); s.show("bed"); } },
          { by: "tanay", say: "Nobody. Then one alarm for each shop! How many shops are there?", gap: 0.8, do: (s) => { s.hide("bed"); s.cam(420, 230, 1.25); } },
          { by: "madhavi", say: "Forty thousand.", cap: "40,000.", gap: 0.8, do: (s) => { s.cam(); s.show("field", "n"); } },
          { by: "tanay", say: "Oh. The house looks dry. But one room is wet.", gap: 0.8, do: (s) => { s.hide("field", "n"); s.show("house"); s.cam(340, 190, 1.1); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(3, 40, "Day 3, and the tap still drips"),
        lines: [
          { say: "Now you. You want to hear the next small leak. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Make the alarm for the total stricter" },
            { l: "B", t: "Give each of the 40,000 shops its own alarm" },
            { l: "C", t: "Give each important part its own alarm, about a dozen" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then it rings for every little thing, and you still don't see the small pipe. C is better: one alarm for each important part.",
            B: "Then it rings all night, and soon nobody listens. C is better: one alarm for each important part, about a dozen.",
            C: "Good choice! A leak in a small pipe is loud there." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e6e0d2", "#c4b08c", { sky: "" })}
          <path d="M0 100H90V128" fill="none" stroke="#8fa0ad" stroke-width="18"/>
          <path d="M50 160V368Q50 380 62 380H298Q310 380 310 368V160" fill="#ffffff88" stroke="#6d8fa8" stroke-width="6"/><rect x="53" y="196" width="254" height="181" fill="#7fbbe0"/>${d.text(180, 290, "All payments", { size: 30, w: 800 })}
          ${d.g("drop", 90, 150, drip)}${d.g("plop", 150, 176, d.text(0, 0, "plop", { size: 26, w: 800, fill: "#2a6f97" }), { c: "h" })}
          <rect x="344" y="36" width="260" height="164" rx="8" fill="#2f4a43" stroke="#8a5a35" stroke-width="9"/>
          ${d.g("m1", 474, 100, d.text(0, 0, "5% x 2%", { size: 40, w: 800, fill: "#fff" }), { c: "h" })}${d.g("m2", 474, 164, d.text(0, 0, "= 0.1%", { size: 40, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.g("pile", 530, 340, [0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-46 + (k % 2) * 8}" y="${12 - k * 12}" width="86" height="16" rx="2" fill="#fffdf6" stroke="#b9a888" stroke-width="2"/>`).join(""), { c: "h" })}
          ${d.g("ticket", 370, 280, `<rect x="-48" y="-22" width="96" height="44" rx="5" fill="#ffd9a8" stroke="#a8743f" stroke-width="3"/>${d.text(0, 7, "1 ticket", { size: 19, w: 800 })}`, { c: "h slow" })}
          ${d.rule("The total can look fine.", "Look at the parts too.")}`,
        lines: [
          { say: "Let's count. In the small pipe, two of a hundred payments fail.", cap: "Let's count. In the small pipe, 2% of payments fail. The pipe is 5% of all.", gap: 0.4, do: (s) => { s.show("m1"); } },
          { say: "In the whole tank, that's one in a thousand. Exactly as many as allowed!", cap: "In the whole tank, that's 0.1%. Exactly as many as allowed!", gap: 0.8, do: (s) => { s.show("m2", "plop"); s.move("drop", 0, 50); s.hide("drop"); } },
          { say: "So nobody woke up. After three days, there was only a small ticket, in a long queue.", gap: 0.6, do: (s) => { s.hide("plop"); s.show("pile", "ticket"); s.move("ticket", 156, -28); } },
          { say: "The total can look fine. So look at the parts too.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ shops: [1, 2, "Shops", "🏪"], pp: [2, 2, "PulsePay"], p1: [4, 1, "Partner 1"], p2: [4, 2, "Partner 2"], p3: [4, 3, "Partner 3"] }, ["shops>pp"], `
          ${pipe(d, "a", 70, 14, "#8fc1ff", "")}${pipe(d, "b", 158, 14, "#8fc1ff", "")}${pipe(d, "c", 246, 5, "#ffd54a", "")}
          ${d.g("glow", 0, 0, `<path d="M316 158C390 158 400 246 478 246" fill="none" stroke="#ffd54a" stroke-opacity=".4" stroke-width="24" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("me", 0, 0, d.who("chitralekha", 74, 318, 0.95) + `<circle cx="150" cy="300" r="24" fill="#cfe8ef55" stroke="#e8c27a" stroke-width="7"/><path d="M133 318L108 346" stroke="#e8c27a" stroke-width="11" stroke-linecap="round"/>`)}
          ${[[250, 330], [400, 300], [520, 350]].map(([x, y], k) => d.g("f" + k, x, y, `<rect x="-30" y="-19" width="60" height="38" rx="6" fill="#e07a5f"/><path d="M-30 -7h60" stroke="#fff" stroke-width="7"/>`, { c: "h" })).join("")}
          ${d.g("old", 400, 344, `<rect x="-52" y="-30" width="104" height="60" rx="6" fill="#d9cdb4"/>${d.text(0, 7, "Old list", { size: 21, w: 800 })}`, { c: "h" })}${d.g("new", 400, 344, `<rect x="-52" y="-30" width="104" height="60" rx="6" fill="#bfe3c4"/>${d.text(0, 7, "New list", { size: 21, w: 800 })}`, { c: "h" })}
          ${d.g("leak", 420, 274, drip, { c: "h" })}
          ${bell(d, "b1", 424, 66, 0.9)}${bell(d, "b2", 424, 130, 0.9)}${bell(d, "b3", 398, 232, 0.9)}
          ${d.num("big", 240, 290, "20x", "too much")}
          ${d.then("Before: a ticket, 3 days", "Now: a call, in minutes", 368)}
          ${d.sign("price", 320, 340, "About 12, not 40,000", { size: 26, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "I ask the data: what's the same in all failed payments?", gap: 0.8, do: (s) => { s.show("f0", "f1", "f2"); s.move("f0", 80, 0); s.move("f1", 0, 30); s.move("f2", -50, -20); } },
          { by: "chitralekha", say: "One card brand, through one partner! It has a new certificate, and some of our machines had an old list.", gap: 0.6, do: (s) => { s.hide("f0", "f1", "f2"); s.show("glow", "old", "leak"); s.hide("old", "leak"); s.show("new"); } },
          { say: "Now each card brand and each partner has its own alarm.", gap: 0.4, do: (s) => { s.hide("new", "glow"); s.show("b1", "b2", "b3"); } },
          { say: "In the small pipe, the same leak is twenty times too much. It wakes somebody in minutes.", cap: "In the small pipe, the same leak is 20 times too much. It wakes somebody in minutes.", gap: 0.8, do: (s) => { s.hide("me"); s.show("big", "before", "after"); s.on("b3", "shake"); } },
          { say: "The price: a dozen alarms to look after. Not thousands, or nobody listens.", gap: 0.8, do: (s) => { s.off("b3", "shake"); s.hide("big", "before", "after"); s.show("me", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["A small leak disappears", "in a big number."], "So watch the parts that matter.", "Each ticket: an owner and a time limit.", `${tap(88, 190)}
          ${d.g("shine", 88, 262, `<path d="M-34 -8l-12 -6M34 -8l12 -6M0 4v14" stroke="#e8a33d" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}${d.g("drop", 88, 258, drip)}
          ${d.g("flower", 88, 288, `<path d="M0 26V-14" stroke="#4f8a5b" stroke-width="5"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-28" rx="8" ry="13" fill="#e77a9a" transform="rotate(${a} 0 -18)"/>`).join("")}<circle cy="-18" r="7" fill="#ffd54a"/>`, { c: "h" })}${tin(d, "tc", 88, 320)}`),
        lines: [
          { by: "tanay", say: "A small leak disappears in a big number.", do: (s) => s.show("l1") },
          { by: "tanay", say: "So watch the parts that matter.", do: (s) => s.show("l2") },
          { by: "chitralekha", say: "And give every ticket an owner and a time limit.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "And Rohan? He finally repaired the tap.", gap: 0.8, do: (s) => { s.hide("drop"); s.show("shine", "flower"); s.move("tc", 66, 16); s.move("flower", 66, 16); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.on("flower", "hop") },
        ] },
    ] };
})();
