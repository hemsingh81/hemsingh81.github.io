/* War story: sixty pods, eight sessions. Sixty cooks and eight stoves */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const hat = (x, y, s) => `<g transform="translate(${x} ${y - 98 * s}) scale(${s})"><path d="M-30 0V-22C-52 -26 -46 -58 -20 -50C-16 -70 16 -70 20 -50C46 -58 52 -26 30 -22V0Z" fill="#fffdf8" stroke="#c9bfb0" stroke-width="3"/><path d="M-30 -8H30" stroke="#c9bfb0" stroke-width="3"/></g>`;
  const LOOK = [["short", "#a96b3d", "#1f1b1a"], ["side", "#c58a5a", "#2a211d"], ["curly", "#b97a4b", "#241a18"], ["old", "#94592f", "#a8a29c"], ["short", "#bd8050", "#3a302b"]];
  const cook = (d, id, x, y, s, k, extra = "") => d.g(id, 0, 0, d.person(id + "p", x, y, { style: LOOK[k % 5][0], skin: LOOK[k % 5][1], hair: LOOK[k % 5][2], cloth: ["#eef1f0", "#e4e9ee", "#f4ece0"][k % 3], trim: "#c8614a", moustache: k % 3 === 1 ? LOOK[k % 5][2] : "", s }) + hat(x, y, s) + extra);
  const stove = (x, y, id = "") => `<rect x="${x - 30}" y="${y}" width="60" height="${400 - y}" fill="#4a4f58"/><rect x="${x - 30}" y="${y}" width="60" height="8" fill="#6c737e"/><circle cx="${x - 12}" cy="${y + 24}" r="5" fill="#ffb13d"/><circle cx="${x + 12}" cy="${y + 24}" r="5" fill="#c9d0d8"/><path d="M${x - 16} ${y}q8 -12 16 0q8 -12 16 0z" fill="#ff9f43"/><path d="M${x - 23} ${y - 36}h46v24q0 8 -8 8h-30q-8 0 -8 -8z" fill="#b9bfc6"/><path d="M${x - 27} ${y - 36}h54v-6h-54z" fill="#8f979f"/><path d="M${x - 6} ${y - 52}q-7 -8 0 -15M${x + 8} ${y - 50}q-7 -8 0 -15" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>`;
  const X8 = [46, 112, 178, 244, 310, 376, 442, 508];
  const knit = (x, y, id) => `<g><path d="M${x - 22} ${y}L${x + 12} ${y - 26}M${x + 22} ${y}L${x - 12} ${y - 26}" stroke="#7a5a3a" stroke-width="4" stroke-linecap="round"/><path d="M${x - 14} ${y - 10}h28v16h-28z" fill="#d2452f"/><path d="M${x - 14} ${y - 4}h28M${x - 14} ${y + 2}h28" stroke="#ffd1a0" stroke-width="2"/></g>`;
  const pour = (d) => d.g("pour", 438, 300, `<path d="M-14 8Q-26 22 -24 42" stroke="#a85f2c" stroke-width="5" fill="none" stroke-linecap="round"/><g transform="rotate(-32)"><path d="M-6 14Q-12 -18 18 -20Q48 -18 42 14Z" fill="#b9bfc6"/><path d="M-5 4L-24 -6l6 -5L-2 -6Z" fill="#a5acb4"/><path d="M2 -20Q18 -44 34 -20" fill="none" stroke="#4a3020" stroke-width="5"/></g>`, { c: "h" });
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const tiny = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-9 18Q-9 4 0 4Q9 4 9 18Z" fill="#e4e9ee"/><circle cy="-3" r="6.500" fill="#b97a4b"/><path d="M-6 -8v-5q-4 -6 3 -6q3 -5 7 0q7 0 2 6v5z" fill="#fff"/></g>`;
  const rows = (d) => [0, 1, 2, 3, 4, 5].map((r) => d.g("r" + r, 0, 0, Array.from({ length: 10 }, (_, k) => tiny(366 + k * 26, 102 + r * 35)).join(""), { c: "h" })).join("");
  const lane = (d, id, x, y, nums = true, c = "h") => d.g(id, x, y, `<rect x="-52" y="-14" width="104" height="28" rx="8" fill="#ffffff2a"/>${[-32, 0, 32].map((p, k) => `<rect x="${p - 13}" y="-11" width="26" height="22" rx="4" fill="#ffd54a"/>${nums ? d.text(p, 6, String(k + 1), { size: 16, w: 800 }) : ""}`).join("")}`, { c });
  const sys = (d, extra, back) => d.system({ ord: [1, 2, "Orders"], ses: [2, 2, "Sessions"], wrk: [3, 2, "Workers"], pay: [4, 2, "Payments"] }, ["ord>ses", "ses>wrk", "wrk>pay"], extra, back);

  window.LabFilm.films["messaging-delivery-war2"] = { title: "Sixty cooks and eight stoves", cast: { ...T }, scenes: [
    { name: "The kitchen", draw: (d) => `<rect width="640" height="400" fill="#8a4c3c"/><path d="M0 150H640V400H0Z" fill="#e8c9a0"/><g stroke="#d4ad7f" stroke-width="2">${[190, 230, 270].map((y) => `<path d="M0 ${y}H640"/>`).join("")}${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 42} 150V300"/>`).join("")}</g>
      <rect x="556" y="132" width="84" height="220" fill="#3c2a35"/><path d="M556 352V132H640" stroke="#6b4329" stroke-width="10" fill="none"/>
      ${d.g("line", 0, 0, [610, 552, 494, 436, 378, 320, 262, 204, 146, 88, 30].map((x, k) => cook(d, "k" + k, x, 258 + (k % 2) * 6, 0.6, k)).reverse().join(""), { c: "slow" })}
      <path d="M0 300H540V312H0Z" fill="#8a5a35"/>${X8.map((x) => stove(x + 4, 340)).join("")}${d.title("Sixty cooks", "and eight stoves")}`,
      lines: [ { say: "Sixty cooks stand in one kitchen. Why isn't dinner ready any faster?", gap: 0.8, do: (s) => { s.move("line", -46, 0); } } ] },
    { name: "At the stall", draw: (d) => stall(d, d.sign("load", 320, 92, "Load test", { size: 28 }) + pour(d)),
      lines: [
        { by: "raghunandan", say: "It was at an online shop, before its first Black Friday, a big shopping day.", do: (s) => { s.look("raghunandan", 1.2); } },
        { by: "raghunandan", say: "They made a load test: a lot of work, to see what it can carry.", do: (s) => { s.cam(); s.show("load"); } },
        { by: "phoolchand", say: "I do that too. It's called Sunday.", gap: 0.8, do: (s) => { s.hide("load"); s.look("phoolchand", 1.25); s.show("pour"); } } ] },
    { name: "More workers", draw: (d) => d.room("#efe6da", "#cdb89d", { sky: "" }) + `<rect x="30" y="80" width="276" height="200" rx="12" fill="#39434f"/><rect x="42" y="92" width="252" height="176" rx="6" fill="#20303f"/><path d="M148 280h40l8 32h-56z" fill="#aab4bf"/>${d.text(168, 132, "Speed", { size: 28, fill: "#fff", w: 800 })}<path d="M60 240H276M60 240V150" stroke="#8fa3b8" stroke-width="3" fill="none"/><path d="M62 204H272" stroke="#ffd54a" stroke-width="7" stroke-linecap="round"/>
      <rect x="346" y="72" width="274" height="232" rx="12" fill="#5c6f86"/>` + rows(d) + d.num("n", 170, 346, "60", "workers") + d.sign("same", 168, 322, "The same speed", { size: 24 }),
      lines: [
        { say: "The work was payments. A helper program saw the queue, and started more workers.", do: (s) => { s.show("r0", "r1"); } },
        { say: "Soon there were sixty workers, called pods.", cap: "Soon there were 60 workers, called pods.", do: (s) => { s.show("r2", "r3", "r4", "r5", "n"); } },
        { say: "But the speed didn't change. Not even a little.", gap: 0.8, do: (s) => { s.hide("n"); s.show("same"); s.cam(190, 230, 1.3); } } ] },
    { name: "How the work is shared", draw: (d) => sys(d, lane(d, "l1", 244, 212) + lane(d, "l2", 244, 248) + d.g("one", 396, 278, `<g transform="scale(2)">${tiny(0, 0)}</g>`, { c: "h" }) + d.num("sixty", 396, 80, "60", "workers") + d.sign("q", 484, 82, "?", { size: 34, fill: "#ffd54a" })),
      lines: [
        { say: "Every order has its own line of messages, a session.", do: (s) => { s.go("ord", "ses", { t: "order 1" }); s.go("ord", "ses", { t: "order 2", wait: 900 }); s.show("l1", "l2"); } },
        { say: "Only one worker at a time takes a session. So the steps of an order stay in order.", do: (s) => { s.show("one"); s.move("l1", 152, 0); } },
        { say: "So why do sixty workers do no more than a few?", gap: 0.8, do: (s) => { s.show("sixty", "q"); s.cam(396, 170, 1.35); } } ] },
    { name: "A question about the kettle", draw: (d) => { const hands = (from, to) => Array.from({ length: 9 }, (_, k) => k).slice(from, to).map((k) => `<g transform="rotate(${k * 40 + 20}) translate(0 -38)"><path d="M-5 -16h10v12h-10z" fill="#5c6f9e"/><path d="M-6 -5h12v9q0 6 -6 6t-6 -6z" fill="#b97a4b" stroke="#6b3f24" stroke-width="1.500"/></g>`).join("");
        return stall(d, d.g("card", 424, 72, `<rect x="-78" y="-66" width="156" height="128" rx="14" fill="#fff6e4" stroke="#c9a36a" stroke-width="3"/><g transform="scale(1.15)"><path d="M-22 18Q-26 -14 0 -16Q26 -14 22 18Z" fill="#9aa2ab"/><path d="M-20 4L-32 -10l5 -4L-16 -6Z" fill="#8a929b"/><path d="M-12 -16Q0 -34 12 -16" fill="none" stroke="#4a3020" stroke-width="4"/>${d.g("eight", 0, 0, hands(1, 9))}${hands(0, 1)}</g>`, { c: "h" })); },
      lines: [
        { by: "jyotsna", say: "Maybe sixty workers aren't enough. Let's try more!", gap: 0.8, do: (s) => { s.look("jyotsna", 1.25); } },
        { by: "phoolchand", say: "My cousins once came to help me. Nine men, and one kettle.", gap: 0.8, do: (s) => { s.cam(430, 160, 1.25); s.show("card"); } },
        { by: "phoolchand", say: "Eight of them drank tea. So how many kettles did your test have?", gap: 0.8, do: (s) => { s.hide("eight"); } } ] },
    { name: "You decide", draw: (d) => d.room("#4d4a6e", "#383452", { sky: "#27305a" }) + `<rect x="60" y="190" width="200" height="120" rx="10" fill="#20303f"/><path d="M80 260H240" stroke="#ffd54a" stroke-width="6" stroke-linecap="round"/>${d.table(318, "#6d4d38")}` + d.sign("big", 320, 112, ["60 workers,", "the same speed"], { size: 32, c: "" }) + d.g("many", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => `<g transform="translate(${340 + (k % 4) * 66} ${214 + Math.floor(k / 4) * 34})"><rect x="-22" y="-13" width="44" height="26" rx="5" fill="#ffd54a"/><path d="M-19 -10L0 3L19 -10" fill="none" stroke="#0006" stroke-width="2.500"/></g>`).join(""), { c: "h" }),
      lines: [
        { say: "Now you. Black Friday is coming, and the test shows no more speed. What do you change?", ask: [{ l: "A", t: "Start even more workers" }, { l: "B", t: "Test with many more orders" }, { l: "C", t: "Share one order among workers" }] },
        { best: "B", say: "", gap: 0.7, do: (s) => { s.show("many"); }, answers: { A: "They would only wait with the others. A worker without a session has nothing to do. B is better: test with many orders.", B: "Yes! Use about as many orders as on a real day. Then every worker can find a session.", C: "Then the steps of one order can overtake each other. The rule was there for a reason. B is better: test with many orders." } } ] },
    { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e8c9a0"/><path d="M0 250H640V400H0Z" fill="#c79a6a"/>${[0, 1].map((r) => Array.from({ length: 9 - (r % 2) }, (_, k) => { const x = 50 + k * 68 + (r % 2) * 34, y = 212 + r * 40; return `<path d="M${x - 22} ${y - 14}v58M${x + 22} ${y - 14}v58M${x - 24} ${y + 24}h48" stroke="#7a4b2a" stroke-width="5"/>` + cook(d, `w${r}${k}`, x, y, 0.42, k + r, (k + r) % 3 === 0 ? knit(x, y + 16) : ""); }).join("")).join("")}
      <path d="M0 290H640V298H0Z" fill="#8a5a35"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((k) => cook(d, "s" + k, 48 + k * 78, 296, 0.55, k + 2) + stove(48 + k * 78, 350)).join("") + d.sign("eight", 320, 376, "8 orders", { size: 28, fill: "#ffd54a" })
        + d.g("bb", 0, 0, `<rect x="120" y="14" width="400" height="132" rx="16" fill="#1f2f45f2"/>` + d.bars("b", 150, 38, 340, [["Busy: 8", 8, "", "#ffd166"], ["Waiting: 52", 52, "", "#8fc1ff"]], { c: "" }), { c: "h" }) + d.rule("More cooks don't help without more stoves.".replace(" without more stoves.", ""), "without more stoves.").replace("</g></g>", d.text(0, 92, "First count the stoves.", { size: 28, w: 700, fill: "#a9ecc4" }) + "</g></g>"),
      lines: [
        { say: "Here's the cause. The test data had only eight orders. So there were only eight sessions.", cap: "Here's the cause. The test data had only 8 orders. So there were only 8 sessions.", do: (s) => { s.show("eight"); } },
        { say: "Eight workers cooked. Fifty-two had nothing to do.", cap: "8 workers cooked. 52 had nothing to do.", gap: 0.8, do: (s) => { s.show("bb"); } },
        { say: "More cooks don't help without more stoves. First count the stoves.", gap: 1.1, do: (s) => { s.show("rule"); } } ] },
    { name: "The repair", draw: (d) => sys(d, [0, 1, 2, 3].map((k) => lane(d, "a" + k, 244, 212 + k * 36, false) + lane(d, "m" + k, 244, 212 + k * 36, false)).join("") + d.sign("limit", 420, 88, "Limit: active orders", { size: 22, fill: "#ffd54a" })),
      lines: [
        { say: "A good test uses many orders, like a real day.", do: (s) => { s.show("a0", "a1", "a2", "a3", "m0", "m1", "m2", "m3"); [0, 1, 2, 3].forEach((k) => s.move("m" + k, 152, 0)); } },
        { say: "And the helper program gets a limit: about as many workers as active orders.", gap: 0.8, do: (s) => { s.show("limit"); } } ] },
    { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["The number of sessions", "decides who can work."], "Test with data from real life.", "Count the stoves, then the cooks.",
        cook(d, "last", 100, 250, 1, 1) + `<path d="M58 318v-40h56v40z" fill="#b9bfc6"/><path d="M52 278h68v-8h-68z" fill="#8f979f"/>` + knit(146, 278) + `<path d="M146 284Q150 320 126 332Q104 344 128 356" stroke="#d2452f" stroke-width="22" fill="none"/><path d="M146 284Q150 320 126 332Q104 344 128 356" stroke="#ffd1a0" stroke-width="22" stroke-dasharray="4 14" fill="none"/>` + d.g("more", 0, 0, `<path d="M128 356Q158 372 118 380Q70 386 24 370" stroke="#d2452f" stroke-width="22" fill="none"/><path d="M128 356Q158 372 118 380Q70 386 24 370" stroke="#ffd1a0" stroke-width="22" stroke-dasharray="4 14" fill="none"/>`, { c: "h" })),
      lines: [
        { by: "raghunandan", say: "The number of sessions decides how many can work at once.", do: (s) => { s.show("l1"); } },
        { say: "So test with data from real life.", do: (s) => { s.show("l2"); } },
        { by: "phoolchand", say: "And the fifty-two cooks? They made very nice scarves.", cap: "And the 52 cooks? They made very nice scarves.", gap: 0.8, do: (s) => { s.show("l3", "more"); } },
        { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } } ] },
  ] };
})();
