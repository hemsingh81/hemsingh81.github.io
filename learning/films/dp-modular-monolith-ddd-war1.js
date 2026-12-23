/* War story 1 of the chapter on the modular monolith and DDD: the email for an order that was never saved */
(() => {
  const T = window.LabFilm.people({});
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "", tea = true) => d.talk(d.stall(), WHO, { tea, extra: d.kettle() + extra });
  // Phoolchand pours: a tilted kettle, a thin stream and a glass
  const pour = (d) => d.g("pour", 466, 292, `<g transform="rotate(-28)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -28l6 -5L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-41 -12Q-50 8 -48 56" stroke="#c07a3c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-61 46h26l-4 30h-18z" fill="#fff"/><path d="M-58 55h20l-2 17h-16z" fill="#a85f2c"/>`, { c: "h" });
  // The quiet office of the shop in the evening, with one big sign
  const office = (d, sign) => `<rect width="640" height="400" fill="#4a4a6c"/><rect y="300" width="640" height="100" fill="#35324e"/>
      <rect x="40" y="40" width="150" height="130" rx="8" fill="#e8a06a"/><circle cx="140" cy="128" r="24" fill="#ffd98a"/><path d="M40 134h34v-26h30v34h40v-18h46v46H40z" fill="#3b3560"/><path d="M115 40v130M40 105h150" stroke="#8a6a55" stroke-width="6"/>
      <path d="M0 318H640V336H0Z" fill="#8a5f3a"/><path d="M60 336v64M580 336v64" stroke="#6b4329" stroke-width="14"/>
      <rect x="250" y="208" width="140" height="92" rx="8" fill="#23282f"/><rect x="258" y="216" width="124" height="76" rx="4" fill="#59627a"/><path d="M308 300h24l6 18h-36z" fill="#23282f"/>
      <path d="M520 318l-8 -56h44l-8 56z" fill="#b9543f"/><path d="M534 262q-30 -30 -24 -54q26 14 24 54M536 262q4 -46 28 -52q4 30 -28 52" fill="#4f7a55"/>
      ${d.sign("big", 404, 100, sign, { size: 28, c: "" })}`;
  // The page of the lesson: three short lines; the second one is yellow
  const card = (d, a, b, c, thing) => {
    const row = (id, y, t, size, fill, box) => { const L = [].concat(t); return d.g(id, 418, y, `${box ? `<rect x="-188" y="${-18 - L.length * 13}" width="376" height="${L.length * 26 + 28}" rx="10" fill="#ffd54a"/>` : ""}${L.map((l, k) => d.text(0, (k - (L.length - 1) / 2) * 26 + 2, l, { size, w: 800, fill })).join("")}`, { c: "h" }); };
    return `<rect width="640" height="400" fill="#f6e7cf"/>${d.table(318)}<rect x="212" y="34" width="412" height="262" rx="12" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${d.text(418, 76, "Told at the tea stall", { size: 22, w: 700, fill: "#8a6a3a" })}<path d="M248 92H588" stroke="#e2cfa8" stroke-width="2"/>${row("l1", 128, a, 21, "#22303c")}${row("l2", 199, b, 20, "#22303c", true)}${row("l3", 265, c, 20, "#46586a")}${thing}`;
  };
  const invite = (x, y, r = 0, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><rect x="-46" y="-15" width="92" height="30" rx="4" fill="#f2c14e" stroke="#a9761c" stroke-width="2.5"/><path d="M-36 -5h72M-28 5h56" stroke="#fff3cf" stroke-width="3"/><circle r="6" fill="#c0392b"/></g>`;
  const pile = (x, y, n = 9) => Array.from({ length: n }, (_, k) => invite(x + [0, 6, -5, 4, -7][k % 5], y - k * 17, [3, -4, 2, -2, 5][k % 5])).join("");
  const flowers = (x, y) => `<path d="M${x - 16} ${y}l-8 -44h48l-8 44z" fill="#b9543f"/>${[[-20, -62, "#e5786a"], [2, -78, "#fff"], [22, -60, "#f4a6c0"], [-4, -54, "#ffd54a"]].map(([a, b, c]) => `<circle cx="${x + a}" cy="${y + b}" r="13" fill="${c}"/><circle cx="${x + a}" cy="${y + b}" r="4.500" fill="#e8a33d"/>`).join("")}`;
  const mail = (d, id, x, y, t = "", { c = "", w = 72, s = 1 } = {}) => d.g(id, x, y, `<rect x="${-w / 2}" y="-24" width="${w}" height="48" rx="6" fill="#fffdf6" stroke="#b69a6b" stroke-width="2.5"/><path d="M${-w / 2 + 4} -21L0 ${t ? -8 : 4}L${w / 2 - 4} -21" fill="none" stroke="#b69a6b" stroke-width="2.5"/>${t ? d.text(0, 14, t, { size: 18, w: 800 }) : ""}`, { c, s });
  const garland = `<path d="M-34 -10Q-30 56 0 62Q30 56 34 -10" fill="none" stroke="#e8842c" stroke-width="11" stroke-linecap="round" stroke-dasharray="2 12"/><path d="M-32 -2Q-26 54 0 62Q26 54 32 -2" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 15"/>`;
  const stampArt = (d) => `<rect x="-22" y="-86" width="44" height="34" rx="14" fill="#8a5b3f"/><rect x="-10" y="-56" width="20" height="26" fill="#6b4329"/><rect x="-62" y="-32" width="124" height="40" rx="8" fill="#2e7d4f"/>${d.text(0, -4, "Saved", { size: 24, w: 800, fill: "#fff" })}`;
  const orderArt = (d) => `<rect x="-56" y="-66" width="112" height="100" rx="6" fill="#fff" stroke="#0002" stroke-width="2"/>${d.text(0, -40, "Order", { size: 20, w: 800 })}<path d="M-40 -22h80M-40 -6h80M-40 10h54" stroke="#c5d3e0" stroke-width="5"/>`;

  window.LabFilm.films["dp-modular-monolith-ddd-war1"] = { title: "Lovely cards for no wedding", cast: { ...T },
    scenes: [
      { name: "Lovely cards", draw: (d) => `<rect width="640" height="400" fill="#f6e3d3"/><path d="M0 300H640V400H0Z" fill="#c99b74"/>
          <path d="M206 300V170Q206 126 250 130Q290 112 320 140Q350 112 390 130Q434 126 434 170V300Z" fill="#a32c48"/><path d="M222 300V176Q224 146 262 148Q300 142 308 174V300ZM332 300V174Q340 142 378 148Q416 146 418 176V300Z" fill="#c94a66"/><path d="M188 244h34v60h-34zM418 244h34v60h-34zM308 160h24v140h-24z" fill="#e8b54a"/><path d="M222 268H418V300H222Z" fill="#8c2038"/>
          <path d="M20 300H620V322H20ZM50 322v78M590 322v78" fill="#8a5b3f" stroke="#8a5b3f" stroke-width="16"/>
          ${pile(96, 284, 9)}${pile(170, 284, 5)}${flowers(548, 300)}${flowers(476, 300)}
          ${d.g("front", 320, 352, `<g transform="rotate(-3)"><rect x="-134" y="-36" width="268" height="72" rx="10" fill="#f2c14e" stroke="#a9761c" stroke-width="4"/><rect x="-124" y="-27" width="248" height="54" rx="6" fill="#fffdf6"/>${d.text(0, 10, "You are invited!", { size: 28, w: 800, fill: "#8c2038" })}</g>`)}
          ${d.text(320, 56, "Lovely cards", { size: 40, w: 800, fill: "#8c2038", id: "t1" })}${d.text(320, 102, "for no wedding", { size: 40, w: 800, fill: "#a9661c", id: "t2" })}`,
        lines: [ { say: "The cards are printed and posted. There's only one small thing missing: the wedding.", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, `${mail(d, "env", 262, 362, "We have your order", { c: "h", w: 214 })}${pour(d)}`),
        lines: [
          { by: "raghunandan", say: "It was at a shop where companies order goods. Each buyer got a nice email: we have your order.", gap: 0.4, do: (s) => { s.cam(210, 245, 1.25); s.show("env"); } },
          { by: "phoolchand", say: "Good manners. I like this shop.", gap: 0.8, do: (s) => { s.hide("env", "kettle"); s.show("pour"); s.cam(420, 230, 1.12); } },
        ] },
      { name: "The empty list", draw: (d) => `${d.room("#e4ecef", "#bfcbd0", { sky: "" })}
          <rect x="250" y="24" width="360" height="190" rx="10" fill="#bfe0f2" stroke="#fff" stroke-width="10"/><path d="M430 24v190" stroke="#fff" stroke-width="8"/><path d="M260 214v-40h50v-24h44v44h60v20zM450 214v-50h40v18h56v-30h54v62z" fill="#a9c4d4"/>
          ${d.person("trisha", 170, 262, { style: "long", hair: "#231a18", cloth: "#2f6fb0", bindi: true, skin: "#bd8050", s: 1.25 })}${d.table()}
          ${d.laptop("lap", 440, 262, "")}
          ${d.g("empty", 440, 262, `<rect x="-100" y="-60" width="200" height="118" rx="4" fill="#f7faff"/><rect x="-100" y="-60" width="200" height="34" rx="4" fill="#3b6ea5"/>${d.text(0, -37, "Your orders", { size: 19, w: 800, fill: "#fff" })}<rect x="-70" y="-10" width="140" height="56" rx="8" fill="none" stroke="#b9c8dd" stroke-width="3" stroke-dasharray="8 7"/>`, { c: "h" })}
          ${mail(d, "env", 590, 90, "", { c: "h" })}
          ${d.sign("got", 430, 118, "We have your order", { fill: "#dff5e3" })}
          ${d.g("call", 214, 196, `<path d="M20 66Q34 40 8 12" stroke="#2f6fb0" stroke-width="18" fill="none" stroke-linecap="round"/><rect x="-10" y="-34" width="18" height="44" rx="7" fill="#23282f" transform="rotate(-12)"/><circle cx="6" cy="8" r="11" fill="#bd8050"/>`, { c: "h" })}
          ${d.bubble("where", 170, 76, "Where is our order?", { fill: "#fff" })}
          ${d.num("n", 448, 110, "57", "emails without an order")}`,
        lines: [
          { say: "On a busy Monday, Trisha's team gets that email.", gap: 0.4, do: (s) => { s.show("env", "got"); s.move("env", -150, 130); } },
          { say: "They open their list of orders. It's empty.", gap: 0.6, do: (s) => { s.hide("env", "got"); s.show("empty"); s.cam(360, 240, 1.15); } },
          { say: "So they phone and ask: where is our order?", gap: 0.5, do: (s) => { s.cam(); s.show("call", "where"); } },
          { by: "raghunandan", say: "Fifty-seven buyers had an email like that.", cap: "57 buyers had an email like that.", gap: 0.8, do: (s) => { s.show("n"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ ord: [1, 2.2, "Order", "🧾"], db: [2.5, 2.2, "Database", "", { drum: true }], em: [4, 0.8, "Email", "✉️"] }, ["ord>db", "ord>em"],
          `${d.sign("check", 92, 262, "checked", { fill: "#dff5e3" })}${d.sign("saved", 320, 262, "saved", { fill: "#dff5e3" })}${d.sign("sent", 548, 128, "sent", { fill: "#dff5e3" })}${d.page("list", 320, 310, [], { c: "h", head: "Your orders" })}`),
        lines: [
          { say: "An order comes in. The program checks it, and saves it in the database.", gap: 0.4, do: (s) => { s.show("check", "saved"); s.go("ord", "db", { t: "order" }); } },
          { say: "And it sends an email to the buyer.", gap: 0.4, do: (s) => { s.show("sent"); s.go("ord", "em", { t: "thank you", fill: "#c9f2d6" }); } },
          { say: "No error in the email, no thief in the database. So why is the list empty?", gap: 1, do: (s) => { s.hide("saved", "check"); s.show("list"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.g("g1", 225, 352, `<path d="M-11 -12h22l-3 25h-16z" fill="#fff"/><path d="M-9 -7h18l-1 7h-16z" fill="#a85f2c"/>`)}${d.cups(404)}
          ${d.g("cards", 320, 372, `${invite(-40, 0, -8, 0.75)}${invite(0, -8, 4, 0.75)}${invite(40, 0, 9, 0.75)}`, { c: "h" })}${d.bubble("which", 488, 84, "Which wedding?", { fill: "#fff1cf" })}`, false),
        lines: [
          { by: "jyotsna", say: "Somebody deleted the orders after the email!", gap: 0.5, do: (s) => s.cam(320, 215, 1.35) },
          { by: "phoolchand", say: "My cousin posted his invitation cards on Monday. On Tuesday, he asked the girl.", gap: 0.6, do: (s) => { s.cam(420, 250, 1.2); s.show("cards"); } },
          { by: "jyotsna", say: "And what did she say?", gap: 0.8, do: (s) => s.cam(400, 230, 1.3) },
          { by: "phoolchand", say: "She said: which wedding?", gap: 0.8, do: (s) => { s.cam(); s.show("which"); s.on("g1", "hop"); } },
        ] },
      { name: "You decide", draw: (d) => office(d, "57 emails, no orders"),
        lines: [
          { say: "Now you. The email goes out before the order is really saved. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send the email after the save" },
            { l: "B", t: "Send a second email: sorry" },
            { l: "C", t: "Check the order twice before" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! First the yes, then the cards. No saved order means no email.",
            B: "That's polite, and right for today. But next busy Monday, it happens again. A is better: send after the save.",
            C: "A check helps a little. But the save itself can still fail after it. A is better: send after the save." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9e0d0"/><rect y="300" width="640" height="100" fill="#b98a66"/>
          <rect x="20" y="280" width="600" height="34" rx="17" fill="#59616d"/><g fill="#c7ced6">${Array.from({ length: 12 }, (_, k) => `<circle cx="${45 + k * 50}" cy="297" r="9"/>`).join("")}</g><path d="M60 314v70M580 314v70" stroke="#59616d" stroke-width="16"/>
          ${d.g("ghost", 70, 246, `<g opacity=".3">${orderArt(d)}</g>`, { c: "h" })}
          ${d.g("order", 140, 246, orderArt(d))}
          ${mail(d, "env", 318, 252, "", { w: 116 })}
          ${d.g("stamp", 490, 190, stampArt(d), { s: 1.4 })}
          ${d.g("trail", 372, 118, `<path d="M-60 30q20 -6 34 -18M-44 54q26 -6 44 -24" stroke="#8a6a3a" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.rule("A paper can be taken back.", "A sent email can't.")}`,
        lines: [
          { say: "Here's the cause. The email left before the final save.", gap: 0.5, do: (s) => { s.move("env", 30, -188); s.show("trail"); } },
          { say: "Some orders clashed with other changes at that moment. The database took them back.", gap: 0.8, do: (s) => { s.hide("order", "trail"); s.show("ghost"); } },
          { say: "A paper can be taken back. A sent email can't.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair and the lesson", draw: (d) => `${d.system({ ord: [1, 2, "Order", "🧾"], db: [2, 2, "Database", "", { drum: true }], out: [3, 2, "Outbox", "📥"], em: [4, 2, "Email", "✉️"] }, ["ord>db", "db>out", "out>em"],
            `${d.sign("saved", 244, 252, "saved", { fill: "#dff5e3" })}${d.lamp("ok", 300, 100)}${mail(d, "wait", 396, 250, "", { c: "h" })}`).replace('data-id="ok" class="', 'data-id="ok" class="h ')}
          <g data-id="les" class="h">${card(d, ["Before the save, touch", "only the database."], "Tell the world after it.", ["First ask the girl.", "Then print the cards."],
            `${d.g("couple", 104, 216, `${d.g("groom", -40, 0, d.person("gp", 0, 0, { style: "side", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#e8dcc0", skin: "#a96b3d" }) + garland, { s: 0.82 })}${d.g("bride", 42, 0, d.person("bp", 0, 0, { style: "bun", hair: "#231a18", bindi: true, cloth: "#b8283c", shawl: "#e8b54a", skin: "#bd8050" }) + garland, { s: 0.82 })}<path d="M-84 57H86V102H-84Z" fill="#a8743f"/>`, { c: "h" })}${pile(104, 364, 4)}`)}</g>`,
        lines: [
          { say: "Now the message waits in an outbox, a tray for letters. It leaves only after the save.", gap: 0.6, do: (s) => { s.show("saved", "ok", "wait"); s.go("ord", "db", { t: "order" }); s.go("out", "em", { t: "thank you", fill: "#c9f2d6", wait: 2000 }); } },
          { by: "raghunandan", say: "Before the save, touch only the database.", gap: 0.5, do: (s) => { s.hide("ord", "db", "out", "em", "saved", "ok", "wait"); s.show("les", "l1"); } },
          { by: "jyotsna", say: "Tell the world after it.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "First ask the girl. Then print the cards.", gap: 0.8, do: (s) => { s.show("l3", "couple"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
