/* Interview film, question 183: the old order book is back */
(() => {
  const T = window.LabFilm.team;
  const plant = `<g transform="translate(62 250)"><path d="M0 0C-44 -20 -48 -68 -30 -84C-10 -62 -2 -34 0 0ZM0 0C-6 -50 4 -92 18 -104C32 -76 22 -34 0 0ZM0 0C24 -36 46 -52 58 -46C48 -18 26 -4 0 0Z" fill="#5d8a5e"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(262, 356) + extra });
  const book = (d, id, x, y, s, col, label, c = "") => d.g(id, x, y, `<rect x="-58" y="-34" width="116" height="70" rx="6" fill="#0002" transform="translate(4 5)"/><rect x="-58" y="-36" width="116" height="70" rx="6" fill="${col}"/><path d="M-44 -36V34" stroke="#0004" stroke-width="5"/><path d="M-58 28H58" stroke="#f4ead2" stroke-width="7"/><rect x="-30" y="-20" width="76" height="28" rx="4" fill="#fbf3dc"/>${d.text(8, 0, label, { size: 17, w: 800, fill: "#5a2a1a" })}`, { s, c });
  const hands = (x, y) => `<ellipse cx="${x - 52}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/><ellipse cx="${x + 52}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/>`;
  const uncle = (d, x, y, s) => d.g("uncle", x, y, d.person("uncleP", 0, 0, { style: "old", hair: "#e4e4e4", moustache: "#f2f2f2", cloth: "#7a6a9c", skin: "#a96b3d" }) + `<path d="M-30 -96C-28 -132 28 -132 30 -96Z" fill="#e2bd6a"/><ellipse cy="-96" rx="50" ry="10" fill="#e2bd6a"/><path d="M-29 -102H29" stroke="#a3432f" stroke-width="7"/>`, { s });
  const suitcase = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-16 -34V-48H16V-34" fill="none" stroke="#5f3820" stroke-width="7"/><rect x="-44" y="-36" width="88" height="66" rx="10" fill="#9a5b36"/><path d="M-22 -36V30M22 -36V30" stroke="#e8c27a" stroke-width="7"/></g>`;
  const shop = (d) => d.room("#efe6d2", "#cbb08a", { extra: `<g transform="translate(24 130)"><path d="M0 30H120M0 90H120" stroke="#8a5a35" stroke-width="7"/><g fill="#c98a4b"><rect x="8" y="2" width="28" height="26" rx="4"/><rect x="46" y="8" width="22" height="20" rx="4"/><rect x="80" y="0" width="30" height="28" rx="4"/><rect x="14" y="60" width="34" height="28" rx="4"/><rect x="66" y="56" width="26" height="32" rx="4"/></g></g>` });
  const cloudShop = `<path d="M-80 30C-112 28 -108 -18 -72 -14C-72 -52 -20 -62 -4 -34C20 -60 70 -40 64 -10C104 -14 108 30 72 30Z" fill="#fff" stroke="#b9cbe0" stroke-width="3"/><path d="M-24 24V-4H24V24Z" fill="#f0c99a"/><path d="M-32 -2L0 -24L32 -2Z" fill="#c2572b"/><rect x="-7" y="6" width="14" height="18" fill="#7a4b2a"/>`;
  const books = (d) => `${book(d, "red", 100, 290, 1.1, "#a8392f", "Orders")}${book(d, "blue2", 116, 214, 1, "#3b6ea5", "New")}`;
  const sys = (d, extra, late) => d.system({
    sup: [1, 2, "Suppliers", "🚚", late ? { c: "h" } : {}], post: [2, 2, "Signpost", "🪧", late ? { c: "h" } : {}],
    own: [3, 1, "Own site", "🏭"], cloud: [3, 3, "Cloud site", "☁️"],
    old: [4, 1, "Old orders", "", { drum: true }], neu: [4, 3, "New orders", "", { drum: true }],
  }, ["sup>post", "post>own", "post>cloud", "own>old", "cloud>neu"], extra);

  window.LabFilm.films["sa-m04-q183"] = { title: "I'm back! said the old order book", cast: { ...T },
    scenes: [
      { name: "The shop", draw: (d) => `${shop(d)}${uncle(d, 250, 262, 1.15)}${d.table(300)}${suitcase(108, 340)}
          ${book(d, "red", 388, 322, 1.35, "#a8392f", "Orders")}
          <rect width="640" height="112" fill="#2c2440d9"/>${d.title("I'm back!", "said the old order book", 50)}
          ${d.bubble("open", 410, 170, "I'm open!", { fill: "#fff1cf" })}`,
        lines: [
          { say: "A shopkeeper comes home from his holiday. He opens his old order book, and he's very happy.", gap: 0.8, do: (s) => { s.show("open"); s.on("uncle", "hop"); } },
        ] },
      { name: "The question", draw: (d) => room(d, `${book(d, "red", 430, 316, 0.95, "#a8392f", "Orders")}${hands(430, 320)}${d.sign("miss", 320, 72, "Missing: 2 hours of orders", { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Rohan has an interview today. He has his uncle's order book with him.", do: (s) => s.cam(420, 270, 1.3) },
          { by: "madhavi", say: "A factory's website moves to the cloud during a problem. Later it moves back by itself, and two hours of orders are missing. Why?", cap: "A factory's website moves to the cloud during a problem. Later it moves back by itself, and 2 hours of orders are missing. Why?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.15); s.show("miss"); } },
          { by: "tanay", say: "It moved back by itself? My uncle does that too.", gap: 0.8, do: (s) => { s.hide("miss"); s.cam(410, 240, 1.35); } },
        ] },
      { name: "The good news", draw: (d) => `${d.room("#e7e2d5", "#c3b59a", { extra: `<g transform="translate(500 24)"><path d="M14 94V40H28V94M38 94V62H104V94Z" fill="#8a6a5a"/><circle cx="24" cy="28" r="9" fill="#fff"/><circle cx="36" cy="18" r="11" fill="#fff"/><rect x="56" y="76" width="30" height="14" fill="#d2452f"/><rect x="86" y="80" width="14" height="10" fill="#46586a"/><circle cx="64" cy="92" r="5" fill="#222"/><circle cx="92" cy="92" r="5" fill="#222"/></g>` })}
          ${d.who("chitralekha", 320, 262, 1.25)}${d.table()}
          ${d.g("cloud", 130, 100, cloudShop, { c: "h" })}
          ${d.laptop("own", 510, 298, d.text(0, -8, "Own site:", { size: 24, fill: "#fff" }) + d.text(0, 26, "healthy", { size: 26, w: 800, fill: "#7df0a8" }), { s: 0.85, c: "h" })}
          ${d.phone("call", 118, 294, d.text(0, 14, "📞", { size: 40 }), { s: 0.8, c: "h" })}
          ${d.bubble("where", 165, 188, "Where is my order?", { fill: "#fff1cf" })}`,
        lines: [
          { say: "At the factory, their own site was down. Suppliers used the copy in the cloud.", do: (s) => s.show("cloud") },
          { say: "Then their own site wakes up, and all the traffic comes home.", do: (s) => { s.show("own"); s.send([[140, 110], [510, 280]], { t: "traffic", fill: "#c9f2d6", wait: 600, ms: 1600 }); } },
          { by: "chitralekha", say: "How nice! I didn't even press a button.", gap: 0.8, do: (s) => s.cam(350, 220, 1.3) },
          { say: "Then a supplier calls. Where is my order from this morning?", gap: 0.8, do: (s) => { s.cam(); s.show("call", "where"); s.on("call", "shake"); } },
        ] },
      { name: "The puzzle", draw: (d) => sys(d, `
          ${d.g("fill", 548, 250, `<g fill="#ffd54a" stroke="#a8743f" stroke-width="1.5"><rect x="-34" y="24" width="68" height="7" rx="2"/><rect x="-30" y="16" width="68" height="7" rx="2"/><rect x="-36" y="32" width="68" height="7" rx="2"/></g>`, { c: "h" })}
          ${d.sign("noans", 250, 48, "No answer", { fill: "#22303c", ink: "#ffd54a" })}
          ${d.num("two", 230, 326, "2 hours", "of new orders")}`, true),
        lines: [
          { by: "chitralekha", say: "Both sites are healthy. So where are the orders?", gap: 0.8 },
          { say: "A signpost sends the suppliers to a site. All the time, it asks: are you awake?", do: (s) => { s.show("sup", "post"); s.send([[244, 158], [396, 70]], { t: "Awake?", wait: 900, ms: 1500, stop: true }); } },
          { say: "Their own site didn't answer, so the signpost showed the way to the cloud.", do: (s) => { s.on("post-own", "dead"); s.show("noans"); s.send([[92, 158], [244, 158], [396, 246], [548, 246]], { t: "orders", wait: 500 }); } },
          { say: "For two hours, new orders went into the cloud database.", cap: "For 2 hours, new orders went into the cloud database.", gap: 0.6, do: (s) => { s.hide("noans"); s.show("fill", "two"); s.on("neu", "hot"); } },
        ] },
      { name: "The first idea", draw: (d) => room(d, `${book(d, "red", 432, 354, 0.9, "#a8392f", "Orders")}${book(d, "blue", 640, 354, 0.9, "#3b6ea5", "New", "h")}${d.sign("one", 320, 72, "Own site → Cloud", { fill: "#22303c", ink: "#ffd54a", size: 23 })}`),
        lines: [
          { by: "tanay", say: "Maybe the copying between the sites was too slow?", gap: 0.8, do: (s) => s.cam(410, 240, 1.3) },
          { by: "madhavi", say: "It only went one way: from their own site to the cloud. Who copied the new orders back?", gap: 0.8, do: (s) => { s.cam(290, 200, 1.15); s.show("one"); } },
          { by: "tanay", say: "Nobody! My uncle was away, and our neighbour wrote the orders in a new book.", gap: 0.8, do: (s) => { s.hide("one"); s.cam(440, 260, 1.3); s.show("blue"); s.move("blue", -96, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 10, "14:10, and suppliers are asking for their orders"),
        lines: [
          { say: "Now you. Both databases have orders that the other one doesn't have. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send only the missing orders again, through the normal order form" },
            { l: "B", t: "Copy the whole cloud database over the old one" },
            { l: "C", t: "Send everybody back to the cloud" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! First stop new writes in the cloud. Each order has its own key, so sending it twice does no harm.",
            B: "Quick, but dangerous. Their own site has taken new orders too, and you'd wipe them out. A is better: send only the missing ones.",
            C: "Now the orders from their own site are missing there. You still have two books. A is better: send only the missing ones." } },
        ] },
      { name: "The cause", draw: (d) => `${shop(d)}${uncle(d, 215, 262, 1.1)}${d.person("passer", 556, 266, { style: "bob", hair: "#1f1b1a", cloth: "#c2803b", skin: "#c58a5a", s: 1.05 })}${d.table(300)}
          ${d.g("glow", 440, 326, `<ellipse rx="96" ry="58" fill="#ffe9a0" opacity=".85"/>`, { c: "h" })}
          ${book(d, "red", 215, 326, 1.15, "#a8392f", "Orders")}${book(d, "blue", 440, 326, 1.15, "#3b6ea5", "New")}
          ${d.g("dust", 215, 298, `<g fill="#cfc6b8"><circle cx="-44" cy="4" r="9"/><circle cx="-28" cy="0" r="12"/><circle cx="30" cy="2" r="11"/><circle cx="48" cy="6" r="8"/></g>`, { c: "h" })}
          ${d.bubble("ask", 486, 100, "Are you open?")}${d.bubble("open", 290, 100, "I'm open!", { fill: "#fff1cf" })}
          ${d.sign("notread", 440, 214, "Not read yet", { size: 21 })}
          ${d.rule("Awake isn't the same as up to date.", "A person decides the way back.")}`,
        lines: [
          { say: "Here's the cause. The signpost asks only one thing: are you open?", gap: 0.6, do: (s) => s.show("ask", "open") },
          { say: "It never asks: have you read the new book?", gap: 0.8, do: (s) => { s.hide("ask", "open"); s.show("glow", "dust", "notread"); s.cam(340, 250, 1.2); } },
          { say: "Awake isn't the same as up to date. A person decides the way back.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("gate", 318, 104, `<path d="M-22 -22V24M22 -22V24" stroke="#e8c27a" stroke-width="7" stroke-linecap="round"/>`)}
          ${d.g("bar", 318, 104, `<rect x="-28" y="-9" width="56" height="18" rx="6" fill="#ffd54a"/><path d="M-16 -9l-8 18M2 -9l-8 18M20 -9l-8 18" stroke="#22303c" stroke-width="5"/>`, { c: "h" })}
          ${d.sign("closed", 160, 62, "Closed by a person", { size: 19 })}
          ${d.sign("check", 230, 334, "Nothing missing? ✓", { fill: "#dff5e3", size: 22 })}
          ${d.sign("before", 320, 318, "Before: 2 hours of orders missing", { fill: "#ffe0d8", size: 20 })}${d.sign("after", 320, 368, "Now: copy, check, then open", { fill: "#dff5e3", size: 20 })}
          ${d.sign("price", 250, 342, "The price: a few quiet minutes", { fill: "#fff1cf", size: 20 })}`),
        lines: [
          { by: "chitralekha", say: "Now, when we move to the cloud, I close the way back.", gap: 0.6, do: (s) => { s.show("bar", "closed"); s.on("post-own", "dead"); } },
          { by: "chitralekha", say: "Then we copy the orders home, stop writing for a short time, and check.", gap: 0.6, do: (s) => { s.send([[548, 246], [548, 70]], { t: "new orders", wait: 300, ms: 2000 }); s.show("check"); } },
          { say: "Only then does she open the gate.", gap: 0.8, do: (s) => { s.hide("bar", "closed", "check"); s.off("post-own", "dead"); s.show("before", "after"); } },
          { say: "The price: more time in the cloud, and a few minutes without new orders.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Healthy isn't up to date", "First the data, then the traffic", "Practise the way back", books(d))}${d.bubble("open", 110, 140, "I'm open!", { fill: "#fff1cf" })}`,
        lines: [
          { by: "tanay", say: "The health check sees the server. It doesn't see the orders.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So the way back is a plan with a person, and we practise it.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "And the uncle? Now he reads the blue book first, and then he calls: I'm open!", gap: 0.8, do: (s) => { s.show("l3", "open"); s.on("blue2", "hop"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
