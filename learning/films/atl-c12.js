/* The film of Chapter 12 of The Architecture Atlas: seven pens on one nail */
(() => {
  const T = window.LabFilm.team;
  const INK = ["#3b6ea5", "#d2452f", "#2f8f6b", "#7b4fa8", "#e8a33d", "#2f7f7c", "#94485f"];
  const pen = (x, y, r, col) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-40" y="-7" width="74" height="14" rx="6" fill="${col}"/><path d="M34 -7L50 0L34 7Z" fill="#e8d3a8"/><path d="M45 -2L50 0L45 2Z" fill="#222"/><rect x="-40" y="-7" width="18" height="14" rx="5" fill="#0004"/></g>`;
  // Pens around the nail at 250, 330: [pen x, pen y, angle]
  const PENS = [[112, 332, 180], [130, 296, 196], [184, 270, 232], [252, 262, 272], [320, 272, 312], [372, 298, 346], [386, 338, 4]];
  const string = ([x, y, r]) => { const a = r * Math.PI / 180, ex = x - Math.cos(a) * 40, ey = y - Math.sin(a) * 40; return `<path d="M250 330Q${(250 + ex) / 2 + 8} ${(330 + ey) / 2 + 16} ${ex} ${ey}" stroke="#6b5a40" stroke-width="3" fill="none"/>`; };
  const bank = (d) => `<rect width="640" height="400" fill="#dde6e2"/><path d="M0 214H640V400H0Z" fill="#c9b48a"/>
    <g transform="translate(40 40)"><rect width="112" height="110" rx="6" fill="#cfe8f5" stroke="#7a4b2a" stroke-width="7"/><path d="M56 0v110M0 55h112" stroke="#7a4b2a" stroke-width="4"/></g><path d="M152 40L330 240H120L40 150Z" fill="#fff6dc44"/>
    <rect x="240" y="30" width="160" height="44" rx="9" fill="#2f5d8c"/>${d.text(320, 60, "Counter 4", { size: 24, w: 800, fill: "#fff" })}`;
  const counter = `<rect x="0" y="240" width="640" height="160" fill="#a8743f"/><rect x="0" y="240" width="640" height="12" fill="#c99a62"/>`;
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="11" fill="#2f9e62"/><path d="M-5 0l4 5l7 -9" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const glassT = (x, y) => `<path d="M${x - 9} ${y - 24}h18l-3 24h-12z" fill="#ffffffcc" stroke="#9fb3c4" stroke-width="1.5"/><path d="M${x - 7} ${y - 17}h14l-2 15h-10z" fill="#b8682c"/>`;
  const queue = (x, y, col) => `<g transform="translate(${x} ${y})" fill="${col}"><circle cy="-56" r="17"/><path d="M-27 40C-27 -20 -16 -36 0 -36C16 -36 27 -20 27 40Z"/></g>`;
  const block = (d, id, x, w, label, col) => d.g(id, x, 232, `<rect x="0" y="-34" width="${w}" height="68" rx="6" fill="${col}"/>${d.text(w / 2, 8, label, { size: 22, w: 800 })}`);

  window.LabFilm.films["atl-c12"] = { title: "Seven pens on one nail", cast: { ...T },
    scenes: [
      { name: "Counter four", draw: (d) => `${bank(d)}
          ${d.person("old", 530, 236, { style: "old", hair: "#eeeeee", glasses: true, moustache: "#e6e6e6", cloth: "#d9d5c8", shawl: "#8a5a35", skin: "#a96b3d", s: 1.15 })}
          ${counter}${PENS.map((p, k) => d.g("p" + k, 0, 0, string(p) + pen(p[0], p[1], p[2], INK[k]))).join("")}
          <circle cx="250" cy="330" r="17" fill="#6b5a40"/><circle cx="250" cy="330" r="7" fill="#c9ced6"/>
          ${d.g("sig", 540, 330, `<rect x="-76" y="-42" width="152" height="84" rx="6" fill="#fffdf6"/><path d="M-58 12q10 -38 18 -10t16 -4q8 22 16 -10t16 8q8 -4 14 18l30 -30" stroke="#2f4f8c" stroke-width="3" fill="none"/>`, { c: "h" })}
          <g data-id="head" class="h"><rect x="140" y="88" width="300" height="102" rx="14" fill="#2a2350e6"/>${d.text(290, 130, "Seven pens", { size: 38, w: 800, fill: "#fff" })}${d.text(290, 172, "on one nail", { size: 38, w: 800, fill: "#ffd54a" })}</g>`,
        lines: [
          { say: "In this bank, every pen hangs on a string. That's normal.", gap: 0.5 },
          { say: "But when you pull one pen, six others move.", gap: 0.9, do: (s) => { s.move("p0", -34, 4); [1, 2, 3, 4, 5, 6].forEach((k) => s.move("p" + k, -11, 2)); s.show("sig", "head"); } },
        ] },
      { name: "A small change", auto: true, draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}
          ${d.g("map", 320, 114, `<rect x="-190" y="-100" width="380" height="200" rx="10" fill="#fffdf6" stroke="#7a4b2a" stroke-width="5"/>${Array.from({ length: 26 }, (_, k) => `<path d="M${-150 + (k * 67) % 300} ${-70 + (k * 41) % 140}L${-150 + (k * 131 + 90) % 300} ${-70 + (k * 89 + 40) % 140}" stroke="${["#3b6ea5", "#d2452f", "#2f8f6b", "#e8a33d"][k % 4]}" stroke-width="2.5" opacity=".75"/>`).join("")}${Array.from({ length: 24 }, (_, k) => `<rect x="${-172 + (k % 6) * 62}" y="${-84 + Math.floor(k / 6) * 48}" width="34" height="22" rx="4" fill="#cdd9e8" stroke="#46586a" stroke-width="2"/>`).join("")}`)}
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => tick(d, "ok" + k, 182 + (k % 4) * 92, k < 4 ? 40 : 136)).join("")}
          ${d.who("madhusudan", 90, 262, 1.2)}${d.who("gargi", 550, 262, 1.2)}${d.table()}
          ${d.g("n40", 320, 362, `<rect x="-122" y="-28" width="244" height="54" rx="8" fill="#fffdf6"/>${d.text(0, 7, "Name: 40 letters", { size: 23, w: 800 })}`, { c: "h" })}
          ${d.g("n60", 320, 362, `<rect x="-122" y="-28" width="244" height="54" rx="8" fill="#ffd54a"/>${d.text(0, 7, "Name: 60 letters", { size: 23, w: 800 })}`, { c: "h" })}
          ${d.sign("eight", 320, 240, "8 readers, all tested", { fill: "#d8f3e3", size: 23 })}`,
        lines: [
          { say: "Madhusudan looks after the bank's computers. Eighty systems, and hundreds of lines between them.", cap: "Madhusudan looks after the bank's computers. 80 systems, and 312 lines between them.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.06); s.show("n40"); } },
          { by: "madhusudan", say: "On Thursday night, we make the name field longer. It's a small change.", gap: 0.6, do: (s) => { s.cam(); s.hide("n40"); s.show("n60"); } },
          { by: "gargi", say: "Which systems read that field?", gap: 0.6, do: (s) => { s.hide("n60"); s.look("gargi", 1.3); } },
          { by: "madhusudan", say: "Eight. We've tested all eight.", cap: "8. We've tested all 8.", gap: 0.8, do: (s) => { s.cam(); s.show("ok0", "ok1", "ok2", "ok3", "ok4", "ok5", "ok6", "ok7", "eight"); } },
        ] },
      { name: "Friday morning", draw: (d) => `${bank(d)}${counter}
          ${[0, 1, 2, 3, 4].map((k) => queue(40 + k * 52, 300 - (k % 2) * 8, ["#7a8797", "#96867a", "#6f8b80", "#8d7a92", "#7f8a9c"][k])).join("")}
          ${d.g("tray", 430, 330, `<rect x="-78" y="-4" width="156" height="14" rx="6" fill="#8793a0"/>${[-56, -28, 0, 28, 56].map((x) => glassT(x, -4)).join("")}`)}
          ${d.num("wait", 340, 140, "186,000", "salaries are waiting")}
          ${d.sign("stopped", 340, 140, "23 systems stopped", { fill: "#22303c", ink: "#ffd54a", size: 28 })}
          ${d.g("tests", 320, 150, `<rect x="-116" y="-34" width="232" height="66" rx="10" fill="#fffdf6"/>${d.text(-12, 6, "Tests: 640 of 640", { size: 20, w: 800 })}<path d="M86 -2l8 9l14 -18" stroke="#2f9e62" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("q", 500, 162, d.text(0, 0, "?", { size: 72, w: 800, fill: "#d2702f" }), { c: "h" })}`,
        lines: [
          { say: "On Friday, a hundred and eighty-six thousand people wait for their salary.", cap: "On Friday, 186,000 people wait for their salary.", gap: 0.5, do: (s) => { s.cam(); s.show("wait"); } },
          { say: "Twenty-three systems have stopped. The bank orders tea for ninety.", cap: "23 systems have stopped. The bank orders tea for 90 people.", gap: 0.8, do: (s) => { s.hide("wait"); s.show("stopped"); s.move("tray", -210, 0); } },
          { say: "All tests were green, and the name looks perfect. So what's wrong?", gap: 1, do: (s) => { s.hide("stopped"); s.show("tests", "q"); } },
        ] },
      { name: "How the name travels", draw: (d) => d.system({ cus: [1, 2, "Customers", "🗂️"], file: [2.6, 1, "Night file", "📄"], sal: [4, 1, "Salaries", "💰"], sms: [2.6, 3, "SMS", "✉️"], app: [2.6, 4, "Mobile app", "📱"] }, ["cus>file", "file>sal", "sms>cus", "app>cus"], d.g("keeps", 92, 210, d.text(0, 0, "name, account", { size: 19, w: 800, fill: "#ffd54a" }), { c: "h" })),
        lines: [
          { say: "The customer system keeps every name and every account number.", gap: 0.5, do: (s) => { s.on("cus", "hot"); s.show("keeps"); } },
          { say: "Every night, it writes one long file. The salary system reads it.", gap: 0.5, do: (s) => { s.off("cus", "hot"); s.go("cus", "file", { t: "file" }); s.go("file", "sal", { t: "file", wait: 1700 }); } },
          { say: "Others go straight into its table, and take what they need.", gap: 0.8, do: (s) => { s.on("sms-cus", "hot"); s.on("app-cus", "hot"); s.go("cus", "sms", { t: "name" }); s.go("cus", "app", { t: "name", wait: 500 }); } },
        ] },
      { name: "The team asks", auto: true, draw: (d) => d.talk(d.naksha(), ["nachiket", "tukaram", "lopamudra", "gargi", "madhusudan"], { extra: `
          ${d.bubble("busy", 100, 130, "91% busy", { fill: "#fff1cf" })}
          <g data-id="board" class="h"><rect x="164" y="30" width="312" height="106" rx="12" fill="#22303c"/>${d.text(320, 72, "On the list: 8", { size: 24, w: 800, fill: "#a9ecc4" })}${d.text(320, 114, "Not on the list: 23", { size: 24, w: 800, fill: "#ffd54a" })}</g>` }),
        lines: [
          { by: "nachiket", say: "Is it the old mainframe? It was very busy this morning!", gap: 0.4, do: (s) => { s.look("nachiket", 1.4); s.show("busy"); } },
          { by: "madhusudan", say: "No, it finished on time. And the eight on my list all work.", cap: "No, it finished on time. And the 8 on my list all work.", gap: 0.5, do: (s) => { s.hide("busy"); s.look("madhusudan", 1.4); } },
          { by: "lopamudra", say: "So twenty-three others read that field. Who told them they could?", cap: "So 23 others read that field. Who told them they could?", gap: 0.8, do: (s) => { s.cam(320, 190, 1.2); s.show("board"); } },
          { by: "tukaram", say: "And who can repair twenty-three systems today?", cap: "And who can repair 23 systems today?", gap: 0.6, do: (s) => { s.hide("board"); s.look("tukaram", 1.45); } },
          { by: "gargi", say: "Let's ask differently. What do they need from us?", gap: 1, do: (s) => s.look("gargi", 1.45) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 38, "10:38, and 186,000 people wait for their pay"),
        lines: [
          { say: "Now you. Twenty-three systems look for the old name field. What do you do first?", cap: "Now you. 23 systems look for the old name field. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Repair all 23 systems today" },
            { l: "B", t: "Give them the old field and the old file back, next to the new ones" },
            { l: "C", t: "Go back to the copy from Thursday evening" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That's the clean way, but it takes weeks. And people still have no salary. B is better: give them the old shape back.",
            B: "Good choice! The old field takes minutes, the old file about an hour. Then you can repair calmly.",
            C: { say: "Then you lose twenty-nine hundred changes from this morning. B is better: put the old shape next to the new one.", cap: "Then you lose 2,900 changes from this morning. B is better: put the old shape next to the new one." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9e0cc"/><path d="M0 310H640V400H0Z" fill="#b98a5c"/><rect x="20" y="190" width="600" height="84" rx="8" fill="#fffdf6" stroke="#c9b48a" stroke-width="3"/>
          ${d.text(320, 90, "The night file", { size: 26, w: 800, id: "ftitle" })}
          ${d.g("name", 40, 232, `<rect y="-34" width="160" height="68" rx="6" fill="#ffd9a0"/>`)}${d.g("grow", 200, 232, `<rect x="-4" y="-34" width="90" height="68" rx="6" fill="#ffd9a0"/>`, { c: "h" })}${d.text(120, 240, "Name", { size: 22, w: 800 })}
          ${block(d, "acc", 204, 160, "Account", "#b9e3c0")}${block(d, "br", 368, 130, "Branch", "#c9dcf6")}
          ${d.g("glass", 284, 232, `<rect x="-88" y="-48" width="176" height="96" rx="20" fill="#ffffff22" stroke="#46586a" stroke-width="9"/><path d="M40 52L86 118" stroke="#7a4b2a" stroke-width="16" stroke-linecap="round"/>`)}
          ${d.g("warm", 284, 232, `<rect x="-95" y="-55" width="190" height="110" rx="26" fill="none" stroke="#f0b23c" stroke-width="6"/>`, { c: "h" })}
          ${d.g("empty", 240, 232, d.text(0, 9, "Empty", { size: 27, w: 800, fill: "#a6422e" }), { c: "h" })}
          ${d.rule("Others knew the inside of the system.", "And nobody had the list.").replace(/font-size="30"/g, 'font-size="29"')}`,
        lines: [
          { say: "Here's the cause. The salary system reads the account at a fixed place.", gap: 0.5, do: (s) => { s.show("warm"); } },
          { say: "Now the name is longer. So everything after it moves to the right.", gap: 0.6, do: (s) => { s.hide("warm"); s.show("grow"); s.move("acc", 80, 0); s.move("br", 80, 0); } },
          { say: "The salary system finds nothing. And it never even needed the name.", gap: 0.8, do: (s) => { s.hide("ftitle"); s.show("empty"); s.cam(320, 220, 1.18); } },
          { say: "Like the pens, everybody was tied to the same nail.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("c0", 168, 200, 232, 200)}${d.wire("r1", 408, 160, 470, 90)}${d.wire("r2", 408, 200, 470, 200)}${d.wire("r3", 408, 240, 470, 310)}
          ${d.node("cus", 96, 200, "Customers", { icon: "🗂️", w: 156 })}
          ${d.node("sal", 548, 90, "Salaries", { icon: "💰", w: 152 })}${d.node("sms", 548, 200, "SMS", { icon: "✉️", w: 152 })}${d.node("app", 548, 310, "Mobile app", { icon: "📱", w: 152 })}
          ${d.node("con", 320, 200, "", { w: 176, h: 180 })}${d.text(320, 144, "Contract", { size: 23, w: 800, id: "cname" })}${d.text(320, 144, "Hub", { size: 26, w: 800, id: "hname", c: "h" })}
          ${["Ask", "Tell", "Carry"].map((n, k) => d.g("door" + k, 266 + k * 54, 222, `<path d="M-23 40V-18A23 23 0 0 1 23 -18V40Z" fill="#a8743f"/><circle cx="14" cy="14" r="3.5" fill="#ffd54a"/>${d.text(0, 2, n, { size: 16, w: 800, fill: "#fff" })}`, { c: "h" })).join("")}
          ${d.sign("paid", 240, 52, "All paid, 6 hours late", { fill: "#d8f3e3", size: 24 })}
          ${d.then("Before: 23 broken", "Now: 0 broken", 372)}
          ${d.sign("price", 320, 362, "The price: 3 people for the hub", { fill: "#ffe0c2", size: 24 })}`,
        lines: [
          { say: "That day, the old shape comes back. All salaries are paid, six hours late.", cap: "That day, the old shape comes back. All salaries are paid, 6 hours late.", gap: 0.6, do: (s) => { s.show("paid"); s.go("cus", "con", { t: "old + new" }); s.go("con", "sal", { t: "old", wait: 1600 }); } },
          { say: "Then the team builds a hub. Nobody looks inside any more. Everybody uses a door.", gap: 0.5, do: (s) => { s.hide("paid", "cname"); s.show("hname", "door0", "door1", "door2"); } },
          { say: "Nine months later, they change the name again. Nothing breaks.", cap: "9 months later, they change the name again. Nothing breaks.", gap: 0.8, do: (s) => { s.go("cus", "con", { t: "name" }); ["sal", "sms", "app"].forEach((n) => s.go("con", n, { t: "name", wait: 1600 })); s.show("before", "after"); } },
          { say: "The price: three people look after the hub. It isn't cheaper, only safer.", cap: "The price: 3 people look after the hub. It isn't cheaper, only safer.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Before you change something,", "ask who reads it."], "A door, not your house key.", "Seven pens? Today there are nine!", `
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<g transform="translate(${64 + k * 13} ${214 - (k % 2) * 16}) rotate(${-90 + (k - 3) * 8})">${pen(0, 0, 0, INK[k])}</g>`).join("")}
          ${d.g("x1", 46, 192, pen(0, 0, -122, "#ff8fbb"), { c: "h" })}${d.g("x2", 162, 192, pen(0, 0, -58, "#46586a"), { c: "h" })}
          <path d="M48 220H162L150 340H60Z" fill="#c3ccd6"/><path d="M48 220H162L150 340H60Z" fill="url(#fl-cloth)"/><ellipse cx="105" cy="220" rx="57" ry="9" fill="none" stroke="#8793a0" stroke-width="4"/>`),
        lines: [
          { by: "gargi", say: "Before you change something, ask who reads it.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Give others a door, and not the key to your house.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "madhusudan", say: "The pens have no strings now. We had seven. Today there are nine!", cap: "The pens have no strings now. We had 7. Today there are 9!", gap: 0.8, do: (s) => { s.show("l3", "x1", "x2"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
