/* War story: the judge that graded its own homework. Mother is the judge of the cooking contest */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const mum = (d, id, x, y, s) => d.person(id, x, y, { style: "bun", hair: "#aba5a0", cloth: "#3f8a58", shawl: "#9fd0a8", bindi: true, skin: "#bd8050", s });
  const heart = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<path d="M0 14C-30 -6 -20 -30 0 -14C20 -30 30 -6 0 14Z" fill="#ff6f91" stroke="#fff" stroke-width="3"/>`, { s, c });
  const pot = (d, id, x, y, label, col, s = 1) => d.g(id, x, y, `<path d="M-30 -70q-10 -14 0 -26t0 -24M4 -74q-10 -14 0 -26t0 -24M36 -70q-10 -14 0 -26t0 -24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/><path d="M-72 -52H72Q70 14 36 22H-36Q-70 14 -72 -52Z" fill="${col}"/><path d="M-72 -52H72Q70 14 36 22H-36Q-70 14 -72 -52Z" fill="url(#fl-down)"/><ellipse cy="-52" rx="74" ry="15" fill="#7a3b22"/><ellipse cy="-52" rx="62" ry="10" fill="#f2a93b"/><circle cx="-24" cy="-53" r="7" fill="#d2452f"/><circle cx="14" cy="-50" r="6" fill="#5c9a3f"/><circle cx="34" cy="-55" r="5" fill="#d2452f"/><rect x="-60" y="-32" width="120" height="30" rx="7" fill="#fff6e2"/>${d.text(0, -11, label, { size: 19, w: 800 })}`, { s });
  const ribbon = (col = "#e5484d") => `<path d="M-9 8L-18 44l9 -5l7 9l5 -34zM9 8L18 44l-9 -5l-7 9l-5 -34z" fill="${col}"/><circle r="20" fill="${col}"/><circle r="12" fill="#ffd54a"/>`;
  const pour = (d) => d.g("pour", 468, 282, `<g transform="rotate(-32)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -30l6 -5L-20 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-48 -12Q-54 20 -52 60" stroke="#b5662c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-66 56h28l-4 34h-20z" fill="#fff"/><path d="M-63 66h22l-2 22h-18z" fill="#a85f2c"/>`, { c: "h" });
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { tea: false, extra: d.cups(64, 108) + d.kettle("kettle", 560, 322) + extra });
  const frame = (d, id, x, label, col, inner = "") => d.g(id, x, 168, `<rect x="-78" y="-92" width="156" height="184" rx="8" fill="${col}"/><rect x="-64" y="-78" width="128" height="156" rx="3" fill="#f7ead0"/>${[-71, 71].map((px) => [-70, -35, 0, 35, 70].map((py) => `<circle cx="${px}" cy="${py}" r="4" fill="#ffd54a"/>`).join("")).join("")}<rect x="-34" y="-46" width="68" height="62" rx="10" fill="#6a7f96"/><path d="M-22 -30h44M-22 -15h32M-22 0h38" stroke="#e8f0f8" stroke-width="5" stroke-linecap="round"/>${d.text(0, 56, label, { size: 22, w: 800 })}${inner}`);
  const flower = (x, y) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle cy="-8" r="6" fill="#e2703a" transform="rotate(${a})"/>`).join("")}<circle r="5" fill="#ffd54a"/></g>`;
  const paper = (d, id, x, y) => d.g(id, x, y, `<rect x="-58" y="-72" width="116" height="144" rx="6" fill="#fff" stroke="#0002" stroke-width="2"/><path d="M-40 -50h80M-40 -32h70M-40 -14h80M-40 4h54" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/><circle cy="40" r="22" fill="#35c46a"/><path d="M-11 40l8 9l15 -18" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const tag = (d, id, x, y, w, t, fill) => d.g(id, x, y, `<path d="M0 0L30 -28H${w}V28H30Z" fill="${fill}" stroke="#0003" stroke-width="2"/><circle cx="26" cy="0" r="6" fill="#fff" stroke="#0004" stroke-width="2"/>${d.text((w + 40) / 2, 8, t, { size: 22, w: 800 })}`, { c: "h" });
  const boxes = (more = {}) => ({ ma: [1, 2, "Model A"], mb: [1, 3.4, "Model B"], judge: [2.5, 2.7, "Judge", "⚖️"], winner: [4, 2.7, "Winner", "🏅"], ...more });

  window.LabFilm.films["llmops-llm-judge-war1"] = { title: "Mother is the judge of the cooking contest", cast: { ...T },
    scenes: [
      { name: "The contest", draw: (d) => `<rect width="640" height="400" fill="#8a4a3c"/><path d="M0 128H640V400H0Z" fill="#e8b878"/><path d="M0 128Q80 158 160 128T320 128T480 128T640 128" stroke="#6b4329" stroke-width="3" fill="none"/>${[40, 120, 200, 440, 520, 600].map((x, k) => `<path d="M${x - 14} 142h28l-14 28z" fill="${["#ffd54a", "#4cc3b0", "#ff8f8f"][k % 3]}"/>`).join("")}
          ${mum(d, "mum", 320, 262, 1.22)}${d.g("badge", 290, 270, ribbon())}
          ${d.table(312, "#9a6236")}${pot(d, "son", 132, 342, "Son", "#b4572f")}${pot(d, "nb", 510, 342, "Neighbour", "#5c6f9e")}
          ${d.g("spoon", 390, 268, `<path d="M0 0L-64 46" stroke="#8a5a2b" stroke-width="12" stroke-linecap="round"/><ellipse cx="-72" cy="52" rx="27" ry="19" fill="#c98a48" transform="rotate(-35 -72 52)"/><circle r="15" fill="#bd8050"/>`)}
          ${heart(d, "love", 132, 172, 1.4)}${d.title("Mother is the judge", "of the cooking contest", 50)}`,
        lines: [
          { say: "Two pots of curry, one prize. And the judge is the mother of one cook.", gap: 0.8, do: (s) => { s.move("spoon", -160, -30); s.show("love"); s.on("mum", "talk"); } },
        ] },
      { name: "At the stall", draw: (d) => stall(d, pour(d) + d.sign("jm", 320, 366, "The judge: a model", { size: 24 })),
        lines: [
          { by: "raghunandan", say: "A team once needed a model for short summaries. They had two to choose from.", gap: 0.4, do: (s) => s.cam(290, 230, 1.08) },
          { by: "raghunandan", say: "They asked another model to be the judge.", gap: 0.5, do: (s) => { s.cam(); s.show("jm"); } },
          { by: "phoolchand", say: "A machine tastes the food of machines? Drink your tea first.", gap: 0.8, do: (s) => { s.hide("jm", "kettle"); s.show("pour"); s.cam(350, 240, 1.08); } },
        ] },
      { name: "Two winners", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}
          <path d="M0 312H640V332H0Z" fill="#a8743f"/><path d="M0 332H640V400H0Z" fill="#8a5c34"/>
          ${d.laptop("lap", 100, 268, d.text(0, 6, "Summaries", { size: 26, fill: "#fff" }), { s: 0.62 })}
          ${d.g("cardA", 520, 280, `<rect x="-66" y="-24" width="132" height="48" rx="10" fill="#fff" stroke="#0002" stroke-width="2"/>${d.text(0, 8, "Model A", { size: 22, w: 800 })}`)}
          ${d.g("rib", 380, 110, ribbon())}
          ${d.num("n71", 230, 120, "71%", "of the comparisons")}
          ${paper(d, "p1", 260, 236)}${paper(d, "p2", 400, 236)}${d.sign("eq", 330, 110, "Almost equal", { size: 30, fill: "#ffd54a" })}
          ${tag(d, "tw", 110, 80, 390, "Winner", "#ffd54a")}${tag(d, "tl", 110, 160, 190, "Loser: a third", "#a9ecc4")}`,
        lines: [
          { say: "The judge compared many pairs of summaries. One model won seventy-one percent. It got the job.", cap: "The judge compared many pairs of summaries. One model won 71%. It got the job.", gap: 0.5, do: (s) => { s.show("n71"); s.move("rib", 206, 122); } },
          { say: "Three months later, people read the summaries themselves. Both models were almost equally correct.", gap: 0.5, do: (s) => { s.hide("n71"); s.show("p1", "p2", "eq"); } },
          { say: "And the loser cost only a third of the price.", gap: 0.8, do: (s) => { s.hide("p1", "p2", "eq"); s.show("tw", "tl"); } },
        ] },
      { name: "The contest of the models", draw: (d) => d.system(boxes(), ["ma>judge", "mb>judge", "judge>winner"],
          d.sign("picks", 548, 270, "Model A", { fill: "#ffd54a" }) + d.sign("q", 320, 130, "?", { size: 50, fill: "#ffd54a" })),
        lines: [
          { say: "Two models summarise the same text.", gap: 0.4, do: (s) => { s.on("ma", "hot"); s.on("mb", "hot"); } },
          { say: "The judge reads both, and picks the better one.", gap: 0.5, do: (s) => { s.off("ma", "hot"); s.off("mb", "hot"); s.go("ma", "judge", { t: "summary" }); s.go("mb", "judge", { t: "summary" }); s.go("judge", "winner", { t: "A", wait: 1800 }); s.show("picks"); } },
          { say: "So why did the judge see a clear winner, and people didn't?", gap: 0.8, do: (s) => { s.show("q"); s.cam(320, 180, 1.07); } },
        ] },
      { name: "A question about curry", draw: (d) => stall(d, d.g("pic", 320, 363, `<rect x="-112" y="-35" width="224" height="72" rx="10" fill="#fff6e2" stroke="#8a5a35" stroke-width="4"/><g transform="translate(-60 14)">${mum(d, "m2", 0, 0, 0.36)}</g><path d="M-38 16L-8 -14" stroke="#8a5a2b" stroke-width="6" stroke-linecap="round"/><ellipse cx="-6" cy="-17" rx="9" ry="12" fill="#c98a48" transform="rotate(40 -6 -17)"/>${pot(d, "p3", 55, 23, "", "#b4572f", 0.5)}${d.text(55, 14, "Son", { size: 16, w: 800 })}`, { c: "h" }) + heart(d, "h2", 418, 338, 0.9)),
        lines: [
          { by: "jyotsna", say: "Maybe the judge isn't clever enough. Let's take a bigger one!", gap: 0.5, do: (s) => s.cam(320, 230, 1.1) },
          { by: "phoolchand", say: "In our village contest, one woman judged the curry. Her son won every year.", gap: 0.5, do: (s) => { s.cam(350, 240, 1.08); s.show("pic"); } },
          { by: "phoolchand", say: "She was honest. It tasted like home! Tell me, who are the judge's relatives?", gap: 0.9, do: (s) => s.show("h2") },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4d5578", "#353b5a", { sky: "#f0a868" })}${d.sign("who", 270, 160, ["Who should be", "the judge?"], { size: 38, fill: "#ffd54a", c: "" })}${d.laptop("lp", 320, 300, d.text(0, 8, "Next contest", { size: 26, fill: "#fff" }), { s: 0.8 })}`,
        lines: [
          { say: "Now you. The next contest starts soon. What do you change?", gap: 0.2, ask: [
            { l: "A", t: "A bigger judge, same family" },
            { l: "B", t: "A judge from another family" },
            { l: "C", t: "Tell the judge to be fair" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It would read better, but it would still like the style of its own family. B is better: take a judge from another family.",
            B: "Yes! It isn't a relative of either model. A panel, a small group of judges from different families, works too.",
            C: "It costs nothing, and it sounds right. But the judge doesn't know that it has a favourite. B is better: take a judge from another family." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${frame(d, "fj", 110, "Judge", "#8c3b2e")}${frame(d, "fa", 320, "Model A", "#8c3b2e")}
          ${d.g("fb", 530, 168, `<ellipse rx="80" ry="96" fill="#3f6f8e"/><ellipse rx="66" ry="82" fill="#eef4fa"/><circle cy="-18" r="32" fill="#7c9a5e"/>${d.text(0, 48, "Model B", { size: 22, w: 800 })}`)}
          ${d.g("join", 0, 0, `<path d="M110 76C140 30 290 30 320 76" stroke="#d2452f" stroke-width="7" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("fam", 215, 303, "Same family", { size: 28, fill: "#ffd54a" })}
          ${d.g("fl1", 0, 0, flower(64, 100) + flower(156, 100), { c: "h" })}${d.g("fl2", 0, 0, flower(274, 100) + flower(366, 100), { c: "h" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -52, "Nobody judges a contest", { size: 32, w: 800, fill: "#fff" })}${d.text(0, -10, "of their own family.", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 54, "Not even an honest mother.", { size: 32, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. The judge came from the same model family as the winner.", gap: 0.5, do: (s) => { s.show("join", "fam"); } },
          { say: "It liked the style of its own family. The facts were no better.", gap: 0.5, do: (s) => { s.show("fl1", "fl2"); s.cam(300, 190, 1.04); } },
          { say: "Nobody judges a contest of their own family. Not even an honest mother.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({ j2: [2.5, 1.2, "Judge 2", "", { c: "h" }], j3: [2.5, 4.3, "Judge 3", "", { c: "h" }] }), ["ma>judge", "mb>judge", "judge>winner", "j2>winner", "j3>winner"],
          d.sign("third", 320, 276, "Third family", { fill: "#a9ecc4" })),
        lines: [
          { say: "Now the judge comes from a third family. Or several families judge together.", gap: 0.8, do: (s) => { s.show("third", "j2", "j3"); s.on("judge", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["First ask who the judge is.", "Then read the result."], "And let people check some answers.", "No judge from the family.", `
          ${d.person("g1", 52, 164, { style: "side", cloth: "#5c6f9e", moustache: "#1f1b1a", s: 0.62 })}${d.person("g2", 160, 164, { style: "long", cloth: "#c2572b", bindi: true, s: 0.62 })}
          <rect x="52" y="190" width="110" height="140" rx="16" fill="#8a5a35"/>
          ${mum(d, "mum", 106, 272, 0.96)}
          ${d.g("plate", 100, 320, `<ellipse rx="62" ry="17" fill="#fff" stroke="#0003" stroke-width="2"/><path d="M-40 -2Q-20 -30 4 -8Q24 -28 42 -2Z" fill="#f2a93b"/><circle cx="-18" cy="-10" r="6" fill="#d2452f"/><circle cx="18" cy="-8" r="6" fill="#5c9a3f"/>`)}
          ${d.g("spoon", 168, 278, `<path d="M0 0L6 -76" stroke="#8a5a2b" stroke-width="9" stroke-linecap="round"/><ellipse cx="7" cy="-88" rx="13" ry="18" fill="#c98a48"/><circle r="11" fill="#bd8050"/>`)}
          ${d.g("clap", 46, 256, `<ellipse cx="-4" rx="9" ry="15" fill="#bd8050" transform="rotate(20)"/><ellipse cx="14" rx="9" ry="15" fill="#c98d5b" transform="rotate(-10)"/><path d="M-18 -20l-8 -10M4 -24v-13M24 -18l8 -10" stroke="#d2452f" stroke-width="4" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "First ask who the judge is. Then read the result.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "And let people check some answers too.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "The mother is a guest now. She claps for everybody. Mostly for her son.", gap: 0.9, do: (s) => { s.show("l3", "clap"); s.on("spoon", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("spoon", "hop"); s.cam(); } },
        ] },
    ] };
})();
