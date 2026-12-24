/* The film of the serverless talk: the laptop that fell asleep at work */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "", o = {}) => d.room("#f0e3dc", "#cfae9f", { ...o, extra });
  const env = (x, y, fill, half) => `<g transform="translate(${x} ${y})"><rect x="-23" y="-16" width="46" height="32" rx="3" fill="${fill}" stroke="#0004"/>${half ? `<path d="M0 -16H20Q23 -16 23 -13V13Q23 16 20 16H0Z" fill="#b9bfc7"/>` : ""}<path d="M-23 -15L0 2L23 -15" fill="none" stroke="#0005" stroke-width="2"/></g>`;
  const zed = (d) => d.text(0, 0, "z", { size: 34, w: 800, fill: "#9cc7ff" });
  const lap = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-112 14H112L96 -2H-96Z" fill="#8a96a5"/><path d="M-94 -2L-86 -44H86L94 -2Z" fill="#39434f"/><path d="M-70 -8L-64 -36H64L70 -8Z" fill="#20303f"/></g>`;
  const lampC = (x) => `<path d="M${x} 0V40" stroke="#4a4240" stroke-width="3"/><path d="M${x - 22} 58Q${x - 20} 38 ${x} 38Q${x + 20} 38 ${x + 22} 58Z" fill="#4a4240"/><circle cx="${x}" cy="28" r="5" fill="#8793a0"/>`;
  const light = (d, k, x) => d.g("l" + k, 0, 0, `<path d="M${x - 18} 58L${x - 52} 330H${x + 52}L${x + 18} 58Z" fill="#ffe9b0" fill-opacity=".38"/><ellipse cx="${x}" cy="58" rx="20" ry="7" fill="#fff1cf"/>`, { c: "h" });
  const man = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-8 30V58M8 30V58" stroke="#2c3440" stroke-width="7" stroke-linecap="round"/><path d="M-16 32Q-18 -4 0 -4Q18 -4 16 32Z" fill="${c}"/><circle cy="-17" r="12" fill="#b97a4b"/><path d="M-12 -20Q0 -38 12 -20Q0 -26 -12 -20Z" fill="#1f1b1a"/></g>`;
  const COL = ["#c2572b", "#2a6f97", "#7a3fa0", "#2f8f6b", "#b0812f"];
  const LX = [160, 260, 360, 460, 560];
  const corridor = (d) => `<rect width="640" height="400" fill="#4b4660"/><path d="M0 290H640V400H0Z" fill="#6b5a6e"/><rect x="22" y="112" width="74" height="182" rx="4" fill="#8a5a35"/><circle cx="82" cy="208" r="5" fill="#ffd54a"/>${LX.map((x, k) => light(d, k, x)).join("")}${LX.map(lampC).join("")}`;
  const nodes = (d, c) => `${d.grid()}${d.wire("a", 142, 200, 224, 200, c)}${d.wire("b", 376, 200, 440, 200, c)}${d.node("list", 80, 200, "List", { icon: "📋", c })}
    ${d.node("pp", 536, 200, "Payment partner", { w: 192, c })}`;

  window.LabFilm.films["arch-serverless"] = { title: "The laptop that fell asleep at work", cast: { ...T },
    scenes: [
      { name: "The night shift", draw: (d) => `<rect width="640" height="400" fill="#232a4d"/><rect x="442" y="40" width="140" height="128" rx="6" fill="#141a36" stroke="#6b5a50" stroke-width="8"/><circle cx="516" cy="94" r="26" fill="#ffe9b0"/><circle cx="503" cy="86" r="23" fill="#141a36"/>
          <path d="M0 300H640V400H0Z" fill="#6b4a32"/>${d.g("lap", 290, 290, `<path d="M-128 24H128L110 4H-110Z" fill="#8a96a5"/><path d="M-106 4L-92 -74H92L106 4Z" fill="#39434f"/><path d="M-86 -2L-76 -64H76L86 -2Z" fill="#35536f"/>`)}
          <path d="M468 262h44l-5 46h-34z" fill="#e8eef7"/><path d="M512 272q22 4 -2 24" stroke="#e8eef7" stroke-width="6" fill="none"/>`,
        lines: [{ say: "Nine thousand people wait for their money. And their only helper is getting tired.", cap: "9,000 people wait for their money. And their only helper is getting tired.", gap: 0.8 }] },
      { name: "Twenty to seven", draw: (d) => `${d.room("#d8d5d8", "#b3a6a6", { sky: "#8a97a8", extra: `<g stroke="#dfe8f5" stroke-width="2" stroke-linecap="round">${Array.from({ length: 14 }, (_, k) => `<path d="M${506 + (k * 37) % 100} ${30 + (k * 29) % 78}l-4 11"/>`).join("")}</g>
          ${d.g("poster", 410, 112, `<rect x="-62" y="-62" width="124" height="128" rx="6" fill="#7a3fa0"/><circle cy="-24" r="22" fill="#ffd54a"/><g transform="rotate(-10)"><rect x="-66" y="10" width="132" height="30" fill="#fffdf6"/>${d.text(0, 32, "Cancelled", { size: 21, w: 800, fill: "#c23b3b" })}</g>`, { c: "h" })}` })}
          ${d.who("ganesh", 92, 268, 1.15)}${d.table()}
          ${d.g("lap", 340, 296, `<rect x="-132" y="-86" width="264" height="132" rx="10" fill="#39434f"/><rect x="-124" y="-78" width="248" height="116" rx="4" fill="#20303f"/><path d="M-150 44H150L140 60H-140Z" fill="#8a96a5"/>
            ${d.g("scr", 0, -20, `${d.text(0, 0, "Order 4,112 of 9,000", { size: 21, w: 800, fill: "#7df0a8" })}<rect x="-8" y="18" width="16" height="22" fill="#7df0a8"/>`, { c: "h" })}
            ${d.g("lid", 0, -20, `<rect x="-124" y="-58" width="248" height="116" rx="4" fill="#0b121c" fill-opacity=".6"/>`, { c: "h" })}`)}
          ${d.g("z", 486, 196, zed(d), { c: "h" })}`,
        lines: [
          { say: "A storm has closed a concert hall. Every fan gets the money back.", do: (s) => { s.cam(); s.show("poster"); } },
          { say: "Amit wrote a small program for it. It worked on his laptop all night.", do: (s) => { s.cam(300, 230, 1.1); s.show("scr"); } },
          { by: "ganesh", say: "“Refunding order four thousand one hundred and twelve.” And then nothing. My laptop went to sleep.", cap: "“Refunding order 4,112.” And then nothing. My laptop went to sleep.", gap: 0.8, do: (s) => { s.cam(290, 240, 1.15); s.show("scr"); } },
          { by: "ganesh", say: "I went to sleep, too. But I told it to stay awake!", gap: 0.9, do: (s) => { s.cam(); s.hide("scr"); s.show("lid", "z"); s.move("z", 14, -26, 1.2); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 310H640V400H0Z" fill="#cfae9f"/>
          ${[0, 1, 2, 3].map((k) => d.g("e" + k, 56 + k * 66, 200, env(0, 0, "#8fd3a5"))).join("")}${d.g("half", 320, 200, env(0, 0, "#8fd3a5", true))}${[0, 1, 2, 3].map((k) => env(386 + k * 66, 200, "#b9bfc7")).join("")}
          ${d.sign("ok", 160, 100, "The list: correct", { size: 24 })}
          ${d.g("qm", 320, 154, d.text(0, 0, "?", { size: 46, w: 800, fill: "#a6583c" }), { c: "h" })}`,
        lines: [
          { say: "The program was right. So was the list.", do: (s) => { s.show("ok"); [0, 1, 2, 3].forEach((k) => setTimeout(() => s.move("e" + k, 0, -10), 500 + k * 400)); } },
          { say: "But who has the money back, and who hasn't? Nobody can say.", gap: 0.9, do: (s) => { s.hide("ok"); s.show("qm"); s.cam(320, 190, 1.1); } },
        ] },
      { name: "How it works", draw: (d) => `${nodes(d, "h")}
          ${d.g("lap", 300, 200, `<rect x="-76" y="-54" width="152" height="108" rx="14" fill="#f4f7fb"/>${d.text(0, -20, "💻 Laptop", { size: 22, w: 800, fill: "#1f2f45" })}${d.g("note", 0, 22, `<rect x="-36" y="-18" width="72" height="34" rx="4" fill="#ffe27a"/>${d.text(0, 6, "4,112", { size: 19, w: 800 })}`, { c: "h" })}`, { c: "h" })}`,
        lines: [
          { say: "The laptop takes one order after the other from the list.", do: (s) => { s.show("list", "a", "lap"); s.send([[80, 200], [300, 200]], { t: "order", wait: 900, ms: 1400 }); } },
          { say: "For each one, it asks the payment partner to send the money back.", do: (s) => { s.show("pp", "b"); [900, 1700, 2500].forEach((w) => s.send([[300, 200], [536, 200]], { t: "refund", wait: w, ms: 1000 })); } },
          { say: "Where it is in the list, only the laptop knows.", gap: 0.9, do: (s) => { s.show("note"); s.on("lap", "hop"); setTimeout(() => { s.on("lap", "dead"); s.hide("note"); }, 2600); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `<rect x="126" y="14" width="346" height="100" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>
          ${d.g("sk", 300, 64, [-90, -30, 30, 90].map((x) => env(x, 0, "#b9bfc7")).join(""))}
          ${d.g("cal", 300, 64, `${Array.from({ length: 28 }, (_, k) => `<rect x="${-98 + (k % 7) * 29}" y="${-40 + Math.floor(k / 7) * 21}" width="23" height="16" rx="3" fill="#d9d4cc"/>`).join("")}`, { c: "h" })}
          ${d.g("busy", 300, 64, `<rect x="-40" y="-19" width="23" height="16" rx="3" fill="#f08c2e"/><rect x="47" y="2" width="23" height="16" rx="3" fill="#f08c2e"/>`, { c: "h" })}`), ["pournima", "ganesh", "rajendra", "sudhir"],
          { tea: false, extra: `${d.g("mine", 244, 352, `${lap(d, 0, 0, 0.6)}<path d="M38 -46h34l-5 36h-24z" fill="#fff" stroke="#0005"/><path d="M41 -38h28l-1 8h-26z" fill="#a85f2c"/>`, { c: "h" })}
          ${d.g("server", 92, 340, `<rect x="-32" y="-52" width="64" height="90" rx="8" fill="#46586a"/><path d="M-20 -34h40M-20 -16h40M-20 2h40" stroke="#2c3947" stroke-width="5"/><circle cx="18" cy="24" r="5" fill="#7df0a8"/>`, { c: "h" })}
          ${d.g("phone", 396, 352, `<rect x="-17" y="-34" width="34" height="56" rx="7" fill="#23282f"/><rect x="-12" y="-27" width="24" height="39" rx="3" fill="#cfe6ff"/>`, { c: "h" })}
          ${d.g("pillow", 396, 360, `<path d="M-46 -20Q0 -34 46 -20Q56 0 46 20Q0 30 -46 20Q-56 0 -46 -20Z" fill="#c9b6d6" stroke="#8a6aa0" stroke-width="3"/>`, { c: "h" })}` }),
        lines: [
          { by: "ganesh", say: "I could buy a laptop that never sleeps.", do: (s) => { s.show("mine"); s.cam(290, 240, 1.15); } },
          { by: "pournima", say: "Or a server only for such jobs?", do: (s) => { s.hide("mine"); s.show("server"); s.cam(260, 230, 1.15); } },
          { by: "sudhir", say: "How often would it have work?", do: (s) => { s.hide("sk"); s.show("cal"); s.cam(); } },
          { by: "pournima", say: "A few hours a month.", gap: 0.8, do: (s) => { s.show("busy"); s.cam(300, 170, 1.2); } },
          { by: "rajendra", say: "And when it stops at night, it rings me. I'd like a job that remembers.", gap: 0.9, do: (s) => { s.hide("server"); s.show("phone"); s.cam(350, 240, 1.15); setTimeout(() => s.show("pillow"), 1800); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(6, 40, "6:40, and at 9:00 finance asks"),
        lines: [
          { say: "Now you. The next show will be cancelled one day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Run the program on a strong server that's always on" },
            { l: "B", t: "Start the list again from the beginning" },
            { l: "C", t: "A job that wakes up when needed, and writes down each step" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It doesn't sleep. But you pay for it all month, and after a crash nobody knows the place. C is better: it remembers.",
            B: "Then you ask for thousands of refunds twice, and finance must check them all. C is better: it goes on from the last step.",
            C: "Good choice! It costs nothing while it sleeps. And after a crash, it knows where to go on." } },
        ] },
      { name: "The corridor", draw: (d) => `${corridor(d)}
          ${d.g("one", 60, 250, man(0, 0, "#c2572b", 1.2), { c: "h" })}
          ${d.g("crowd", 0, 0, [170, 250, 330, 410, 500, 580].map((x, k) => man(x, 286 + (k % 2) * 30, COL[k % 5], 1.1)).join(""), { c: "h" })}
          ${d.g("care", 540, 190, `<rect x="-50" y="-52" width="100" height="104" rx="6" fill="#ffe2a0" stroke="#7a4b2a" stroke-width="7"/>${man(-10, 2, "#2f7f7c", 0.8)}<rect x="10" y="18" width="30" height="20" rx="3" fill="#c23b3b"/><path d="M18 18v-7h14v7" stroke="#7a2424" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("less", 540, 108, "Serverless", { size: 22 })}
          ${d.g("book", 320, 262, `<path d="M-130 -76Q-66 -90 0 -76Q66 -90 130 -76V76Q66 62 0 76Q-66 62 -130 76Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M0 -76V76" stroke="#d9c9a8" stroke-width="3"/>${["Asked", "Paid back", "Fan told"].map((t, k) => `${d.text(-112, -32 + k * 40, t, { size: 21, w: 700, a: "start" })}<path d="M36 ${-40 + k * 40}l9 10l18 -20" stroke="#2f8f6b" stroke-width="6" fill="none" stroke-linecap="round"/>`).join("")}`, { c: "h" })}
          ${d.rule("Wake up for the work.", "Remember each step.")}`,
        lines: [
          { say: "Do you know these lights? Nobody presses a switch.", do: (s) => { s.show("one"); s.move("one", 300, 0); [0, 1, 2].forEach((k) => setTimeout(() => s.show("l" + k), 500 + k * 700)); } },
          { by: "sudhir", say: "A crowd comes, and all lamps are on. Nobody's there, and they're off.", do: (s) => { s.hide("one"); s.show("crowd", "l0", "l1", "l2", "l3", "l4"); setTimeout(() => { s.hide("crowd"); [0, 1, 2, 3, 4].forEach((k) => setTimeout(() => s.hide("l" + k), k * 350)); }, 2800); } },
          { say: "That's called serverless. There are servers, but somebody else looks after them.", gap: 0.7, do: (s) => { s.hide("one", "crowd", "l0", "l1", "l2", "l3", "l4"); s.show("care", "less"); } },
          { say: "And our job gets a diary. Every finished step goes in.", do: (s) => s.show("book") },
          { say: "Wake up for the work. Remember each step.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${nodes(d, "")}
          ${d.wire("w", 300, 224, 300, 266, "")}${d.node("job", 300, 200, "Refund job", { w: 150 })}${d.drum("diary", 300, 312, "Diary")}
          ${d.g("copies", 0, 0, [96, 146].map((y) => [228, 282, 336].map((x) => `<rect x="${x}" y="${y}" width="36" height="24" rx="6" fill="#cfe0f5" stroke="#3b6ea5" stroke-width="2"/>`).join("")).join(""), { c: "h" })}
          ${d.sign("b4", 170, 40, "Before: stopped at 4,112", { size: 20, fill: "#ffc4b8" })}${d.sign("now", 470, 40, "Now: 41 minutes", { size: 20, fill: "#c9f2d6" })}
          ${d.g("small", 586, 340, `<path d="M-20 0Q-18 -18 0 -18Q18 -18 20 0Z" fill="#8a96a5"/><ellipse data-id="glow" class="h" cy="3" rx="17" ry="7" fill="#fff1cf"/>`, { c: "h" })}
          ${d.sign("slow", 320, 40, "First start: a little slow", { size: 20 })}`,
        lines: [
          { say: "Now each order has its own small job. Fifty start at a time.", cap: "Now each order has its own small job. 50 start at a time.", do: (s) => { s.show("copies"); [900, 1600, 2300].forEach((w) => s.send([[300, 200], [536, 200]], { t: "refund", wait: w, ms: 1000 })); } },
          { say: "During the night, the platform restarts twice. The jobs read the diary, and go on.", gap: 0.7, do: (s) => { s.show("copies"); s.on("copies", "dead"); setTimeout(() => s.off("copies", "dead"), 1600); s.send([[300, 312], [300, 200]], { t: "✓", fill: "#c9f2d6", wait: 2200, ms: 1200 }); } },
          { say: "All refunds were requested in forty-one minutes. Only twenty-three needed a person.", cap: "All refunds were requested in 41 minutes. Only 23 needed a person.", gap: 0.8, do: (s) => s.show("b4", "now") },
          { say: "The price: after a quiet time, the first start is a little slow. So checkout stays where it is.", do: (s) => { s.hide("b4", "now"); s.show("slow", "small"); setTimeout(() => s.show("glow"), 2000); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Short, now and then:", "serverless"], "Busy all day: always on", "Long jobs need a diary", `
          <path d="M105 80V118" stroke="#4a4240" stroke-width="3"/><path d="M79 140Q81 116 105 116Q129 116 131 140Z" fill="#4a4240"/>
          ${d.g("glow", 105, 142, `<ellipse rx="24" ry="9" fill="#ffd54a"/><path d="M-22 4L-50 100H50L22 4Z" fill="#ffd54a" fill-opacity=".22"/>`)}
          <path d="M28 292Q105 272 182 292Q192 312 182 326Q105 340 28 326Q18 312 28 292Z" fill="#c9b6d6" stroke="#8a6aa0" stroke-width="3"/>
          <path d="M45 290L57 276H153L165 290L153 298H57Z" fill="#46586a"/><path d="M45 290H165L156 300H54Z" fill="#8a96a5"/>
          ${d.g("z", 150, 240, d.text(0, 0, "z", { size: 34, w: 800, fill: "#46698a" }), { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "Short jobs that come now and then? Let them wake up by themselves.", do: (s) => s.show("l1") },
          { by: "rajendra", say: "Busy all day? Then leave the light on.", gap: 0.7, do: (s) => s.show("l2", "l3") },
          { say: "And the laptop? It may sleep now.", gap: 0.9, do: (s) => { s.hide("glow"); s.show("z"); s.move("z", 12, -20, 1.2); } },
          { say: "On the page, three kind lines of code let the fans sleep. And at 22:00, the refund breaks.", do: (s) => s.cam() },
        ] },
    ] };
})();
