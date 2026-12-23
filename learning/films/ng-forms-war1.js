/* War story film: the German decimal point (ng-forms) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const fly = (d, id, x, y, s = 1) => d.g(id, x, y, `<g fill="#dcefff" stroke="#6f8fb0" stroke-width="2"><ellipse cx="-15" cy="-15" rx="17" ry="9" transform="rotate(35 -15 -15)"/><ellipse cx="15" cy="-15" rx="17" ry="9" transform="rotate(-35 15 -15)"/></g>
    <path d="M-10 4l-11 8M-9 10l-8 12M10 4l11 8M9 10l8 12M-11 -2l-12 -1M11 -2l12 -1" stroke="#1d1a19" stroke-width="3" stroke-linecap="round" fill="none"/><ellipse cy="3" rx="12" ry="14" fill="#2b2624"/>
    <circle cx="-6" cy="-6" r="6" fill="#fff"/><circle cx="6" cy="-6" r="6" fill="#fff"/><circle cx="-5" cy="-5" r="2.8" fill="#1d1a19"/><circle cx="7" cy="-5" r="2.8" fill="#1d1a19"/><path d="M-5 7q5 5 10 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`, { s });
  // The big paper price tag: ids <p>a (1299), <p>b (00), <p>f (the fly, which is the dot)
  const tag = (d, p, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-196 0L-160 -72H178Q190 -72 190 -60V60Q190 72 178 72H-160Z" fill="#000" opacity=".22" transform="translate(6 8)"/><path d="M-196 0L-160 -72H178Q190 -72 190 -60V60Q190 72 178 72H-160Z" fill="#fff6dd" stroke="#c99b52" stroke-width="4"/><circle cx="-158" r="10" fill="#8a6a45"/><path d="M-158 0C-200 -20 -226 30 -204 64" stroke="#a5542f" stroke-width="4" fill="none"/>
    ${d.g(p + "a", 0, 0, d.text(38, 30, "1299", { size: 86, w: 800, a: "end" }))}${d.g(p + "b", 0, 0, d.text(84, 30, "00", { size: 86, w: 800, a: "start" }))}${fly(d, p + "f", 61, 20)}</g>`;
  const harbour = (night) => `<g transform="translate(34 40)"><rect width="150" height="126" rx="6" fill="${night ? "#27345c" : "#bfe0f2"}"/><path d="M0 84H150V126H0Z" fill="${night ? "#1b2b4a" : "#4f8fb8"}"/><path d="M28 78H112L100 100H42Z" fill="#a5432f"/><rect x="56" y="58" width="34" height="20" fill="#f3e2c4"/><rect x="66" y="40" width="10" height="18" fill="#39434f"/><path d="M122 84V30H142M122 40L142 30" stroke="#6b5a4a" stroke-width="5" fill="none"/><rect width="150" height="126" rx="6" fill="none" stroke="#7a4b2a" stroke-width="8"/></g>`;
  const stall = (d, extra) => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const sheet = (d, id, x, y, inner, c = "h") => d.g(id, x, y, `<rect x="-78" y="-25" width="156" height="50" rx="5" fill="#fffdf6" stroke="#c99b52" stroke-width="2"/>${inner}`, { c });
  const sys = (d, repair) => d.system(repair
    ? { typed: [1, 2, "Typed text"], reader: [2, 2, "Reader"], limit: [3, 2, "Limit"], price: [4, 2, "Price"], rules: [2, 3, "Rule for dots", "", { fill: "#ffe9a8" }] }
    : { typed: [1, 2, "Typed text"], reader: [2.5, 2, "Reader"], price: [4, 2, "Price"], rules: [2.5, 3, "German rules"] },
    repair ? ["typed>reader", "reader>limit", "limit>price", "reader>rules"] : ["typed>reader", "reader>price", "reader>rules"],
    repair ? d.then("Before: 129,900", "Now: 1,299.00") : d.num("val", 520, 262, "129,900", "euros") + d.sign("de", 320, 330, "1.299,00", { size: 30, fill: "#ffe9a8" }));

  window.LabFilm.films["ng-forms-war1"] = { title: "The fly on the price tag", cast: { ...T },
    scenes: [
      { name: "The price tag", draw: (d) => `<rect width="640" height="400" fill="#4d6f8f"/><circle cx="560" cy="150" r="150" fill="#ffd98a" opacity=".28"/><path d="M0 306H640V400H0Z" fill="#a8743f"/><path d="M0 306H640V315H0Z" fill="#fff3"/><path d="M0 344H640M0 376H640" stroke="#8a5a2f" stroke-width="3"/>
          ${d.title("The fly", "on the price tag")}${tag(d, "t", 330, 248, 1.15)}`,
        lines: [{ say: "A price tag with a small black dot. Is it a point, or a fly?", gap: 0.8 }] },
      { name: "The tea stall", draw: (d) => stall(d, sheet(d, "paper", 320, 364, d.text(0, 10, "1299.00", { size: 30, w: 800 }))),
        lines: [
          { by: "raghunandan", say: "It was at a web shop. Its sellers came from many countries.", do: (s) => s.look("raghunandan") },
          { by: "raghunandan", say: "A seller in Hamburg typed a price: one thousand two hundred and ninety-nine euros.", cap: "A seller in Hamburg typed a price: 1299.00 euros.", do: (s) => { s.cam(); s.show("paper"); } },
          { by: "phoolchand", say: "For that, I pour tea for years.", gap: 0.8, do: (s) => s.cam(430, 270, 1.4) },
        ] },
      { name: "Hamburg", draw: (d) => `${d.room("#e6ded0", "#c4ad8c", { sky: "", extra: harbour() })}
          ${d.g("man", 320, 184, d.person("seller", 0, 0, { style: "short", hair: "#4a3628", cloth: "#868c95", skin: "#e0ab84", s: 1.15 }) + d.g("cap", 0, 0, `<path d="M-40 -96C-42 -146 42 -146 40 -96C20 -104 -20 -104 -40 -96Z" fill="#2f66b0"/><path d="M14 -103Q48 -108 62 -94Q40 -96 14 -96Z" fill="#24508c"/>`))}
          ${d.table()}<path d="M520 300h50l-6 40h-38z" fill="#fff"/><path d="M570 310q18 4 -3 20" stroke="#fff" stroke-width="7" fill="none"/>
          ${d.laptop("lap", 320, 244, d.text(0, -28, "Price", { size: 20, fill: "#cfe0f0" }) + d.g("old", 0, 0, d.text(0, 24, "1299.00", { size: 44, w: 800, fill: "#fff" })) + d.g("new", 0, 0, d.text(0, 26, "129,900", { size: 52, w: 800, fill: "#ffd54a" }), { c: "h" }), { s: 1.2 })}
          ${d.sign("x100", 520, 210, "x 100", { size: 40, fill: "#ffd54a" })}`,
        lines: [
          { say: "The seller looks at the form. The price is now one hundred and twenty-nine thousand, nine hundred euros.", cap: "The seller looks at the form. The price is now 129,900 euros.", do: (s) => { s.hide("old"); s.show("new"); s.cam(320, 220, 1.2); } },
          { say: "That's one hundred times more!", cap: "That's 100 times more!", gap: 0.8, do: (s) => { s.cam(); s.show("x100"); s.move("cap", 0, -13); } },
        ] },
      { name: "From text to number", draw: (d) => sys(d),
        lines: [
          { say: "A small program reads the typed text, and makes a number from it.", do: (s) => s.go("typed", "reader", { t: "1299.00" }) },
          { say: "This form was set to German. In German, a comma stands before the cents.", do: (s) => { s.on("rules", "hot"); s.show("de"); } },
          { say: "The program followed its rules. So why was the price wrong?", gap: 0.8, do: (s) => { s.off("rules", "hot"); s.go("reader", "price", { t: "129,900" }); s.show("val"); s.cam(440, 220, 1.45); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.sign("note", 320, 84, "Type the German way", { size: 20 })}${d.sign("pay", 510, 84, "Please pay first", { size: 18, fill: "#fff1cf" })}${d.sign("dot", 130, 84, "1.299", { size: 32 })}
          ${sheet(d, "paper", 320, 364, d.text(-8, 10, "1299", { size: 30, w: 800, a: "end" }) + d.text(14, 10, "00", { size: 30, w: 800, a: "start" }))}
          ${d.g("sfly", 322, 370, fly(d, "f2", 0, 0, 0.55), { c: "h" })}${d.g("towel", 560, 232, `<path d="M-6 -44Q26 -50 40 -30L30 34L18 24L6 36L-4 22Z" fill="#f3e2c4" stroke="#c8614a" stroke-width="3"/><path d="M0 -20L34 -16M-2 4L32 8" stroke="#c8614a" stroke-width="4"/>`, { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Then sellers must type the German way. We write a note beside the field!", do: (s) => { s.show("note"); s.cam(320, 190, 1.35); } },
          { by: "phoolchand", say: "Nobody reads my notes either. What is a dot for, in Germany?", gap: 0.8, do: (s) => { s.hide("note"); s.show("pay"); s.cam(460, 190, 1.4); } },
          { by: "raghunandan", say: "It stands between the thousands. It only makes big numbers easy to read.", do: (s) => { s.hide("pay"); s.show("dot"); s.cam(180, 190, 1.4); } },
          { by: "phoolchand", say: "Ah! So your program thought it was a fly, and chased it away.", gap: 0.8, do: (s) => { s.hide("dot"); s.cam(400, 260, 1.2); s.show("paper", "sfly", "towel"); s.on("towel", "shake"); s.move("sfly", -100, -262); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#6b6a86", "#4b4660", { sky: "", extra: harbour(true) })}${d.table(326, "#6b4a34")}${d.laptop("lap", 320, 270, d.text(0, 8, "Price", { size: 26, fill: "#cfe0f0" }), { s: 0.8 })}${d.sign("q", 370, 120, "1299.00 or 1.299,00?", { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. People write prices in different ways. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Accept only the German way" }, { l: "B", t: "Add a rule for unclear dots" }, { l: "C", t: "Only set a highest price" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It's clear for the program. But sellers with other habits can't go on, or make mistakes. B is better: a rule for unclear dots, and a highest price.",
            B: "Good choice! One dot, then one or two digits? Then cents follow. And a highest price catches the rest.",
            C: { say: "That catches very big mistakes. But a small price can grow a hundred times and still pass. B is better: a rule for unclear dots, and a highest price.", cap: "That catches very big mistakes. But a small price can grow 100 times and still pass. B is better." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d3b0"/><path d="M0 330H640V400H0Z" fill="#b98a5c"/>
          ${tag(d, "c", 228, 138, 1)}
          ${d.g("gate", 526, 272, `<g stroke="#8c3b2a" stroke-width="12" stroke-linecap="round"><path d="M-92 -54V58M-46 -54V58M0 -54V58M46 -54V58M92 -54V58"/><path d="M-100 -34H100M-100 40H100"/></g><rect x="-98" y="-30" width="196" height="68" rx="9" fill="#fff6dd" stroke="#8c3b2a" stroke-width="4"/>${d.g("blank", 0, 0, `<path d="M-60 -6H60M-40 16H40" stroke="#c9b48f" stroke-width="7" stroke-linecap="round"/>`)}${d.g("limit", 0, 0, d.text(0, -3, "Highest price:", { size: 22, w: 800 }) + d.text(0, 28, "100,000", { size: 28, w: 800, fill: "#8c3b2a" }), { c: "h" })}`)}
          ${d.bubble("check", 472, 276, "Check the decimal separator", { fill: "#fff" })}
          ${d.rule("Unclear signs need a clear rule.", "A limit catches the rest.")}`,
        lines: [
          { say: "Here's the cause. The program removed the dot, and the cents became part of the price.", do: (s) => { s.move("cf", 200, -110); s.move("ca", 18, 0); s.move("cb", -30, 0); } },
          { say: "But somebody had added a highest price. One hundred thousand euros.", cap: "But somebody had added a highest price: 100,000 euros.", do: (s) => { s.hide("cf", "blank"); s.show("limit"); s.move("gate", -298, 0); } },
          { say: "So the form said no. The seller corrected the price in two seconds.", cap: "So the form said no. The seller corrected the price in 2 seconds.", do: (s) => s.show("check") },
          { say: "Unclear signs need a clear rule. A limit catches the rest.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, true),
        lines: [
          { say: "Now the program looks behind the dot, before it removes anything.", do: (s) => { s.on("rules", "hot"); s.go("typed", "reader", { t: "1299.00" }); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["People write numbers", "in different ways."], "Use a rule and a limit.", "Look twice at a dot.", tag(d, "l", 108, 200, 0.42)),
        lines: [
          { by: "raghunandan", say: "People write numbers in different ways.", do: (s) => s.show("l1") },
          { say: "Use a rule and a limit. You need both.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And look twice, before you chase a fly.", gap: 0.8, do: (s) => { s.show("l3"); s.on("lf", "shake"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.off("lf", "shake"); s.cam(); } },
        ] },
    ] };
})();
