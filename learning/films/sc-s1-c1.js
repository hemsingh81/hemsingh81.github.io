/* The film of Chapter 1 of The Scale Chronicles: two hundred pairs and 263 buyers */
(() => {
  const T = window.LabFilm.team;
  const INK = "#22303c";
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const shoe = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-70 20C-72 -10 -66 -34 -52 -36C-40 -22 -22 -20 -8 -30C12 -8 40 -4 62 2C78 8 80 20 76 28H-70Z" fill="#35617f"/><path d="M-60 -8l14 12l14 -12l14 12l14 -12l14 12l14 -8l14 12" stroke="#f2c86b" stroke-width="6" fill="none"/><path d="M-56 10l12 -8l14 8l14 -8l14 8l14 -8l14 8l14 -8" stroke="#e98b6a" stroke-width="5" fill="none"/><path d="M-72 26H78Q78 42 62 42H-58Q-72 42 -72 26Z" fill="#fbf3e2"/><path d="M-6 -24l18 -2M4 -15l18 -3M16 -9l17 -3" stroke="#fbf3e2" stroke-width="3"/></g>`;
  const samosa = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 12L0 -22L22 12Q0 20 -22 12Z" fill="#d99a3d" stroke="#a96b22" stroke-width="2.5"/><path d="M-12 8L0 -12" stroke="#f0c06a" stroke-width="3"/></g>`;
  const plate = (x, y) => `<ellipse cx="${x}" cy="${y + 14}" rx="78" ry="20" fill="#fffaf0"/>${[[-42, 6], [0, 10], [42, 6], [-20, -12], [22, -12]].map(([a, b]) => samosa(x + a, y + b)).join("")}`;
  const weaver = (d, id, x, y, hair) => d.g(id, 0, 0, `<path d="M${x + 14} ${y - 6}q18 -8 14 -28" stroke="#a96b3d" stroke-width="7" fill="none" stroke-linecap="round"/>${d.person(id + "p", x, y, { style: "knot", hair, cloth: "#94485f", bindi: true, s: 0.45 })}`);
  const tv = (d) => `<rect x="190" y="10" width="270" height="106" rx="9" fill="#39434f"/><rect x="198" y="18" width="254" height="90" rx="4" fill="#20303f"/>
    ${d.g("calm", 0, 0, `<path d="M208 84q16 -6 30 0t30 0t30 0" stroke="#7fc8b0" stroke-width="4" fill="none"/>`)}${d.g("climb", 0, 0, `<path d="M208 90C240 88 262 80 276 62S296 34 306 30" stroke="#f2bd6b" stroke-width="4" fill="none"/>`, { c: "h" })}
    <rect x="322" y="24" width="124" height="78" rx="5" fill="#e8cfa6"/>${weaver(d, "v1", 352, 82, "#2a211d")}${weaver(d, "v2", 410, 82, "#8d8681")}
    ${d.g("half", 384, 90, shoe(0, 0, 0.3), { c: "h" })}`;
  const video = (d) => `<rect x="255" y="8" width="130" height="112" rx="9" fill="#39434f"/><rect x="261" y="14" width="118" height="100" rx="4" fill="#dbe7ee"/>${d.who("bhavani", 310, 84, 0.6)}<path d="M350 78h18l-3 22h-12z" fill="#fff"/>`;
  const clock = (d, t) => `<rect x="36" y="30" width="100" height="42" rx="8" fill="#20303f"/>${d.text(86, 60, t, { size: 26, w: 800, fill: "#a9ecc4" })}`;
  const lines = (d, stock) => `${d.wire("a", 146, 158, 186, 158, "h")}${d.wire("b", 302, 158, 494, 158, "h")}${d.wire("c", 244, 185, 244, 219, "h")}`;
  const ticket = (d, id, x, y, t, c = "h slow") => d.g(id, x, y, `<rect x="-34" y="-22" width="68" height="44" rx="7" fill="#ffe3b8" stroke="#a96b22" stroke-width="2"/>${d.text(0, 8, t, { size: 22, w: 800 })}`, { c });

  window.LabFilm.films["sc-s1-c1"] = { title: "Two hundred pairs and 263 buyers", cast: { ...T },
    scenes: [
      { name: "The sneakers", draw: (d) => `${wall(d, `<path d="M40 292H430" stroke="#8a5a35" stroke-width="16"/><path d="M70 300v60M400 300v60" stroke="#8a5a35" stroke-width="10"/>`)}
          ${d.g("pair", 230, 222, `${shoe(34, -34, 1.6)}${shoe(-20, 4, 1.8)}`)}
          <g transform="translate(540 260)"><path d="M-64 90V-90M64 90V-90M-74 -82H74M-74 66H74" stroke="#7a4b2a" stroke-width="10"/>${Array.from({ length: 9 }, (_, k) => `<path d="M${-48 + k * 12} -78V62" stroke="${["#e98b6a", "#f2c86b", "#35617f"][k % 3]}" stroke-width="4"/>`).join("")}<rect x="-54" y="20" width="108" height="42" fill="#35617f"/><path d="M-54 40l18 -12l18 12l18 -12l18 12l18 -12l18 12" stroke="#f2c86b" stroke-width="5" fill="none"/></g>
          ${d.sign("made", 230, 80, "200 pairs", { size: 34 })}`,
        lines: [
          { say: "Weavers worked on these shoes for four months. They made two hundred pairs.", cap: "Weavers worked on these shoes for four months. They made 200 pairs.", gap: 0.5, do: (s) => { s.cam(300, 220, 1.08); s.show("made"); } },
        ] },
      { name: "Eight minutes before", draw: (d) => `${wall(d)}${clock(d, "18:52")}${tv(d)}
          ${d.who("shyam", 120, 236, 1.2)}${d.who("prabhu", 320, 262, 1.2)}${d.who("ajay", 520, 262, 1.2)}${d.table()}${plate(320, 344)}
          ${d.phone("wait", 190, 300, `<circle cy="-18" r="20" fill="none" stroke="#c3d0dc" stroke-width="7"/><path d="M0 -38a20 20 0 0 1 20 20" stroke="#35617f" stroke-width="7" fill="none"/>${d.text(0, 34, "Please wait", { size: 17, w: 800 })}`, { s: 0.9, c: "h" })}
          ${d.sign("orders", 320, 372, "263 orders, 200 pairs", { size: 24 })}`,
        lines: [
          { say: "It's eight minutes before the sale. Rajesh's little shop is ready. Nobody touches the samosas.", gap: 0.8, do: (s) => s.cam(320, 230, 1.06) },
          { by: "shyam", say: "We'll sell them all in ten minutes. Maybe fifteen!", gap: 0.6, do: (s) => s.cam(200, 230, 1.06) },
          { by: "prabhu", say: "Selling out doesn't worry me. I worry about what happens after eleven seconds.", cap: "Selling out doesn't worry me. I worry about what happens after 11 seconds.", gap: 0.8, do: (s) => s.cam(320, 200, 1.02) },
          { say: "At seven, the sale opens. Soon the pages get very slow.", gap: 0.4, do: (s) => { s.cam(); s.hide("calm"); s.show("climb", "wait"); } },
          { by: "shyam", say: "We have two hundred and sixty-three orders. For two hundred pairs!", cap: "We have 263 orders. For 200 pairs!", gap: 0.8, do: (s) => { s.hide("wait", "v1", "v2"); s.show("orders"); s.cam(); } },
          { by: "shyam", say: "And the weavers can't make sixty-three more this month.", cap: "And the weavers can't make 63 more this month.", gap: 0.8, do: (s) => { s.hide("orders"); s.show("v1", "v2", "half"); s.cam(384, 80, 1.7); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${d.g("server", 130, 252, `<rect x="-66" y="-92" width="132" height="184" rx="14" fill="#46586a"/>${[0, 1, 2].map((k) => `<rect x="-48" y="${-68 + k * 40}" width="96" height="24" rx="6" fill="#2c3947"/>`).join("")}<circle cx="32" cy="-56" r="8" fill="#35c46a"/><path d="M-26 58q26 20 52 0" stroke="#a9ecc4" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="-24" cy="40" r="6" fill="#a9ecc4"/><circle cx="24" cy="40" r="6" fill="#a9ecc4"/>`)}
          <path d="M376 230H610M376 326H610M386 140V340M600 140V340" stroke="#8a5a35" stroke-width="10"/>
          ${d.g("bhav", 0, 0, video(d), { c: "h" })}
          ${d.g("busy", 48, 100, `<rect x="0" y="0" width="166" height="20" rx="8" fill="#fffdf6"/><rect x="0" y="0" width="63" height="20" rx="8" fill="#7fc8b0"/>${d.text(83, -10, "Server: 38% busy", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.num("n63", 493, 260, "63", "pairs that don't exist")}`,
        lines: [
          { by: "bhavani", say: "The server is fine. It uses only thirty-eight percent of its power.", cap: "The server is fine. It uses only 38% of its power.", gap: 0.5, do: (s) => { s.show("bhav", "busy"); s.cam(240, 180, 1.12); } },
          { say: "So why is the shop so slow? And where do sixty-three extra orders come from?", cap: "So why is the shop so slow? And where do 63 extra orders come from?", gap: 1, do: (s) => { s.cam(); s.show("n63"); } },
        ] },
      { name: "How the shop works", draw: (d) => d.system({ buyers: [1, 2, "Buyers", "🧑", { c: "h" }], shop: [2, 2, "Shop", "🛍️", { c: "h" }], stock: [4, 2, "Stock", "👟", { c: "h" }], pay: [2, 3, "Payment", "💳", { c: "h" }] }, [], `${lines(d)}
          ${d.sign("left", 548, 220, "57 left", { size: 22 })}${d.sign("new", 548, 220, "56 left", { size: 22 })}${d.sign("sec", 420, 246, "1.5 seconds", { size: 22 })}`),
        lines: [
          { say: "A buyer comes. The shop looks at the stock.", gap: 0.4, do: (s) => { s.show("buyers", "a", "shop", "b", "stock", "left"); s.go("stock", "shop", { t: "57 left", wait: 700 }); } },
          { say: "Then it asks for the payment. That takes one and a half seconds.", cap: "Then it asks for the payment. That takes 1.5 seconds.", gap: 0.5, do: (s) => { s.show("c", "pay", "sec"); s.send([[244, 158], [244, 246], [244, 158]], { t: "pay", ms: 1400, wait: 500 }); } },
          { say: "Then it writes down the new number.", gap: 0.5, do: (s) => { s.hide("sec", "left"); s.show("new"); s.go("shop", "stock", { t: "56" }); } },
        ] },
      { name: "The team talks", draw: (d) => `${wall(d)}${video(d)}
          ${d.who("shyam", 120, 262, 1.2)}${d.who("prabhu", 320, 262, 1.2)}${d.who("ajay", 520, 262, 1.2)}${d.table()}${plate(320, 344)}
          ${d.g("box", 130, 345, `<rect x="-62" y="-34" width="124" height="66" rx="6" fill="#c99a62"/><rect x="-68" y="-44" width="136" height="18" rx="5" fill="#b0824c"/>${d.text(0, 12, "-63", { size: 30, w: 800 })}`, { c: "h" })}
          ${d.g("env", 505, 350, [-48, 48].map((x) => `<g transform="translate(${x} 0)"><rect x="-40" y="-25" width="80" height="52" rx="5" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/><path d="M-40 -23L0 6L40 -23" fill="none" stroke="#8a6a3a" stroke-width="2"/></g>`).join(""), { c: "h" })}
          ${d.sign("evid", 445, 68, "Evidence", { size: 20 })}
          ${d.laptop("lap", 135, 330, `${d.text(0, -8, "Title:", { size: 26, w: 700, fill: "#fff" })}${d.text(0, 30, "Sold out", { size: 30, w: 800, fill: "#ffd54a" })}`, { s: 0.75, c: "h" })}`,
        lines: [
          { by: "shyam", say: "Can we just set the stock to minus sixty-three?", cap: "Can we just set the stock to minus 63?", gap: 0.8, do: (s) => { s.show("box"); s.cam(240, 250, 1.15); } },
          { by: "ajay", say: "Does the payment company send things twice?", gap: 0.6, do: (s) => { s.hide("box"); s.show("env"); s.cam(420, 250, 1.2); } },
          { by: "bhavani", say: "I'm at coffee number two. But I've saved the evidence.", gap: 0.8, do: (s) => { s.hide("env"); s.show("evid"); s.cam(370, 130, 1.5); } },
          { by: "prabhu", say: "Rajesh, did anybody touch the stock by hand?", gap: 0.8, do: (s) => { s.hide("evid"); s.cam(320, 220, 1.2); } },
          { by: "shyam", say: "I only changed the title. To \"sold out\".", gap: 1, do: (s) => { s.show("lap"); s.cam(230, 240, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 10, "19:10, and the orders can start again"),
        lines: [
          { say: "Now you. Nobody can trust the stock number. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Set the stock to -63 and let the system handle it" },
            { l: "B", t: "Turn off checkout for the whole shop" },
            { l: "C", t: "Get a bigger server right now" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then you've changed the clue, and you still don't know the cause. B is better: stop all sales, and look calmly.",
            B: { say: "Good choice! Every product stops selling for about thirty-five minutes. But no more shoes are promised that don't exist.", cap: "Good choice! Every product stops selling for about 35 minutes. But no more shoes are promised that don't exist." },
            C: "The server is mostly free. A bigger one would sell shoes that don't exist, only faster. B is better: stop all sales, and look calmly." } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}
          <path d="M0 300H640V400H0Z" fill="#a8743f"/><path d="M0 300H640V312H0Z" fill="#fff3"/>
          <g transform="translate(320 76)"><path d="M-40 -16C-20 -38 20 -38 40 -16L30 -4C18 -18 -18 -18 -30 -4Z" fill="#40344a"/><path d="M-30 30C-26 -4 26 -4 30 30Z" fill="#5b4a63"/><circle cy="14" r="8" fill="#e9dfee"/></g>${d.text(320, 134, "Payment", { size: 20, w: 800 })}
          <rect x="220" y="196" width="200" height="132" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/>${d.text(320, 272, "Stock: 57", { size: 36, w: 800, id: "stock" })}
          ${ticket(d, "t1", 90, 260, "🧑", "slow")}${ticket(d, "t2", 550, 260, "👩", "slow")}
          ${ticket(d, "c1", 250, 220, "57")}${ticket(d, "c2", 390, 220, "57")}
          ${d.g("b1", 90, 350, shoe(0, 0, 0.6), { c: "h slow" })}${d.g("b2", 550, 350, shoe(0, 0, 0.6), { c: "h slow" })}
          ${d.g("busy", 0, 0, `<rect width="640" height="400" fill="#efe6da"/>${Array.from({ length: 16 }, (_, k) => { const x = 82 + (k % 8) * 68, y = 190 + Math.floor(k / 8) * 110; return `<g transform="translate(${x} ${y})"><path d="M-24 10H24M-18 10L-22 48M18 10L22 48" stroke="#8a5a35" stroke-width="7"/>${k < 14 ? `<rect x="-20" y="-32" width="40" height="38" rx="5" fill="#ffe3b8" stroke="#a96b22" stroke-width="2"/><path d="M-9 -23h18l-18 20h18z" fill="#a96b22"/>` : ""}</g>`; }).join("")}${d.sign("w14", 320, 80, "14 of 16 places: waiting", { size: 28, c: "" })}`, { c: "h" })}
          ${d.g("prab", 0, 0, d.who("prabhu", 108, 222, 1), { c: "h" })}
          ${d.g("note", 320, 120, `<rect x="-76" y="-26" width="152" height="52" rx="6" fill="#ffd98a"/>${d.text(0, 9, "Stock: 31", { size: 26, w: 800 })}`, { c: "h slow" })}
          ${d.g("many", 0, 0, [0, 1, 2, 3, 4].map((k) => ticket(d, "m" + k, 560, 130 + k * 46, "🧑", "slow")).join(""), { c: "h" })}
          ${d.sign("down", 320, 364, "31 → 0", { size: 26 })}
          ${d.rule("Never write back an old number.", "Let the database subtract.")}`,
        lines: [
          { say: "Two buyers come together. Both read: fifty-seven left.", cap: "Two buyers come together. Both read: 57 left.", gap: 0.5, do: (s) => { s.move("t1", 80, 0); s.move("t2", -80, 0); s.show("c1", "c2"); s.move("c1", -20, -30); s.move("c2", 20, -30); } },
          { say: "Both pay. Then both write fifty-six. Two pairs are sold, but the number falls by one.", cap: "Both pay. Then both write 56. Two pairs are sold, but the number falls by one.", gap: 0.8, do: (s) => { ["c1", "c2"].forEach((c) => s.show(c)); document.querySelectorAll('.fl-stage [data-id="c1"] text, .fl-stage [data-id="c2"] text').forEach((e) => { e.textContent = "56"; }); s.move("c1", 33, -8); s.move("c2", -33, -8); s.show("b1", "b2"); s.move("b1", 40, 14); s.move("b2", -40, 14); s.set("stock", "Stock: 56"); } },
          { say: "And while they paid, they kept nearly every place in the shop busy.", gap: 0.8, do: (s) => { s.hide("c1", "c2", "b1", "b2"); s.show("busy"); } },
          { by: "prabhu", say: "Rajesh, your form was three minutes old. It wrote back thirty-one. It's not your fault.", cap: "Rajesh, your form was three minutes old. It wrote back 31. It's not your fault.", gap: 0.8, do: (s) => { s.hide("busy", "t1", "t2"); s.set("stock", ""); s.show("prab", "note"); s.move("note", 0, 142); } },
          { say: "So the sale started again. Thirty-one more orders came in.", cap: "So the sale started again. 31 more orders came in.", gap: 0.6, do: (s) => { s.hide("prab", "note"); s.show("many", "down"); [0, 1, 2, 3, 4].forEach((k) => s.move("m" + k, k * 80 - 400, 70 - k * 46)); s.set("stock", "Stock: 0"); } },
          { say: "Never write back an old number. Let the database subtract.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ buyers: [1, 1, "Buyers", "🧑"], shop: [2, 1, "Shop", "🛍️"], stock: [4, 1, "Stock", "👟", { fill: "#ffd54a" }], hold: [2, 3, "Hold", "⏳"], pay: [4, 3, "Payment", "💳"] }, ["buyers>shop", "shop>stock", "shop>hold", "hold>pay"], `
          ${d.sign("held", 244, 294, "hold", { size: 22, fill: "#ffd54a" })}
          ${d.g("pair", 196, 324, `${shoe(0, 0, 0.5)}<circle cx="52" cy="-4" r="17" fill="#fffaf0" stroke="#ffd54a" stroke-width="4"/><path d="M52 -15V-4L60 1" stroke="#22303c" stroke-width="3" fill="none"/>`, { c: "h slow" })}
          ${d.sign("ten", 340, 328, "10 minutes", { size: 20 })}
          ${d.then("Before: 263 orders, 200 pairs", "Now: 150 orders, 150 pairs", 370)}`),
        lines: [
          { say: "Now the shop takes the pair first, and pays after that.", gap: 0.4, do: (s) => { s.go("shop", "stock", { t: "minus 1" }); s.show("held"); s.go("hold", "pay", { t: "pay", wait: 1600 }); } },
          { say: "The price: some buyers never pay. Their pair stays hidden for ten minutes.", cap: "The price: some buyers never pay. Their pair stays hidden for 10 minutes.", gap: 0.8, do: (s) => { s.hide("held"); s.show("pair", "ten"); } },
          { say: "The next sale has a hundred and fifty pairs. And a hundred and fifty orders.", cap: "The next sale has 150 pairs. And 150 orders.", gap: 0.8, do: (s) => { s.hide("ten"); s.move("pair", 352, -192, 0.7); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "First take it. Then pay.", "Only one place changes the number.", "So who gets the last samosa?", `
          <ellipse cx="104" cy="306" rx="70" ry="18" fill="#fffaf0"/>
          ${d.g("sam", 104, 292, samosa(0, 0, 1.6), { c: "slow" })}
          ${[["h1", 40, 1], ["h2", 168, -1]].map(([id, x, f]) => d.g(id, x, 230, `<g transform="scale(${f} 1)"><path d="M-30 -20L4 -6" stroke="#35617f" stroke-width="22" stroke-linecap="round"/><path d="M2 -12C16 -12 30 2 28 14C20 18 10 10 2 6Z" fill="#b97a4b"/></g>`, { c: "slow" })).join("")}`),
        lines: [
          { by: "prabhu", say: "First take it. Then pay.", gap: 0.6, do: (s) => { s.show("l1"); s.move("h1", 14, 20); s.move("h2", -14, 20); } },
          { say: "And only one place may change the number.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "ajay", say: "So who gets the last samosa?", gap: 1, do: (s) => { s.show("l3"); s.move("h1", -6, -34); s.move("h2", -20, -10); s.move("sam", 30, -58); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
