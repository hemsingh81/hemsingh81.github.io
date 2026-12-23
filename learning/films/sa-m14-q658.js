/* The interview film sa-m14-q658: one blackboard for the whole school */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", behind = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${behind}${d.who("tanay", 180, 262, 1.3)}${d.who("madhavi", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const duster = `<rect x="-24" y="-12" width="48" height="16" rx="4" fill="#96643c"/><rect x="-22" y="4" width="44" height="9" rx="2" fill="#3f4a55"/>`;
  const dust = (x, y) => `<g fill="#fff" opacity=".9">${[[0, 0, 5], [10, -8, 3.5], [-9, 6, 3], [14, 7, 4], [4, 14, 2.5], [-12, -7, 2.5]].map(([a, b, r]) => `<circle cx="${x + a}" cy="${y + b}" r="${r}"/>`).join("")}</g>`;
  const held = (d, x = 232, y = 304) => `${dust(152, 286)}${d.g("dust", x, y, `${duster}<ellipse cx="-12" cy="16" rx="13" ry="10" fill="#b67a4c"/>`)}`;
  const kid = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 36V54M7 36V54" stroke="#46586a" stroke-width="6"/><path d="M-15 40V14Q-15 -2 0 -2Q15 -2 15 14V40Z" fill="${["#5a6fa8", "#c96f4a", "#3f9a68", "#d08a3e", "#7d5a94"][k % 5]}"/><circle cy="-15" r="13" fill="${k % 2 ? "#b97a4b" : "#a9713f"}"/><path d="M-13 -17Q-12 -32 0 -30Q13 -31 13 -17Q0 -24 -13 -17Z" fill="#231c1a"/></g>`;
  const board = (x, y, w, h, inner = "") => `<g transform="translate(${x} ${y})"><path d="M${-w / 2 + 12} ${h / 2}l-10 46M${w / 2 - 12} ${h / 2}l10 46" stroke="#7a4b2a" stroke-width="7"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="6" fill="#2f4a3e" stroke="#96643c" stroke-width="8"/>${inner}</g>`;
  const tree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-10 0V-110H10V0Z" fill="#7a4b2a"/><circle cx="0" cy="-140" r="54" fill="#5c9a63"/><circle cx="-42" cy="-112" r="36" fill="#4f8a5b"/><circle cx="42" cy="-116" r="38" fill="#6aa86f"/></g>`;
  const yard = () => `<rect width="640" height="400" fill="#cfe6f2"/><path d="M0 250H640V400H0Z" fill="#d9bf8c"/><circle cx="584" cy="60" r="30" fill="#ffe09a"/>`;
  const paper = (d, x, y, t) => `<rect x="${x - 24}" y="${y - 20}" width="48" height="40" rx="3" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(x, y + 6, t, { size: 16, w: 800 })}`;
  const PX = [160, 276, 392, 508];
  const sys = (d, lit, extra) => d.system({ vw: [1, 1, "Viewers", "📱"], app: [2.5, 1, "Quiz app"] }, ["vw>app"], `<path class="wire" d="M320 98L320 138"/><rect x="98" y="138" width="472" height="166" rx="16" fill="#dfe8f5"/>${d.text(120, 166, "Database", { size: 20, w: 800, a: "start", id: "dbt" })}${PX.map((x, k) => `<rect x="${x - 52}" y="178" width="104" height="112" rx="8" fill="#f7faff" stroke="#9fb3c4" stroke-width="3"/>${lit ? d.g("lit" + k, x, 234, `<rect x="-52" y="-56" width="104" height="112" rx="8" fill="#ffd54a88"/>`, { c: "h" }) : ""}${d.text(x, 200, "Part " + (k + 1), { size: 17, w: 800 })}`).join("")}${extra}`);
  const doc = (d, c = "") => d.g("doc", PX[1], 246, `<rect x="-32" y="-28" width="64" height="58" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(0, -4, "Votes", { size: 17, w: 800 })}<path d="M-20 10h40M-20 20h28" stroke="#9fb3c4" stroke-width="4"/>`, { c });

  window.LabFilm.films["sa-m14-q658"] = { title: "One blackboard for the whole school", cast: { ...T },
    scenes: [
      { name: "The school yard", draw: (d) => `${yard()}${tree(130, 318, 1.15)}${board(262, 260, 108, 74, `<path d="M-32 -12h50M-32 8h64" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`)}${d.g("queue", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => kid(350 + k * 36, 272 + (k % 2) * 6, k)).join(""), { c: "slow" })}${d.text(320, 56, "One blackboard", { size: 36, w: 800, fill: "#1f3a2f" })}${d.text(320, 100, "for the whole school", { size: 36, w: 800, fill: "#a04a20" })}`,
        lines: [
          { say: "One blackboard, and the whole school wants to make a mark. Now!", gap: 0.8, do: (s) => { s.move("queue", -22, 0); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${held(d)}${d.g("paper", 0, 0, paper(d, 324, 362, "Votes"), { c: "h" })}${d.sign("many", 320, 58, "3,000 votes a second", { size: 25, fill: "#ffd54a" })}`),
        lines: [
          { say: "Tanay comes from his old school. He forgot to give back the duster.", gap: 0.8, do: (s) => { s.cam(200, 260, 1.35); } },
          { by: "madhavi", say: "A live quiz counts all votes for a question in one document.", do: (s) => { s.cam(390, 220, 1.12); s.show("paper"); } },
          { by: "madhavi", say: "Three thousand votes come each second. Why doesn't more power help?", cap: "3,000 votes come each second. Why doesn't more power help?", gap: 0.8, do: (s) => { s.cam(); s.show("many"); } },
        ] },
      { name: "The quiz evening", draw: (d) => `${d.room("#cfc6de", "#9e8fb4", { sky: "", extra: `<path d="M120 0L40 260H240Z" fill="#fff4c92e"/><path d="M420 0L330 260H520Z" fill="#fff4c92e"/><circle cx="120" cy="10" r="20" fill="#46586a"/><circle cx="420" cy="10" r="20" fill="#46586a"/>` })}<rect x="436" y="92" width="178" height="112" rx="10" fill="#20303f" stroke="#46586a" stroke-width="6"/>${d.text(525, 156, "Question 42", { size: 25, w: 800, fill: "#ffd54a" })}${d.who("chitralekha", 140, 262, 1.3)}${d.table()}${d.laptop("lap", 332, 300, d.g("msg", 0, 0, `${d.text(0, -14, "Too many requests", { size: 17, fill: "#ffc4b8", w: 700 })}${d.text(0, 24, "Somebody was faster", { size: 17, fill: "#ffd54a", w: 700 })}`, { c: "h" }))}${d.sign("same", 290, 92, "More power: no change", { size: 22, fill: "#ffd54a" })}`,
        lines: [
          { say: "It's quiz time. Chitralekha sits behind the stage and watches the numbers.", do: (s) => { s.cam(330, 230, 1.0); } },
          { by: "chitralekha", say: "Many votes come back: \"too many requests\", or \"somebody was faster\".", do: (s) => { s.show("msg"); } },
          { by: "chitralekha", say: "We bought more power for the database. The numbers look exactly the same!", gap: 0.8, do: (s) => { s.cam(); s.show("same"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, true, `${doc(d)}${PX.map((x, k) => d.g("bar" + k, x, 0, `${k === 1 ? `<rect x="-40" y="316" width="80" height="34" rx="6" fill="#ff9f7a"/>` : `<rect x="-40" y="342" width="80" height="8" rx="4" fill="#7df0a8"/>`}${d.text(0, 378, k === 1 ? "100%" : "low", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })).join("")}`),
        lines: [
          { say: "The database has many parts. Each document lives in only one of them.", do: (s) => { s.show("lit0", "lit1", "lit2", "lit3"); s.hide("lit0", "lit2", "lit3"); } },
          { say: "To vote, a phone reads the number, adds one, and writes it back.", do: (s) => { s.send([[PX[1], 246], [320, 70], [92, 70]], { t: "41", ms: 800 }); s.send([[92, 70], [320, 70], [PX[1], 246]], { t: "42", ms: 800, wait: 2400 }); } },
          { say: "One part is very busy, and the others nearly sleep. So where does the new power go?", gap: 0.8, do: (s) => { s.show("bar0", "bar1", "bar2", "bar3"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${held(d)}${d.g("chalk", 180, 82, `<rect x="-68" y="-50" width="136" height="90" rx="22" fill="#fff"/><path d="M-6 38l-4 20l20 -20z" fill="#fff"/>${[-30, -15, 0, 15, 30].map((x, k) => `<rect x="${x - 5}" y="${-34 + (k % 2) * 7}" width="11" height="40" rx="4" fill="${["#ffe9a8", "#f2a9a0", "#c9e2ff", "#b9dba8", "#e5d3f2"][k]}"/>`).join("")}<path d="M-46 -4H46L40 28H-40Z" fill="#d08a3e"/>`, { c: "h" })}`, `${d.g("one", 0, 0, `${board(320, 80, 90, 62, `<path d="M-24 -6h40M-24 10h30" stroke="#fff" stroke-width="4"/>`)}${[0, 1, 2].map((k) => kid(308 + k * 12, 166 + k * 38, k, 0.75)).join("")}`, { c: "h" })}${d.g("b2", 320, 62, board(0, 0, 66, 46), { c: "h" })}${d.g("b3", 402, 62, board(0, 0, 66, 46), { c: "h" })}${d.g("b1", 238, 62, board(0, 0, 66, 46), { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd buy even more power. More chalk for everybody!", gap: 0.8, do: (s) => { s.show("chalk"); s.look("tanay", 1.15); } },
          { by: "madhavi", say: "Nice. And how many children can stand at one blackboard?", gap: 0.8, do: (s) => { s.hide("chalk"); s.cam(380, 200, 1.1); s.show("one"); } },
          { by: "tanay", say: "Oh. The chalk isn't the problem. We need more blackboards!", gap: 0.8, do: (s) => { s.cam(); s.hide("one"); s.show("b1", "b2", "b3"); s.on("dust", "hop"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 15, "The quiz is live, 3,000 votes a second"),
        lines: [
          { say: "Now you. The votes for one question are too many for one document. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Buy more power for the whole database" },
            { l: "B", t: "Split the counter into 64 small ones, each with its own key" },
            { l: "C", t: "Keep one document, but let the server do the adding" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It feels right. But the new power goes to the other parts. One document stays in one part, with a fixed limit. B is better: split the counter.",
            B: { say: "Good choice! Each one gets about forty-seven votes a second. That's easy work.", cap: "Good choice! Each one gets about 47 votes a second. That's easy work." },
            C: "This ends the fights, and it's a good first step. But the limit of one part stays. B is better: many small counters." } },
        ] },
      { name: "The cause", draw: (d) => `${yard()}${tree(70, 320, 0.9)}${board(290, 216, 260, 138, `${d.text(0, -30, "41", { size: 36, w: 800, fill: "#fff" })}${d.g("a", -56, 30, d.text(0, 0, "42", { size: 40, w: 800, fill: "#ffe9a8" }), { c: "h" })}${d.g("b", 56, 30, d.text(0, 0, "42", { size: 40, w: 800, fill: "#c9e2ff" }), { c: "h" })}`)}${kid(190, 318, 1, 1.25)}<path d="M206 312l18 -14" stroke="#fff" stroke-width="7" stroke-linecap="round"/>${[0, 1, 2].map((k) => kid(476 + k * 38, 300, k + 2)).join("")}${d.g("walk", 392, 318, kid(0, 0, 0, 1.25) + `<path d="M-16 -6l-18 -14" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`, { c: "slow" })}${d.sign("lim", 320, 70, "One part: 10,000 units a second", { size: 22, fill: "#ffd54a" })}${d.rule("One busy board has a limit.", "More boards share the work.")}`,
        lines: [
          { say: "Two things went wrong at this one board. First, it has a fixed limit.", do: (s) => { s.show("lim"); } },
          { say: "Second, two people read forty-one, and both write forty-two. One must try again.", cap: "Two people read 41, and both write 42. One must try again.", gap: 0.8, do: (s) => { s.show("a", "b"); s.on("b", "dead"); const e = document.querySelector('.fl-stage [data-id="b"]'); if (e) e.style.opacity = 0.25; } },
          { say: "Each new try costs power too. So the queue makes itself longer.", do: (s) => { s.cam(); s.move("walk", 204, -10, 0.85); } },
          { say: "One busy board has a limit. More boards share the work.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, false, `${doc(d)}${PX.map((x, k) => d.g("p" + k, x, 246, [0, 1, 2, 3, 4, 5].map((j) => `<rect x="${-42 + (j % 3) * 30}" y="${-28 + Math.floor(j / 3) * 34}" width="24" height="28" rx="3" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>`).join(""), { c: "h" })).join("")}${d.who("chitralekha", 50, 300, 0.8)}${d.g("cmp", 0, 0, `<rect x="90" y="134" width="490" height="180" rx="16" fill="#152a40"/>${d.text(116, 172, "Before: 3,000 on one", { size: 20, a: "start", fill: "#ffc4b8", w: 800 })}<rect x="116" y="188" width="438" height="30" rx="9" fill="#ff8f8f"/>${d.text(116, 260, "After: 47 on each", { size: 20, a: "start", fill: "#a9ecc4", w: 800 })}<rect x="116" y="276" width="10" height="24" rx="4" fill="#7df0a8"/>`, { c: "h" })}${d.sign("total", 320, 332, "Total", { size: 24, fill: "#ffd54a" })}${d.sign("price", 320, 378, "The price: adding up 64", { size: 20 })}`),
        lines: [
          { by: "chitralekha", say: "First, the server does the adding. So nobody loses a race.", do: (s) => { s.send([[320, 70], [320, 140], [PX[1], 246]], { t: "+1", ms: 900 }); } },
          { by: "chitralekha", say: "Then we make sixty-four small counters, each with its own key.", cap: "Then we make 64 small counters, each with its own key.", do: (s) => { s.hide("doc"); PX.forEach((x) => s.send([[PX[1], 246], [x, 246]], { t: "", ms: 1200 })); s.show("p0", "p1", "p2", "p3"); } },
          { say: "Three thousand votes become forty-seven for each counter.", cap: "3,000 votes become 47 for each counter.", gap: 0.8, do: (s) => { s.hide("dbt"); s.show("cmp"); } },
          { say: "The price: to show the result, you must add up all sixty-four.", cap: "The price: to show the result, you must add up all 64.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("dbt"); PX.forEach((x, k) => s.send([[x, 246], [320, 332]], { t: "", ms: 1400, wait: k * 250 })); s.show("total", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["One document lives", "in one place."], "Split a busy counter. Add once a second.", "Very big show: count outside the database", `${tree(30, 150, 0.45)}${[0, 1, 2].map((k) => `${board(62 + k * 52, 62, 40, 30)}${kid(62 + k * 52, 122, k, 0.55)}`).join("")}${d.who("tanay", 100, 272, 1)}${d.table(318)}${d.g("dust", 158, 300, duster)}${d.g("cloud", 150, 276, `<g fill="#fff" stroke="#c9c2b4" stroke-width="2"><circle cx="0" cy="0" r="17"/><circle cx="22" cy="-10" r="13"/><circle cx="-20" cy="-6" r="11"/><circle cx="14" cy="14" r="10"/></g>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "One document lives in one place. More power elsewhere doesn't help it.", do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So split a busy counter, and add up the parts once a second.", do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And for a really big show, count outside the database. Is that a duster?", gap: 0.8, do: (s) => { s.show("l3"); s.move("dust", 0, -12, 1.2); } },
          { by: "tanay", say: "Yes. Now I must clean sixty-four blackboards!", cap: "Yes. Now I must clean 64 blackboards!", gap: 0.8, do: (s) => { s.show("cloud"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => { s.hide("cloud"); } },
        ] },
    ] };
})();
