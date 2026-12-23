/* The film of Chapter 26 of the AI Chronicles: eleven thousand hours, and nobody can find one */
(() => {
  const T = window.LabFilm.people({
    nirupama: ["w66", "Nirupama, head of the approval desk", { style: "knot", hair: "#2a211d", glasses: true, bindi: true, cloth: "#2f5d8c", shawl: "#7fa6cf", skin: "#bd8050" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const slip = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-12" y="-9" width="24" height="18" rx="2" fill="#fffdf6" stroke="#b9a87a"/><path d="M-7 -3h14M-7 3h9" stroke="#b0a78e" stroke-width="2"/></g>`;
  const jar = (d, x, y, s = 1, papers = "") => d.g("jar", x, y, `<rect x="-58" y="-58" width="116" height="120" rx="26" fill="#cfe8f5aa" stroke="#6f93a8" stroke-width="5"/><rect x="-44" y="-78" width="88" height="22" rx="6" fill="#b5623c"/><path d="M-40 -36v66" stroke="#fff9" stroke-width="7" stroke-linecap="round"/>${papers}`, { s });
  const folder = (x, y, w = 80) => `<path d="M${x} ${y}h${w * 0.4}l7 -9h${w * 0.25}v9h${w * 0.35 - 7}v18h${-w}z" fill="#a9713f" stroke="#6f4526" stroke-width="2"/>`;
  const umbrella = `<path d="M-78 0H70" stroke="#3a2c24" stroke-width="7" stroke-linecap="round"/><path d="M-60 0Q-6 -26 48 0Q-6 22 -60 0Z" fill="#2f5d5a"/><path d="M70 0q16 0 12 16" stroke="#3a2c24" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  const flow = (d, c, extra = "") => d.system({ customer: [1, 2, "Customer", "", c], adviser: [2, 2, "Adviser", "", c], tray: [3, 2, "Tray", "", c], desk: [3, 4, "Approval desk", "", c], offer: [4, 4, "Offer", "", c] },
    ["customer>adviser", "adviser>tray", "tray>desk", "desk>offer"], extra);
  const hut = (x, y, door) => `<g transform="translate(${x} ${y})"><rect x="-54" y="-70" width="108" height="100" fill="#f3d9a4"/><path d="M-66 -68L0 -118L66 -68Z" fill="#a8433a"/><rect x="-18" y="-26" width="36" height="56" rx="6" fill="${door}"/></g>`;

  window.LabFilm.films["aic-c26"] = { title: "Eleven thousand hours, and nobody can find one", cast: { ...T },
    scenes: [
      { name: "The empty jar", draw: (d) => `<rect width="640" height="400" fill="#3a2f4e"/><rect x="400" y="40" width="200" height="190" rx="8" fill="#17213f"/><g fill="#ffd98a">${[[420, 180], [448, 196], [480, 160], [522, 188], [556, 168], [578, 196], [504, 204]].map(([x, y]) => `<rect x="${x}" y="${y}" width="11" height="14"/>`).join("")}</g><path d="M500 40V230M400 135H600" stroke="#7a5536" stroke-width="7"/>
          <circle cx="90" cy="150" r="120" fill="#ffd98a22"/><path d="M60 300V180M60 180L40 140H104L88 180" stroke="#8a6a2a" stroke-width="8" fill="#eaa624"/>${d.table(300)}
          ${jar(d, 300, 238)}<path d="M380 298L456 276" stroke="#e8a33d" stroke-width="9" stroke-linecap="round"/>${slip(440, 322, 1.6)}${slip(496, 336, 1.6)}
          ${d.sign("saved", 250, 116, "11,000 hours saved!", { size: 28, fill: "#ffd54a" })}
          ${d.text(320, 46, "Eleven thousand hours,", { size: 32, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 88, "and nobody can find one", { size: 30, w: 800, fill: "#ffd54a", id: "t2" })}`,
        lines: [
          { say: "An assistant saves a travel company eleven thousand hours a month. But where are they?", cap: "An assistant saves a travel company 11,000 hours a month. But where are they?", gap: 0.9, do: (s) => { s.hide("t1", "t2"); s.show("saved"); s.cam(300, 210, 1.2); } },
        ] },
      { name: "The happy report", draw: (d) => `${room(d)}${d.who("vaidehi", 130, 262, 1.25)}${d.who("kamlesh", 510, 262, 1.25)}${d.table()}
          ${d.g("report", 235, 340, `<rect x="-66" y="-52" width="132" height="92" rx="8" fill="#fffdf6" stroke="#eaa624" stroke-width="5"/>${d.text(0, 0, "11,000", { size: 32, w: 800 })}${d.text(0, 26, "hours", { size: 18, w: 700 })}`)}
          ${d.g("sheet", 460, 334, `<rect x="-44" y="-46" width="88" height="110" rx="4" fill="#fff" stroke="#b9a87a"/><path d="M-32 -30h64M-32 -14h50M-32 2h64M-32 18h40" stroke="#b0a78e" stroke-width="4"/>`)}
          ${d.g("clock", 320, 100, `${d.wallClock(0, 0, 19, 50, 1.4)}${d.text(0, 70, "19:50", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.g("jarbox", 320, 270, "", { c: "h" })}${jar(d, 320, -200, 0.8, d.g("drop", 0, -130, slip(0, 0, 1.4), { c: "h" }))}
          ${d.g("cmp", 0, 0, `<rect width="640" height="400" fill="#e3ebe6"/>${d.bars("b", 50, 140, 240, [["Before: 52 min", 52, "52 min", "#ff9f8f"], ["Now: 38 min", 38, "38 min", "#7df0a8"]], { c: "", ink: "#22303c" })}`, { c: "h" })}
          ${d.g("cal", 480, 200, `<rect x="-112" y="-110" width="224" height="200" rx="14" fill="#fffdf6" stroke="#b9a87a" stroke-width="3"/><rect x="-112" y="-110" width="224" height="40" rx="12" fill="#a8433a"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-90 + (k % 3) * 66}" y="${-54 + Math.floor(k / 3) * 58}" width="48" height="44" rx="6" fill="#eee6d2"/>`).join("")}${d.g("days", 0, 0, [0, 1, 2].map((k) => `<rect x="${-90 + k * 66}" y="-54" width="48" height="44" rx="6" fill="#ffd54a"/>`).join(""), { c: "h" })}`, { c: "h" })}
          ${d.sign("same", 480, 340, "3.2 days, as before", { size: 22 })}`,
        lines: [
          { by: "vaidehi", say: "Eleven thousand hours! That's wonderful!", cap: "11,000 hours! That's wonderful!", gap: 0.8, do: (s) => s.cam(190, 250, 1.35) },
          { by: "kamlesh", say: "That's the work of more than sixty people. May I see one hour? Only one.", cap: "That's the work of more than 60 people. May I see one hour? Only one.", gap: 0.8, do: (s) => { s.hide("report"); s.cam(450, 250, 1.35); } },
          { say: "The profit is the same. People still go home at ten to eight.", cap: "The profit is the same. People still go home at 19:50.", gap: 0.8, do: (s) => { s.cam(); s.show("clock"); } },
          { by: "kamlesh", say: "Then let's collect them. If you save some minutes, write down what you did with them.", gap: 0.8, do: (s) => { s.hide("clock"); s.move("jar", 0, 610); s.show("drop"); s.move("drop", 0, 150); } },
          { say: "Before, writing one offer took fifty-two minutes. With Saarthi, the assistant, it takes thirty-eight.", cap: "Before, writing one offer took 52 minutes. With Saarthi, the assistant, it takes 38.", gap: 0.8, do: (s) => { s.hide("jar", "report", "sheet", "vaidehi", "kamlesh"); s.show("cmp"); } },
          { say: "But the customer still waits three days. So where do the minutes go?", gap: 1, do: (s) => s.show("cal", "days", "same") },
        ] },
      { name: "How an offer is made", draw: (d) => flow(d, { c: "h" }),
        lines: [
          { say: "A customer asks for a trip. An adviser writes the offer, with Saarthi's help.", do: (s) => { s.show("customer", "adviser"); s.go("customer", "adviser", { t: "a trip", wait: 900 }); } },
          { say: "Then one desk checks every price, and the offer goes out.", gap: 0.8, do: (s) => { s.show("tray", "desk", "offer"); s.send([[244, 158], [396, 158], [396, 334], [548, 334]], { t: "price", fill: "#c9f2d6", wait: 900, ms: 1100 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["sahadev", "vaidehi", "abhimanyu", "indrani"], { tea: false, extra: `
          ${d.g("chair", 46, 336, `<path d="M-30 -130V40M30 -40V40M-30 -40H30" stroke="#8a5a33" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M-30 -122H-6" stroke="#8a5a33" stroke-width="11" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("gold", 320, 84, `<rect x="-112" y="-36" width="224" height="70" rx="14" fill="#eaa624" stroke="#a9741a" stroke-width="4"/>${d.text(0, 8, "Bigger licence", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.g("dinner", 320, 360, [-150, -50, 50, 150].map((x) => `<g transform="translate(${x} 0)"><rect x="-30" y="-14" width="60" height="34" rx="7" fill="#c9ced6"/><rect x="-32" y="-22" width="64" height="11" rx="4" fill="#8d99a6"/></g>`).join(""), { c: "h" })}` }),
        lines: [
          { by: "sahadev", say: "Maybe the students don't come to class. Who really uses it?", gap: 0.8, do: (s) => { s.show("chair"); s.cam(170, 220, 1.3); } },
          { by: "vaidehi", say: "Let's buy the bigger licence, and train everybody!", gap: 0.8, do: (s) => { s.cam(); s.show("gold"); } },
          { by: "abhimanyu", say: "But why do we count hours? Who wanted hours?", gap: 0.9, do: (s) => { s.hide("gold"); s.cam(390, 210, 1.3); } },
          { by: "indrani", say: "Nobody. We want happy travellers, and fewer dinners at the desk.", gap: 0.8, do: (s) => { s.show("dinner"); s.cam(390, 250, 1.15); } },
        ] },
      { name: "The man with the umbrella", draw: (d) => `${room(d)}
          <rect data-id="dusk" class="h" width="640" height="250" fill="#3a2f6eaa"/>
          ${d.who("nirupama", 150, 262, 1.2)}${d.table()}
          <path d="M466 390V300M560 390V330M466 330H560" stroke="#8a5a33" stroke-width="11" fill="none" stroke-linecap="round"/>
          ${d.who("fufa", 520, 258, 1.2)}
          ${d.g("tray", 330, 296, `<path d="M-74 -96V30H74V-96" stroke="#7a4b2a" stroke-width="9" fill="none"/>${[0, 1, 2, 3].map((k) => folder(-46, -76 + k * 27, 92)).join("")}`)}
          ${d.g("mine", 330, 269, `${folder(-46, 0, 92).replace("#a9713f", "#d2a45a")}`)}
          ${d.g("umb", 520, 330, umbrella)}
          ${d.g("watch", 434, 268, `<circle r="26" fill="#fffaf0" stroke="#8d99a6" stroke-width="7"/><path d="M0 0V-17M0 0L12 6" stroke="#333" stroke-width="3.5" stroke-linecap="round"/><path d="M0 -32v-10" stroke="#8d99a6" stroke-width="8"/>`, { c: "h" })}
          ${d.sign("checked", 320, 60, "Checked: 6 minutes", { size: 24, fill: "#d6f3df" })}${d.sign("lay", 320, 118, "Lay there: 3 days", { size: 24, fill: "#ffd54a" })}`,
        lines: [
          { say: "Meanwhile, a customer does his own research.", gap: 0.8, do: (s) => s.cam(480, 230, 1.4) },
          { by: "fufa", say: "The machine writes the letter in four minutes, you said. So where's my letter?", cap: "The machine writes the letter in 4 minutes, you said. So where's my letter?", gap: 0.8, do: (s) => { s.show("watch"); s.cam(400, 240, 1.35); s.on("mine", "hot"); } },
          { say: "He sits beside the tray, until Thursday.", gap: 0.9, do: (s) => { s.cam(); s.show("dusk"); } },
          { by: "fufa", say: "Six minutes, a lady checked it. Nearly three days, it lay there. I saw it!", cap: "6 minutes, a lady checked it. Nearly 3 days, it lay there. I saw it!", gap: 0.9, do: (s) => { s.hide("dusk"); s.show("checked", "lay"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 30, "Day 1, and the board gives you 30 days"),
        lines: [
          { say: "Now you. The board wants to see what this is worth. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Buy the better licence, train all 640 people, and count the hours again" },
            { l: "B", t: "Stop everything now" },
            { l: "C", t: "Find the slowest step, change it in some offices, and compare with the others" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "More drafts, and more folders in the tray. C is better: find the slowest step, and test a change.",
            B: "It saves money. But you'd decide without knowing. C is better: find the slowest step, and test a change.",
            C: "Good choice! The test may also say that Saarthi is worth nothing. That's fair." } },
        ] },
      { name: "The cause", draw: (d) => d.system({ customer: [1, 2, "Customer"], adviser: [2, 2, "Adviser"], tray: [3, 2, "Tray"], desk: [3, 4, "Approval desk", "", { w: 200, h: 80 }], offer: [4.2, 4, "Offer"] },
          ["customer>adviser", "adviser>tray", "tray>desk", "desk>offer"],
          `${d.g("pile", 396, 130, [0, 1].map((k) => folder(-40, -14 - k * 20)).join(""))}${d.g("more", 396, 90, [0, 1, 2].map((k) => folder(-40, -14 - k * 20)).join(""), { c: "h" })}
          ${d.sign("cap", 180, 300, "450 a day", { size: 30, fill: "#ffd54a" })}${d.rule("Saved minutes aren't enough.", "Open the slowest step first.")}`),
        lines: [
          { say: "The desk can check four hundred and fifty offers a day. No more.", cap: "The desk can check 450 offers a day. No more.", gap: 0.8, do: (s) => { s.show("cap"); [600, 2200].forEach((w) => s.send([[396, 158], [396, 334], [548, 334]], { t: "folder", fill: "#d2a45a", wait: w, ms: 1100 })); } },
          { say: "Faster writing only makes the pile before it higher.", gap: 0.9, do: (s) => { s.show("more"); [200, 700, 1200].forEach((w) => s.send([[244, 158], [396, 100]], { t: "folder", fill: "#d2a45a", wait: w, ms: 700 })); } },
          { say: "Saving minutes isn't enough. First, open the slowest step.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ customer: [1, 2, "Customer"], adviser: [2, 2, "Adviser"], tray: [3, 2, "Tray"], desk: [3, 4, "Approval desk"], offer: [4, 4, "Offer"] },
          ["customer>adviser", "adviser>tray", "tray>desk", "desk>offer"],
          `${d.g("way", 0, 0, `<path d="M458 158H548V306" stroke="#5fd48a" stroke-width="9" fill="none" stroke-linecap="round"/>`)}${d.g("rules", 548, 232, `<rect x="-55" y="-24" width="110" height="46" rx="10" fill="#ffd54a"/>${d.text(0, 7, "5 rules", { size: 22, w: 800 })}`)}`)}
          ${d.who("nirupama", 110, 340, 0.85)}
          ${d.g("towns", 0, 0, `${d.room("#efe6da", "#cdb89d")}${hut(92, 260, "#35a86a")}${hut(244, 260, "#35a86a")}${hut(396, 260, "#8d99a6")}${hut(548, 260, "#8d99a6")}${d.text(168, 340, "change", { size: 24, w: 800 })}${d.text(472, 340, "as before", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263ff7"/>${d.bars("b", 100, 90, 420, [["Before: 3.2 days", 32, "3.2 days", "#ff9f8f"], ["Now: 0.4 days", 4, "0.4 days", "#7df0a8"]], { c: "" })}<rect x="140" y="260" width="360" height="56" rx="12" fill="#ffd54a"/>${d.text(320, 297, "Home 50 minutes earlier", { size: 25, w: 800 })}`, { c: "h" })}
          ${d.sign("price", 320, 200, "1 in 20 is checked later", { size: 30, fill: "#ffd54a" })}`,
        lines: [
          { by: "nirupama", say: "Five simple rules can check the easy offers. We look at the hard ones.", cap: "5 simple rules can check the easy offers. We look at the hard ones.", gap: 0.8, do: (s) => { s.send([[396, 158], [548, 158], [548, 334]], { t: "easy", fill: "#c9f2d6", wait: 600, ms: 1200 }); s.send([[396, 158], [396, 334]], { t: "hard", fill: "#ffc1b8", wait: 2600, ms: 1100 }); } },
          { say: "Two offices change, and two don't. That's a fair comparison.", cap: "2 offices change, and 2 don't. That's a fair comparison.", gap: 0.8, do: (s) => { s.hide("customer", "adviser", "tray", "desk", "offer", "way", "rules", "nirupama"); s.show("towns"); } },
          { say: "Offers now leave after less than half a day. And people go home fifty minutes earlier.", cap: "Offers now leave after 0.4 days. And people go home 50 minutes earlier.", gap: 0.8, do: (s) => { s.hide("towns"); s.show("cmp"); } },
          { say: "The price: some offers pass without a person. So one in twenty is still checked later.", cap: "The price: some offers pass without a person. So 1 in 20 is still checked later.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Count what gets better.", "Sit beside the thing that waits.", "One daughter, still awake.", `
          ${d.g("up", 104, 250, slip(0, 0, 3), { c: "h" })}
          ${jar(d, 104, 260, 1, slip(-18, 34, 1.4) + slip(16, 44, 1.4) + slip(2, 20, 1.4))}
          ${d.g("umb", 140, 268, `<g transform="rotate(-68)">${umbrella}</g>`)}`),
        lines: [
          { by: "sulochana", say: "Don't count minutes. Count what gets better.", gap: 0.7, do: (s) => s.show("l1") },
          { by: "fufa", say: "And if something waits, sit beside it!", gap: 0.8, do: (s) => { s.show("l2"); s.move("umb", 10, -10); } },
          { by: "kamlesh", say: "Here's the last paper from the jar. \"Went home at six. My daughter was still awake.\"", cap: "Here's the last paper from the jar. \"Went home at 6. My daughter was still awake.\"", gap: 1, do: (s) => { s.show("up", "l3"); s.move("up", 0, -130); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
