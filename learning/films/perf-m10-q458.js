/* The film of one interview question: the room with 140 torches */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const room = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: `<path d="M556 120V92" stroke="#7a5230" stroke-width="7"/><circle cx="556" cy="74" r="23" fill="#6fa56b"/><circle cx="538" cy="88" r="14" fill="#82b77c"/><circle cx="575" cy="87" r="13" fill="#5c9460"/><path d="M556 24v96M500 72h112" stroke="#7a4b2a" stroke-width="4"/><g transform="translate(50 326)"><path d="M0 -62C-44 -82 -46 -122 -24 -130C-4 -112 2 -88 0 -62ZM0 -62C40 -80 46 -114 28 -124C8 -110 -2 -90 0 -62ZM0 -62C-14 -100 -8 -140 4 -150C20 -126 14 -94 0 -62Z" fill="#5c9460"/><path d="M-24 -62H24L17 0H-17Z" fill="#c4764a"/></g>` })}${d.who("madhavi", 170, 262, 1.25)}${d.who("tanay", 470, 262, 1.25)}${d.table()}${d.cups(232, 386)}${extra}`;
  const hand = (x, y) => `<circle cx="${x}" cy="${y}" r="10" fill="${T.tanay.face.skin}" stroke="#0003" stroke-width="2"/>`;
  const paper = (d, id, l1, l2, c = "h", y = 130) => d.g(id, 320, y, `<rect x="-98" y="-40" width="196" height="80" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, -8, l1, { size: 18, w: 800 })}${d.text(0, 22, l2, { size: 18, w: 800, fill: "#b8442f" })}`, { c });
  const last = "That's the story in three minutes. The full answer is on the page.";

  const torch = (d, id, x, y, s = 1, c = "", col = "#c4764a", rot = 0) => d.g(id, x, y, `<g transform="rotate(${rot})"><path d="M-9 -20L-30 -62H30L9 -20Z" fill="#ffe58a" opacity=".65"/><rect x="-10" y="-22" width="20" height="10" rx="3" fill="#dfe6ee"/><rect x="-7" y="-13" width="14" height="34" rx="4" fill="${col}"/></g>`, { s, c });
  const FACE = [{ style: "short", cloth: "#5c6f9e", skin: "#b97a4b", moustache: "#2a211d" }, { style: "bun", cloth: "#a8466b", skin: "#c58a5a", bindi: true }, { style: "old", cloth: "#4d8a6e", skin: "#a86b40", glasses: true, hair: "#dddddd" }, { style: "bob", cloth: "#d08a3c", skin: "#b97a4b" }, { style: "side", cloth: "#7d5a94", skin: "#94592f" }];
  const face = (d, id, x, y, k, s = 0.5, c = "") => d.person(id, x, y, { ...FACE[k % 5], s, c });
  const bulbs = (x1, x2, y, n) => `<path d="M${x1} ${y}Q${(x1 + x2) / 2} ${y + 30} ${x2} ${y}" stroke="#2c2440" stroke-width="3" fill="none"/>${[...Array(n)].map((_, k) => { const t = (k + 0.5) / n; return `<circle cx="${x1 + (x2 - x1) * t}" cy="${y + 60 * t * (1 - t) + 9}" r="8" fill="${["#ffd54a", "#ff8fbb", "#7df0a8", "#8fc1ff"][k % 4]}"/>`; }).join("")}`;
  const blue = "#3b7bd0";
  const boxes = (d) => d.system({ shop: [1, 1, "Shopper", "🛍️"], gate: [2, 1, "Gateway"], co: [3, 1, "Checkout", "🛒"], pay: [4, 1, "Payment", "💳"], db: [2, 3, "Database", "", { drum: true }], price: [4, 3, "Pricing", "🏷️"] }, ["shop>gate", "gate>co", "co>pay", "co>price", "co>db"]);
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#35c46a" stroke="#fff" stroke-width="3"/><path d="M-7 0L-2 6L8 -6" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" });
  const chip = (d, id, x, y, t) => d.g(id, x, y, `<rect x="-55" y="-30" width="110" height="60" rx="12" fill="#fffdf6"/><circle cx="-16" cy="-12" r="9" fill="#b97a4b"/><circle cx="14" cy="-12" r="9" fill="#c58a5a"/>${d.text(0, 20, t, { size: 17, w: 800 })}`, { c: "h" });

  window.LabFilm.films["perf-m10-q458"] = { title: "One fuse room, 140 torches", cast: { ...T },
    scenes: [
      { name: "One fuse room, 140 torches", draw: (d) => `<rect width="640" height="400" fill="#2c2752"/><path d="M0 310H640V400H0Z" fill="#4a3560"/>
          <g opacity=".22">${bulbs(10, 320, 140, 9)}${bulbs(320, 630, 140, 9)}</g>${d.g("lights", 0, 0, `<rect width="640" height="400" fill="#ffcf7a22"/>${bulbs(10, 320, 140, 9)}${bulbs(320, 630, 140, 9)}`)}
          ${[[50, 320], [110, 336], [420, 326]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle cy="-13" r="10" fill="#ff8fbb" transform="rotate(${a})"/>`).join("")}<circle r="9" fill="#ffd54a"/></g>`).join("")}
          <rect x="508" y="200" width="100" height="172" rx="6" fill="#8a5a35"/><circle cx="526" cy="290" r="6" fill="#ffd54a"/>${d.text(558, 188, "Fuse room", { size: 20, w: 800, fill: "#fff" })}
          ${d.title("One fuse room,", "140 torches", 52)}
          ${[0, 1, 2, 3, 4, 5].map((k) => face(d, "r" + k, 250 + k * 56, 340 + (k % 2) * 22, k, 0.55, "h")).join("")}
          ${[0, 1, 2, 3, 4, 5].map((k) => torch(d, "t" + k, 270 + k * 56, 374 + (k % 2) * 14, 0.6, "h", "#c4764a", 35)).join("")}`,
        lines: [
          { say: "A wedding hall. The lights go off, and on, and off again.", gap: 0.5, do: (s) => { s.hide("lights"); } },
          { say: "So one hundred and forty relatives walk into the fuse room. Each one brings a torch.", cap: "So 140 relatives walk into the fuse room. Each one brings a torch.", gap: 0.8, do: (s) => { [0, 1, 2, 3, 4, 5].forEach((k) => s.show("r" + k, "t" + k)); s.hide("t1", "t2"); s.cam(430, 280, 1.3); } },
        ] },
      { name: "The interview", draw: (d) => `${room(d)}${d.g("h", 408, 318, hand(0, 0))}${torch(d, "tor", 408, 312, 1, "", blue).replace('fill="#ffe58a"', 'data-id="beam" class="h" fill="#ffe58a"')}
          ${paper(d, "p1", "140 people,", "1 call")}`,
        lines: [
          { by: "madhavi", say: "On the biggest sales night, checkouts fail. One hundred and forty people are on one call, and nobody decides.", cap: "On the biggest sales night, checkouts fail. 140 people are on one call, and nobody decides.", gap: 0.8, do: (s) => { s.show("p1"); } },
          { by: "tanay", say: "That's a full fuse room! I even brought a torch.", gap: 0.8, do: (s) => { s.show("beam"); s.cam(430, 250, 1.35); } },
        ] },
      { name: "Midnight", draw: (d) => `${d.room("#3a3d63", "#4a4468", { sky: false, extra: `<rect x="24" y="30" width="130" height="110" rx="6" fill="#151a38" stroke="#7a4b2a" stroke-width="7"/><g fill="#ffd98a">${[[36, 108], [52, 96], [70, 116], [96, 90], [112, 108], [134, 100], [50, 122], [104, 122]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="10"/>`).join("")}</g>` })}
          ${[...Array(18)].map((_, k) => { const x = 408 + (k % 6) * 36, y = 40 + Math.floor(k / 6) * 40; return `<g transform="translate(${x} ${y})"><rect width="30" height="30" rx="3" fill="#555a7c"/>${d.g("s" + k, 0, 0, `<rect width="30" height="30" rx="3" fill="#ffe0a0"/><path d="M-1 0H31L28 10H2Z" fill="#e2503f"/><rect x="10" y="16" width="10" height="14" fill="#8a5a35"/>`, { c: "h" })}</g>`; }).join("")}
          <rect x="262" y="24" width="116" height="52" rx="10" fill="#0f1d30"/>${d.text(320, 60, "00:00", { size: 30, w: 800, fill: "#7df0a8", id: "time" })}
          ${d.who("chitralekha", 320, 262, 1.2)}${d.table()}${d.phone("ph", 432, 318, `<circle r="20" fill="#35c46a"/>`, { s: 0.5 })}
          ${d.sign("fail", 90, 186, "9% fail", { size: 24, fill: "#ffd1c4" })}
          ${d.bubble("n0", 188, 120, "Not us!")}${d.bubble("n1", 472, 190, "Not us!")}${d.bubble("n2", 180, 254, "Not us!")}${d.bubble("n3", 530, 252, "Not us!")}`,
        lines: [
          { say: "Now we're inside his answer. At midnight, eighteen shops start their big sale.", cap: "Now we're inside his answer. At 00:00, 18 brands start their big sale.", gap: 0.4, do: (s) => { s.show(...[...Array(18)].map((_, k) => "s" + k)); } },
          { say: "Seven minutes later, nine of one hundred checkouts fail.", cap: "Seven minutes later, 9 of 100 checkouts fail.", gap: 0.5, do: (s) => { s.set("time", "00:07"); s.show("fail"); s.cam(220, 160, 1.2); } },
          { by: "chitralekha", say: "It's twenty-five past twelve now, and still nine percent. And everybody says: not us!", cap: "It's 00:25 now, and still 9%. And everybody says: not us!", gap: 0.8, do: (s) => { s.cam(); s.set("time", "00:25"); s.show("n0", "n1", "n2", "n3"); } },
        ] },
      { name: "How a checkout works", draw: (d) => `${boxes(d)}
          ${tick(d, "k0", 244, 112)}${tick(d, "k1", 396, 112)}${tick(d, "k2", 548, 112)}${tick(d, "k3", 244, 312)}
          ${d.sign("new", 548, 302, "New tonight", { size: 18, fill: "#ffd54a" })}
          ${d.g("yes", 548, 358, [-56, 0, 56].map((x) => `<rect x="${x - 25}" y="-19" width="50" height="38" rx="7" fill="#fffdf6"/>${d.text(x, 6, "Yes?", { size: 17, w: 800 })}`).join(""), { c: "h" })}
          ${d.g("stuck", 396, 188, `<path d="M-34 -8H34L26 30H-26Z" fill="#ffd54a"/><path d="M-20 -8C-18 -36 18 -36 20 -8" stroke="#ffd54a" stroke-width="7" fill="none"/>${d.text(0, 58, "Can't pay", { size: 22, w: 800, fill: "#ffd1a8" })}`, { c: "h" })}`,
        lines: [
          { say: "One checkout walks through many parts. Each team looks after one of them.", do: (s) => { s.go("shop", "gate", { t: "basket" }); s.go("gate", "co", { t: "basket", wait: 1600 }); s.go("co", "pay", { t: "basket", wait: 3200 }); } },
          { say: "Four teams look at their own part, and all four see green.", gap: 0.4, do: (s) => { s.show("k0", "k1", "k2", "k3"); } },
          { say: "The pricing part is new since this evening. To undo it, three bosses must say yes.", gap: 0.5, do: (s) => { s.show("new", "yes"); s.cam(470, 290, 1.4); } },
          { say: "All parts are green, and shoppers can't pay. How is that possible?", gap: 0.9, do: (s) => { s.cam(); s.show("stuck"); } },
        ] },
      { name: "Rohan thinks aloud", draw: (d) => `${room(d)}${d.g("h", 408, 318, hand(0, 0))}${torch(d, "tor", 408, 312, 1, "", blue)}
          ${[[356, 104], [420, 82], [500, 86], [566, 150], [584, 240], [350, 180]].map(([x, y], k) => torch(d, "m" + k, x, y, 0.8, "h", "#c4764a", (k - 2) * 14)).join("")}
          ${d.g("down", 320, 318, `<g transform="rotate(90)"><rect x="-10" y="-22" width="20" height="10" rx="3" fill="#dfe6ee"/><rect x="-7" y="-13" width="14" height="34" rx="4" fill="${blue}"/></g>`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I'd invite more experts to the call!", gap: 0.7, do: (s) => { s.show("m0", "m1", "m2", "m3", "m4", "m5"); s.cam(450, 190, 1.2); } },
          { by: "madhavi", say: "More torches? And who may touch the switch?", gap: 0.8, do: (s) => { s.cam(230, 220, 1.3); } },
          { by: "tanay", say: "Nobody. Oh! They don't need more light. They need one person who decides.", gap: 0.8, do: (s) => { s.hide("m0", "m1", "m2", "m3", "m4", "m5", "tor", "h"); s.show("down"); s.cam(390, 240, 1.25); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(0, 25, "00:25, and 9 of 100 checkouts still fail"),
        lines: [
          { say: "Now you. You join the call. What do you do in the next five minutes?", gap: 0.2, ask: [
            { l: "A", t: "Let every team explain its dashboard, one after the other" },
            { l: "B", t: "One person leads, in small groups, and undoes the pricing release after one quick yes" },
            { l: "C", t: "Wait until all three bosses agree" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Twenty people, one minute each: twenty minutes are gone. And every dashboard is green. B is better: one person leads.",
            B: "Good choice! It's cheap, and you can bring it back. If nothing changes, you know it's something else.",
            C: "That's the rule. But nine percent fail in every minute of waiting. B is better: one person leads." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#2a2f49"/><path d="M0 330H640V400H0Z" fill="#1d2137"/>
          ${[80, 195, 445, 560].map((x) => `<g transform="translate(${x} 110)"><path d="M-22 40L-40 170H40L22 40Z" fill="#ffe58a" opacity=".22"/><circle r="56" fill="#ffe58a" opacity=".3"/><rect x="-28" y="-40" width="56" height="80" rx="8" fill="#e8e4d8"/><rect x="-10" y="-24" width="20" height="44" rx="5" fill="#46586a"/></g>`).join("")}
          ${[80, 195, 445, 560].map((x, k) => torch(d, "c" + k, x, 300, 1.2, "")).join("")}
          <ellipse cx="320" cy="112" rx="56" ry="66" fill="#0b0d18"/>
          ${d.sign("shared", 320, 40, "Shared by all", { size: 22, fill: "#ffd54a" })}
          ${d.g("uncles", 0, 0, `${[232, 320, 408].map((x, k) => face(d, "u" + k, x, 322, [0, 2, 4][k], 0.75)).join("")}<g transform="translate(320 366)"><rect x="-22" y="-12" width="44" height="28" rx="7" fill="#e8e4d8"/><circle cx="-8" cy="2" r="4" fill="#46586a"/><circle cx="8" cy="2" r="4" fill="#46586a"/></g>`, { c: "h" })}
          ${d.bubble("h0", 222, 222, "Hmm.", { fill: "#fff1cf" })}${d.bubble("h1", 320, 208, "Hmm.", { fill: "#fff1cf" })}${d.bubble("h2", 418, 222, "Hmm.", { fill: "#fff1cf" })}
          ${d.rule("One person decides.", "Everybody watches the customer's way.")}`,
        lines: [
          { say: "Here's the cause. Each torch shows one switch. The trouble sits between them.", gap: 0.5, do: (s) => { s.show("shared"); s.cam(320, 130, 1.35); } },
          { say: "And nobody was allowed to decide. That made a small night very long.", gap: 0.8, do: (s) => { s.cam(); s.hide("c1", "c2"); s.show("uncles", "h0", "h1", "h2"); } },
          { say: "One person decides. Everybody watches the way of the customer.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${boxes(d)}
          ${d.g("view", 0, 0, `<rect x="12" y="28" width="616" height="252" rx="40" fill="none" stroke="#ffd54a" stroke-width="12" opacity=".35"/>${d.text(376, 312, "One view: the customer's way", { size: 20, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("lead", 0, 0, d.who("chitralekha", 72, 340, 0.85), { c: "h" })}
          ${chip(d, "g0", 214, 358, "Payments")}${chip(d, "g1", 334, 358, "Pricing")}${chip(d, "g2", 454, 358, "Platform")}
          ${d.sign("ok", 512, 346, ["Yes,", "agreed before"], { size: 18, fill: "#a9ecc4" })}
          ${d.g("panel", 320, 184, `<rect x="-304" y="-164" width="608" height="264" rx="20" fill="#0f1d30" stroke="#ffffff30" stroke-width="2"/>${d.bars("b", -230, -70, 420, [["Before", 25, "25 min, none", "#ffab91"], ["Goal", 10, "10 min", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("cost", 320, 320, "The price: a good release may go", { size: 20, fill: "#ffe1c4" })}`,
        lines: [
          { by: "chitralekha", say: "I lead this call. Five leads stay, and the others go to small groups.", gap: 0.5, do: (s) => { s.show("view", "lead", "g0", "g1", "g2"); } },
          { by: "chitralekha", say: "For the next big night, the leader may undo any fresh release. The bosses are told, not asked.", gap: 0.5, do: (s) => { s.hide("g2"); s.show("ok"); s.cam(440, 280, 1.3); } },
          { say: "Before: twenty-five minutes, and no decision. The new goal: one within ten.", cap: "Before: 25 minutes, and no decision. The new goal: one within 10 minutes.", gap: 0.7, do: (s) => { s.cam(); s.hide("view"); s.show("panel"); } },
          { say: "The price: sometimes you undo a release that did nothing wrong.", gap: 0.5, do: (s) => { s.hide("g0", "g1", "ok"); s.show("cost"); } },
        ] },
      { name: "Say it in one minute", draw: (d) => d.lesson("Say it in one minute", "First one leader, then small groups.", "Undo the cheap thing first.", "Agree on that before the big night.", `
          ${d.g("party", 0, 0, bulbs(22, 186, 96, 6), { c: "h" })}${torch(d, "tor", 106, 232, 2, "", blue)}
          ${d.g("uncles", 0, 0, `${[46, 106, 166].map((x, k) => face(d, "u" + k, x, 300, [0, 2, 4][k], 0.55) + `<path d="M${x - 9} 322h18l-3 18h-12z" fill="#fff"/><path d="M${x - 7} 326h14v5h-14z" fill="#a85f2c"/>`).join("")}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "First one leader, then small groups.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "Undo the cheap thing first, and agree on that before the big night.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "The hall is bright again. And the uncles? They already said yes last week.", gap: 0.8, do: (s) => { s.show("party", "uncles"); } },
          { say: last, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
