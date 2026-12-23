/* The interview film rag-interview-tier3-q46: nobody touched the salt */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const dec = (d, h, m, t) => d.stopwatch(h, m, t);
  const shaker = (d, id, x, y, s = 1, c = "", label = "", rot = 0) => d.g(id, x, y, `<g transform="rotate(${rot})"><path d="M-30 -34H30L24 46H-24Z" fill="#eef6fb" stroke="#7d93a8" stroke-width="3"/><path d="M-28 -2H28L24 42H-24Z" fill="#fff"/><path d="M-32 -34Q-32 -62 0 -62Q32 -62 32 -34Z" fill="#b9c2cc" stroke="#7d93a8" stroke-width="3"/><g fill="#596673"><circle cx="-10" cy="-47" r="3"/><circle cx="4" cy="-52" r="3"/><circle cx="14" cy="-44" r="3"/></g></g>${label ? d.text(0, 16, label, { size: 17, w: 800 }) : ""}`, { s, c });
  const pot = (x, y, col = "#8c3b2e") => `<g transform="translate(${x} ${y})"><path d="M-44 -42H44V0Q44 14 30 14H-30Q-44 14 -44 0Z" fill="${col}"/><path d="M-52 -42H52" stroke="#5a5550" stroke-width="9" stroke-linecap="round"/><ellipse cy="-42" rx="40" ry="6" fill="#f0b45a"/></g>`;
  const steam = (x, y) => `<path d="M${x - 14} ${y}q-10 -14 0 -28t0 -26M${x + 14} ${y}q-10 -14 0 -28t0 -26" stroke="#fff" stroke-width="5" fill="none" opacity=".75" stroke-linecap="round"/>`;
  const stove = `<rect x="40" y="290" width="380" height="110" fill="#5d6672"/><rect x="40" y="284" width="380" height="14" rx="4" fill="#39434f"/><g fill="#f1cf6a">${[90, 170, 290, 370].map((x) => `<circle cx="${x}" cy="326" r="10"/>`).join("")}</g>`;
  const cook = (d, x, y, s) => `${d.g("hands", x, y, `<path d="M-52 20L-84 -46M52 20L84 -46" stroke="#f4f4f0" stroke-width="22" stroke-linecap="round"/><circle cx="-86" cy="-58" r="15" fill="#a96b3d"/><circle cx="86" cy="-58" r="15" fill="#a96b3d"/>`, { s })}${d.person("cook", x, y, { style: "short", hair: "#2a211d", moustache: "#2a211d", cloth: "#f4f4f0", trim: "#9aa7b4", skin: "#a96b3d", s })}<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -96H30V-116Q52 -140 22 -146Q10 -166 -10 -150Q-40 -158 -38 -132Q-48 -116 -30 -112Z" fill="#fff" stroke="#cfd6de" stroke-width="3"/></g>`;
  const shelf = (x, y, w) => `<path d="M${x} ${y}H${x + w}" stroke="#8a5a35" stroke-width="9" stroke-linecap="round"/>`;
  const paper = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-13" y="-17" width="26" height="34" rx="3" fill="#fffdf6"/><path d="M-7 -8h14M-7 0h14M-7 8h9" stroke="#8793a0" stroke-width="2.5"/></g>`;
  const table2 = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-90" y="-42" width="180" height="84" rx="8" fill="#fffdf6"/><path d="M-90 -14H90M-90 14H90M0 -42V42" stroke="#8793a0" stroke-width="2"/>${d.text(-45, -22, "Code", { size: 18, w: 800 })}${d.text(45, -22, "Meaning", { size: 18, w: 800 })}${d.text(-45, 6, "E12", { size: 17 })}${d.text(45, 6, "Door", { size: 17 })}${d.text(-45, 33, "E14", { size: 17 })}${d.text(45, 33, "Water", { size: 17 })}`, { c });
  const bub = (d, id, inner) => d.g(id, 346, 52, `<rect x="-120" y="-46" width="240" height="92" rx="22" fill="#fff"/>${inner}`, { c: "h" });
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="20" fill="#35c46a"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const spoon = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M0 0L34 -52" stroke="#aab4bf" stroke-width="9" stroke-linecap="round"/><ellipse cx="-4" cy="6" rx="14" ry="10" fill="#cfd6de" stroke="#8793a0" stroke-width="2"/>`, { c });
  const boxes = (rep) => { const x = rep ? [1.75, 2.9, 4] : [1, 2.5, 4], h = rep ? {} : { c: "h" }, hd = { ...h, drum: true }; return { man: [x[0], 1, "Manuals", "", h], read: [x[1], 1, "Reader", "", h], pieces: [x[2], 1, "Pieces", "", hd], q: [x[0], 3, "Question", "", h], find: [x[1], 3, "Search", "", h], write: [x[2], 3, "Writer", "", h] }; };
  const LINES = ["man>read", "read>pieces", "pieces>find", "q>find", "find>write"];

  window.LabFilm.films["rag-interview-tier3-q46"] = { title: "Nobody touched the salt", cast: { ...T },
    scenes: [
      { name: "The kitchen", draw: (d) => `${d.room("#f6dfbd", "#d9b98c", { sky: "#bfe0f2" })}${shelf(26, 158, 120)}${shaker(d, "big", 84, 106, 1.05, "", "SALT", 10)}${cook(d, 526, 290, 1.05)}${stove}${pot(110, 270)}${pot(220, 270, "#3d6f8e")}${pot(330, 270, "#4f7a55")}${steam(110, 222)}${steam(220, 222)}${steam(330, 222)}${d.title("Nobody touched", "the salt", 46).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}${d.sign("not", 528, 372, "Not me!", { fill: "#ffd54a" })}`,
        lines: [
          { say: "The soup tastes strange. And the cook swears: nobody touched the salt!", gap: 0.8, do: (s) => { s.show("not"); s.on("big", "hop"); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${shaker(d, "toy", 424, 344, 0.45)}${d.sign("fri", 320, 58, "Friday: good", { size: 24, fill: "#dff5e3" })}${d.sign("mon", 320, 58, "Monday: wrong", { size: 24, fill: "#ffd9d2" })}`),
        lines: [
          { by: "madhavi", say: "On Friday, an AI assistant gave good answers. On Monday, many are wrong.", gap: 0.4, do: (s) => { s.show("fri"); s.hide("fri"); s.show("mon"); } },
          { by: "madhavi", say: "Everybody says: I changed nothing. How do you find the cause?", gap: 0.8, do: (s) => { s.hide("mon"); s.look("madhavi", 1.25); } },
          { by: "tanay", say: "Our cook says that too!", gap: 0.8, do: (s) => { s.cam(420, 270, 1.35); s.on("toy", "hop"); } },
        ] },
      { name: "Monday morning", draw: (d) => `${d.room("#e6eef0", "#c2d0d4")}${shelf(150, 130, 220)}${["#c96f4a", "#3d6f8e", "#4f7a55", "#b0812f", "#7d5a94", "#94485f", "#2f7f7c"].map((c, k) => `<rect x="${166 + k * 27}" y="${62 + (k % 3) * 5}" width="22" height="${62 - (k % 3) * 5}" rx="3" fill="${c}"/>`).join("")}${d.g("h1", 70, 270, `<path d="M-40 10L-58 -82M40 10L58 -82" stroke="#7d5a94" stroke-width="17" stroke-linecap="round"/><circle cx="-59" cy="-90" r="11" fill="#bd8050"/><circle cx="59" cy="-90" r="11" fill="#bd8050"/>`, { c: "h" })}${d.g("h2", 566, 270, `<path d="M-40 10L-58 -82M40 10L58 -82" stroke="#5c6f9e" stroke-width="17" stroke-linecap="round"/><circle cx="-59" cy="-90" r="11" fill="#a96b3d"/><circle cx="59" cy="-90" r="11" fill="#a96b3d"/>`, { c: "h" })}${d.person("co1", 70, 270, { style: "bob", hair: "#1f1b1a", cloth: "#7d5a94", skin: "#bd8050" })}${d.person("co2", 566, 270, { style: "short", hair: "#2a211d", cloth: "#5c6f9e", skin: "#a96b3d" })}${d.who("chitralekha", 250, 258, 1.2)}${d.table(314)}${d.laptop("lap", 420, 296, `${d.text(0, -12, "Error code?", { fill: "#fff", size: 24, w: 800 })}<path d="M-60 26q15 -18 30 0t30 0t30 0t30 0" stroke="#ff9f9f" stroke-width="6" fill="none" stroke-linecap="round"/>`, { s: 0.9, c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "A customer asks about an error code. And the answer is nonsense!", gap: 0.4, do: (s) => { s.show("lap"); s.cam(380, 250, 1.3); } },
          { by: "chitralekha", say: "I asked the whole team. Nobody released anything this weekend.", gap: 0.8, do: (s) => { s.cam(); s.show("h1", "h2"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system(boxes(false), LINES, `${d.g("bits", 548, 148, `${paper(-30, 0)}${paper(0, 0)}${paper(30, 0)}`, { c: "h" })}${d.g("q2", 320, 150, `<circle r="28" fill="#ffd54a"/>${d.text(0, 13, "?", { size: 40, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "A reader cuts the product manuals into small pieces of text.", gap: 0.4, do: (s) => { s.show("man", "read", "pieces"); s.go("man", "read", { t: "page", wait: 800 }); s.go("read", "pieces", { t: "page", wait: 2200 }); s.show("bits"); } },
          { say: "Then somebody asks. The search finds the right pieces, and the AI writes the answer.", gap: 0.4, do: (s) => { s.show("q", "find", "write"); s.go("q", "find", { t: "?", wait: 900 }); s.go("find", "write", { t: "text", wait: 2300 }); } },
          { say: "No part has new code. So why is Monday worse than Friday?", gap: 0.8, do: (s) => { s.show("q2"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => interview(d, `${shaker(d, "toy", 424, 344, 0.45)}${bub(d, "pen", `<path d="M-60 16L20 -8" stroke="#3b6ea5" stroke-width="16" stroke-linecap="round"/><path d="M20 -8L44 -15" stroke="#f1cf6a" stroke-width="10" stroke-linecap="round"/>${d.text(62, -12, "z z", { size: 24, w: 800 })}`)}${bub(d, "pots", `${pot(-56, 6)}${pot(56, 6, "#3d6f8e")}${d.text(-56, 40, "Search", { size: 18, w: 800 })}${d.text(56, 40, "Writer", { size: 18, w: 800 })}${spoon(d, "sp", -4, 14)}`)}`),
        lines: [
          { by: "tanay", say: "I'd give the writer better instructions! Maybe it's tired.", gap: 0.8, do: (s) => { s.show("pen"); s.cam(350, 180, 1.08); } },
          { by: "madhavi", say: "And how do you know that it's the writer?", gap: 0.8, do: (s) => { s.hide("pen"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "I don't. So I taste every pot alone, first the search, then the writer.", gap: 0.8, do: (s) => { s.cam(350, 180, 1.08); s.show("pots"); } },
        ] },
      { name: "You decide", draw: (d) => dec(d, 9, 0, "9:00 on Monday, and the support team is waiting"),
        lines: [
          { say: "Now you. The answers are worse, and nobody changed anything. What do you do first?", gap: 0.8, ask: [
            { l: "A", t: "Rewrite the instructions for the AI" },
            { l: "B", t: "Do nothing, because the test last week was good" },
            { l: "C", t: "Run the test questions again, and measure search and writer alone" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Maybe the writer is fine. Then you change a second thing. C is better: test the search and the writer alone.",
            B: "Things can change without a release. C is better: run the test again, today, for each part alone.",
            C: "Good choice! One test halves the places to look. And you know that the problem is real." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#f6dfbd", "#d9b98c", { sky: "" })}${shaker(d, "big", 80, 186, 1.15, "", "SALT")}${shaker(d, "tip", 112, 168, 1.15, "h", "", 118)}${d.g("up", 100, 112, `<rect x="-46" y="-17" width="92" height="34" rx="8" fill="#ffd54a"/>${d.text(0, 7, "Update", { size: 20, w: 800 })}`, { c: "h" })}${stove}${pot(150, 270)}${pot(360, 270, "#3d6f8e")}${d.sign("s1", 150, 362, "Search", { c: "" })}${d.sign("s2", 360, 362, "Writer", { c: "" })}${spoon(d, "sp", 360, 222, "slow")}${tick(d, "ok", 414, 196)}${d.g("barsbox", 320, 88, `<rect x="-140" y="-70" width="280" height="140" rx="16" fill="#1d3550"/>${d.bars("bars", -120, -40, 130, [["Friday", 91, "91 of 100", "#8fc1ff"], ["Monday", 64, "64 of 100", "#ffd166"]], { c: "" })}`, { c: "h" })}${table2(d, "tbl", 500, 110, "h")}${d.g("flat", 408, 150, `<rect x="-214" y="-22" width="428" height="44" rx="8" fill="#fffdf6"/>${d.text(0, 7, "Code Meaning E12 Door E14 Water", { size: 20 })}`, { c: "h" })}${d.rule("No release doesn't mean no change.", "Test each part alone.")}`,
        lines: [
          { say: "The writer was fine. But for error codes, the search found fewer right pieces. In our example, sixty-four and not ninety-one.", cap: "For error codes, the search found fewer right pieces. In our example: 64 of 100, not 91.", gap: 0.4, do: (s) => { s.show("ok"); s.move("sp", -210, 0); s.show("barsbox"); } },
          { say: "At the weekend, a planned job read the manuals again. And its reader had an update.", gap: 0.4, do: (s) => { s.hide("barsbox", "big", "ok"); s.show("tip", "up"); } },
          { say: "The new reader made flat text out of tables. The error codes lost their rows.", gap: 0.4, do: (s) => { s.show("tbl"); s.hide("tbl"); s.show("flat"); } },
          { say: "No release doesn't mean no change. Test each part alone.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(true), LINES, `${d.who("chitralekha", 62, 290, 0.85)}${d.g("tb", 548, 124, `<rect x="-30" y="-13" width="60" height="28" rx="3" fill="#fff" stroke="#3b6ea5" stroke-width="2"/><path d="M-30 -3H30M-30 7H30M0 -13V15" stroke="#3b6ea5" stroke-width="2"/>`, { c: "h" })}${d.g("lock", 444, 44, `<circle r="17" fill="#ffd54a"/><path d="M-6 -1V-6a6 6 0 0 1 12 0V-1" stroke="#33302c" stroke-width="3" fill="none"/><rect x="-9" y="-2" width="18" height="12" rx="2" fill="#33302c"/>`, { c: "h" })}${d.g("thirty", 381, 140, Array.from({ length: 30 }, (_, k) => paper((k % 10) * 17 - 76, Math.floor(k / 10) * 22 - 22, 0.55)).join(""), { c: "h" })}${tick(d, "ok", 492, 140)}${d.then("Before: at a release", "Now: every hour", 368)}${d.g("tag", 484, 304, `<rect x="-118" y="-19" width="236" height="38" rx="8" fill="#fffdf6"/>${d.text(0, 6, "Reader, search, AI", { size: 18, w: 800 })}`, { c: "h" })}${d.sign("price", 320, 362, "The price: updates come later", { fill: "#ffd54a", size: 20 })}`),
        lines: [
          { by: "chitralekha", say: "I go back to the old pieces. And the reader keeps its old version!", gap: 0.4, do: (s) => { s.show("tb", "lock"); } },
          { say: "Every new reader must first read thirty manuals, and we compare the result.", cap: "Every new reader must first read 30 manuals, and we compare the result.", gap: 0.4, do: (s) => { s.show("thirty", "ok"); } },
          { say: "Before, the test questions ran at a release. Now they run every hour.", gap: 0.4, do: (s) => { s.hide("thirty", "ok"); s.show("before", "after"); } },
          { say: "And every answer remembers which versions made it.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("tag"); s.send([[548, 246], [548, 300]], { t: "answer", wait: 300 }); } },
          { say: "The price: updates come later, because somebody must test them first.", gap: 0.4, do: (s) => { s.hide("tag"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["First prove it with test questions.", "Then test each part alone."], "Write down every version.", "Taste every pot", `${pot(70, 300)}${spoon(d, "sp", 70, 248)}${shaker(d, "salt", 154, 276, 0.9)}${d.g("new", 154, 196, `<rect x="-30" y="-17" width="60" height="34" rx="6" fill="#ffd54a"/>${d.text(0, 7, "New", { size: 20, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "First prove it with test questions. Then test each part alone.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Things change without a release. So write down every version.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And the cook was right. Nobody touched the salt. There was a new shaker!", gap: 0.8, do: (s) => { s.show("l3", "new"); s.on("salt", "hop"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.off("salt", "hop"); s.cam(320, 200, 1.03); } },
        ] },
    ] };
})();
