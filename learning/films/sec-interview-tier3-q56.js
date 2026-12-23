/* Interview film: One packet is called back (security, question 56) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  const packet = (x, y, fill = "#d9772f", s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-20 -30H20L24 30H-24Z" fill="${fill}"/><path d="M-20 -30l5 -7l5 7l5 -7l5 7l5 -7l5 7l5 -7l5 7Z" fill="${fill}"/><rect x="-13" y="-10" width="26" height="22" rx="4" fill="#fff3d6"/><circle cy="1" r="6" fill="#c2483f"/></g>`;
  const steam = (x, y) => `<path d="M${x - 8} ${y}q-8 -12 0 -22M${x + 8} ${y}q-8 -12 0 -22" stroke="#fffaf0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>`;
  const pot = (x, y, s = 1, col = "#7d8794") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -20H30V14Q30 26 18 26H-18Q-30 26 -30 14Z" fill="${col}"/><rect x="-36" y="-28" width="72" height="10" rx="5" fill="#59626e"/><rect x="-7" y="-36" width="14" height="9" rx="3" fill="#59626e"/></g>`;
  const tin = `<rect x="-22" y="-28" width="44" height="56" rx="7" fill="#c9ced6"/><rect x="-25" y="-36" width="50" height="12" rx="5" fill="#8f9aa6"/><rect x="-22" y="-8" width="44" height="22" fill="#b6bcc6"/>`;
  const tinAt = (d, id, x, y, rot = 0) => d.g(id, x, y, `<g transform="rotate(${rot})">${tin}</g>`);
  const keys = (cx, fill) => [-1, 0, 1].map((k) => `<g transform="translate(${cx + k * 15} 0) rotate(${k * -18})"><circle r="6" fill="none" stroke="${fill}" stroke-width="3.5"/><path d="M0 6V26M0 19h7M0 26h7" stroke="${fill}" stroke-width="3.5"/></g>`).join("");
  const kitchen = (d, c) => `${d.wire("w1", 154, 120, 178, 120, c)}${d.wire("w2", 302, 120, 326, 120, c)}${d.wire("w3", 474, 120, 500, 120, c)}${d.wire("w4", 400, 147, 400, 233, c)}
    ${d.node("packets", 92, 120, "Packets", { w: 124, c })}${d.node("build", 240, 120, "Build", { w: 124, c })}${d.node("pots", 400, 120, "Finished pots", { w: 148, c })}${d.node("guests", 560, 120, "Guests", { w: 120, c })}${d.node("test", 400, 260, "Test kitchen", { w: 148, c })}`;
  window.LabFilm.films["sec-interview-tier3-q56"] = { title: "One packet is called back", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The packet", draw: (d) => `<rect width="640" height="400" fill="#7a5a48"/><circle cx="320" cy="250" r="240" fill="#ffd98a" opacity=".16"/>
          ${[130, 240, 350].map((x, k) => pot(x + 80, 196, 1, "#9aa3ae") + steam(x + 80, 150)).join("")}
          <path d="M40 300H600V316H40ZM40 376H600V392H40Z" fill="#a8743f"/>
          ${[80, 140, 200, 260, 320, 380, 440, 500, 560].map((x) => packet(x, 346)).join("")}${[80, 140, 200, 260, 380, 440, 500, 560].map((x) => packet(x, 270)).join("")}
          ${d.g("one", 320, 270, packet(0, 0) + d.g("tag", 0, 8, `<path d="M0 -8V4" stroke="#fff" stroke-width="2"/><rect x="-62" y="4" width="124" height="28" rx="6" fill="#ffd54a"/>${d.text(0, 24, "Please return", { size: 17, w: 800 })}`))}
          ${d.title("One packet is called back", "Which kitchen used it?", 56)}`,
        lines: [ { say: "One little packet of spice is called back. But who has already cooked with it?", gap: 0.8, do: (s) => { s.on("tag", "shake"); } } ] },
      { name: "The question", draw: (d) => `${room(d)}${tinAt(d, "tin", 420, 312, -6)}
          ${d.sign("at9", 300, 56, "At 09:00: a bad library", { size: 24 })}
          ${d.sign("nolabel", 340, 268, "no label?", { size: 18, fill: "#ffd9a8" })}`,
        lines: [
          { by: "madhavi", say: "At nine, you hear that a popular library is bad. Do you use it? You don't know. What now?", cap: "At 09:00, you hear a popular library is bad. Do you use it? You don't know. What now?", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("at9"); } },
          { by: "tanay", say: "Oh. We have many spice tins at home. And no labels.", gap: 0.8, do: (s) => { s.hide("at9"); s.cam(410, 250, 1.45); s.show("nolabel"); s.move("tin", 0, -30); s.on("tin", "shake"); } },
        ] },
      { name: "Nine o'clock at VaultPay", draw: (d) => `${d.room("#f1ead9", "#cdbb98")}${d.wallClock(70, 70, 9, 0)}
          ${d.g("lights", 250, 66, [-80, -40, 0, 40, 80].map((x) => `<circle cx="${x}" r="16" fill="#35c46a" opacity=".25"/><circle cx="${x}" r="9" fill="#35c46a"/>`).join(""), { c: "h" })}
          ${d.who("chitralekha", 130, 262, 1.2)}${d.table()}
          ${d.g("q", 310, 222, d.text(0, 0, "?", { size: 90, w: 800, fill: "#a86a2a" }), { c: "h" })}
          ${d.g("v1", 270, 296, packet(0, 0, "#d9772f", 1.05) + d.sign("t1v", 0, 56, "7.2.1", { size: 18, c: "" }), { c: "h" })}
          ${d.g("v2", 356, 296, packet(0, 0, "#c2483f", 1.05) + d.sign("t2v", 0, 56, "7.2.2", { size: 18, c: "" }), { c: "h" })}
          ${d.laptop("lap", 508, 268, d.text(0, -10, "Warning:", { size: 22, fill: "#ffd54a" }) + d.text(0, 24, "2 bad versions", { size: 22, fill: "#fff" }), { s: 0.85, c: "h" })}`,
        lines: [
          { say: "We're at VaultPay, a payment company. Chitralekha reads the warning.", do: (s) => s.show("lap") },
          { by: "chitralekha", say: "A library is a ready piece of code. Somebody put bad code into two versions.", gap: 0.6, do: (s) => { s.show("v1", "v2"); s.cam(320, 240, 1.04); } },
          { say: "She looks around. Everything works, and no alarm rings.", do: (s) => { s.cam(); s.show("lights"); } },
          { say: "So is the packet in our kitchen, or not?", gap: 0.8, do: (s) => { s.show("q"); s.cam(320, 220, 1.04); } },
        ] },
      { name: "How the kitchen works", draw: (d) => `${d.grid()}${kitchen(d, "h")}
          ${d.g("shelf", 92, 60, `<path d="M-60 24H60V32H-60Z" fill="#a8743f"/>${packet(-36, -4, "#d9772f", 0.7)}${packet(0, -4, "#c2483f", 0.7)}${packet(36, -4, "#b0812f", 0.7)}`, { c: "h" })}
          ${d.page("recipe", 92, 270, ["our code"], { head: "Recipe", c: "h", s: 1.05 })}
          ${d.g("k1", 400, 168, keys(0, "#ffd54a"), { c: "h" })}${d.g("k2", 400, 308, keys(0, "#ffd54a"), { c: "h" })}`,
        lines: [
          { say: "Think of a big kitchen. Our code is the recipe, and libraries are packets.", do: (s) => s.show("packets", "shelf", "recipe") },
          { say: "The build cooks them together, into one finished pot.", do: (s) => { s.show("build", "w1", "pots", "w2"); s.send([[92, 120], [240, 120], [400, 120]], { t: "🌶️", wait: 300, ms: 1400 }); s.send([[92, 270], [240, 120], [400, 120]], { t: "📄", wait: 900, ms: 1400 }); } },
          { say: "Some pots go to the guests. Others stay in the test kitchen.", do: (s) => { s.show("guests", "w3", "test", "w4"); s.send([[400, 120], [560, 120]], { t: "🍲", wait: 300 }); s.send([[400, 120], [400, 260]], { t: "🍲", wait: 900 }); } },
          { say: "And each pot has keys for the doors that it needs.", gap: 0.6, do: (s) => { s.show("k1", "k2"); s.cam(400, 210, 1.35); } },
        ] },
      { name: "Tanay's idea", draw: (d) => `${room(d)}${tinAt(d, "tin", 420, 312, -6)}
          ${[0, 1, 2].map((k) => d.g("hat" + k, 220 + k * 100, 54, `<circle cx="-20" cy="-18" r="18" fill="#fff"/><circle cx="20" cy="-18" r="18" fill="#fff"/><circle cy="-30" r="22" fill="#fff"/><rect x="-28" y="-16" width="56" height="30" rx="4" fill="#fff"/>${d.sign("hm" + k, 0, 34, "Hmm...", { size: 18, c: "" })}`, { c: "h", s: 0.85 })).join("")}
          ${d.g("pile", 318, 306, Array.from({ length: 14 }, (_, k) => `<rect x="${-42 + (k % 3) * 5}" y="${44 - k * 10}" width="80" height="9" rx="2" fill="#fffdf6" stroke="#8a6a4a"/>`).join("") + d.sign("rec", 0, 68, "Recipes", { size: 18, c: "" }), { c: "h" })}
          ${d.g("shut", 224, 302, pot(0, 0, 1) + steam(0, -44), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I'd ask every cook: did you use this packet?", do: (s) => { s.cam(330, 190, 1.08); s.show("hat0", "hat1", "hat2"); } },
          { by: "madhavi", say: "And if one of them forgot?", gap: 0.8, do: (s) => { s.move("hat1", 0, 16); s.cam(260, 160, 1.25); } },
          { by: "tanay", say: "Then I read all the recipes. All of them!", do: (s) => { s.hide("hat0", "hat1", "hat2"); s.cam(380, 240, 1.2); s.show("pile"); } },
          { by: "madhavi", say: "Does the recipe tell you what's in the pot tonight?", gap: 0.8, do: (s) => { s.cam(260, 240, 1.18); s.show("shut"); } },
          { by: "tanay", say: "Not always. Oh!", gap: 0.8, do: (s) => { s.cam(410, 250, 1.4); s.move("tin", 0, -28); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "09:00, and nobody knows yet"),
        lines: [
          { say: "Now you. Two bad versions, and very many pots. How do you find them?", gap: 0.2, ask: [
            { l: "A", t: "Search the code of every project" },
            { l: "B", t: "Search the parts list of each finished build" },
            { l: "C", t: "Upgrade everything to the next version at once" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That tells you what's in the recipes. But a recipe isn't what's running now. B is better: look at the parts list of each finished build.",
            B: "Good choice! Each build has a list of its parts. Compare it with what's running, and you know where to go.",
            C: "But is the next version clean? And the bad code may have run already. B is better: look at the parts list of each finished build." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#f1ead9", "#cdbb98", { sky: "" })}
          ${d.who("chitralekha", 566, 250, 1.15)}${d.table(290)}
          ${d.g("glow1", 90, 290, `<circle r="52" fill="#ffd54a" opacity=".6"/>`, { c: "h" })}${d.g("glow2", 270, 290, `<circle r="52" fill="#ffd54a" opacity=".6"/>`, { c: "h" })}
          ${[90, 180, 270, 360, 450].map((x) => pot(x, 290, 1.1) + `<rect x="${x - 18}" y="286" width="36" height="20" rx="3" fill="#fffdf6"/><path d="M${x - 12} 292h24M${x - 12} 299h18" stroke="#8a6a4a" stroke-width="2.5"/>`).join("")}
          ${d.g("label", 522, 268, `<rect x="-20" y="-15" width="40" height="30" rx="4" fill="#fffdf6" stroke="#8a6a4a" stroke-width="2"/><path d="M-12 -5h24M-12 4h18" stroke="#8a6a4a" stroke-width="2.5"/>`)}
          ${d.sign("run", 120, 366, "Receipts: running", { size: 20 })}${d.sign("only", 330, 366, "Payouts: only test", { size: 20, fill: "#ffd9a8" })}
          ${d.bars("time", 50, 40, 360, [["Before", 1800, "30 hours", "#ffb59f"], ["Now", 20, "20 minutes", "#a9ecc4"]], { ink: "#22303c" })}
          ${d.rule("First find where it is.", "A label on every pot.")}`,
        lines: [
          { by: "chitralekha", say: "Found! Two programs have it. One is running for our customers, and one is only in the test kitchen.", cap: "Found! Two programs have it. One is running for our customers, and one is only in the test kitchen.", gap: 0.8, do: (s) => { s.show("glow1", "glow2", "run", "only"); } },
          { say: "Last time, there were no labels. The search took thirty hours. This time, twenty minutes.", cap: "Last time, no labels. The search took 30 hours. This time, 20 minutes.", gap: 0.8, do: (s) => { s.show("time"); s.cam(300, 180, 1.05); } },
          { say: "You can't help before you know where it is. So put a label on every pot.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${kitchen(d, "")}
          ${[[400, 80], [480, 260]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-17" y="-12" width="34" height="24" rx="3" fill="#fffdf6"/><path d="M-10 -3h20M-10 5h14" stroke="#8a6a4a" stroke-width="2.5"/></g>`).join("")}
          ${d.g("oldk", 400, 168, keys(0, "#ffd54a"))}${d.g("newk", 400, 168, keys(0, "#a9ecc4"), { c: "h" })}
          ${d.who("chitralekha", 62, 280, 0.8)}
          ${d.sign("closed", 130, 48, "Closed: 7.2.1, 7.2.2", { size: 19, fill: "#ffd9a8" })}
          ${d.g("case", 210, 280, `<rect x="-54" y="-46" width="108" height="92" rx="8" fill="#bfe0f233" stroke="#dff1ff" stroke-width="4"/>${d.text(0, 70, "Evidence", { size: 20, fill: "#fff" })}`, { c: "h" })}
          ${d.g("bad", 400, 120, pot(0, 4, 0.9, "#e8a33d"), { c: "h" })}
          ${d.page("logins", 560, 280, ["02:14  ?", "03:40  ?"], { head: "Logins", c: "h", s: 1.05 })}
          ${d.g("glass", 508, 250, `<circle r="26" fill="#bfe0f255" stroke="#ffd54a" stroke-width="7"/><path d="M19 19L42 42" stroke="#ffd54a" stroke-width="10" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("letter", 420, 360, `<rect x="-118" y="-24" width="236" height="48" rx="4" fill="#fffaf0"/><path d="M-118 -24L-96 0L-118 24" fill="none" stroke="#8a6a4a" stroke-width="2"/>${d.text(8, 7, "Wait: still checking", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("try", 540, 278, `${pot(0, 0, 0.9)}<circle cx="34" cy="-26" r="15" fill="#35c46a"/><path d="M27 -26l5 6l9 -11" stroke="#fff" stroke-width="4" fill="none"/>${d.text(0, 56, "Test packet inside", { size: 18, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { say: "First, the store closes the shelf. Nobody can take the two bad versions any more.", gap: 0.6, do: (s) => { s.show("closed"); } },
          { by: "chitralekha", say: "I keep the evidence. Then we go back to the last good version.", do: (s) => { s.show("case", "bad"); s.move("bad", -190, 160); s.send([[400, 120], [560, 120]], { t: "🍲", wait: 1500 }); } },
          { by: "chitralekha", say: "And I act as if the bad code ran. So we change all its keys, all at once.", gap: 0.8, do: (s) => { s.hide("closed"); s.cam(400, 180, 1.4); s.hide("oldk"); s.show("newk"); } },
          { say: "Then she looks for traces, like strange logins.", do: (s) => { s.cam(); s.show("logins", "glass"); s.move("glass", 46, 24); } },
          { say: "Until the search is finished, nobody tells customers that everything is fine.", gap: 0.6, do: (s) => { s.show("letter"); } },
          { say: "The price: every build must write its list. And the lists need a test too.", gap: 0.8, do: (s) => { s.hide("logins", "glass", "letter"); s.show("try", "closed"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Read the labels, not memory.", "Act as if it ran. New keys.", "Sure first. Then say it once.", `
          <path d="M20 200H200V212H20ZM20 300H200V312H20Z" fill="#8a5f45"/>
          ${[55, 110, 165].map((x, k) => tinAt(d, "a" + k, x, 164) + `<rect x="${x - 17}" y="158" width="34" height="14" fill="#fffdf6"/>`).join("")}
          ${tinAt(d, "b0", 46, 264)}<rect x="29" y="258" width="34" height="14" fill="#fffdf6"/>
          ${d.g("last", 134, 264, `<g transform="scale(1.15)">${tin}</g>`)}
          ${d.g("cumin", 112, 268, `<rect x="-42" y="-24" width="128" height="46" rx="5" fill="#ffd54a"/>${d.text(22, -5, "Probably", { size: 18, w: 800 })}${d.text(22, 15, "cumin", { size: 18, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Look at the labels, and don't trust memory.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Act as if it ran, and change all the keys.", do: (s) => s.show("l2") },
          { by: "chitralekha", say: "Speak when you're sure. Then say it once, and correctly.", do: (s) => s.show("l3") },
          { say: "Tanay's tins at home have labels now. One says: probably cumin.", gap: 0.8, do: (s) => { s.show("cumin"); s.on("last", "shake"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.off("last", "shake") },
        ] },
    ] };
})();
