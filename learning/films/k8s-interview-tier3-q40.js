/* The interview film k8s-interview-tier3-q40: the suitcase that opens at midnight */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const sock = (x, y, c = "#e58a5a") => `<path transform="translate(${x} ${y})" d="M-9 -30H11V6Q11 20 -4 22L-24 24Q-34 16 -24 8L-9 4Z" fill="${c}"/><path transform="translate(${x} ${y})" d="M-9 -22H11" stroke="#fff" stroke-width="5"/>`;
  const shell = `<rect x="-120" y="-10" width="240" height="96" rx="44" fill="#8a5a35"/><path d="M-70 -8V84M70 -8V84" stroke="#c48d4c" stroke-width="14"/>`;
  const lid = `<path d="M-120 0C-120 -76 120 -76 120 0Z" fill="#a8743f"/><path d="M-70 -46V0M70 -46V0" stroke="#c48d4c" stroke-width="14"/><path d="M-26 -55q26 -24 52 0" stroke="#5f3820" stroke-width="10" fill="none"/><rect x="-14" y="-12" width="28" height="18" rx="4" fill="#f1cf6a"/>`;
  const suitcase = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${lid}${shell}</g>`;
  const chair = `<path d="M180 346H460V362H180ZM196 362v34h16v-34ZM428 362v34h16v-34Z" fill="#6b4a36"/>`;
  const bedroom = (d, extra) => `${d.room("#4b4f7a", "#38395c", { sky: "#232a50", extra: `<circle cx="580" cy="52" r="17" fill="#ffe9b0"/><path d="M70 250V190" stroke="#c48d4c" stroke-width="7"/><path d="M40 196L54 152H86L100 196Z" fill="#ffd98a"/><circle cx="70" cy="196" r="56" fill="#ffd98a" fill-opacity=".13"/>` })}${chair}${extra}`;
  const pile = (cols) => cols.map((c, k) => `<rect x="${-44 + (k % 2) * 8}" y="${-k * 18}" width="84" height="18" rx="8" fill="${c}"/>`).join("");
  const sys = { sh: [1, 2, "Shoppers"], ba: [2.5, 2, "Basket"], me: [4, 2, "Memory"], ru: [2.5, 1, "Rules"], gr: [3, 4, "Graph", "👁️"] };
  const lines = ["sh>ba", "ba>me", "ru>ba", "gr>me"];
  const slip = (d, id, x, y, fill) => d.g(id, x, y, `<rect x="-15" y="-19" width="30" height="38" rx="4" fill="${fill}" stroke="#0004" stroke-width="2"/><path d="M-8 -7h16M-8 3h12" stroke="#46586a" stroke-width="3"/>`, { c: "h" });
  const card2 = (d, id, x, y, a, b, col) => d.g(id, x, y, `<rect x="-104" y="-38" width="208" height="76" rx="14" fill="#fffdf6"/>${d.text(0, -7, a, { size: 21, w: 800, fill: col })}${d.text(0, 22, b, { size: 21, w: 800, fill: col })}`, { c: "h" });

  window.LabFilm.films["k8s-interview-tier3-q40"] = { title: "The suitcase that opens at midnight", cast: { ...T },
    scenes: [
      { name: "The suitcase", draw: (d) => bedroom(d, `${d.wallClock(150, 190, 0, 0)}${d.g("peek", 420, 272, sock(0, 0, "#7fb2c9"), { c: "h" })}<g transform="translate(320 260)"><rect x="-108" y="-40" width="216" height="44" fill="#4a3022"/><rect x="-96" y="-26" width="90" height="18" rx="8" fill="#8d86a8"/><rect x="6" y="-30" width="88" height="20" rx="8" fill="#a08b7a"/>${shell}</g>${d.g("sock1", 250, 278, sock(0, 0))}${d.g("lid", 320, 260, lid)}${d.title("The suitcase", "that opens at midnight", 50)}`),
        lines: [
          { say: "At noon, this suitcase was fine. So what happens to it at midnight?", gap: 0.8, do: (s) => { s.move("lid", 0, -32); s.show("peek"); s.move("peek", 22, -18); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${d.g("small", 582, 330, suitcase(d, 0, 0, 0.3))}${d.sign("stop", 312, 80, "Stops at midnight", { size: 24 })}`),
        lines: [
          { by: "madhavi", say: "A program for shopping baskets stops every night, at about midnight.", gap: 0.4, do: (s) => { s.look("madhavi", 1.15); s.show("stop"); } },
          { by: "madhavi", say: "Five minutes before, its memory looks fine. What's happening?", gap: 0.8, do: (s) => { s.hide("stop"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "At midnight, I also stop working!", gap: 0.8, do: (s) => { s.cam(500, 260, 1.4); s.on("small", "hop"); } },
        ] },
      { name: "Midnight", draw: (d) => `${d.room("#474d70", "#343857", { sky: "#232a50", extra: `<circle cx="580" cy="52" r="17" fill="#ffe9b0"/>` })}${d.who("chitralekha", 250, 248, 1.15)}${d.table(312)}${d.cups(226)}${d.g("c1", 390, 70, d.wallClock(0, 0, 11, 55, 1.3))}${d.g("c2", 390, 70, d.wallClock(0, 0, 0, 0, 1.3), { c: "h" })}${d.laptop("lap", 470, 262, `<path d="M-92 -26H92" stroke="#ff9f86" stroke-width="4" stroke-dasharray="9 7"/>${d.text(-62, -36, "Limit", { size: 18, fill: "#ffc4b8" })}<path d="M-90 16L-50 13L-10 17L30 14L90 15" fill="none" stroke="#7df0a8" stroke-width="6" stroke-linecap="round"/>`)}${d.g("glow", 96, 274, `<circle r="92" fill="#ffd98a" fill-opacity=".22"/>`, { c: "h" })}${d.phone("ph", 96, 274, d.g("msg", 0, 0, `<rect x="-42" y="-34" width="84" height="62" rx="8" fill="#ffd54a"/>${d.text(0, -8, "Basket", { size: 19, w: 800 })}${d.text(0, 17, "stopped", { size: 19, w: 800 })}`, { c: "h" }), { s: 0.9 })}`,
        lines: [
          { by: "chitralekha", say: "Look, five minutes to twelve. The line is flat, everything is calm.", gap: 0.4, do: (s) => { s.cam(350, 215, 1.08); } },
          { say: "Then her phone lights up. The basket program is gone, and starts again.", gap: 0.4, do: (s) => { s.cam(); s.hide("c1"); s.show("c2", "glow", "msg"); } },
          { by: "chitralekha", say: "Every night! But the line never touches the limit.", gap: 0.8, do: (s) => { s.cam(300, 215, 1.08); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ sh: [1, 2, "Shoppers", "", { c: "h" }], ba: [2.5, 2, "Basket", "", { c: "h" }], me: [4, 2, "Memory", "", { c: "h" }], ru: [2.5, 1, "Rules", "", { c: "h" }], gr: [3, 4, "Graph", "👁️", { c: "h" }] }, lines, `${d.g("bar", 456, 222, `<rect width="176" height="26" rx="8" fill="#ffffff26"/><rect width="140" height="26" rx="8" fill="#8fc1ff"/><path d="M176 -10V36" stroke="#ff9f86" stroke-width="5" stroke-dasharray="7 5"/>${d.text(70, 52, "420 of 512", { size: 19, fill: "#fff" })}${d.text(150, -16, "Limit", { size: 18, fill: "#ffc4b8" })}`, { c: "h" })}${d.sign("sec", 210, 334, "Every 60 seconds", { size: 19, fill: "#ffd54a" })}${d.g("q", 140, 260, `<circle r="30" fill="#ffd54a"/>${d.text(0, 13, "?", { size: 36, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "Shoppers put things into the basket program. It keeps the discount rules in memory.", gap: 0.4, do: (s) => { s.show("sh", "ba", "me", "ru"); s.go("ru", "ba", { t: "rules" }); s.go("ba", "me", { t: "rules", wait: 1600 }); } },
          { say: "Its memory has a limit. Who goes over it is stopped at once.", cap: "Its memory has a limit. Who goes over it is stopped at once.", gap: 0.4, do: (s) => { s.show("bar"); } },
          { say: "Once a minute, a graph reads the number. It never saw a problem. So why?", gap: 0.8, do: (s) => { s.show("gr", "sec", "q"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => interview(d, `${d.g("small", 582, 330, suitcase(d, 0, 0, 0.3))}${d.g("big", 568, 312, suitcase(d, 0, 0, 0.55), { c: "h" })}${d.g("noon", 318, 82, `<rect x="-112" y="-30" width="224" height="60" rx="20" fill="#fff"/><path d="M86 28l26 24l0 -34z" fill="#fff"/>${d.text(0, 8, "Weighed at noon", { size: 22, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Easy! Give it twice the memory.", gap: 0.4, do: (s) => { s.cam(470, 250, 1.25); s.show("big"); } },
          { by: "madhavi", say: "And if it grows every day, what happens next month?", gap: 0.8, do: (s) => { s.hide("big"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "Then it only stops later. Hm. When did I weigh my suitcase? At noon!", gap: 0.8, do: (s) => { s.cam(420, 210, 1.12); s.show("noon"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(23, 50, "23:50, and the basket program stops at midnight"),
        lines: [
          { say: "Now you. Nobody knows yet what fills the memory. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Double the limit, and go to sleep" },
            { l: "B", t: "Take the limit away" },
            { l: "C", t: "Look for the work that starts at midnight, and measure the highest point" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Maybe it helps, maybe it only stops later. And you pay more. C is better: look at what happens at midnight.",
            B: "Then one program can fill the whole machine, and all its neighbours fall too. C is better: look at what happens at midnight.",
            C: "Good choice! The same time every night means planned work. Now you can repair the cause, and set the right limit." } },
        ] },
      { name: "The cause", draw: (d) => bedroom(d, `${d.wallClock(150, 190, 0, 0)}<g transform="translate(320 260)"><rect x="-108" y="-50" width="216" height="54" fill="#4a3022"/>${shell}</g>${d.g("old", 320, 256, pile(["#8d86a8", "#a08b7a", "#7f8f86"]))}${d.g("new", 540, 320, pile(["#f2bb3f", "#7fb2c9", "#e58a5a", "#b9dba8"]), { c: "slow" })}${d.g("lid", 320, 214, lid)}${d.g("bars", 0, 0, `<rect x="100" y="34" width="440" height="176" rx="16" fill="#1d3550"/>${d.bars("bb", 126, 66, 380, [["Before", 40, "40,000", "#8fc1ff"], ["Now", 310, "310,000", "#ffd166"]], { c: "" })}`, { c: "h" })}${d.g("graph", 0, 0, `<rect x="90" y="36" width="460" height="220" rx="16" fill="#1d3550"/><path d="M114 98H526" stroke="#ff9f86" stroke-width="4" stroke-dasharray="10 8"/>${d.text(140, 86, "Limit", { size: 19, fill: "#ffc4b8" })}<path d="M130 210H300L318 66L336 210H510" fill="none" stroke="#ffd54a" stroke-width="5" stroke-linejoin="round"/><circle cx="210" cy="210" r="10" fill="#7df0a8"/><circle cx="430" cy="210" r="10" fill="#7df0a8"/>${d.text(210, 240, "Look", { size: 18, fill: "#fff" })}${d.text(430, 240, "Look", { size: 18, fill: "#fff" })}`, { c: "h" })}${d.rule("The graph looks sometimes.", "The limit looks always.")}`),
        lines: [
          { say: "At midnight, the new rules go in. But the old ones are still inside!", gap: 0.4, do: (s) => { s.move("new", -220, -100, 0.95); s.move("lid", 0, -50); } },
          { say: "And the rules grew, from forty thousand to three hundred and ten thousand.", cap: "And the rules grew, from 40,000 to 310,000.", gap: 0.4, do: (s) => { s.show("bars"); } },
          { say: "The jump takes a few seconds. The graph looks once a minute.", gap: 0.4, do: (s) => { s.hide("bars"); s.show("graph"); } },
          { say: "The graph looks sometimes. The limit looks always.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(sys, lines.slice(0, 3), `${d.wire("w2", 424, 302, 524, 188)}${d.who("chitralekha", 56, 322, 0.75)}${d.sign("lim", 466, 70, "Limited", { size: 20, fill: "#ffd54a" })}${slip(d, "o0", 500, 222, "#b9b6b0")}${slip(d, "o1", 540, 222, "#b9b6b0")}${slip(d, "n0", 396, 222, "#ffe9a8")}${slip(d, "n1", 436, 222, "#ffe9a8")}${card2(d, "bef", 232, 250, "Before: 512,", "the default", "#a03a2a")}${card2(d, "aft", 508, 250, "Now: 768,", "measured", "#1f7a4a")}${d.node("al", 396, 334, "Alarm", { icon: "🔔", w: 118, c: "h" })}${d.sign("pct", 208, 334, "85% for 2 minutes", { size: 19, fill: "#ffd54a" })}${d.sign("price", 310, 250, ["The price: memory", "reserved all day"], { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "Now the store for rules has a limit. And new rules go in step by step.", gap: 0.4, do: (s) => { s.show("lim", "o0", "o1", "n0", "n1"); s.hide("o0"); s.move("o1", 40, 20); s.move("n0", 104, 0); s.go("ru", "me", { t: "rules" }); } },
          { say: "The memory limit now comes from the highest point that she measured.", cap: "The memory limit now comes from the highest point that she measured.", gap: 0.4, do: (s) => { s.hide("o1", "n0", "n1"); s.show("bef", "aft"); } },
          { say: "And an alarm rings when memory is nearly full, not when the average is high.", gap: 0.4, do: (s) => { s.hide("bef", "aft"); s.hide("gr"); s.show("al", "pct"); } },
          { say: "The price: this memory is reserved all day, also when it's quiet.", gap: 0.4, do: (s) => { s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["A short jump hides between looks."], "Find the work. Limit it. Measure the peak.", "Weigh it after packing", `<circle cx="112" cy="84" r="34" fill="#f1cf6a"/><circle cx="126" cy="74" r="30" fill="#f6e7cf"/>${suitcase(d, 108, 228, 0.66)}<path d="M20 286H196V300H20Z" fill="#8793a0"/><rect x="34" y="300" width="148" height="46" rx="10" fill="#aab4bf"/><circle cx="108" cy="323" r="18" fill="#fff"/>${d.g("tick", 108, 323, `<circle r="18" fill="#35c46a"/><path d="M-9 0l6 7l12 -13" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "A short jump can hide between two looks.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So find the planned work, limit it, and measure the highest point.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And please weigh your suitcase after you pack it!", gap: 0.8, do: (s) => { s.show("l3", "tick"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
