/* The film of the Security Case Files, season 4, case 4: the laddoo that stopped everybody */
(() => {
  const T = window.LabFilm.team;
  const bg = (w, f, y = 250) => `<rect width="640" height="400" fill="${w}"/><path d="M0 ${y}H640V400H0Z" fill="${f}"/>`;
  const laddoo = (x, y, r = 12) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e9a824" stroke="#a96f16" stroke-width="2"/><circle cx="${x - r / 3}" cy="${y - r / 3}" r="${r / 4}" fill="#f9d774"/>`;
  const heap = (x, y) => [5, 4, 3, 2, 1].map((n, r) => Array.from({ length: n }, (_, k) => laddoo(x + (k - (n - 1) / 2) * 24, y - r * 20)).join("")).join("");
  const diya = (x, y) => `<path d="M${x - 13} ${y}q13 16 26 0z" fill="#a6583c"/><path d="M${x} ${y - 16}q8 9 0 15q-8 -6 0 -15z" fill="#ffd54a" class="fl-lamp"/>`;
  const bag = (x, y) => `<path d="M${x - 16} ${y}h32l-5 40h-22z" fill="#fffaf0" stroke="#8a6a3a" stroke-width="3"/><path d="M${x - 9} ${y}q9 -18 18 0" fill="none" stroke="#8a6a3a" stroke-width="3"/>`;
  const folk = (d, id, x, y, k, s = 0.6) => d.person(id, x, y, { s, cloth: ["#3f74a8", "#a5366f", "#4d6b45", "#b0812f", "#7d5a94"][k % 5], style: ["short", "plait", "curly", "bun", "side"][k % 5] });
  const worker = (d, id, x, y, s = 0.9, c = "") => d.person(id, x, y, { s, c, cloth: "#e7e2d6", trim: "#b9a88a", style: "cap", moustache: "#2a211d" });
  const coin = (x, y, r = 24) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f1cf6a" stroke="#a98a24" stroke-width="4"/>${laddoo(x, y, r * 0.5)}`;
  const door = (d, c = "") => d.g("man", 0, 0, `${d.person("dm", 70, 250, { s: 0.85, cloth: "#2f4a6d", trim: "#ffd54a", style: "cap", moustache: "#1f1b1a" })}`, { c });
  const lamps = Array.from({ length: 40 }, (_, k) => `<circle cx="${95 + (k % 10) * 50}" cy="${48 + Math.floor(k / 10) * 40}" r="11" fill="#35c46a" stroke="#22262d" stroke-width="3"/>`).join("");
  const sys = (d, extra, lad) => d.system({ cu: [1, 1.5, "Customers", "👥"], dm: [2, 1.5, "Doorman", "🚪"], e17: [3, 1.5, "Engine 17", ""], e16: [2.6, 3.6, "Engine 16", "", { c: lad ? "" : "h" }], e18: [4, 3.6, "Engine 18", "", { c: lad ? "" : "h" }], ...(lad ? { lad: [4, 1.5, "Laddoo engine", "", { fill: "#ffd54a" }] } : {}) }, ["cu>dm", "dm>e17", "dm>e16", "dm>e18"], extra);
  const dots = (x, y) => [0, 1, 2, 3, 4].map((k) => `<circle cx="${x - 40 + k * 20}" cy="${y}" r="7" fill="#c9d3dc" stroke="#7d8b99" stroke-width="2"/>`).join("");
  const board = (d, id, t, c = "h", size = 21) => d.sign(id, 244, 70, t, { fill: "#fffdf6", size, c });

  window.LabFilm.films["sc-s4-c4"] = { title: "The laddoo that stopped everybody", cast: { ...T },
    scenes: [
      { name: "The sweet shop", draw: (d) => `${bg("#2e2a55", "#a9805c", 270)}<rect x="20" y="126" width="600" height="144" fill="#c98f5a"/><path d="M10 126H630L608 108H32Z" fill="#a6583c"/>
          ${d.title("The laddoo", "that stopped everybody", 46)}
          ${worker(d, "wk", 188, 222, 0.75)}<rect x="40" y="246" width="170" height="70" rx="6" fill="#7a4b2a"/>${heap(108, 232)}
          ${[0, 1, 2, 3, 4].map((k) => folk(d, "p" + k, 260 + k * 62, 270, k)).join("")}
          ${folk(d, "jm", 580, 270, 0)}${bag(580, 292)}${[50, 190, 420, 500].map((x) => diya(x, 372)).join("")}
          ${d.g("watch", 562, 170, `<circle r="24" fill="#fffaf0" stroke="#ffd54a" stroke-width="5"/><path d="M0 0V-15M0 0l11 6" stroke="#22303c" stroke-width="4" fill="none"/>`, { c: "h" })}`,
        lines: [{ say: "Everybody wants laddoos. One man, far back, only wants jalebis.", gap: 0.9, do: (s) => { s.show("watch"); } }] },
      { name: "Saturday night", draw: (d) => `${bg("#1c2140", "#3a3f63")}
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${8 + k * 80}" y="${150 + (k % 3) * 24}" width="62" height="${110 - (k % 3) * 24}" fill="#2b3160"/><rect x="${22 + k * 80}" y="${170 + (k % 3) * 24}" width="12" height="12" fill="#ffe9b0"/>`).join("")}
          <path d="M160 0V250M480 0V250" stroke="#8fa3c8" stroke-width="4" opacity=".5"/>
          <rect x="196" y="28" width="248" height="94" rx="10" fill="#1f3350" stroke="#8793a0" stroke-width="5"/>
          ${d.g("scr", 320, 74, `${d.text(0, -8, "Laddoo coin", { size: 24, w: 800, fill: "#ffd54a" })}${d.text(0, 26, "starts in 8 minutes", { size: 20, w: 700, fill: "#fff", id: "st" })}`)}
          ${d.who("naveen", 120, 262, 1.2)}${d.who("hari", 510, 262, 1.2)}${d.table()}${d.cups(590)}
          ${d.g("coin", 548, 62, coin(0, 0, 30), { c: "h" })}
          ${d.g("brick", 200, 354, `<rect x="-24" y="-18" width="48" height="36" rx="5" fill="#a6432f" stroke="#5f2418" stroke-width="3"/><rect x="-14" y="-10" width="28" height="12" fill="#cde9c0"/>`, { c: "slow" })}
          ${d.g("wed", 0, 0, `${bg("#f3d9c4", "#c9a37c")}<g fill="#e8798f">${[60, 110, 160, 480, 530, 580].map((x) => `<circle cx="${x}" cy="52" r="15"/><circle cx="${x}" cy="52" r="5" fill="#ffd54a"/>`).join("")}</g><path d="M20 30Q320 90 620 30" stroke="#5f8a4a" stroke-width="5" fill="none"/>${d.who("shankar", 320, 250, 1.3)}${d.table(320, "#fffaf0")}<ellipse cx="190" cy="352" rx="46" ry="14" fill="#fff" stroke="#8793a0" stroke-width="3"/>${laddoo(178, 346)}${laddoo(202, 346)}<rect x="456" y="316" width="24" height="34" fill="#7d8b99"/><g fill="#e8798f"><circle cx="452" cy="308" r="13"/><circle cx="484" cy="308" r="13"/><circle cx="468" cy="296" r="13"/></g>${d.g("ph", 320, 362, `<rect x="-36" y="-20" width="72" height="40" rx="8" fill="#23282f"/><rect x="-29" y="-14" width="58" height="28" rx="4" fill="#bfe0f2"/>`)}${d.g("ear", 370, 180, `<rect x="-13" y="-27" width="26" height="54" rx="7" fill="#23282f"/><path d="M20 -20q12 20 0 40M30 -28q16 28 0 56" stroke="#a6583c" stroke-width="3" fill="none"/>`, { c: "h" })}`, { c: "h" })}`,
        lines: [
          { say: "It's year three. Tvara now trades digital coins too, day and night.", cap: "It's year 3. Tvara now trades digital coins too, day and night.", do: (s) => { s.cam(320, 150, 1.15); s.set("st", "Starts now!"); } },
          { say: "The customers chose a new one: laddoo coin.", do: (s) => { s.cam(350, 160, 1.1); s.show("coin"); } },
          { by: "naveen", say: "You know it's a joke coin.", gap: 0.8, do: (s) => { s.cam(250, 200, 1.08); s.move("brick", 180, 0); } },
          { by: "hari", say: "It's just one more coin. We have forty engines.", cap: "It's just one more coin. We have 40 engines.", gap: 0.8, do: (s) => { s.cam(390, 200, 1.08); } },
          { say: "Shankar is at a wedding. His phone rings.", do: (s) => { s.cam(); s.hide("scr", "coin", "brick"); s.show("wed"); s.on("ph", "shake"); } },
          { by: "shankar", say: "My uncle can't trade his coin! It's not even the laddoo!", gap: 0.9, do: (s) => { s.hide("ph"); s.show("ear"); s.cam(330, 210, 1.3); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#d9d3e0", "#a99c95", 340)}${lamps}
          ${d.g("slow", 395, 88, `<circle r="20" fill="#ff9f43" stroke="#22262d" stroke-width="3" class="fl-lamp"/>`, { c: "h" })}
          ${d.sign("lab", 320, 222, "Engine 17: 10.8 seconds", { fill: "#fff1cf", size: 22 })}
          ${d.phone("ph", 320, 320, `${d.g("c1", 0, -24, `<rect x="-46" y="-18" width="92" height="34" rx="9" fill="#dff5e3"/>${d.text(0, 5, "Cancelled", { size: 19, w: 800 })}`)}${d.g("c2", 0, 36, `<rect x="-46" y="-18" width="92" height="34" rx="9" fill="#ffd1a8"/>${d.text(0, 5, "Bought", { size: 19, w: 800 })}`, { c: "h" })}`, { s: 0.78, c: "h" })}
          ${d.g("why", 440, 320, d.text(0, 20, "?", { size: 64, w: 800, fill: "#5b4a7a" }), { c: "h" })}`,
        lines: [
          { say: "Thirty-nine engines are nearly asleep. One has eleven seconds of waiting.", cap: "39 engines are nearly asleep. One has 10.8 seconds of waiting.", gap: 0.8, do: (s) => { s.show("slow", "lab"); s.cam(320, 190, 1.05); } },
          { say: "And customers write: you told me cancelled, and then you bought it anyway. Why?", gap: 1, do: (s) => { s.cam(); s.show("ph", "c2", "why"); } },
        ] },
      { name: "How the coins are shared", draw: (d) => sys(d, `${d.g("d17", 396, 164, dots(0, 0), { c: "h" })}${d.g("d16", 335, 346, dots(0, 0), { c: "h" })}${d.g("d18", 548, 346, dots(0, 0), { c: "h" })}`),
        lines: [
          { say: "Every order passes the doorman and goes to the engine of its coin.", do: (s) => { s.send([[92, 114], [244, 114], [396, 114]], { t: "buy", wait: 700, ms: 1000 }); } },
          { say: "Each engine gets about the same number of coins. That sounded fair.", gap: 0.8, do: (s) => { s.show("e16", "e18", "d17", "d16", "d18"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.tala(), ["kumud", "naveen", "hari", "sahana"], { extra: "" }).replace('<rect width="640" height="400" fill="url(#fl-room)"/>', `<rect x="56" y="20" width="240" height="102" fill="#e3d3cf"/><rect width="640" height="400" fill="url(#fl-room)"/>`).replace(/<g transform="translate\(60 24\)">.*?<rect width="640" height="400" fill="url\(#fl-room\)"\/>/, `<rect width="640" height="400" fill="url(#fl-room)"/>`) + `
          ${d.laptop("lap", 244, 66, `${d.text(0, 0, "Receipts: late", { size: 22, w: 800, fill: "#ffd54a" })}`, { s: 0.8, c: "h" })}
          ${board(d, "book", ["Why Book", "Same number = same work?"])}
          ${board(d, "who", "Who decides the order?", "h", 22)}`,
        lines: [
          { by: "naveen", say: "The system that writes the receipts is far behind. Is it that?", gap: 0.8, do: (s) => { s.show("lap"); s.cam(260, 185, 1.12); } },
          { by: "hari", say: "No. That started three minutes later. It's one coin, on one engine.", cap: "No. That started 3 minutes later. It's one coin, on one engine.", gap: 0.6, do: (s) => { s.hide("lap"); s.cam(396, 250, 1.4); } },
          { by: "kumud", say: "Why do we count the coins, and not the work?", gap: 0.8, do: (s) => { s.show("book"); s.cam(220, 185, 1.15); } },
          { by: "sahana", say: "And why does the doorman answer? Only the engine knows.", gap: 0.8, do: (s) => { s.hide("book"); s.show("who"); s.cam(370, 190, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 15, "21:15, and all 48 coins wait 11 seconds"),
        lines: [
          { say: "Now you. One coin blocks forty-seven others. What do you do?", cap: "Now you. One coin blocks 47 others. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Give the laddoo coin its own engine, with less work for each order" }, { l: "B", t: "Share the laddoo coin between two engines" }, { l: "C", t: "Stop only the laddoo coin for tonight" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The other coins are free. And the laddoo engine only matches. Others write the receipts.",
            B: "Then two workers argue about who came first. A is better: its own engine, and less work for each order.",
            C: "The team did it. But the next busy coin brings it all back. A is better: its own engine, and less work for each order." } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#f0dcc0", "#b8a37e", 300)}
          ${door(d, "h")}
          ${worker(d, "wk", 260, 236, 1.05)}<rect x="160" y="290" width="240" height="80" rx="8" fill="#7a4b2a"/>
          ${d.g("trays", 0, 0, `${[["Jalebi", 196], ["Peda", 362]].map(([t, x]) => `<rect x="${x - 32}" y="276" width="64" height="16" rx="4" fill="#c9d3dc"/><rect x="${x - 34}" y="306" width="68" height="28" rx="6" fill="#fff"/>${d.text(x, 326, t, { size: 17, w: 800 })}`).join("")}${d.sign("n48", 92, 70, "48 trays", { fill: "#fffdf6", c: "" })}`)}
          ${d.g("box", 278, 276, `<rect x="-42" y="-14" width="84" height="32" rx="5" fill="#d2452f"/>${laddoo(-24, -16)}${laddoo(0, -16)}${laddoo(24, -16)}${d.g("rib", 0, 0, `<path d="M-42 2H42" stroke="#ffd54a" stroke-width="7"/><path d="M0 2q-20 -26 -24 -6q6 10 24 6q18 4 24 -6q-4 -20 -24 6z" fill="#ffd54a"/>`, { c: "h" })}`)}
          ${d.bars("cmp", 420, 90, 190, [["Other sweet", 1, "", "#8fc1ff"], ["Laddoo", 4, "4 times", "#e9a824"]], { ink: "#22303c" })}
          ${d.g("queue", 0, 0, `${folk(d, "q1", 455, 270, 1, 0.65)}${d.g("more", 0, 0, folk(d, "q2", 505, 270, 2, 0.65) + folk(d, "q3", 545, 270, 3, 0.65), { c: "h" })}${d.g("jm", 510, 270, folk(d, "j", 0, 0, 0, 0.65) + bag(0, 24), { c: "slow" })}`, { c: "h" })}
          ${d.bubble("no", 110, 134, "Cancelled!", { fill: "#ffd1a8" })}
          ${d.num("wrong", 320, 70, "4,870", "wrong answers")}
          ${d.rule("Share out the work, not the names.", "Only the owner may answer.")}`,
        lines: [
          { say: "This worker has forty-eight trays. But one laddoo box needs four times more work.", cap: "This worker has 48 trays. But one laddoo box needs 4 times more work.", gap: 0.6, do: (s) => { s.show("cmp", "rib"); } },
          { say: "So the jalebi man waits behind the laddoo people.", do: (s) => { s.hide("cmp"); s.show("queue", "more"); s.move("jm", 85, 0); s.cam(430, 260, 1.3); } },
          { say: "And the doorman wants to help. He says: cancelled! But inside, they tie the ribbon.", gap: 0.7, do: (s) => { s.cam(); s.hide("queue", "rib"); s.show("man", "no", "rib"); } },
          { say: "Four thousand eight hundred and seventy orders got a wrong answer.", cap: "4,870 orders got a wrong answer.", gap: 0.7, do: (s) => { s.hide("no", "trays"); s.show("wrong"); } },
          { say: "Share out the work, not the names. Only the owner may answer.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `<path d="M244 87Q396 0 548 87" fill="none" stroke="#8fa3c8" stroke-width="3"/>
          ${d.g("coin", 396, 168, coin(0, 0, 18), { c: "slow" })}${d.g("ok", 396, 168, `<circle r="12" fill="#35c46a" stroke="#fff" stroke-width="3"/>`, { c: "h" })}
          ${d.bubble("cr", 132, 182, "Cancel requested", { fill: "#fff1cf" })}
          ${d.then("Before: 10.8 seconds", "Now: under 0.001 seconds", 362)}
          ${d.sign("price", 210, 368, "The price: a moment of waiting", { fill: "#fff1cf", size: 19 })}
          ${d.phone("ph", 441, 350, `<circle r="22" fill="none" stroke="#c3c9d1" stroke-width="8"/><path d="M0 -22A22 22 0 0 1 22 0" fill="none" stroke="#2f5d8c" stroke-width="8"/>`, { s: 0.45, c: "h" })}`, true),
        lines: [
          { say: "The laddoo coin gets its own engine. Every hour, the work is measured again.", do: (s) => { s.move("coin", 152, 0); s.show("ok"); } },
          { say: "The doorman now says: I've passed it on. And he waits for the engine.", gap: 0.6, do: (s) => { s.show("cr"); s.send([[548, 90], [396, 46], [244, 90]], { t: "cancelled", wait: 1500, ms: 1000 }); } },
          { say: "The wait falls from eleven seconds to less than a thousandth of a second.", cap: "The wait falls from 10.8 seconds to 0.00014 seconds.", gap: 0.6, do: (s) => { s.hide("cr"); s.show("before", "after"); } },
          { say: "The price: a cancel isn't instant any more. You wait a moment for the truth.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price", "ph"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["The same number is", "not the same work."], "", "Only the owner says what happened.", `
          <rect x="44" y="250" width="124" height="68" rx="6" fill="#7a4b2a"/>${laddoo(106, 214, 38)}`) + `
          ${d.g("walk", 90, 352, folk(d, "w", 0, 0, 0, 0.45) + bag(0, 10) + coin(36, 12, 14), { c: "h slow" })}`,
        lines: [
          { by: "hari", say: "The same number is not the same work.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "Measure the work. And let only the owner say what happened.", gap: 0.8, do: (s) => s.show("l3") },
          { by: "shankar", say: "My uncle is happy. He bought laddoo coins!", gap: 0.8, do: (s) => { s.show("walk"); s.move("walk", 330, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.02); } },
        ] },
    ] };
})();
