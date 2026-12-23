/* War story film: one long sari, eight small pieces (the price list with no prices) */
(() => {
  const T = window.LabFilm.team;
  const TRIO = ["raghunandan", "jyotsna", "phoolchand"];
  // one piece of the orange sari, drawn from its top left corner
  const cloth = (w, h) => `<rect width="${w}" height="${h}" fill="#e8822e"/><rect y="${h * 0.72}" width="${w}" height="${h * 0.17}" fill="#f4c542"/><rect y="${h * 0.93}" width="${w}" height="${h * 0.07}" fill="#f4c542"/><path d="M${w * 0.3} 0q8 ${h / 2} 0 ${h * 0.7}M${w * 0.72} 0q-7 ${h / 2} 0 ${h * 0.7}" stroke="#c4621c" stroke-width="3" fill="none"/><path d="M${w / 2} ${h * 0.77}l6 6l-6 6l-6-6z" fill="#b5462f"/>`;
  const tag = (d, x, y, t, size = 17) => { const w = t.length * size * 0.56 + 18; return `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-15" width="${w}" height="30" rx="6" fill="#fff" stroke="#7a4b2a" stroke-width="2"/>${d.text(0, 6, t, { size, w: 800 })}</g>`; };
  const scissors = `<g stroke="#8d99a6" stroke-width="13" stroke-linecap="round"><path d="M-12 8L42 92M12 8L-42 92"/></g><g fill="none" stroke="#c0453a" stroke-width="12"><circle cx="-24" cy="-16" r="21"/><circle cx="24" cy="-16" r="21"/></g><circle cy="27" r="7" fill="#46586a"/>`;
  // one paper with rows; top = it has the golden top row
  const paper = (w, h, top) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="4" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/>${top ? `<rect x="${-w / 2 + 3}" y="${-h / 2 + 3}" width="${w - 6}" height="${h * 0.2}" rx="3" fill="#f4c542"/>` : ""}${[0, 1, 2].map((r) => `<g stroke="#9aa3ad" stroke-width="${h * 0.055}" stroke-linecap="round"><path d="M${-w * 0.34} ${-h * 0.12 + r * h * 0.2}h${w * 0.22}"/><path d="M${w * 0.06} ${-h * 0.12 + r * h * 0.2}h${w * 0.27}"/></g>`).join("")}`;
  const spot = (k) => [339 + (k % 4) * 38, 222 + Math.floor(k / 4) * 56];
  const shop = (d, dark) => `${d.room(dark ? "#4a4470" : "#f3e2c4", dark ? "#3a3357" : "#dcc095", { sky: dark ? "#2a2350" : "#bfe0f2" })}
    <g fill="#8a5a35"><path d="M24 120h200v10H24zM24 214h200v10H24z"/><path d="M30 80h8v200h-8zM210 80h8v200h-8z"/></g>
    ${[[48, 84, "#5c8fb8"], [104, 84, "#7aa35a"], [160, 84, "#c98a5a"]].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="44" height="36" rx="4" fill="${c}"/>`).join("")}`;
  const counter = `<rect x="0" y="316" width="640" height="84" fill="#a8743f"/><rect x="0" y="316" width="640" height="10" fill="#c99a66"/>`;

  window.LabFilm.films["rag-chunking-war1"] = { title: "One long sari, eight small pieces", cast: { ...T },
    scenes: [
      { name: "One long sari", draw: (d) => `<rect width="640" height="400" fill="#f6e7c8"/><path d="M0 340H640V400H0Z" fill="#d9bd8c"/>
          <rect x="96" y="14" width="448" height="112" rx="18" fill="#5a2f4a"/>${d.text(320, 60, "One long sari,", { size: 38, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 104, "eight small pieces", { size: 36, w: 800, fill: "#ffd54a", id: "t2" })}
          <path d="M8 164Q320 180 632 164" stroke="#6b4329" stroke-width="6" fill="none"/>
          ${Array.from({ length: 8 }, (_, k) => d.g("p" + k, 0, 0, `<g transform="translate(${40 + k * 70} 168)">${cloth(70.5, 130)}</g>${k ? d.g("q" + k, 75 + k * 70, 232, d.text(0, 0, "?", { size: 36, w: 800, fill: "#fff" }), { c: "h" }) : d.g("name", 100, 318, tag(d, 0, 0, "Meena's sari", 16))}`)).join("")}
          ${d.person("meena", 430, 404, { style: "knot", hair: "#2a211d", bindi: true, cloth: "#4f7a55", skin: "#bd8050", s: 1.05 })}
          ${d.g("sc", 420, 268, `<g transform="rotate(90) scale(.8)">${scissors}</g>`, { c: "h" })}`,
        lines: [
          { say: "Cut a sari into eight pieces. Which piece still tells you its name?", cap: "Cut a sari into 8 pieces. Which piece still tells you its name?", gap: 0.8, do: (s) => { s.show("sc"); s.move("sc", -215, 62); for (let k = 0; k < 8; k++) s.move("p" + k, (k - 3.5) * 9, k % 2 ? 8 : 0); s.show("q1", "q2", "q3", "q4", "q5", "q6", "q7"); } },
        ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), TRIO, { extra: `${d.kettle()}
          ${d.phone("ph", 225, 318, d.text(0, -10, "Trade", { size: 21, w: 800 }) + d.text(0, 20, "price?", { size: 21, w: 800 }), { s: 0.82, c: "h" })}
          <path data-id="pour" class="h" d="M406 280Q413 300 415 344" stroke="#a85f2c" stroke-width="6" fill="none" stroke-linecap="round"/>` }),
        lines: [
          { by: "raghunandan", say: "It was at a company that sells goods to shops.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "Their support bot tells you the trade price: the price for shops.", gap: 0.6, do: (s) => { s.cam(); s.show("ph"); } },
          { by: "jyotsna", say: "Nice! Nobody has to read a long list.", gap: 0.5, do: (s) => { s.hide("ph"); s.cam(360, 240, 1.25); s.move("kettle", -140, -14); s.show("pour"); } },
        ] },
      { name: "The wrong price", draw: (d) => `${shop(d)}
          ${d.g("boxA", 74, 186, `<rect x="-36" y="-28" width="72" height="56" rx="6" fill="#d9a441"/><path d="M-36 -8h72" stroke="#0003" stroke-width="3"/><circle cy="10" r="10" fill="#fff"/>`)}
          ${d.g("boxB", 170, 186, `<rect x="-36" y="-28" width="72" height="56" rx="6" fill="#8d6fb0"/><path d="M-36 -8h72" stroke="#0003" stroke-width="3"/><rect x="-9" y="1" width="18" height="18" fill="#fff"/>`)}
          ${d.person("keeper", 320, 270, { style: "side", hair: "#2a211d", moustache: "#2a211d", cloth: "#5c6f9e", skin: "#a96b3d", s: 1.15 })}
          ${counter}
          ${d.laptop("lap", 500, 250, d.text(0, 8, "Support bot", { size: 24, w: 800, fill: "#fff" }), { s: 0.9 })}
          ${d.g("price", 74, 250, `<path d="M-30 -18H22L40 0L22 18H-30Z" fill="#fff" stroke="#c0453a" stroke-width="3"/>${d.text(-2, 9, "₹", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.bubble("says", 430, 140, "The trade price is …", { c: "h", w: 220 })}
          ${d.num("five", 320, 62, "1 in 5", "wrong product")}`,
        lines: [
          { say: "A shopkeeper asks, and the bot gives a clear price.", gap: 0.5, do: (s) => { s.show("says", "price"); } },
          { say: "But it's for the wrong product! That happened about one time in five.", cap: "But it's for the wrong product! That happened about 1 time in 5.", gap: 0.8, do: (s) => { s.move("price", 96, 0); s.show("five"); s.on("boxB", "shake"); } },
        ] },
      { name: "How a price is found", draw: (d) => `${d.system({ tab: [1, 1, "Price table"], cut: [2, 2, "Cutter"], pie: [3, 1, "Pieces"], sea: [4, 2, "Search"] }, ["tab>cut", "cut>pie", "pie>sea"])}
          ${d.sign("rows", 92, 140, "300 rows", { c: "h" })}
          ${d.sign("forty", 244, 224, "40 rows", { fill: "#ffd54a", c: "h" })}
          ${Array.from({ length: 8 }, (_, k) => d.g("s" + k, spot(k)[0], spot(k)[1], `${k === 5 ? `<rect data-id="lit" class="h" x="-23" y="-30" width="46" height="60" rx="8" fill="#ffd54a"/>` : ""}<g data-id="glow${k}" class="h"><rect x="-20" y="-27" width="40" height="54" rx="7" fill="#ffd54a" opacity=".6"/></g>${paper(32, 46, false)}`, { c: "h" })).join("")}
          ${d.sign("why", 320, 352, "Every row is here. So why?", { fill: "#ffd54a", size: 24 })}`,
        lines: [
          { say: "The price table has three hundred rows. A program cuts it, every forty rows.", cap: "The price table has 300 rows. A program cuts it, every 40 rows.", gap: 0.5, do: (s) => { s.show("rows", "forty"); s.go("tab", "cut", { t: "40 rows" }); s.show("s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7"); } },
          { say: "For each question, the search takes the piece that fits best.", gap: 0.5, do: (s) => { s.go("sea", "pie", { t: "price?" }); s.show("lit"); } },
          { say: "Every row is in one of the pieces. So why does the bot give the wrong price?", gap: 1, do: (s) => { s.cam(); s.hide("lit"); s.show("glow0", "glow1", "glow2", "glow3", "glow4", "glow5", "glow6", "glow7", "why"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), TRIO, { tea: false, extra: `${d.cups(48, 92)}${d.kettle()}
          ${d.g("sari", 0, 0, Array.from({ length: 8 }, (_, k) => `<g transform="translate(${142 + k * 47} 338)">${cloth(40, 46)}</g>`).join("") + tag(d, 162, 351, "name", 16), { c: "h" })}
          ${d.g("held", 510, 290, `<g transform="translate(-36 -38)">${cloth(72, 76)}</g>${d.text(0, 8, "?", { size: 40, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.sign("strip", 320, 362, "Code · Description · Trade price", { fill: "#f4c542", size: 22 })}` }),
        lines: [
          { by: "jyotsna", say: "Maybe the pieces are too big. Let's cut smaller ones!", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "My wife's best sari has her name on one end. Cut it into eight pieces.", cap: "My wife's best sari has her name on one end. Cut it into 8 pieces.", gap: 0.5, do: (s) => { s.cam(360, 250, 1.12); s.show("sari"); } },
          { by: "phoolchand", say: "Now give me piece number five. Whose sari is it?", cap: "Now give me piece number 5. Whose sari is it?", gap: 0.8, do: (s) => { s.cam(390, 250, 1.12); s.show("held"); } },
          { by: "jyotsna", say: "Nobody can know! So what's the name end of our table?", gap: 0.8, do: (s) => s.cam(350, 250, 1.2) },
          { by: "raghunandan", say: "The top row. Product code, description, trade price.", gap: 0.6, do: (s) => { s.cam(); s.hide("sari", "held"); s.show("strip"); } },
        ] },
      { name: "You decide", draw: (d) => `${shop(d, true)}${counter}
          ${d.sign("one", 390, 220, "8 pieces, 1 top row", { fill: "#fffdf6", size: 32, c: "" })}`,
        lines: [
          { say: "Now you. The table is too long for one piece. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Cut it into smaller pieces" }, { l: "B", t: "Repeat the top row every time" }, { l: "C", t: "Tell the bot to be careful" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Smaller pieces can help with normal text. But here you'd get even more pieces without names. B is better: put the top row on every piece.",
            B: "Good choice! Now each piece says what its numbers mean.",
            C: "The bot is careful already. But it only sees numbers without names. B is better: put the top row on every piece." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d3b0"/><path d="M0 250H640V400H0Z" fill="#a8743f"/><path d="M0 250H640V262H0Z" fill="#c99a66"/>
          ${Array.from({ length: 8 }, (_, k) => d.g("c" + k, 54 + k * 76, 220, `${k ? "" : `<rect data-id="gold" class="h" x="-40" y="-62" width="80" height="124" rx="10" fill="#ffd54a"/>`}${paper(66, 108, !k)}${k ? `<g data-id="cl${k}" class="h"><g transform="translate(-33 -54)">${cloth(66, 108)}</g></g>` : ""}`)).join("")}
          ${d.rule("A number needs its name.", "Keep them together.")}`,
        lines: [
          { say: "Only the first piece had the top row.", gap: 0.4, do: (s) => { s.cam(150, 225, 1.7); s.show("gold"); } },
          { say: "The other seven were only codes and numbers. To the search, they looked alike.", cap: "The other 7 were only codes and numbers. To the search, they looked alike.", gap: 0.5, do: (s) => { s.cam(); s.show("cl1", "cl2", "cl3", "cl4", "cl5", "cl6", "cl7"); } },
          { say: "So it took one by chance. A number needs its name. Keep them together.", gap: 1.1, do: (s) => { s.cam(); s.move("c4", 0, -96, 1.15); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ tab: [1, 1, "Price table"], cut: [2, 2, "Cutter"], pie: [3, 1, "Pieces"], sea: [4, 2, "Search"] }, ["tab>cut", "cut>pie", "pie>sea"])}
          ${Array.from({ length: 8 }, (_, k) => d.g("s" + k, spot(k)[0], spot(k)[1], `${paper(32, 46, false)}<g data-id="top${k}" class="h"><rect x="-16" y="-23" width="32" height="12" rx="3" fill="#f4c542"/></g>`)).join("")}
          ${d.g("small", 92, 140, `<rect x="-36" y="-26" width="72" height="52" rx="5" fill="#fffdf6"/><rect x="-36" y="-26" width="72" height="13" rx="5" fill="#f4c542"/><path d="M-36 0h72M-36 13h72M-8 -13v39" stroke="#8793a0" stroke-width="2.5"/>`, { c: "h" })}
          ${d.sign("both", 320, 352, "Title + top row on each", { fill: "#f4c542", size: 24 })}`,
        lines: [
          { say: "A table that fits stays whole.", gap: 0.5, do: (s) => { s.show("small"); s.move("small", 178, 110); } },
          { say: "A long one is cut, and each piece gets the top row and the title.", gap: 0.6, do: (s) => { s.hide("small"); s.show("top0", "top1", "top2", "top3", "top4", "top5", "top6", "top7", "both"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A table is one thing,", "like a sari."], "Put the names on every piece.", "And leave the sari whole", `
          ${Array.from({ length: 8 }, (_, k) => `<g transform="translate(${26 + (k % 2) * 82} ${82 + Math.floor(k / 2) * 58})">${cloth(72, 50)}<g data-id="n${k}" class="${k ? "h" : ""}">${tag(d, 36, 18, "name", 16)}</g></g>`).join("")}
          ${d.g("cutter", 104, 358, `<g transform="rotate(70) scale(.6)">${scissors}</g>`)}`),
        lines: [
          { by: "raghunandan", say: "A table is one thing, like a sari.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "If you must cut it, put the names on every piece.", gap: 0.6, do: (s) => s.show("l2", "n1", "n2", "n3", "n4", "n5", "n6", "n7") },
          { by: "phoolchand", say: "And please, nobody cuts my wife's sari.", gap: 0.8, do: (s) => { s.show("l3"); s.move("cutter", -170, 20); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
