/* War story: groundedness 4.8, customers furious. The waiter who only shows the menu */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const waiter = (d, x, y, s) => d.person("waiter", x, y, { style: "short", hair: "#1f1b1a", cloth: "#f4f4f0", trim: "#c9ccd1", skin: "#a96b3d", s });
  const bow = (d, x, y, s) => d.g("bow", x, y, `<path d="M0 0L-16 -9V9ZM0 0L16 -9V9Z" fill="#7b2d3a"/><circle r="4" fill="#5a1f2a"/>`, { s });
  const pour = (d) => d.g("pour", 468, 282, `<g transform="rotate(-32)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -30l6 -5L-20 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-48 -12Q-54 20 -52 60" stroke="#b5662c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-66 56h28l-4 34h-20z" fill="#fff"/><path d="M-63 66h22l-2 22h-18z" fill="#a85f2c"/>`, { c: "h" });
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { tea: false, extra: d.cups(64, 108) + d.kettle("kettle", 560, 322) + extra });
  const boxes = (more = {}) => ({ q: [1, 2.2, "Question"], search: [2, 2.2, "Search", "🔍"], model: [3, 2.2, "Model"], ans: [4, 2.2, "Answer"], ...more });
  const LINES = ["q>search", "search>model", "model>ans"];
  const letter = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-30" y="-19" width="60" height="38" rx="3" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-30 -19L0 4L30 -19" fill="none" stroke="#8793a0" stroke-width="2"/></g>`;
  const bowl = (d, id, x, y, s, under = "") => d.g(id, x, y, `${under}<path d="M-26 -48q-10 -14 0 -26t0 -22M2 -52q-10 -14 0 -26t0 -22M28 -48q-10 -14 0 -26t0 -22" stroke="#e2a15a" stroke-width="5" fill="none" stroke-linecap="round" class="fl-lamp"/><path d="M-58 -30H58Q52 6 26 12H-26Q-52 6 -58 -30Z" fill="#3f6f8e"/><ellipse cy="-30" rx="58" ry="12" fill="#5c8fb0"/><ellipse cy="-30" rx="49" ry="8" fill="#f2a93b"/>`, { s });

  window.LabFilm.films["llmops-rag-eval-war1"] = { title: "The waiter who only shows the menu", cast: { ...T },
    scenes: [
      { name: "The restaurant", draw: (d) => `<rect width="640" height="400" fill="#6b3f4a"/><path d="M0 128H640V400H0Z" fill="#d9a878"/><path d="M0 128H640V137H0Z" fill="#8a5a35"/>
          ${[48, 592].map((x) => `<path d="M${x} 0V66" stroke="#2c1a10" stroke-width="3"/><circle cx="${x}" cy="92" r="52" fill="#ffd98a" opacity=".22"/><path d="M${x - 14} 66h28l14 30h-56z" fill="#ffe3a0" class="fl-lamp"/>`).join("")}
          ${d.person("guest", 150, 270, { style: "curly", hair: "#241c1a", cloth: "#c2572b", moustache: "#241c1a", skin: "#bd8050", s: 1.2 })}
          ${waiter(d, 490, 262, 1.2)}${bow(d, 490, 247, 1)}
          ${d.g("folded", 562, 300, `<rect x="-20" y="-46" width="40" height="74" rx="4" fill="#7b2d3a" stroke="#ffd54a" stroke-width="3"/>`)}
          <path d="M40 312H600L630 400H10Z" fill="#fbf8f0"/><path d="M40 312H600" stroke="#0002" stroke-width="4"/>
          ${d.g("empty", 150, 360, `<ellipse rx="56" ry="17" fill="#dfe6ee" stroke="#8793a0" stroke-width="3"/><ellipse ry="9" rx="36" fill="#c3ccd8"/>`)}
          ${d.g("hand", 232, 334, `<path d="M0 0V-62" stroke="#8793a0" stroke-width="8" stroke-linecap="round"/><ellipse cy="-74" rx="12" ry="17" fill="#aab4bf"/><circle r="14" fill="#bd8050"/>`)}
          ${d.g("menu", 345, 250, `<path d="M-100 -76L0 -64L100 -76V76L0 88L-100 76Z" fill="#7b2d3a" stroke="#ffd54a" stroke-width="4"/><path d="M-90 -64L-4 -54V74L-90 64ZM90 -64L4 -54V74L90 64Z" fill="#fff6e2"/>${d.text(-47, -24, "Menu", { size: 22, w: 800 })}<path d="M-76 0h56M-76 20h56M-76 40h40" stroke="#c4a878" stroke-width="5" stroke-linecap="round"/>${d.text(47, -2, "Soup:", { size: 24, w: 800, fill: "#a81f34" })}${d.text(47, 30, "page 7", { size: 24, w: 800, fill: "#a81f34" })}`, { c: "h" })}
          ${d.title("The waiter who", "only shows the menu", 50)}`,
        lines: [
          { say: "You're hungry, and you ask for soup. The waiter smiles, and shows you the menu.", gap: 0.9, do: (s) => { s.hide("folded"); s.show("menu"); s.on("waiter", "talk"); } },
        ] },
      { name: "At the stall", draw: (d) => stall(d, pour(d) + d.sign("good", 248, 368, "Marks: wonderful", { size: 22, fill: "#a9ecc4" }) + d.sign("bad", 455, 368, "People: angry", { size: 22, fill: "#ffc4b8" })),
        lines: [
          { by: "raghunandan", say: "A team built an assistant for policies, the rules of a company.", gap: 0.4, do: (s) => s.cam(290, 230, 1.08) },
          { by: "raghunandan", say: "Its marks were wonderful. And its users were angry.", gap: 0.6, do: (s) => { s.cam(); s.show("good", "bad"); } },
          { by: "phoolchand", say: "Like tea that wins a prize, and nobody drinks it.", gap: 0.8, do: (s) => { s.hide("good", "bad", "kettle"); s.show("pour"); s.cam(350, 240, 1.08); } },
        ] },
      { name: "Good marks, long faces", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf", { sky: "" })}
          <rect x="30" y="40" width="180" height="150" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M50 60V170H194" stroke="#8793a0" stroke-width="4" fill="none"/><path d="M58 158L90 136L120 142L150 100L188 66" stroke="#2f8f6b" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M170 62l22 -2l-4 22z" fill="#2f8f6b"/>
          ${[["w1", 390, "side", "#5c6f9e"], ["w2", 484, "bun", "#94485f"], ["w3", 578, "old", "#4f7a55"]].map(([id, x, style, cloth]) => d.person(id, x, 278, { style, cloth, hair: "#2a211d", tired: true, s: 0.82 })).join("")}
          <path d="M320 312H640V336H320Z" fill="#a8743f"/><path d="M320 336H640V400H320Z" fill="#8a5c34"/>
          ${[390, 484, 578].map((x) => `<g transform="translate(${x} 308) rotate(-7)"><rect x="-18" y="-22" width="36" height="46" rx="3" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-10 -10h20M-10 0h20M-10 10h12" stroke="#9fb3c4" stroke-width="3"/></g>`).join("")}
          ${d.sign("gr", 126, 224, "Groundedness", { size: 24, fill: "#a9ecc4" })}
          ${d.num("n48", 336, 98, "4.8", "and rising")}
          ${d.g("p1", 0, 0, letter(188, 358, -6) + letter(240, 364, 8), { c: "h" })}${d.g("p2", 0, 0, letter(212, 332, 5) + letter(262, 338, -9), { c: "h" })}${d.g("p3", 0, 0, letter(200, 308, -10) + letter(250, 310, 7) + letter(230, 282, 2), { c: "h" })}
          ${d.sign("cm", 90, 362, "Complaints", { size: 20, fill: "#ffc4b8" })}
          ${d.sign("sec", 424, 110, ["\"This is covered in", "section 7 of the policy.\""], { size: 22, fill: "#dff5e3" })}`,
        lines: [
          { say: "One mark was called groundedness: does the answer stay with the documents?", cap: "Groundedness: does it stay with the documents?", gap: 0.4, do: (s) => s.show("gr") },
          { say: "It was four point eight, and still rising. The complaints were rising too.", cap: "It was 4.8, and still rising. The complaints were rising too.", gap: 0.6, do: (s) => s.show("n48", "cm", "p1", "p2", "p3") },
          { say: "People asked about a rule. The assistant said: this is covered in section seven of the policy.", cap: "People asked about a rule. The assistant said: this is covered in section 7 of the policy.", gap: 0.8, do: (s) => { s.hide("n48"); s.show("sec"); } },
        ] },
      { name: "How the assistant works", draw: (d) => d.system(boxes(), LINES,
          d.sign("pg", 320, 250, "📄 pages", { fill: "#ffd54a" }) + d.sign("t1", 510, 70, "✔ True", { fill: "#a9ecc4" }) + d.sign("t2", 510, 116, "✔ On topic", { fill: "#a9ecc4" }) + d.sign("qm", 548, 250, "?", { size: 50, fill: "#ffd54a" })),
        lines: [
          { say: "First, a search finds pages. Then the model writes an answer from them.", gap: 0.4, do: (s) => { s.show("pg"); s.go("q", "search", { t: "question" }); s.go("search", "model", { t: "pages", wait: 1600 }); s.go("model", "ans", { t: "answer", wait: 3200 }); } },
          { say: "The answer was true. So why did it help nobody?", gap: 0.9, do: (s) => { s.hide("pg"); s.show("t1", "t2", "qm"); } },
        ] },
      { name: "A question about milk", draw: (d) => stall(d, d.sign("long", 320, 368, "Longer answers!", { size: 24 }) + d.g("milk", 430, 362, `<g transform="rotate(-5)"><rect x="-42" y="-30" width="84" height="60" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(0, 8, "Milk", { size: 24, w: 800 })}</g>`, { c: "h" }) + d.g("bag", 520, 392, `<path d="M-24 -50C-22 -82 22 -82 24 -50" fill="none" stroke="#6b4329" stroke-width="5"/><path d="M-40 -52H40L32 0H-32Z" fill="#c9a26a"/><ellipse cy="-52" rx="40" ry="11" fill="#5a3d22"/><circle cx="-10" cy="-52" r="4" fill="#e2c089"/>`, { c: "h" })),
        lines: [
          { by: "jyotsna", say: "The model is too lazy! Let's tell it to write longer answers.", gap: 0.5, do: (s) => { s.cam(350, 240, 1.08); s.show("long"); } },
          { by: "phoolchand", say: "If my boy brings the shopping list and no milk, I can't make tea.", gap: 0.5, do: (s) => { s.hide("long"); s.show("milk"); s.cam(350, 240, 1.08); } },
          { by: "phoolchand", say: "Look into the bag. What did the search bring?", gap: 0.9, do: (s) => { s.show("bag"); s.cam(350, 240, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4d5578", "#353b5a", { sky: "#f0a868" })}${d.sign("hm", 270, 160, ["4.8, and still", "complaints"], { size: 40, fill: "#ffd54a", c: "" })}${d.g("pile", 0, 0, letter(280, 320, -8) + letter(340, 326, 9) + letter(310, 298, 3))}`,
        lines: [
          { say: "Now you. High marks, unhappy people. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Ask the model for longer answers" },
            { l: "B", t: "Compare with the right answers" },
            { l: "C", t: "Wait, the mark is still rising" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then it writes more words about the same page. The rule itself is still missing. B is better: compare with the right answers.",
            B: "Yes! People write good answers. Then you check how much of them the search found.",
            C: "The mark only asks if the answer stays with the documents. It doesn't ask if anybody was helped. B is better: compare with the right answers." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}<path d="M0 318H640V338H0Z" fill="#a8743f"/><path d="M0 338H640V400H0Z" fill="#8a5c34"/>
          ${d.node("model", 530, 74, "Model", { w: 130 })}
          <path d="M60 128H560V322H60Z" fill="#7b2d3a"/><path d="M74 138H304V312H74ZM316 138H546V312H316Z" fill="#fff6e2"/>
          <path d="M96 172h170M96 206h150M96 240h180M96 274h130" stroke="#d9c7a3" stroke-width="7" stroke-linecap="round"/>
          <rect x="338" y="162" width="186" height="126" rx="8" fill="#5c6f9e"/><path d="M430 162V288" stroke="#e5484d" stroke-width="14"/><rect x="358" y="204" width="146" height="44" rx="8" fill="#fff"/>${d.text(431, 234, "Section 7", { size: 24, w: 800 })}
          ${d.g("toc", 189, 224, `<rect x="-108" y="-78" width="216" height="158" rx="6" fill="#fff" stroke="#8a5a35" stroke-width="3"/>${d.text(0, -50, "Table of contents", { size: 20, w: 800 })}<path d="M-86 -24h130M-86 2h130M-86 28h130M-86 54h130M68 -24h18M68 2h18M68 28h18M68 54h18" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`)}
          ${d.num("n41", 190, 74, "0.41", "Context Recall")}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -52, "A true answer can still be", { size: 32, w: 800, fill: "#fff" })}${d.text(0, -10, "an empty plate.", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 54, "Check what the person needed.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. The search often brought the table of contents, and not the section.", gap: 0.6, do: (s) => s.move("toc", 171, -148, 0.75) },
          { say: "Measured against the right answers, the search got only zero point four one.", cap: "Measured against the right answers, the search got only 0.41.", gap: 0.7, do: (s) => s.show("n41") },
          { say: "A true answer can still be an empty plate. Check what the person needed.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({ right: [2, 3.8, "Right answers", "", { w: 176, c: "h" }] }), [...LINES, "right>search"],
          d.sign("rel", 210, 370, "Check before release", { fill: "#ffd54a" }) + d.g("read", 548, 278, `<rect x="-42" y="-32" width="84" height="56" rx="4" fill="#c3ccd8" transform="rotate(8)"/><rect x="-42" y="-34" width="84" height="56" rx="4" fill="#dfe6ee" transform="rotate(-6)"/><rect x="-42" y="-34" width="84" height="56" rx="4" fill="#fff"/><path d="M-28 -18h56M-28 -4h56M-28 10h34" stroke="#9fb3c4" stroke-width="4"/><rect x="-62" y="36" width="124" height="36" rx="9" fill="#a9ecc4"/>${d.text(0, 61, "20 a week", { size: 20, w: 800 })}`, { c: "h" })),
        lines: [
          { say: "The repair: a second check before every release. Did the search find what's needed?", gap: 0.6, do: (s) => { s.show("right", "rel"); s.on("right", "hot"); } },
          { say: "And people read twenty real answers every week.", cap: "And people read 20 real answers every week.", gap: 0.8, do: (s) => { s.off("right", "hot"); s.show("read"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Good marks can stand", "beside unhappy people."], "Compare, and read real answers.", "Bring the soup, not the menu.", `
          ${waiter(d, 106, 204, 1.15)}${bow(d, 106, 188, 0.95)}
          ${bowl(d, "soup", 106, 302, 1, `<rect x="-70" y="6" width="140" height="22" rx="4" fill="#7b2d3a" stroke="#ffd54a" stroke-width="3"/>`)}
          <circle cx="44" cy="276" r="13" fill="#a96b3d"/><circle cx="168" cy="276" r="13" fill="#a96b3d"/>`),
        lines: [
          { by: "raghunandan", say: "Good marks can stand beside unhappy people.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "Compare with right answers, and read real ones.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And the waiter? He brings soup now. The menu is under the bowl.", gap: 0.9, do: (s) => { s.show("l3"); s.move("soup", 8, 14, 1.15); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
