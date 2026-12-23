/* The interview film sa-m16-q786: two maps, one ruler */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  // A paper map, from the middle: three folds, a road, a house
  const house = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 0L0 -13L13 0Z" fill="#b8564a"/><rect x="-10" y="0" width="20" height="13" fill="#e9c48f" stroke="#7a4b2a" stroke-width="2"/></g>`;
  const map = (w, h, hx = 0.25, hy = 0.3, house1 = true) => `<g transform="translate(${-w / 2} ${-h / 2})"><path d="M0 6L${w / 3} 0L${2 * w / 3} 6L${w} 0V${h - 6}L${2 * w / 3} ${h}L${w / 3} ${h - 6}L0 ${h}Z" fill="#f7ecd0" stroke="#8a5a35" stroke-width="3" stroke-linejoin="round"/><path d="M${w / 3} 0V${h - 6}M${2 * w / 3} 6V${h}" stroke="#c9ad7c" stroke-width="2"/><path d="M${w * 0.08} ${h * 0.75}C${w * 0.3} ${h * 0.3} ${w * 0.55} ${h * 0.95} ${w * 0.92} ${h * 0.35}" fill="none" stroke="#6fa3c7" stroke-width="5" stroke-linecap="round"/><path d="M${w * 0.15} ${h * 0.2}L${w * 0.5} ${h * 0.55}L${w * 0.85} ${h * 0.75}" fill="none" stroke="#c9774a" stroke-width="3" stroke-dasharray="6 5"/></g>${house1 ? house((hx - 0.5) * w, (hy - 0.5) * h, Math.min(1.6, w / 130)) : ""}`;
  const ruler = (w) => `<rect x="${-w / 2}" y="-13" width="${w}" height="26" rx="4" fill="#e8b94f" stroke="#8a5a35" stroke-width="2"/>${Array.from({ length: Math.floor(w / 14) - 1 }, (_, k) => `<path d="M${-w / 2 + 14 * (k + 1)} -13v${k % 5 === 4 ? 14 : 8}" stroke="#6b4a1f" stroke-width="2"/>`).join("")}`;
  const wood = (d, extra) => `<rect width="640" height="400" fill="#b98a58"/>${[60, 150, 240, 330].map((y) => `<path d="M0 ${y}C200 ${y - 10} 420 ${y + 12} 640 ${y}" fill="none" stroke="#a5764a" stroke-width="3"/>`).join("")}<path d="M390 0H560L330 400H130Z" fill="#fff" fill-opacity=".14"/>${extra}`;
  const compass = `<g transform="translate(592 348)"><circle r="30" fill="#d9a94a"/><circle r="23" fill="#fffaf0"/><path d="M0 -20L6 0H-6Z" fill="#b8564a"/><path d="M0 20L6 0H-6Z" fill="#56657a"/></g>`;
  const held = (d, c = "") => d.g("map", 462, 318, map(150, 92), { c });
  const paper = (w = 34, h = 42) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="4" fill="#fff" stroke="#8a9aa8" stroke-width="2"/><path d="M${-w / 2 + 6} ${-h / 4}h${w - 12}M${-w / 2 + 6} 0h${w - 12}M${-w / 2 + 6} ${h / 4}h${w - 18}" stroke="#9fb3c4" stroke-width="3"/>`;
  const dots = (d, id, list, fill, r = 7, c = "h") => d.g(id, 0, 0, list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join(""), { c });
  const card = (d, t, w, fill = "#fffdf6", size = 18) => `<rect x="${-w / 2}" y="-24" width="${w}" height="48" rx="10" fill="${fill}" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 6, t, { size, w: 800 })}`;
  const shelf = `<g transform="translate(24 62)">${[0, 1].map((r) => `<path d="M0 ${68 + r * 80}H160" stroke="#8a5a35" stroke-width="8"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${8 + k * 25}" y="${10 + r * 80 + (k % 3) * 5}" width="21" height="${55 - (k % 3) * 5}" rx="3" fill="${["#6f9ac4", "#d9a94a", "#7fae84", "#c9774a"][(k + r) % 4]}"/>`).join("")}`).join("")}</g>`;

  window.LabFilm.films["sa-m16-q786"] = { title: "Two maps, one ruler", cast: { ...T },
    scenes: [
      { name: "The table", draw: (d) => wood(d, `${d.title("Two maps,", "one ruler", 58).replace(/#fff"/, '#2f1f10"').replace("#ffd54a", "#fff3d0")}${d.g("m1", 165, 240, map(250, 170, 0.25, 0.3))}${d.g("m2", 420, 240, map(250, 170, 0.72, 0.66))}${d.g("rl", 292, 256, ruler(470))}${compass}`),
        lines: [ { say: "Two maps lie on one table. But one ruler can't measure both.", gap: 0.8 } ] },
      { name: "The interview", draw: (d) => interview(d, `${held(d)}${d.sign("half", 320, 92, "Move: half done", { size: 20 })}${d.sign("noerr", 320, 62, ["Useless results.", "No error."], { size: 21, fill: "#ffd54a" })}`),
        lines: [
          { say: "Tanay comes in late. On his map, the way was only four centimetres long.", cap: "On his map, the way was only 4 cm long.", gap: 0.8, do: (s) => { s.on("map", "hop"); } },
          { by: "madhavi", say: "A finance company moves its search to a new AI model, and it's half done.", gap: 0.4, do: (s) => { s.off("map", "hop"); s.look("madhavi", 1.2); s.show("half"); } },
          { by: "madhavi", say: "Now many results are useless, and there's no error. What happened?", gap: 0.8, do: (s) => { s.cam(); s.hide("half"); s.show("noerr"); } },
        ] },
      { name: "The search", draw: (d) => `${d.room("#e6ecef", "#c3ced4")}${shelf}${d.who("chitralekha", 302, 254, 1.2)}${d.table(314)}${d.laptop("lap", 302, 324, `<path d="M-60 -20h120M-60 4h90M-60 28h105" stroke="#8fc1ff" stroke-width="8" stroke-linecap="round"/>`, { s: 0.62 })}${d.g("big", 506, 228, `<rect x="-112" y="-74" width="224" height="148" rx="14" fill="#fff" stroke="#8a9aa8" stroke-width="3"/><rect x="-96" y="-58" width="192" height="40" rx="20" fill="#e3eefb"/>${d.text(0, -32, "🔎 late payment", { size: 18, w: 700 })}${d.text(0, 14, "Result:", { size: 17, fill: "#56657a" })}${d.text(0, 48, "Canteen menu 🍛", { size: 22, w: 800 })}`, { c: "h" })}${d.g("lamps", 320, 52, `<rect x="-106" y="-24" width="212" height="48" rx="12" fill="#39434f"/>${[0, 1, 2, 3, 4].map((k) => `<circle cx="${-76 + k * 38}" r="11" fill="#35c46a"/>`).join("")}`, { c: "h" })}${d.sign("zero", 320, 106, "Errors: 0", { size: 22 })}`,
        lines: [
          { say: "Chitralekha tries the search herself. She asks about a late payment.", gap: 0.4 },
          { by: "chitralekha", say: "And I get the menu of the canteen! Four of ten searches are like this.", cap: "I get the canteen menu! 40% of searches are like this.", gap: 0.8, do: (s) => { s.show("big"); s.cam(380, 220, 1.12); } },
          { by: "chitralekha", say: "But every light is green. No error and no alarm!", gap: 0.8, do: (s) => { s.cam(); s.show("lamps", "zero"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ q: [1, 2, "Question", "❓"], m: [2.05, 2, "New model"], doc: [3.68, 0.9, "Documents", "📄"] }, ["q>m"], `${d.wire("m-ix", 322, 158, 370, 170)}${d.wire("doc-ix", 500, 80, 500, 112)}<rect x="370" y="112" width="260" height="206" rx="14" fill="#f4f7fb"/><rect x="500" y="112" width="130" height="206" rx="14" fill="#fdeccb"/><path d="M500 112V318" stroke="#8a9aa8" stroke-width="3"/>${d.text(435, 138, "Old model", { size: 18, w: 800 })}${d.text(565, 138, "New model", { size: 18, w: 800 })}${dots(d, "do", [[395, 175], [430, 225], [470, 190], [410, 262], [465, 270]], "#5a7fb5", 7, "")}${dots(d, "dn", [[525, 180], [600, 200], [540, 250], [595, 266]], "#c98a2e", 7, "")}${dots(d, "new", [[562, 215]], "#c0504d", 9)}${dots(d, "qd", [[545, 205]], "#2f8f5b", 11)}${d.g("near", 0, 0, `<circle cx="562" cy="215" r="15" fill="none" stroke="#2f8f5b" stroke-width="4"/><circle cx="525" cy="180" r="14" fill="none" stroke="#2f8f5b" stroke-width="4"/><circle cx="430" cy="225" r="14" fill="none" stroke="#2f8f5b" stroke-width="4"/>`, { c: "h" })}${d.g("n1", 435, 300, d.text(0, 0, "1,536 numbers", { size: 15.5, w: 800 }), { c: "h" })}${d.g("n2", 565, 300, d.text(0, 0, "1,536 numbers", { size: 15.5, w: 800 }), { c: "h" })}${d.sign("place", 190, 300, "Numbers = a place on a map", { size: 19, fill: "#ffd54a" })}${d.sign("why", 190, 300, "So why is it wrong?", { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { say: "A model turns each text into a list of numbers. That's its place on a map.", gap: 0.4, do: (s) => { s.send([[500, 58], [500, 130], [562, 215]], { t: "📄", fill: "#fff", ms: 1400 }); s.show("new", "place"); } },
          { say: "The question becomes a place too. Then the search takes the nearest documents.", gap: 0.4, do: (s) => { s.hide("place"); s.send([[92, 158], [244, 158], [545, 205]], { t: "?", ms: 1500 }); s.show("qd", "near"); } },
          { say: "Half of the documents still have old numbers. All lists are equally long. So why is it wrong?", gap: 0.8, do: (s) => { s.show("n1", "n2", "why"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${d.g("map", 432, 318, map(124, 84))}${d.g("map2", 564, 322, map(124, 84), { c: "h" })}${d.g("rl", 200, 362, ruler(150), { c: "h" })}${d.g("cmp", 320, 60, `<rect x="-236" y="-52" width="472" height="108" rx="16" fill="#fff"/><g transform="translate(-116 17)">${map(190, 62, 0.2, 0.3)}</g><g transform="translate(116 17)">${map(190, 62, 0.75, 0.65)}</g>${d.text(-116, -24, "4 cm", { size: 24, w: 800 })}${d.text(116, -24, "9 cm", { size: 24, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Everything fits. It's like two maps of one size!", gap: 0.4, do: (s) => { s.look("tanay", 1.2); s.show("map2"); } },
          { by: "madhavi", say: "How far is the station on your map, and on the other one?", gap: 0.8, do: (s) => { s.look("madhavi", 1.15); s.show("rl"); } },
          { by: "tanay", say: "Four centimetres here, and nine there. Oh! The paper is equal, but not the scale!", cap: "4 cm here, 9 cm there. Oh! The paper is equal, but not the scale!", gap: 0.8, do: (s) => { s.cam(); s.show("cmp"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 0, "40% of searches are useless, and no alarm"),
        lines: [
          { say: "Now you. Old and new numbers are mixed in one index. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Build a second index from the texts, then switch index and model together" },
            { l: "B", t: "Train a small converter that turns old numbers into new ones" },
            { l: "C", t: "Ask with both models, and put all scores in one list" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Each index has only one map. And the question always comes from the same map.",
            B: "That's roughly right for common texts. But rare texts lose what the new model does better. A is better: start from the text.",
            C: "Scores from two maps can't be compared. With ranks, it helps for a few days. A is the lasting repair." } },
        ] },
      { name: "The cause", draw: (d) => wood(d, `${d.g("m1", 172, 232, map(264, 230, 0.2, 0.22))}${d.g("m2", 468, 232, map(264, 230, 0.78, 0.72))}${d.text(172, 98, "Old model", { size: 24, w: 800, fill: "#2f1f10" })}${d.text(468, 98, "New model", { size: 24, w: 800, fill: "#2f1f10" })}${dots(d, "d1", [[90, 270], [150, 180], [240, 210], [210, 300]], "#5a7fb5", 8, "")}${dots(d, "d2", [[390, 170], [520, 200], [560, 160], [420, 300]], "#c98a2e", 8, "")}${d.g("pin", 0, 0, `<path d="M440 228L240 210M440 228L520 200" fill="none" stroke="#b8393f" stroke-width="4"/><circle cx="240" cy="210" r="15" fill="none" stroke="#b8393f" stroke-width="4"/><circle cx="440" cy="228" r="11" fill="#b8393f"/><rect x="392" y="240" width="96" height="30" rx="8" fill="#fff"/>${d.text(440, 262, "Question", { size: 17, w: 800 })}`, { c: "h" })}${d.sign("ten", 320, 372, "Here are your 10 results", { size: 22 })}${d.rule("One index, one model.", "Never measure two maps with one ruler.")}`),
        lines: [
          { say: "Each model draws its own map, with its own numbers.", gap: 0.4, do: (s) => { s.cam(320, 215, 1.04); } },
          { say: "And a search always finds something, also when nothing is near. So there was no error.", gap: 0.4, do: (s) => { s.cam(); s.show("pin", "ten"); } },
          { say: "One index, one model. Never measure two maps with one ruler.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ q: [0.95, 2.35, "Question", "❓"], om: [2.7, 1.45, "Old model"], nm: [2.7, 3.25, "New model"], doc: [3.95, 2.35, "Documents", "📄"] }, [], `${d.wire("w-q", 144, 189, 160, 189)}${d.g("wo", 0, 0, d.wire("w-old", 254, 175, 283, 125))}${d.g("wn", 0, 0, d.wire("w-new", 254, 203, 283, 257), { c: "h" })}${d.g("sold", 208, 189, card(d, "Use: Old", 100))}${d.g("snew", 208, 189, card(d, "Use: New", 100, "#ffd54a"), { c: "h" })}${d.g("mix", 510, 110, card(d, "Mixed index", 140, "#e7c3a5"))}${d.g("oi", 510, 110, `${d.wire("w-oi", -92, 0, -70, 0)}${card(d, "Old index", 140)}`, { c: "h" })}${d.g("ni", 510, 268, `${d.wire("w-ni", -92, 0, -70, 0)}${card(d, "New index", 140, "#ffe9a8")}`, { c: "h" })}${d.g("chi", 0, 0, d.who("chitralekha", 74, 334, 0.9))}${d.then("Before: 40% useless, no alarm", "After: a check every few minutes", 360)}${d.sign("price", 320, 40, "The price: double storage for a while", { size: 21, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "First, I stop the move. Then I build a second index from the texts.", gap: 0.4, do: (s) => { s.hide("mix"); s.show("oi", "ni"); s.send([[544, 189], [510, 268]], { t: "📄", fill: "#fff", wait: 700, ms: 1200 }); s.send([[544, 189], [510, 268]], { t: "📄", fill: "#fff", wait: 2100, ms: 1200 }); } },
          { by: "chitralekha", say: "New documents go into both. I test quietly with real questions.", gap: 0.4, do: (s) => { s.send([[544, 189], [510, 110]], { t: "📄", fill: "#fff", ms: 1300 }); s.send([[544, 189], [510, 268]], { t: "📄", fill: "#fff", ms: 1300 }); s.send([[355, 268], [510, 268]], { t: "test", wait: 1800, ms: 1300 }); } },
          { by: "chitralekha", say: "Then one card changes the index and the model at the same moment.", gap: 0.4, do: (s) => { s.hide("sold", "wo"); s.show("snew", "wn"); s.on("snew", "hop"); } },
          { say: "And every few minutes, known questions check the results.", gap: 0.4, do: (s) => { s.off("snew", "hop"); s.hide("chi"); s.show("before", "after"); s.send([[92, 189], [355, 268], [510, 268]], { t: "?", ms: 1500 }); } },
          { say: "The price: double storage during the move.", gap: 0.4, do: (s) => { s.show("price"); s.on("ni", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["Numbers from two models", "can't be compared."], "New index, and switch it with the model.", "Check the results: no error will come.", `${d.g("a", 105, 140, map(150, 90, 0.25, 0.3))}${d.g("ra", 105, 194, ruler(150))}${d.g("b", 105, 268, map(150, 90, 0.72, 0.65))}${d.g("rb", 105, 322, ruler(150))}`))}${d.g("door", 0, 0, `${d.room("#e8e4ee", "#bcaec6", { sky: "", extra: `${plant}<rect x="140" y="30" width="230" height="150" rx="8" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="8"/><path d="M144 130Q230 100 366 122V176H144Z" fill="#8fbd7e"/><path d="M180 176C330 160 190 140 290 132C370 126 250 112 330 108" fill="none" stroke="#f4e3bd" stroke-width="9" stroke-linecap="round"/><rect x="486" y="82" width="116" height="250" rx="6" fill="#96643c" stroke="#6b4527" stroke-width="7"/><circle cx="504" cy="214" r="7" fill="#f1cf6a"/>` })}${d.g("tg", 0, 0, `${d.who("tanay", 250, 262, 1.3)}<g transform="translate(250 322)">${map(160, 94)}</g>`)}<path d="M0 372H640V400H0Z" fill="#a89ab4"/>`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "Numbers from two models can't be compared.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So build a new index, and switch it together with the model.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And check the results, because no error will come. How do you go home?", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "By map. It's only four centimetres!", cap: "By map. It's only 4 cm!", gap: 0.8, do: (s) => { s.hide("les"); s.show("door"); s.move("tg", 190, 0); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(320, 210, 1.05); } },
        ] },
    ] };
})();
