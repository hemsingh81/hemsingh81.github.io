/* War story of the portfolio and NAV chapter: the laddus that were sold twice */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const ball = (r = 22) => `<circle r="${r}" fill="#f39a2b"/><circle cx="${-r * 0.3}" cy="${-r * 0.3}" r="${r * 0.45}" fill="#ffc163" opacity=".8"/><g fill="#c96f12">${[[6, 4], [-9, 9], [2, -10], [11, -5], [-4, 1]].map(([x, y]) => `<circle cx="${x * r / 22}" cy="${y * r / 22}" r="${r / 11}"/>`).join("")}</g>`;
  // An open box of laddus, middle at (0,0), 250 x 110; the last place of the top row is empty
  const box = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<g transform="scale(${s})"><rect x="-128" y="-60" width="256" height="118" rx="12" fill="#b9543f"/><rect x="-118" y="-50" width="236" height="98" rx="8" fill="#f3e2c4"/>
    ${[-25, 23].flatMap((cy, r) => [-88, -44, 0, 44, 88].map((cx, k) => r === 0 && k === 4 ? `<circle cx="${cx}" cy="${cy}" r="19" fill="none" stroke="#b69a6b" stroke-width="3" stroke-dasharray="6 5"/>` : `<g transform="translate(${cx} ${cy})">${ball(21)}</g>`)).join("")}</g>`, { c });
  const bag = (d, id, x, y) => d.g(id, x, y, `<g transform="translate(-11 -34)">${ball(13)}</g><g transform="translate(12 -36)">${ball(13)}</g><path d="M-30 -30H30L24 22H-24Z" fill="#e9d3a8" stroke="#8a6a3a" stroke-width="3"/>${d.text(0, 6, "3", { size: 26, w: 800 })}`, { c: "h" });
  const sheet = (d, x, y, head, col) => `<g transform="translate(${x} ${y})"><rect x="-100" y="-112" width="200" height="224" rx="8" fill="#fffdf6" stroke="#c9b48f" stroke-width="3"/><rect x="-100" y="-112" width="200" height="44" rx="8" fill="${col}"/>${d.text(0, -82, head, { size: 26, w: 800, fill: "#fff" })}<path d="M-74 -40h148M-74 -14h148M-74 12h148" stroke="#b9c8d6" stroke-width="6" stroke-linecap="round"/></g>`;
  const sys = (d, repair) => d.system({ tr: [1.3, 1.5, "Trades", "🧾"], pos: [3.5, 1.5, "Positions", "📋"], sis: [1.3, 3, "Sister system"], lots: [3.5, 3, "Lots", "📒", repair ? { fill: "#ffd54a" } : {}] }, ["tr>pos", "sis>lots"]);

  window.LabFilm.films["fin-portfolio-nav-war2"] = { title: "The laddus that were sold twice", cast: { ...T },
    scenes: [
      { name: "The laddus", draw: (d) => `${d.room("#94563f", "#6d3f2e", { sky: "" })}<circle cx="260" cy="230" r="220" fill="#ffcf7a" opacity=".2"/>
          <rect x="30" y="318" width="580" height="22" rx="6" fill="#c08a4f"/><path d="M80 340v38l38 -38zM560 340v38l-38 -38z" fill="#7a4b2a"/>
          ${d.title("The laddus", "that were sold twice", 58)}${box(d, "bx", 228, 260, 1)}
          <g transform="translate(502 240)"><rect x="-72" y="-78" width="144" height="156" rx="8" fill="#fffdf6" stroke="#8a6a3a" stroke-width="3"/><path d="M-54 -78v156" stroke="#e5a3a3" stroke-width="3"/>${d.text(10, -48, "Notebook", { size: 20, w: 800 })}</g>
          ${d.g("s1", 512, 232, d.text(0, 0, "sold", { size: 30, w: 800, fill: "#b23b28" }), { c: "h" })}${d.g("s2", 512, 278, d.text(0, 0, "sold", { size: 30, w: 800, fill: "#b23b28" }), { c: "h" })}`,
        lines: [
          { say: "A few laddus were sold once. The notebook says: sold twice!", gap: 0.8, do: (s) => s.show("s1", "s2") },
        ] },
      { name: "The stall", draw: (d) => stall(d, `${d.g("paper", 320, 366, `<rect x="-52" y="-28" width="104" height="56" rx="6" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 8, "1 sale", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.g("pour", 0, 0, `<path d="M525 263Q510 285 514 338" stroke="#c9802f" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M500 336h30l-4 34h-22z" fill="#fff"/><path d="M503 344h24l-2 22h-20z" fill="#c9802f"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a company that looks after shares.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "A customer sold a part of his shares. One sale, nothing special.", gap: 0.5, do: (s) => { s.cam(250, 250, 1.22); s.show("paper"); } },
          { by: "phoolchand", say: "For me, every sale is special.", gap: 0.8, do: (s) => { s.hide("paper"); s.cam(470, 250, 1.3); s.move("kettle", -20, -30); s.show("pour"); } },
        ] },
      { name: "Two lists", draw: (d) => `${d.room("#dfe6e2", "#c4b199")}<circle cx="556" cy="70" r="24" fill="#ffd54a"/>
          ${sheet(d, 170, 180, "Positions", "#3b6ea5")}${sheet(d, 450, 180, "Lots", "#a6583c")}
          ${d.g("tick", 170, 240, `<circle r="30" fill="#2f9e57"/><path d="M-15 0l10 12l20 -24" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("minus", 450, 256, d.text(0, 0, "- 60", { size: 48, w: 800, fill: "#c22f22" }), { c: "h" })}
          ${d.g("glass", 170, 172, `<circle r="40" fill="#bfe0f255" stroke="#5a4a40" stroke-width="10"/><path d="M29 29L60 60" stroke="#5a4a40" stroke-width="15" stroke-linecap="round"/>`)}
          ${[0, 1].map((k) => d.g("tax" + k, 252 + k * 118, 346, `<rect x="-40" y="-40" width="80" height="84" rx="5" fill="#fff6d8" stroke="#8a6a3a" stroke-width="3"/>${d.text(0, -10, "Tax", { size: 24, w: 800 })}<circle cy="20" r="11" fill="#c22f22"/>`, { c: "h" })).join("")}`,
        lines: [
          { say: "The next morning, the daily check finds something. Two lists don't agree.", gap: 0.5, do: (s) => s.move("glass", 280, 0) },
          { say: "The first list is right. The second one has sixty shares too few.", cap: "The first list is right. The second one has 60 shares too few.", gap: 0.5, do: (s) => { s.hide("glass"); s.show("tick", "minus"); } },
          { say: "And a profit stands on two tax papers.", cap: "And a profit stands on 2 tax papers.", gap: 0.8, do: (s) => s.show("tax0", "tax1") },
        ] },
      { name: "How the lists are made", draw: (d) => `${sys(d, false)}
          ${d.g("t1", 472, 168, d.text(0, 0, "how many shares", { size: 20, w: 700, fill: "#fff" }), { c: "h" })}
          ${d.g("t2", 472, 318, d.text(0, 0, "shares bought together", { size: 20, w: 700, fill: "#fff" }), { c: "h" })}
          ${d.g("q", 576, 272, d.text(0, 0, "?", { size: 84, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "One list says how many shares you have. It comes from the trades.", gap: 0.4, do: (s) => { s.show("t1"); s.go("tr", "pos", { t: "trade" }); } },
          { say: "The other list keeps lots, the shares you bought together. A sister system takes each sale out.", gap: 0.4, do: (s) => { s.show("t2"); s.go("sis", "lots", { t: "sale" }); } },
          { say: "There was only one sale. So why are so many shares missing?", gap: 1, do: (s) => s.show("q") },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${box(d, "tb", 320, 362, 0.48)}
          ${d.bubble("three", 440, 102, "Three laddus!", { fill: "#fff1cf" })}${bag(d, "b1", 281, 368)}${bag(d, "b2", 359, 368)}`),
        lines: [
          { by: "jyotsna", say: "The database lost them!", gap: 0.5, do: (s) => s.look("jyotsna", 1.15) },
          { by: "phoolchand", say: "My nephew shouts: three laddus! The kettle is loud, and I don't answer. What does he do?", cap: "My nephew shouts: 3 laddus! The kettle is loud, and I don't answer. What does he do?", gap: 0.8, do: (s) => { s.cam(420, 225, 1.22); s.show("three"); } },
          { by: "jyotsna", say: "He shouts again. Oh! And you pack them twice!", gap: 0.8, do: (s) => { s.hide("tb"); s.show("b1", "b2"); s.cam(320, 240, 1.25); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#3b4060", "#2b2f48", { sky: "#1c2140" })}
          ${[0, 1].map((k) => `<g transform="translate(${220 + k * 200} 316)" opacity=".85"><rect x="-70" y="-30" width="140" height="60" rx="8" fill="#d9c56a"/>${d.text(0, 8, "sale", { size: 26, w: 800, fill: "#3b3210" })}</g>`).join("")}
          ${d.sign("s", 320, 180, "The same sale can come twice", { size: 28, c: "" })}`,
        lines: [
          { say: "Now you. Sometimes an answer is late, and the same sale comes again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Never send a sale again" }, { l: "B", t: "Give every sale its own number" }, { l: "C", t: "Repair the lists every morning" }] },
          { best: "B", say: "", gap: 0.7, do: (s) => s.cam(320, 195, 1.12), answers: {
            A: "Then nothing is counted twice. But a sale that really got lost never arrives. B is better: give every sale its own number.",
            B: "Good choice! The sale may come again. The system knows its number, and doesn't count it a second time.",
            C: "The daily check is good, and it found this one. But until morning the lists are wrong. B is better: give every sale its own number." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e9d8bc", "#c7a376", { sky: "" })}<rect x="20" y="316" width="600" height="20" rx="6" fill="#8a5a35"/>
          ${d.person("nephew", 74, 274, { style: "curly", hair: "#1f1b1a", cloth: "#3c8a78", skin: "#b97a4b", s: 0.6 })}
          ${box(d, "bx", 272, 260, 0.9)}${d.g("hole", 312, 237, `<circle r="21" fill="#f3e2c4"/><circle r="17" fill="none" stroke="#c22f22" stroke-width="4" stroke-dasharray="6 5"/>`, { c: "h" })}
          <g transform="translate(512 236)"><rect x="-74" y="-78" width="148" height="156" rx="8" fill="#fffdf6" stroke="#8a6a3a" stroke-width="3"/><path d="M-56 -78v156" stroke="#e5a3a3" stroke-width="3"/>${d.text(10, -46, "Lots", { size: 24, w: 800 })}</g>
          ${d.g("m1", 522, 232, d.text(0, 0, "- 60", { size: 34, w: 800, fill: "#c22f22" }), { c: "h" })}${d.g("m2", 522, 280, d.text(0, 0, "- 60", { size: 34, w: 800, fill: "#c22f22" }), { c: "h" })}
          ${d.g("clock", 512, 96, d.wallClock(0, 0, 9, 10, 1.2), { c: "h" })}
          ${d.bubble("sa", 92, 140, "Sale!", { fill: "#fff1cf" })}${d.bubble("sb", 108, 178, "Sale!", { fill: "#fff1cf" })}
          ${d.rule("Trying again is fine.", "Counting again isn't.")}`,
        lines: [
          { say: "Here's the cause. The database answered too late, so the sister system tried again.", gap: 0.5, do: (s) => s.show("clock", "sa", "sb") },
          { say: "The same sale was taken out twice.", gap: 0.6, do: (s) => { s.hide("sa", "sb"); s.show("m1", "m2", "hole"); } },
          { say: "Trying again is fine. Counting again isn't.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${sys(d, true)}
          ${d.g("lock", 401, 246, `<path d="M-10 -4V-16a10 10 0 0 1 20 0V-4" stroke="#c9d3de" stroke-width="6" fill="none"/><rect x="-17" y="-6" width="34" height="28" rx="6" fill="#f1c24a" stroke="#8a6a1d" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("key", 320, 70, "idempotency key", { size: 23, fill: "#cfe0ff" })}${d.sign("tag", 266, 196, "sale + number", { size: 19, fill: "#ffd54a" })}
          ${d.g("ok", 558, 246, `<circle r="20" fill="#2f9e57"/><path d="M-10 0l7 8l13 -16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.then("Before: taken out twice", "Now: taken out once", 352)}`,
        lines: [
          { say: "Now each sale has its own number, an idempotency key: count me only once.", gap: 0.5, do: (s) => { s.show("lock", "key", "tag", "ok"); s.go("sis", "lots", { t: "sale + number" }); } },
          { say: "And the database takes each sale only once from each lot.", gap: 0.8, do: (s) => { s.hide("key"); s.show("before", "after"); s.send([[138, 246], [380, 246]], { t: "sale + number", stop: true }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Every write of money", "needs its own number."], "The database is the last defence, if a program forgets.", "And a daily check finds what's left.", `<rect x="24" y="258" width="164" height="60" rx="10" fill="#b9543f"/><rect x="32" y="266" width="148" height="44" rx="6" fill="#f3e2c4"/>
          ${[0, 1, 2, 3].map((k) => `<path d="M${50 + k * 37} 262V190" stroke="#7a4b2a" stroke-width="3"/><rect x="${50 + k * 37}" y="190" width="28" height="24" rx="3" fill="#fff" stroke="#7a4b2a" stroke-width="2"/>${d.text(64 + k * 37, 208, String(k + 1), { size: 18, w: 800 })}${d.g("e" + k, 50 + k * 37, 272, ball(18))}`).join("")}`)
          .replace('fill="#ffd54a"', 'fill="none"').replace(/(data-id="l2" class="h">)<text[\s\S]*?<\/text>/, `$1<rect x="-190" y="-30" width="380" height="56" rx="10" fill="#ffd54a"/>${d.text(0, -6, "The database is the last defence,", { size: 19, w: 800 })}${d.text(0, 17, "if a program forgets.", { size: 19, w: 800 })}`),
        lines: [
          { by: "raghunandan", say: "Every write of money needs its own number.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "The database is the last defence, if a program forgets.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "And a daily check finds what's left.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "I gave my laddus numbers too. My nephew ate the evidence.", gap: 0.8, do: (s) => s.hide("e1", "e2") },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
