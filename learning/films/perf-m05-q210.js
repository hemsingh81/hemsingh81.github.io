/* One interview question as a film: performance, module 5, question 210: twenty-three books for one guest */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const room = (d, extra = "", behind = "", front = "") => `${d.room("#e8e4ee", "#bcaec6")}
      <path d="M520 122h30l-4 -26h-22z" fill="#b9683f"/><path d="M535 98C520 92 514 76 520 68C532 72 536 84 535 98C536 80 546 66 558 68C560 84 548 94 535 98Z" fill="#5f9060"/>
      ${behind}${d.who("madhavi", 150, 262, 1.3)}${d.who("tanay", 490, 262, 1.3)}${extra}${d.table()}${d.cups(208, 410)}${front}`;
  // Tanay's hotel key with its big wooden tag, in his fingers
  const keyShape = `<circle cx="0" cy="-20" r="11" fill="none" stroke="#c9a23a" stroke-width="6"/><path d="M11 -20H46M36 -20v12M45 -20v9" stroke="#c9a23a" stroke-width="6" fill="none"/><path d="M-4 -10l-4 14" stroke="#c9a23a" stroke-width="3"/><rect x="-32" y="2" width="42" height="52" rx="12" fill="#a9754a" stroke="#6d4a30" stroke-width="3"/><circle cx="-11" cy="13" r="5" fill="#6d4a30"/><path d="M-23 30h24M-23 40h24" stroke="#f0d9ae" stroke-width="4" stroke-linecap="round"/>`;
  const key = (d, id = "key") => d.g(id, 432, 292, `${keyShape}<ellipse cx="14" cy="-14" rx="9" ry="12" fill="#b67a4c"/>`);
  const books = (x, y, n, w = 64) => Array.from({ length: n }, (_, k) => `<rect x="${x - w / 2 + ((k * 7) % 11) - 5}" y="${y - (k + 1) * 11}" width="${w}" height="11" rx="2" fill="${["#a6583c", "#3d6f8e", "#4f7a55", "#b0812f", "#7d5a94"][k % 5]}"/><path d="M${x - w / 2 + 8} ${y - k * 11 - 6}h${w - 20}" stroke="#fff6" stroke-width="2"/>`).join("");
  const clerk = (d, x, y, s = 1) => d.person("clerk", x, y, { style: "bob", hair: "#2a211d", cloth: "#7d3f52", skin: "#bd8050", bindi: true, s });
  const lampShade = (x) => `<path d="M${x} 0v52" stroke="#6d4a30" stroke-width="3"/><path d="M${x - 26} 78Q${x} 34 ${x + 26} 78Z" fill="#e3a94f"/><circle cx="${x}" cy="82" r="30" fill="#ffe6a8" opacity=".45"/>`;
  const hall = () => `<rect width="640" height="400" fill="#f0dcc4"/><path d="M0 262H640V400H0Z" fill="#c49a7c"/>${lampShade(150)}${lampShade(330)}${lampShade(560)}
      <path d="M0 24Q80 70 160 24Q240 70 320 24Q400 70 480 24Q560 70 640 24" stroke="#5f9060" stroke-width="5" fill="none"/>${Array.from({ length: 15 }, (_, k) => `<circle cx="${20 + k * 43}" cy="${30 + [6, 20, 16, 4][k % 4]}" r="7" fill="${["#e88a9a", "#f2b84b", "#fff3e0"][k % 3]}"/>`).join("")}`;
  const desk = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="${400 - y}" fill="#8a5a35"/><rect x="${x - 8}" y="${y}" width="${w + 16}" height="14" rx="4" fill="#b98255"/>`;
  const guest = (d, id, x, style, cloth, skin) => `${d.person(id, x, 290, { style, cloth, skin, hair: "#2a211d", s: 0.9 })}<rect x="${x + 22}" y="330" width="52" height="50" rx="7" fill="#5c6f9e"/><path d="M${x + 36} 330v-12h24v12" stroke="#3b4a6b" stroke-width="5" fill="none"/>`;
  const openBook = (x, y, c = "#fffdf6") => `<path d="M${x - 30} ${y - 12}Q${x - 15} ${y - 20} ${x} ${y - 12}V${y + 14}Q${x - 15} ${y + 6} ${x - 30} ${y + 14}ZM${x} ${y - 12}Q${x + 15} ${y - 20} ${x + 30} ${y - 12}V${y + 14}Q${x + 15} ${y + 6} ${x} ${y + 14}Z" fill="${c}" stroke="#8a5a35" stroke-width="3"/><path d="M${x - 22} ${y - 4}h14M${x + 8} ${y - 4}h14" stroke="#a08a70" stroke-width="2.5"/>`;
  const pen = `<g transform="scale(1.8)"><path d="M0 0l6 -14l30 -34l10 9l-30 34z" fill="#3b6ea5"/><path d="M0 0l6 -14l8 7z" fill="#e8c79b"/><ellipse cx="26" cy="-24" rx="11" ry="9" fill="#bd8050"/></g>`;
  const bk = (d, id, y, text, col, extra = "") => d.g(id, 304, y, `<rect x="-92" y="-17" width="184" height="34" rx="4" fill="${col}"/><path d="M-84 -17v34" stroke="#fff6" stroke-width="4"/>${d.text(4, 7, text, { size: 19, w: 800, fill: "#fff" })}${extra}`, { c: "h" });
  const pile = (d, id, x, y, n, c = "h") => d.g(id, x, y, books(0, 0, n, 56), { c });

  window.LabFilm.films["perf-m05-q210"] = { title: "Twenty-three books for one guest", cast: { ...T },
    scenes: [
      { name: "The front desk", draw: (d) => `${hall()}
          ${guest(d, "g1", 66, "side", "#3c6e8a", "#a96b3d")}${guest(d, "g2", 184, "long", "#b0812f", "#c58a5a")}
          ${clerk(d, 396, 252, 1.1)}${desk(330, 290, 300)}
          ${d.g("stack", 540, 290, books(0, 0, 16, 90))}${d.g("open", 390, 284, openBook(0, 0), { c: "h" })}
          ${d.g("t", 270, 78, `<rect x="-170" y="-36" width="340" height="86" rx="14" fill="#fffdf6ee"/>${d.text(0, 0, "Twenty-three books", { size: 30, w: 800, id: "t1" })}${d.text(0, 36, "for one guest", { size: 30, w: 800, fill: "#a4571f" })}`)}`,
        lines: [
          { say: "One guest arrives at a hotel. And the receptionist opens the first of twenty-three books.", cap: "One guest arrives at a hotel. And the receptionist opens the first of 23 books.", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => room(d, "", "", `${key(d)}${d.sign("q", 320, 86, ["Processor: half idle", "Orders: stuck"], { size: 20 })}`),
        lines: [
          { say: "Tanay has an interview today. He still has his hotel key. The queue at the desk was too long.", gap: 0.5 },
          { by: "madhavi", say: "A shop can't save more orders, but its processor is half idle. What's wrong?", gap: 0.8, do: (s) => { s.show("q"); s.look("madhavi", 1.15); } },
          { by: "tanay", say: "Half idle, and still a long queue? That's my hotel!", gap: 0.8, do: (s) => { s.hide("q"); s.look("tanay", 1.25); s.move("key", -12, -38); } },
        ] },
      { name: "The sale", draw: (d) => `${d.room("#f1d9bd", "#c3987a", { sky: "" })}
          <path d="M214 40H360" stroke="#6d4a30" stroke-width="7" stroke-linecap="round"/>${["#3d6f8e", "#a6583c", "#4f7a55"].map((c, k) => `<g transform="translate(${236 + k * 52} 44)"><path d="M0 0v14" stroke="#6d4a30" stroke-width="3"/><path d="M-12 14H12L22 34L16 96H-16L-22 34Z" fill="${c}"/><path d="M0 16v78" stroke="#0003" stroke-width="3"/></g>`).join("")}
          <rect x="390" y="34" width="232" height="150" rx="10" fill="#20303f" stroke="#39434f" stroke-width="8"/>
          ${d.g("sale", 506, 112, d.text(0, 0, "SALE", { size: 40, w: 800, fill: "#ffd54a" }))}
          ${d.g("screen", 506, 110, `<path id="up" d="M-90 54L-30 -6H90" stroke="#7df0a8" stroke-width="6" fill="none" stroke-linejoin="round"/>${d.text(20, -30, "1,800 a second", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.who("chitralekha", 100, 262, 1.2)}
          <path d="M0 326H640V400H0Z" fill="#a8743f"/><path d="M0 326H640" stroke="#fff5" stroke-width="6"/>
          ${d.laptop("lap", 300, 262, `<g data-id="busy" class="h"><rect x="-84" y="-8" width="168" height="30" rx="6" fill="#4d5661"/><rect x="-84" y="-8" width="92" height="30" rx="6" fill="#8fc1ff"/>${d.text(0, -24, "55% busy", { size: 22, w: 800, fill: "#fff" })}</g>`, { s: 0.85 })}
          ${d.g("ph", 500, 268, `<rect x="-36" y="-62" width="72" height="124" rx="12" fill="#23282f"/><rect x="-30" y="-52" width="60" height="104" rx="5" fill="#eef4fa"/><path d="M-9 -36H9L18 -20L12 12H-12L-18 -20Z" fill="#a6583c"/><g transform="translate(0 32)"><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.4s" repeatCount="indefinite"/><path d="M0 -10A10 10 0 1 1 -10 0" stroke="#3b6ea5" stroke-width="4" fill="none" stroke-linecap="round"/></g></g>`, { c: "h" })}`,
        lines: [
          { say: "Chitralekha works for a fashion shop. The big sale has started.", gap: 0.4 },
          { by: "chitralekha", say: "We save eighteen hundred orders a second. And then it stops rising.", cap: "We save 1,800 orders a second. And then it stops rising.", gap: 0.6, do: (s) => { s.hide("sale"); s.show("screen"); s.cam(360, 190, 1.12); } },
          { say: "The processor is only fifty-five percent busy. So what are the shoppers waiting for?", cap: "The processor is only 55% busy. So what are the shoppers waiting for?", gap: 0.9, do: (s) => { s.cam(390, 250, 1.3); s.show("busy", "ph"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 160, 84, 228, 84, "h")}${d.wire("w2", 352, 84, 470, 84, "h")}${d.wire("w3", 290, 112, 290, 214, "h")}${d.wire("w4", 446, 242, 372, 242, "h")}
          ${d.node("sh", 92, 84, "Shoppers", { w: 136, c: "h" })}${d.drum("ord", 290, 84, "Orders").replace('data-id="ord"', 'data-id="ord" class="h"')}${d.node("idx", 290, 242, "23 indexes", { w: 160, c: "h", fill: "#ffe3a8" })}
          ${d.node("rep", 516, 242, "Reports", { w: 136, c: "h" })}${d.node("log", 536, 84, "Log", { w: 126, c: "h", fill: "#e4d4f7" })}
          ${pile(d, "pl", 164, 290, 8)}`,
        lines: [
          { say: "Every order goes into one big table.", gap: 0.4, do: (s) => { s.show("sh", "ord", "w1"); s.send([[92, 84], [290, 84]], { t: "order", wait: 600, ms: 1400 }); } },
          { say: "Beside it are twenty-three indexes. An index is an extra list, to find things quickly.", cap: "Beside it are 23 indexes. An index is an extra list, to find things quickly.", gap: 0.5, do: (s) => { s.show("idx", "w3", "pl"); } },
          { say: "Most of them came in the last five years, for office reports.", cap: "Most of them came in the last 5 years, for office reports.", gap: 0.4, do: (s) => { s.show("rep", "w4"); s.on("idx", "hot"); } },
          { say: "A new order changes these lists. And every change is written into a journal, the log.", gap: 0.7, do: (s) => { s.off("idx", "hot"); s.show("log", "w2"); [0, 500, 1000].forEach((w) => s.send([[290, 84], [536, 84]], { wait: w, ms: 1200, fill: "#fff" })); [250, 750, 1250].forEach((w) => s.send([[290, 242], [536, 100]], { wait: w, ms: 1200, fill: "#ffe3a8" })); } },
        ] },
      { name: "Tanay thinks", draw: (d) => room(d, "", "", `${key(d)}
          <g data-id="drums" class="h">${d.drum("d1", 274, 110, "Orders")}${d.drum("d2", 374, 110, "Copy")}</g>
          ${bk(d, "b1", 290, "Spa", "#4f7a55")}${bk(d, "b2", 254, "Laundry", "#3d6f8e", `<path data-id="leaf" class="h" d="M96 0C108 -20 128 -22 138 -18C132 -4 118 4 96 0ZM96 0C112 6 122 16 122 26C108 24 98 14 96 0Z" fill="#4f9a55"/>`)}${bk(d, "b3", 218, "Minibar", "#b0812f")}
          ${bk(d, "b4", 182, "Manager, 2021", "#8d8681", `<g fill="#d8d2c8"><circle cx="-70" cy="-22" r="5"/><circle cx="-58" cy="-25" r="3"/><circle cx="68" cy="-23" r="4"/></g>`)}`),
        lines: [
          { by: "tanay", say: "The reports can read from an exact copy. Then the table can rest!", gap: 0.5, do: (s) => { s.look("tanay", 1.1); s.show("drums"); } },
          { by: "madhavi", say: "And who still writes all the lists?", gap: 0.8, do: (s) => { s.look("madhavi", 1.2); } },
          { by: "tanay", say: "Oh. The main table. My hotel has books for the spa, the laundry and the minibar.", gap: 0.4, do: (s) => { s.cam(); s.hide("drums"); s.show("b1", "b2", "b3"); } },
          { by: "tanay", say: "One is for a manager who left in twenty twenty-one!", cap: "One is for a manager who left in 2021!", gap: 0.8, do: (s) => { s.cam(380, 210, 1.2); s.show("b4"); } },
          { by: "madhavi", say: "So can you throw away every book that's closed today?", gap: 0.8, do: (s) => { s.look("madhavi", 1.15); } },
          { by: "tanay", say: "Better not. The Christmas audit may need one.", gap: 0.7, do: (s) => { s.cam(360, 240, 1.3); s.show("leaf"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 0, "The sale is on, and orders wait"),
        lines: [
          { say: "Now you. The next sale will come. What do you do before it?", gap: 0.2, ask: [
            { l: "A", t: "Buy a bigger database" },
            { l: "B", t: "Delete all indexes that nobody used this week" },
            { l: "C", t: "Move the reports to their own copy, then delete their indexes" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It helps at once. But you pay every hour for extra writing. C is better: move the reports first.",
            B: "Some reports run only once a year. Then they're slow, or they fail. C is better: move the reports first.",
            C: "Good choice! Each order writes less, and the reports still work." } },
        ] },
      { name: "The busy pen", draw: (d) => `${hall()}
          ${clerk(d, 140, 248, 1.3)}${desk(0, 290, 640)}
          ${[0, 1, 2, 3, 4, 5].map((k) => openBook(268 + k * 68, 290)).join("")}
          ${d.g("pen", 262, 284, pen, { c: "slow" })}
          ${d.sign("lim", 430, 190, "Log: at its limit", { size: 26, fill: "#ffd54a" })}${d.bubble("ready", 232, 118, "Ready!")}
          ${d.rule("An index makes reading faster.", "But every new order pays for it.")}`,
        lines: [
          { say: "Here's the cause. One order writes about fourteen kilobytes into the log.", cap: "Here's the cause. One order writes about 14 KB into the log.", gap: 0.4, do: (s) => { s.move("pen", 150, 0); } },
          { say: "And the log has a speed limit. We've reached it.", gap: 0.6, do: (s) => { s.show("lim"); s.move("pen", 220, 0); } },
          { say: "The receptionist can think fast enough. The writing takes the time.", gap: 0.5, do: (s) => { s.show("ready"); s.move("pen", 290, 0); s.cam(330, 210, 1.1); } },
          { say: "An index makes reading faster. But every new order pays for it.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 160, 70, 228, 70)}${d.wire("w2", 352, 70, 470, 70)}${d.wire("w3", 290, 98, 290, 162)}${d.wire("w4", 446, 190, 372, 190)}${d.wire("w5", 516, 218, 516, 272, "h")}
          ${d.node("sh", 92, 70, "Shoppers", { w: 136 })}${d.drum("ord", 290, 70, "Orders")}${d.node("idx", 290, 190, "23 indexes", { w: 160, fill: "#ffe3a8" })}${d.node("idx8", 290, 190, "8 indexes", { w: 160, fill: "#c9f2d6", c: "h" })}
          ${d.node("rep", 516, 190, "Reports", { w: 136 })}${d.node("log", 536, 70, "Log", { w: 126, fill: "#e4d4f7" })}${d.node("copy", 516, 302, "Report copy", { w: 170, c: "h", fill: "#c9e4f7" })}
          ${pile(d, "pl", 290, 312, 8, "")}${pile(d, "pl2", 290, 312, 3)}
          ${d.g("cal", 98, 196, `<rect x="-78" y="-56" width="156" height="128" rx="8" fill="#fffdf6"/><rect x="-78" y="-56" width="156" height="30" rx="8" fill="#c96f4a"/>${d.text(0, -34, "1 year", { size: 19, w: 800, fill: "#fff" })}${Array.from({ length: 12 }, (_, k) => `<rect x="${-68 + (k % 4) * 36}" y="${-18 + Math.floor(k / 4) * 29}" width="29" height="23" rx="4" fill="#eee4d4"/><path d="M${-61 + (k % 4) * 36} ${-7 + Math.floor(k / 4) * 29}l5 6l10 -11" stroke="#3f8a52" stroke-width="3.5" fill="none"/>`).join("")}`, { c: "h" })}
          ${d.bars("kb", 40, 292, 190, [["Before: 14 KB", 14, "", "#ff8f8f"], ["Now: 6 KB", 6, "", "#7df0a8"]])}
          ${d.then("Before: 1,800 a second", "Room for: 4,600", 362)}
          ${d.sign("late", 290, 340, "Minutes behind", { size: 26, fill: "#ffd54a" })}`,
        lines: [
          { by: "chitralekha", say: "First, I collect a whole year of proof. Who uses which list?", gap: 0.6, do: (s) => { s.show("cal"); } },
          { by: "chitralekha", say: "Then the reports move to their own copy.", gap: 0.5, do: (s) => { s.hide("w4"); s.show("copy", "w5"); s.send([[516, 190], [516, 302]], { t: "Reports", ms: 1400 }); } },
          { by: "chitralekha", say: "Only now, fifteen report lists can go.", cap: "Only now, 15 report lists can go.", gap: 0.7, do: (s) => { s.hide("idx", "pl"); s.show("idx8", "pl2"); } },
          { say: "In our example, an order now writes six kilobytes, and not fourteen.", cap: "In our example, an order now writes 6 KB, and not 14.", gap: 0.5, do: (s) => { s.hide("cal", "pl2"); s.show("kb"); } },
          { say: "So there's room for about forty-six hundred orders a second.", cap: "So there's room for about 4,600 orders a second.", gap: 0.7, do: (s) => { s.hide("kb"); s.show("before", "after"); } },
          { say: "The price: the reports are now some seconds or minutes behind.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("late"); s.cam(); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Every index costs a write", "Prove, move, then delete", "Look at a whole year", `
          ${d.person("happy", 100, 250, { style: "bob", hair: "#2a211d", cloth: "#7d3f52", skin: "#bd8050", bindi: true, s: 1.1 })}${desk(30, 290, 150)}${books(66, 290, 3, 50)}${openBook(136, 278)}`)}
          <g data-id="back" class="h">${room(d, "", "", key(d))}</g>
          <g data-id="desk2" class="h">${hall()}${clerk(d, 400, 248, 1.3)}${desk(0, 290, 640)}${books(580, 290, 5, 70)}
            <g fill="none" stroke="#e8c04a" stroke-width="7"><circle cx="196" cy="291" r="11"/><path d="M207 291H250M240 291v10M249 291v8"/></g><rect x="134" y="277" width="48" height="28" rx="9" fill="#a9754a" stroke="#f0d9ae" stroke-width="3"/><path d="M182 291h4" stroke="#e8c04a" stroke-width="3"/>
            ${d.g("new", 400, 292, `<rect x="-40" y="-52" width="80" height="62" rx="6" fill="#3d6f8e"/><path d="M-30 -52v62" stroke="#fff6" stroke-width="4"/>${d.text(6, -10, "24", { size: 34, w: 800, fill: "#fff" })}<ellipse cx="-40" cy="-6" rx="10" ry="13" fill="#bd8050"/><ellipse cx="40" cy="-6" rx="10" ry="13" fill="#bd8050"/>`)}</g>`,
        lines: [
          { by: "tanay", say: "Every index costs a little, with every order.", gap: 0.4, do: (s) => s.show("l1") },
          { by: "tanay", say: "So I prove who needs it, move the reports, and then delete.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "madhavi", say: "And your hotel key?", gap: 0.8, do: (s) => { s.hide("l1", "l2", "l3"); s.show("back"); s.look("madhavi", 1.2); } },
          { by: "tanay", say: "I'll take it back. They'll need book number twenty-four!", cap: "I'll take it back. They'll need book number 24!", gap: 0.8, do: (s) => { s.cam(); s.show("desk2"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.hide("back", "desk2"); s.show("l1", "l2", "l3"); s.cam(); } },
        ] },
    ] };
})();
