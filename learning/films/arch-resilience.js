/* The film of the resilience talk: the cooks who all wait at the back door */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#f0e3dc", "#cfae9f", { extra });
  const tick = (d, x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffaf0" stroke="#7a4b2a" stroke-width="3"/><path d="M${x} ${y}V${y - r + 5}M${x} ${y}h${r - 7}" stroke="#333" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  const spin = (x, y, r = 14, c = "#8fc1ff") => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="${r * 4} ${r * 3}" stroke-linecap="round"/>`;
  // A cook seen from behind: white jacket, dark hair, white hat
  const cookShape = `<path d="M-28 62C-28 20 -20 6 0 6S28 20 28 62Z" fill="#fbf7f0" stroke="#b9a99a" stroke-width="2"/><path d="M-12 62V34M12 62V34" stroke="#d9cdbf" stroke-width="3"/><path d="M-14 30L0 44L14 30" stroke="#c2572b" stroke-width="4" fill="none"/><circle cy="-10" r="17" fill="#b97a4b"/><path d="M-17 -10C-20 -36 20 -36 17 -10C10 -2 -10 -2 -17 -10Z" fill="#2a2120"/><path d="M-15 -28V-40C-32 -44 -24 -66 -8 -58C-4 -72 14 -70 13 -58C28 -64 32 -42 15 -40V-28Z" fill="#fff" stroke="#b9a99a" stroke-width="2"/>`;
  const cook = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, cookShape, { s, c });
  const door = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="10"/><path d="M${x + 5} ${y + h - 60}q${w / 4} -34 ${w / 2} 0t${w / 2 - 10} 0V${y + h - 5}H${x + 5}Z" fill="#9cc48a"/>`;
  const stove = (d, x) => `<rect x="${x}" y="268" width="200" height="84" rx="8" fill="#6d6a70"/><path d="M${x + 16} 300h168" stroke="#4a474e" stroke-width="6"/>${[x + 55, x + 145].map((c) => `<ellipse cx="${c}" cy="268" rx="38" ry="7" fill="#3a373e"/><path d="M${c - 32} 230h64v34q-32 12 -64 0Z" fill="#c9ced6"/><ellipse cx="${c}" cy="230" rx="32" ry="8" fill="#5d6776"/>`).join("")}`;
  const kitchen = (extra) => `<rect width="640" height="400" fill="#f0e3dc"/><path d="M0 330H640V400H0Z" fill="#cfae9f"/>${extra}`;
  const win = (x, y) => `<rect x="${x}" y="${y}" width="96" height="82" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M${x + 48} ${y}v82M${x} ${y + 41}h96" stroke="#7a4b2a" stroke-width="4"/>`;
  const sys = (d, extra, c = "h", w = 104, last = true) => d.system({
    fans: [1, 2, "Fans", "", { c: c, w }], book: [2, 2, "Booking", "", { c, w }], pay: [3, 2, "Payments", "", { c, w }], partner: [4, 2, "Partner", "", { c, w, fill: "#ffd9a0" }] },
    last ? ["fans>book", "book>pay", "pay>partner"] : ["fans>book", "book>pay"], extra);
  const route = [[92, 158], [244, 158], [396, 158], [548, 158]];

  window.LabFilm.films["arch-resilience"] = { title: "Nothing was broken, and nothing moved", cast: { ...T },
    scenes: [
      { name: "The quiet kitchen", draw: (d) => `${room(d)}${d.text(250, 58, "Nothing was broken,", { size: 34, w: 800, fill: "#4a2a1c" })}${d.text(250, 100, "and nothing moved", { size: 34, w: 800, fill: "#a8552b" })}
          ${door(276, 148, 340, 190)}${stove(d, 30)}
          ${d.g("row", 0, 0, [318, 382, 446, 510, 574].map((x, k) => cook(d, "c" + k, x, 290 + (k % 2) * 6, 1.05)).join(""))}`,
        lines: [{ say: "Five cooks, full of energy. Nobody cooks. What are they waiting for?", gap: 0.8, do: (s) => s.cam(350, 210, 1.04) }] },
      { name: "Saturday morning", draw: (d) => `${room(d)}
          ${d.g("clock", 130, 72, `${d.wallClock(0, 0, 10, 4, 1.2)}${d.text(0, 64, "10:04", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.who("rajendra", 300, 262, 1.2)}${d.table()}
          ${d.laptop("lap", 108, 292, d.g("wait", 0, 0, [-55, 0, 55].map((x) => spin(x, 0, 17)).join(""), { c: "h" }), { s: 0.7 })}
          <ellipse cx="424" cy="356" rx="60" ry="16" fill="#fffdf6" stroke="#0003" stroke-width="2"/><ellipse cx="424" cy="351" rx="44" ry="11" fill="#d9a45c"/><path d="M400 350h8M426 347h10M440 354h7" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round"/>
          ${d.g("steam", 424, 322, `<path d="M-16 14q-10 -14 0 -28M4 16q-10 -14 0 -28M24 14q-10 -14 0 -28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`)}
          ${d.phone("ph", 556, 256, d.g("us", 0, 0, `<rect x="-42" y="-34" width="84" height="66" rx="10" fill="#dff5e3"/>${d.text(0, -6, "Is it", { size: 21, w: 800 })}${d.text(0, 21, "us?", { size: 21, w: 800 })}`, { c: "h" }), { s: 0.9, c: "h" })}
          ${d.g("mil", 446, 182, `<clipPath id="res-mil"><circle r="40"/></clipPath><circle r="40" fill="#fdf3e4"/><g clip-path="url(#res-mil)">${d.person("", 0, 36, { ...T.milind.face, s: 0.52 })}</g><circle r="40" fill="none" stroke="#7c7a3e" stroke-width="4"/>`, { c: "h" })}`,
        lines: [
          { say: "The tickets for the big cricket final went on sale at ten. Suresh wants breakfast.", do: (s) => { s.show("clock"); s.cam(300, 200, 1.04); } },
          { by: "milind", say: "Fans say the site is frozen. Even the seat map. Is it us?", gap: 0.7, do: (s) => { s.cam(360, 220, 1.06); s.show("ph", "us", "mil"); } },
          { by: "rajendra", say: "I don't know. Nothing is broken. Everything is just waiting.", do: (s) => { s.cam(); s.show("wait"); } },
          { say: "His bread is waiting, too. It's already cold.", gap: 0.8, do: (s) => { s.cam(411, 240, 1.4); s.hide("steam"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 330H640V400H0Z" fill="#cfae9f"/>
          ${[["MelaPass", 30], ["Payment partner", 410]].map(([t, x]) => `<rect x="${x}" y="90" width="200" height="160" rx="12" fill="#20303f" stroke="#39434f" stroke-width="8"/>${d.text(x + 100, 128, t, { size: 21, w: 800, fill: "#fff" })}<path d="M${x + 100} 254v30M${x + 66} 286h68" stroke="#39434f" stroke-width="8"/>`).join("")}
          ${d.g("err", 130, 200, d.text(0, 0, "Errors: 0", { size: 28, w: 800, fill: "#7df0a8" }), { c: "h" })}
          ${d.g("well", 510, 200, d.text(0, 0, "All is well", { size: 28, w: 800, fill: "#7df0a8" }), { c: "h" })}
          ${d.g("seats", 320, 214, `<rect x="-56" y="-34" width="112" height="80" rx="10" fill="#fffdf6" stroke="#8a6a5a" stroke-width="3"/><path d="M-30 -22H30" stroke="#7d5a94" stroke-width="8" stroke-linecap="round"/>${[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => `<circle cx="${-36 + c * 18}" cy="${r * 16}" r="6" fill="#4f9a6a"/>`).join("")).join("")}`, { c: "h" })}
          ${d.g("turn", 320, 140, `<circle r="30" fill="#fffdf6"/>${spin(0, 0, 18, "#c2572b")}`, { c: "h" })}`,
        lines: [
          { say: "No crash, no error. The payment partner says: all is well.", do: (s) => s.show("err", "well") },
          { say: "So why can't a fan even look at a seat?", gap: 0.9, do: (s) => { s.show("seats", "turn"); s.cam(320, 200, 1.08); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${d.g("stay", 548, 212, `<rect x="-30" y="-15" width="60" height="30" rx="7" fill="#ffd54a"/>${d.text(0, 6, "pay", { size: 17, w: 800 })}`, { c: "h" })}${d.num("slow", 320, 304, "30 seconds", "instead of 0.3")}`),
        lines: [
          { say: "Booking shows the seats and takes the orders.", do: (s) => { s.show("fans", "book"); s.send([route[0], route[1], route[0]], { t: "seat?", wait: 600, ms: 1100 }); } },
          { say: "For the money, it asks our payment service, and that asks the partner.", do: (s) => { s.show("pay", "partner"); s.send([...route, ...route.slice(0, 3).reverse()], { t: "pay", fill: "#c9f2d6", wait: 700, ms: 550 }); } },
          { say: "Normally, the partner answers in a blink. Today it needs up to thirty seconds.", cap: "Normally, the partner answers in a blink. Today it needs up to 30 seconds.", gap: 0.8, do: (s) => { s.send(route, { t: "pay", fill: "#c9f2d6", ms: 600 }); s.show("stay", "slow"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `<rect x="90" y="14" width="360" height="102" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>
            ${d.g("empty", 270, 65, `${tick(d, -30, 0, 34).replace(/<path[^>]*\/>$/, "")}${d.text(34, 16, "?", { size: 46, w: 800, fill: "#8a6a5a" })}`, { c: "h" })}
            ${d.g("hundred", 270, 78, d.text(0, 0, "100 seconds", { size: 34, w: 800, fill: "#c2572b" }), { c: "h" })}`), ["ujwala", "pournima", "ganesh", "sudhir"],
          { tea: false, extra: `${d.g("big", 244, 362, `<rect x="-42" y="-28" width="84" height="60" rx="8" fill="#46586a"/><path d="M-30 -14h60M-30 0h60M-30 14h40" stroke="#2c3947" stroke-width="5"/><circle cx="28" cy="18" r="5" fill="#7df0a8"/>`, { c: "h" })}${[0, 1, 2].map((k) => d.g("m" + k, 340 + k * 56, 364, `<rect x="-24" y="-26" width="48" height="56" rx="7" fill="#46586a"/>${tick(d, 0, -8, 13)}${tick(d, 0, 18, 9)}`, { c: "h" })).join("")}` }),
        lines: [
          { by: "ujwala", say: "The partner was slow. Why did our whole site stop?", gap: 0.7, do: (s) => s.look("ujwala", 1.2) },
          { by: "pournima", say: "Do we need a bigger server?", do: (s) => { s.look("pournima", 1.15); s.show("big"); } },
          { by: "ganesh", say: "We had more copies that day. They filled up with waiting, too.", do: (s) => { s.hide("big"); s.cam(380, 260, 1.2); s.show("m0", "m1", "m2"); } },
          { by: "sudhir", say: "How long does our code wait before it gives up?", gap: 0.9, do: (s) => { s.hide("m0", "m1", "m2"); s.cam(320, 190, 1.08); s.show("empty"); } },
          { by: "ganesh", say: "A hundred seconds. Nobody chose that. It was simply there.", cap: "100 seconds. Nobody chose that. It was simply there.", gap: 0.9, do: (s) => { s.hide("empty"); s.show("hundred"); s.cam(320, 190, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 4, "10:04, and 25,000 fans at checkout"),
        lines: [
          { say: "Now you. The partner will be slow again one day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Add more servers for such days" },
            { l: "B", t: "Wait longer, so fewer payments fail" },
            { l: "C", t: "Wait two seconds, then stop asking for a while" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then more servers wait at the same door, and the partner gets even more calls. C is better: stop waiting.",
            B: "The fans see the same problem, only later. And more calls pile up. C is better: a short wait and a clear answer.",
            C: "Good choice! The fan gets a quick answer, and the seat stays held. And the partner can rest." } },
        ] },
      { name: "The back door", draw: (d) => kitchen(`${win(244, 56)}${door(368, 130, 244, 200)}
          ${d.g("glow", 130, 268, `<ellipse rx="130" ry="80" fill="#ffd98a" fill-opacity=".55"/>`)}${cook(d, "w3", 80, 214, 1, "slow")}${cook(d, "w2", 180, 214, 1, "slow")}${stove(d, 30)}
          ${cook(d, "n1", 40, 190, 1, "h slow")}${cook(d, "n2", 110, 190, 1, "h slow")}
          ${cook(d, "w1", 562, 264, 1)}
          ${d.g("watch", 528, 196, tick(d, 0, 0, 18), { c: "h" })}
          ${d.rule("Don't wait for ever.", "Clearly broken? Pause.")}`),
        lines: [
          { by: "sudhir", say: "One cook waits for the vegetables. They don't come.", do: (s) => { s.cam(480, 240, 1.3); s.show("watch"); } },
          { say: "A second cook goes to look, then a third. Soon, nobody is at the stove.", do: (s) => { s.cam(); s.hide("watch"); s.move("w2", 322, 56, 1); s.move("w3", 362, 44, 1); s.hide("glow"); } },
          { say: "More cooks don't help. They'd wait at the same door.", gap: 0.8, do: (s) => { s.show("n1", "n2"); s.move("n1", 342, 80, 1); s.move("n2", 212, 68, 1); } },
          { say: "So don't wait for ever. When it's clearly broken, stop asking for a while.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("gap", 472, 158, `<path d="M-20 0H20" stroke="#8fa3b8" stroke-width="4" stroke-dasharray="5 6"/>`)}
          ${d.g("shut", 472, 158, `<path d="M-18 0H18" stroke="#7df0a8" stroke-width="7" stroke-linecap="round"/><circle cx="-18" r="6" fill="#fff"/><circle cx="18" r="6" fill="#fff"/>`, { c: "h" })}
          ${d.g("open", 472, 158, `<path d="M-18 0L9 -26" stroke="#ffd54a" stroke-width="7" stroke-linecap="round"/><circle cx="-18" r="6" fill="#fff"/><circle cx="18" r="6" fill="#8fa3b8"/>`, { c: "h" })}
          ${d.g("two", 548, 82, `${tick(d, -34, 0, 20)}${d.text(24, 8, "2 s", { size: 24, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.phone("ph", 108, 292, `${d.text(0, -18, "Busy.", { size: 18, w: 800 })}${d.text(0, 12, "Your seat", { size: 17, w: 700 })}${d.text(0, 36, "is held.", { size: 17, w: 700 })}`, { c: "h" })}
          ${d.sign("price", 472, 262, "A few no's too many", { size: 20 })}
          ${d.then("Before: 23 minutes frozen", "Now: quick answer, seat held", 356)}`, "", 104, false),
        lines: [
          { say: "Now each try ends after two seconds.", cap: "Now each try ends after 2 seconds.", do: (s) => { s.hide("gap"); s.show("shut", "two"); s.send([...route, route[2]], { t: "pay", fill: "#c9f2d6", wait: 500, ms: 700 }); } },
          { say: "If too many fail, a switch opens, like in a fuse box at home.", do: (s) => { s.hide("shut", "two"); s.show("open"); s.cam(440, 170, 1.4); } },
          { say: "The fan reads: busy, your seat is held. And the seat map works.", do: (s) => { s.cam(); s.show("ph"); s.send([route[0], route[1], route[0]], { t: "seat?", wait: 700, ms: 600 }); } },
          { say: "Now and then, a few calls test the partner. When it answers, the switch closes.", do: (s) => { s.send([route[2], route[3], route[2]], { t: "test", ms: 900 }); s.hide("open"); s.show("shut"); } },
          { say: "In a later sale, the partner is slow again. Ninety-two of a hundred such fans paid within three minutes.", cap: "The partner is slow again. 92 of 100 such fans paid within 3 minutes.", gap: 0.8, do: (s) => { s.hide("ph"); s.show("before", "after"); } },
          { say: "The price: while it's open, some payments are refused that might have worked.", gap: 0.8, do: (s) => { s.hide("before", "after", "shut"); s.show("open", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", "Every partner is slow one day", "Wait briefly, answer clearly", "Keep the rest working", `
          ${d.g("back", 105, 0, `${door(-72, 88, 144, 228)}<rect x="-64" y="150" width="128" height="66" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 177, "Back in", { size: 19, w: 800 })}${d.text(0, 203, "15 seconds", { size: 19, w: 800 })}`)}
          ${d.g("warm", 0, 0, `<rect x="24" y="180" width="164" height="60" rx="6" fill="#6d6a70"/>${cook(d, "k1", 62, 140, 0.9)}${cook(d, "k2", 150, 140, 0.9)}${d.who("rajendra", 106, 280, 1)}<ellipse cx="106" cy="352" rx="50" ry="13" fill="#fffdf6" stroke="#0003" stroke-width="2"/><ellipse cx="106" cy="348" rx="36" ry="9" fill="#d9a45c"/><path d="M90 340q-8 -10 0 -20M108 340q-8 -10 0 -20M126 340q-8 -10 0 -20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "You call somebody else's service? It will be slow one day.", do: (s) => s.show("l1") },
          { by: "ganesh", say: "Short wait, then a clear answer.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "rajendra", say: "And my bread is warm today.", gap: 0.9, do: (s) => { s.hide("back"); s.show("warm"); s.cam(); } },
          { say: "On the page, the same bad morning runs again, minute by minute. This time, the seat map stays open.", do: (s) => s.cam() },
        ] },
    ] };
})();
