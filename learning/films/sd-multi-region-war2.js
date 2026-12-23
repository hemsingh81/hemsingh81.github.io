/* War story film: One pair of shoes and two brothers */
(() => {
  const T = window.LabFilm.team;
  const NAMES = ["raghunandan", "jyotsna", "phoolchand"];
  // Phoolchand pours: tilted kettle, his arm and a thin stream into the glass
  const pour = (d) => d.g("pour", 0, 0, `<path d="M492 306Q478 270 440 272" stroke="#8c4a52" stroke-width="17" fill="none" stroke-linecap="round"/><g transform="translate(462 316) rotate(-30)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-44 -30l6 -4L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><circle cx="438" cy="272" r="9" fill="#9c6238"/><path d="M409 315Q414 326 415 345" stroke="#c98a4a" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const stall = (d, o = {}) => d.talk(d.stall(), NAMES, { tea: o.tea !== false, extra: d.kettle() + (o.extra || "") + pour(d) });
  const doPour = (s) => { s.cam(420, 250, 1.3); s.hide("kettle"); s.show("pour"); };
  // The cause in short lines over everything
  const rule = (d, a) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${a.map((t, k) => d.text(0, (k - (a.length - 1) / 2) * 52 + 10, t, { size: 29, w: 800, fill: k === a.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });

  // One sneaker, toe to the left (dir 1) or to the right (dir -1)
  const shoe = (x, y, s = 1, dir = 1) => `<g transform="translate(${x} ${y}) scale(${s * dir} ${s})"><path d="M-34 0C-36 -14 -22 -16 -10 -18L2 -32Q10 -28 18 -30Q30 -20 30 0Z" fill="#3f7fd0"/><path d="M-35 -3H31V4Q31 8 26 8H-30Q-35 8 -35 3Z" fill="#fff"/><path d="M-9 -17l9 6M-4 -23l10 6M1 -28l9 6" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M8 -6Q18 -14 28 -12" stroke="#ffd54a" stroke-width="3" fill="none"/></g>`;
  const legs = (x, y, col, len) => `<path d="M${x - 18} ${y}v${len}M${x + 18} ${y}v${len}" stroke="${col}" stroke-width="22"/>`;
  const L = { style: "curly", hair: "#241c1a", cloth: "#d9822f", skin: "#c58a5a" }, R = { style: "short", hair: "#1f1b1a", cloth: "#3c8a68", skin: "#c58a5a" };
  const brother = (d, id, x, look, arm) => d.g(id, 0, 0, `${legs(x, 300, "#2c3f5c", 66)}<ellipse cx="${x - 20}" cy="368" rx="17" ry="7" fill="#f4ead8"/><ellipse cx="${x + 20}" cy="368" rx="17" ry="7" fill="#f4ead8"/>${d.person(id + "p", x, 244, { ...look, s: 1.05 })}<path d="M${x + arm * 46} 276L${x + arm * 100} 316" stroke="${look.cloth}" stroke-width="17" stroke-linecap="round"/><circle cx="${x + arm * 108}" cy="321" r="10" fill="${look.skin}"/>`);
  const entrance = (d) => `<rect width="640" height="400" fill="#4d6079"/><path d="M0 340H640V400H0Z" fill="#8a6b52"/><rect x="222" y="132" width="196" height="208" fill="#6b4329"/><rect x="234" y="144" width="172" height="196" fill="#cfe9f7"/><circle cx="364" cy="190" r="24" fill="#ffe29a"/><path d="M234 290Q290 258 350 286T406 278V340H234Z" fill="#9cc79a"/><path d="M406 144L446 128V356L406 340Z" fill="#9a6a44"/><circle cx="436" cy="248" r="5" fill="#ffd54a"/><path d="M218 350H422L438 388H202Z" fill="#c9894c"/><path d="M230 356H410L420 381H220Z" fill="none" stroke="#f3dcb4" stroke-width="3"/>`;
  const pair = (d) => d.g("pair", 320, 370, shoe(-42, 0, 1.3, 1) + shoe(42, 0, 1.3, -1));
  const front = (d, id, x, name, col) => d.g(id, x, 104, `<rect x="-58" y="-30" width="116" height="72" rx="5" fill="#f3e2c4"/><path d="M-64 -34H64L56 -10H-56Z" fill="${col}"/><rect x="-44" y="0" width="30" height="42" fill="#6b4329"/><rect x="0" y="2" width="44" height="24" fill="#bfe0f2"/>${d.text(0, -16, name, { size: 19, w: 800, fill: "#fff" })}`, { c: "h" });
  const customer = (d, id, x, look) => d.person(id, x, 270, { ...look, s: 1.05 });
  const phone = (d, id, x) => d.phone(id, x, 218, `<circle cx="0" cy="-42" r="17" fill="#35c46a"/><path d="M-8 -42l6 7 11 -13" stroke="#fff" stroke-width="4" fill="none"/>${d.text(0, 6, "Your shoes", { size: 15.5, w: 800 })}${d.text(0, 30, "are coming!", { size: 15.5, w: 800 })}`, { c: "h", s: 1.1 });
  const box = (d) => d.g("box", 320, 340, `<ellipse cy="3" rx="70" ry="7" fill="#0003"/>${shoe(-22, -50, 0.9, 1)}${shoe(24, -50, 0.9, -1)}<rect x="-62" y="-52" width="124" height="54" rx="6" fill="#c48d4c"/><rect x="-66" y="-58" width="132" height="14" rx="5" fill="#d8a566"/><rect x="-40" y="-33" width="80" height="28" rx="5" fill="#fff"/>${d.text(0, -13, "1 pair", { size: 19, w: 800 })}`);
  const paper = (d, id, x, y, t) => d.g(id + "g", x, y, `<rect x="-64" y="-30" width="128" height="60" rx="6" fill="#fffdf6" class="soft"/><rect x="-64" y="-30" width="128" height="9" rx="4" fill="#3b6ea5"/>${d.text(0, 14, t, { size: 21, w: 800, id })}`);
  const glow = (d, id, x, y) => d.g(id, x, y, `<rect x="-72" y="-38" width="144" height="76" rx="12" fill="#ffd54a" opacity=".55"/>`, { c: "h" });
  const share = (d, id, t) => d.g(id, 320, 142, `<rect x="-48" y="-24" width="96" height="48" rx="7" fill="#fffdf6"/><rect x="-48" y="-24" width="96" height="8" rx="4" fill="#35c46a"/>${d.text(0, 14, t, { size: 23, w: 800 })}`, { c: "h slow" });
  const oneShoe = (d, id, x, look, dir) => `${legs(x, 244, "#2c3f5c", 54)}<path d="M${x - dir * 18} 282v22h${-dir * 14}" stroke="#e5484d" stroke-width="17" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${shoe(x + dir * 22, 306, 1.05, -dir)}${d.person(id, x, 200, { ...look, s: 0.7 })}`;

  window.LabFilm.films["sd-multi-region-war2"] = { title: "One pair of shoes and two brothers", cast: { ...T },
    scenes: [
      { name: "The door", draw: (d) => `${entrance(d)}${d.title("One pair of shoes", "and two brothers", 56)}${brother(d, "b1", 112, L, 1)}${brother(d, "b2", 528, R, -1)}${pair(d)}`,
        lines: [ { say: "One pair of shoes stands at the door. And two brothers want to go out.", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, { extra: d.sign("drop", 185, 100, "The Drop: today", { fill: "#ffd54a", size: 22 }) + front(d, "in", 190, "India", "#d2702f") + front(d, "eu", 450, "Europe", "#3f6fa8") }),
        lines: [
          { by: "raghunandan", say: "It was at a shop for special sneakers. Each big sale was called a Drop.", do: (s) => { s.cam(230, 220, 1.2); s.show("drop"); } },
          { by: "raghunandan", say: "They tested two regions, areas with big data centres: India and Europe.", do: (s) => { s.cam(); s.hide("drop"); s.show("in", "eu"); } },
          { by: "phoolchand", say: "Two shops, and one box of shoes?", gap: 0.8, do: (s) => { s.hide("in", "eu"); doPour(s); } },
        ] },
      { name: "The last pair", draw: (d) => `<rect width="320" height="400" fill="#ecd5bd"/><rect x="320" width="320" height="400" fill="#d2e2da"/><path d="M0 260H320V400H0Z" fill="#cdaa86"/><path d="M320 260H640V400H320Z" fill="#a9c2b6"/><rect x="14" y="200" width="150" height="120" rx="24" fill="#a6583c"/><path d="M500 92h130" stroke="#7a4b2a" stroke-width="7"/><rect x="516" y="62" width="30" height="28" rx="5" fill="#c8614a"/><rect x="560" y="54" width="22" height="36" rx="5" fill="#5c8fbf"/><rect x="592" y="66" width="28" height="24" rx="10" fill="#e0a93a"/><path d="M320 0V326" stroke="#fff8" stroke-width="6"/>${d.text(86, 46, "India", { size: 26, w: 800 })}${d.text(554, 34, "Europe", { size: 26, w: 800 })}
          ${customer(d, "c1", 82, { style: "long", hair: "#2a211d", cloth: "#a5366f", skin: "#b97a4b", bindi: true })}${customer(d, "c2", 558, { style: "side", hair: "#8a5b3f", cloth: "#3f74a8", skin: "#d6a074", glasses: true })}${d.table()}${box(d)}${phone(d, "p1", 193)}${phone(d, "p2", 447)}${d.sign("ms", 320, 90, "30 ms", { fill: "#ffd54a", size: 32 })}`,
        lines: [
          { by: "raghunandan", say: "Then only one pair was left. India sold it.", do: (s) => s.show("p1") },
          { by: "raghunandan", say: "Europe sold it too, within thirty milliseconds.", cap: "Europe sold it too, within 30 ms.", do: (s) => s.show("p2", "ms") },
          { by: "raghunandan", say: "Two happy customers, two emails, and one pair of shoes.", gap: 0.8, do: (s) => { s.hide("ms"); s.move("box", 0, 0, 1.35); } },
        ] },
      { name: "How the shop works", draw: (d) => d.system({ india: [1, 2, "India", "🏬"], europe: [4, 2, "Europe", "🏬"] }, ["india>europe"], glow(d, "g1", 92, 244) + glow(d, "g2", 548, 244) + paper(d, "si", 92, 244, "stock = 1") + paper(d, "se", 548, 244, "stock = 1") + d.sign("fine", 320, 244, "stock = 0, all fine", { fill: "#dff5e3" }) + d.g("q", 320, 356, d.text(0, 0, "?", { size: 76, w: 800, fill: "#ffd54a" }), { c: "h" }) + d.g("wait", 0, 0, d.person("w1", 190, 350, { style: "long", hair: "#2a211d", cloth: "#a5366f", skin: "#b97a4b", bindi: true, s: 0.72 }) + d.person("w2", 450, 350, { style: "side", hair: "#8a5b3f", cloth: "#3f74a8", skin: "#d6a074", glasses: true, s: 0.72 }), { c: "h" })),
        lines: [
          { say: "Each region had its own copy of the stock: one pair.", do: (s) => s.show("g1", "g2") },
          { say: "Each copy went down to zero, and sent its zero to the other.", do: (s) => { s.hide("g1", "g2"); s.set("si", "stock = 0"); s.set("se", "stock = 0"); s.send([[92, 112], [548, 112]], { t: "0", ms: 1500 }); s.send([[548, 204], [92, 204]], { t: "0", ms: 1500 }); } },
          { say: "The last write wins, so one zero stayed. Everything looked fine. So why were two people waiting?", gap: 0.8, do: (s) => { s.show("fine", "wait", "q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, { tea: false, extra: d.g("glass", 415, 366, `<path d="M-13 -30h26l-4 30h-18z" fill="#fff"/><path d="M-11 -23h22l-3 21h-16z" fill="#a85f2c"/>`) + d.sign("oh", 248, 112, "Oh!", { fill: "#fff1cf", size: 26 }) }),
        lines: [
          { by: "jyotsna", say: "The copies must travel faster! Then Europe hears about it in time.", do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "One glass is left. My son and I both say yes to a guest. Does talking fast help?", gap: 0.8, do: (s) => { s.cam(430, 260, 1.3); s.move("glass", 0, 0, 1.7); } },
          { by: "jyotsna", say: "No. You've both promised it already. Oh!", gap: 0.8, do: (s) => { s.cam(380, 240, 1.3); s.show("oh"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 30, "Before the next Drop"),
        lines: [
          { say: "Now you. The last pair must be sold only once. What do you do?", ask: [{ l: "A", t: "Send the copies faster" }, { l: "B", t: "One owner for each pair" }, { l: "C", t: "Cancel one order later" }] },
          { best: "B", say: "", gap: 0.7, answers: { A: "Faster is nice, but both regions can still say yes at the same moment. B is better: only one place may promise a pair.", B: "Good choice! One place writes the stock, or each region gets its own share.", C: "Then one customer is happy, and then sad. And the next sale does it again. B is better: only one place may promise a pair." } },
        ] },
      { name: "The cause", draw: (d) => `${entrance(d)}${brother(d, "b1", 112, L, 1)}${brother(d, "b2", 528, R, -1)}${pair(d)}${d.bubble("t1b", 130, 110, "The shoes are free!", { fill: "#fff1cf" })}${d.bubble("t2b", 510, 110, "The shoes are free!", { fill: "#fff1cf" })}
          ${["z1", "z2"].map((id, k) => d.g(id, 254 + k * 132, 200, `<rect x="-42" y="-50" width="84" height="100" rx="7" fill="#fffdf6" stroke="#8a93a0" stroke-width="3"/>${d.text(0, 20, "0", { size: 58, w: 800 })}`, { c: "h slow" })).join("")}
          ${rule(d, ["A copy can show the stock.", "Only one owner can", "promise the last pair."])}`,
        lines: [
          { say: "Here's the cause. Each region looked only at its own copy.", do: (s) => s.show("t1b", "t2b") },
          { say: "Two zeros look like one zero. So nobody saw the second promise.", gap: 0.8, do: (s) => { s.hide("t1b", "t2b"); s.show("z1", "z2"); s.move("z1", 66, 0); s.move("z2", -66, 0); s.hide("z2"); } },
          { say: "A copy can show the stock. Only one owner can promise the last pair.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ central: [2.5, 1, "Central stock"], india: [1, 3, "India", "🏬"], europe: [2.5, 3, "Europe", "🏬"], us: [4, 3, "US", "🏬"] }, ["central>india", "central>europe", "central>us"], share(d, "n1", "4,000") + share(d, "n2", "3,500") + share(d, "n3", "2,500") + d.sign("price", 320, 370, "The price: one place adjusts", { fill: "#fff1cf" })),
        lines: [
          { by: "raghunandan", say: "So each region gets a share. India four thousand pairs, Europe three thousand five hundred, the US two thousand five hundred.", cap: "So each region gets a share. India 4,000 pairs, Europe 3,500, the US 2,500.", do: (s) => { s.show("n1", "n2", "n3"); s.move("n1", -228, 166); s.move("n2", 0, 166); s.move("n3", 228, 166); } },
          { by: "raghunandan", say: "The price: one central place must adjust the shares.", gap: 0.8, do: (s) => { s.on("central", "hot"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Two brothers can't both", "wear the last pair."], "Give it one owner, or share before you sell.", "One shoe each is no repair", d.g("bros", 0, 0, oneShoe(d, "o1", 62, L, -1) + oneShoe(d, "o2", 148, R, 1))),
        lines: [
          { by: "phoolchand", say: "Two brothers can't both wear the last pair.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "So give it one owner, or share before you sell.", do: (s) => s.show("l2") },
          { say: "The brothers tried one shoe each. A short walk.", gap: 0.8, do: (s) => { s.show("l3"); s.on("bros", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.off("bros", "hop"); s.cam(320, 200, 1.03); } },
        ] },
    ] };
})();
