/* One berth, two tickets */
(() => {
  const T = window.LabFilm.team;
  const bg = (wall, floor) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const office = (d) => d.room("#e3d3cf", "#c4a9a1");
  const bell = `<path d="M-34 0C-28 -8 -30 -62 0 -62C30 -62 28 -8 34 0Z" fill="#d6a53c"/><path d="M-16 -46Q-22 -30 -22 -10" stroke="#ffe3a0" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="-40" y="-2" width="80" height="10" rx="5" fill="#b4862a"/><circle cy="14" r="8" fill="#8a6420"/><rect x="-6" y="-76" width="12" height="16" rx="4" fill="#7a4b2a"/>`;
  const ticket = (d, id, x, y, c = "", fill = "#fffdf6") => d.g(id, x, y, `<rect x="-34" y="-24" width="68" height="48" rx="6" fill="${fill}" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 10, "42", { size: 28, w: 800 })}`, { c });
  const stack = (d, id, x, y, c = "") => d.g(id, x, y, `${[0, 1, 2, 3].map((k) => `<rect x="${-32 + k * 2}" y="${-k * 8 - 6}" width="60" height="8" rx="2" fill="#fffdf6" stroke="#b9a684"/>`).join("")}<rect x="-26" y="-58" width="54" height="28" rx="6" fill="#ffd54a"/>${d.text(1, -37, "500", { size: 20, w: 800 })}`, { c });

  window.LabFilm.films["sc-s4-c1"] = { title: "One berth, two tickets", cast: { ...T },
    scenes: [
      { name: "The berth", draw: (d) => `${bg("#4a3a52", "#6b4a45")}
          ${[24, 512].map((x) => `<rect x="${x}" y="40" width="104" height="92" rx="14" fill="#1c2140" stroke="#8a6a55" stroke-width="7"/><circle cx="${x + 76}" cy="66" r="10" fill="#ffe9b0"/><path d="M${x + 8} 112h88" stroke="#ffffff30" stroke-width="3"/>`).join("")}
          ${d.title("One berth,", "two tickets", 64)}
          ${d.person("man", 150, 270, { style: "side", hair: "#2a211d", moustache: "#2a211d", cloth: "#4f7a55", skin: "#a96b3d", s: 1.2 })}${d.person("lady", 490, 270, { style: "bun", hair: "#1f1b1a", bindi: true, cloth: "#a6583c", skin: "#c58a5a", s: 1.2 })}
          <rect x="60" y="312" width="520" height="44" rx="14" fill="#3f6b8c"/><rect x="70" y="356" width="16" height="44" fill="#39434f"/><rect x="554" y="356" width="16" height="44" fill="#39434f"/>
          ${d.sign("no", 320, 270, "42", { size: 34, c: "" })}
          <g transform="translate(48 360)"><rect x="-26" y="-22" width="62" height="48" rx="8" fill="#8a5b3f"/><path d="M-8 -22v-10h26v10" stroke="#5c3a24" stroke-width="5" fill="none"/></g><g transform="translate(592 362)"><path d="M-28 22Q-30 -18 0 -18Q28 -18 28 22Z" fill="#94485f"/><path d="M-12 -16q12 -22 24 0" stroke="#6b2f42" stroke-width="5" fill="none"/></g>
          ${ticket(d, "k1", 222, 290)}${ticket(d, "k2", 418, 290)}${ticket(d, "h1", 222, 290, "h", "#ffd54a")}${ticket(d, "h2", 418, 290, "h", "#ffd54a")}`,
        lines: [
          { say: "One berth, two tickets. Both tickets are real. How can that happen?", gap: 0.8, do: (s) => { s.hide("k1", "k2"); s.show("h1", "h2"); } },
        ] },
      { name: "The young exchange", draw: (d) => `${office(d)}
          <rect x="190" y="18" width="260" height="92" rx="8" fill="#20303f" stroke="#39434f" stroke-width="7"/>
          ${d.g("flat", 320, 80, `<path d="M-110 0H110" stroke="#5fe08a" stroke-width="5" fill="none"/>`)}${d.g("climb", 320, 80, `<path d="M-110 0H-30L10 -10L40 -22L70 -30L108 -52" stroke="#5fe08a" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.who("shankar", 140, 262, 1.25)}${d.who("naveen", 500, 262, 1.25)}${d.table()}${d.cups(70, 560)}
          ${d.g("bell", 320, 325, bell)}
          ${d.g("shine", 320, 280, `<path d="M-52 -10h-22M52 -10h22M-42 -36l-18 -14M42 -36l18 -14" stroke="#e8a317" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("pager", 426, 342, `<rect x="-22" y="-52" width="46" height="86" rx="7" fill="#39434f"/><rect x="-15" y="-44" width="32" height="24" rx="3" fill="#a9d8a0"/><path d="M-10 -8h22M-10 4h22M-10 16h22" stroke="#8b97a5" stroke-width="5" stroke-dasharray="5 3"/><path d="M14 -52v-18" stroke="#39434f" stroke-width="7"/>`, { c: "h" })}
          ${d.sign("news", 320, 144, "Kesar Agro: big order!", { fill: "#d8f5df", size: 18 })}`,
        lines: [
          { say: "Tvara is a new place in Mumbai to buy and sell shares. It's seven weeks old.", cap: "Tvara is a new place in Mumbai to buy and sell shares. It's 7 weeks old.", gap: 0.4, do: (s) => s.cam(230, 240, 1.3) },
          { by: "shankar", say: "This bell is for good news. Nobody has rung it yet!", gap: 0.8, do: (s) => { s.cam(240, 260, 1.6); s.show("shine"); } },
          { say: "At two minutes past eleven, there's news. A small farm company wins a big order.", cap: "At 11:02, there's news. A small farm company wins a big order.", gap: 0.4, do: (s) => { s.hide("shine", "flat"); s.show("climb", "news"); s.cam(320, 160, 1.2); } },
          { by: "naveen", say: "Huh.", gap: 0.8, do: (s) => { s.hide("news"); s.show("pager"); s.cam(470, 240, 1.35); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#e8dccb", "#cbb493")}
          ${d.who("hari", 110, 262, 1.2, { cloth: "#8a7a5a", hair: "#2a211d" })}${d.person("b1", 390, 262, { style: "curly", hair: "#1f1b1a", cloth: "#5c6f9e", skin: "#b97a4b", s: 1.15 })}${d.person("b2", 540, 262, { style: "bob", hair: "#2a211d", bindi: true, cloth: "#4f7a55", skin: "#c58a5a", s: 1.15 })}
          ${d.table()}${stack(d, "own", 160, 338)}${stack(d, "a", 160, 338, "h")}${stack(d, "b", 160, 338, "h")}
          ${d.sign("have", 130, 110, "I have 500", { size: 24 })}${d.sign("minus", 130, 110, "Minus 500?", { size: 24, fill: "#ffe0c2" })}`,
        lines: [
          { say: "One seller has five hundred shares. Two buyers come, almost together.", cap: "One seller has 500 shares. Two buyers come, almost together.", gap: 0.4, do: (s) => s.show("have") },
          { say: "And both buyers get five hundred. So where do the other shares come from?", cap: "And both buyers get 500 each. So where do the other shares come from?", gap: 1, do: (s) => { s.hide("own", "have"); s.show("a", "b", "minus"); s.move("a", 230, 0); s.move("b", 380, 0); } },
        ] },
      { name: "How the exchange works", draw: (d) => d.system({ buy: [1, 2, "Buyers", "🧑", { c: "h" }], work: [2.5, 2, "Eight workers", "", { c: "h" }], list: [4, 2, "Order list", "", { drum: true, c: "h" }] }, ["buy>work", "work>list"]),
        lines: [
          { say: "An order comes in. One of eight workers takes it.", cap: "An order comes in. One of 8 workers takes it.", gap: 0.4, do: (s) => { s.show("buy", "work"); s.go("buy", "work", { t: "buy 500", wait: 600 }); } },
          { say: "The worker reads the list, finds a seller, and writes: sold.", gap: 0.5, do: (s) => { s.show("list"); s.go("work", "list", { t: "read", wait: 400 }); s.go("work", "list", { t: "sold", fill: "#c9f2d6", wait: 2200 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(office(d).replace(/<rect x="500"[^>]*\/><path d="M556[^>]*\/>/, ""), ["kumud", "naveen", "hari", "sahana"], { extra: `
          ${d.g("book", 92, 346, `<rect x="-48" y="-20" width="96" height="40" rx="5" fill="#94485f"/>${d.text(0, 6, "Why Book", { size: 17, w: 800, fill: "#fff" })}`)}
          ${d.g("paper", 396, 356, `<rect x="-36" y="-22" width="72" height="46" rx="3" fill="#fffdf6"/><path d="M-26 -10h50M-26 0h50M-26 10h34" stroke="#9fb3c4" stroke-width="3"/><path d="M16 20L44 -14" stroke="#e8a317" stroke-width="7" stroke-linecap="round"/>`)}
          ${d.bars("now", 140, 26, 300, [["Now: 7", 7, "", "#e8a317"], ["Possible: 228", 228, "", "#4f8fd0"]], { ink: "#22303c" })}
          ${d.g("point", 0, 0, `<path d="M128 262Q164 244 186 196" stroke="#94485f" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="191" cy="185" r="10" fill="#bd8050"/><path d="M192 180l12 -18" stroke="#bd8050" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("clock", 270, 84, d.wallClock(0, 0, 11, 24), { c: "h" })}
          ${d.sign("who", 320, 80, "Who decides the order?", { size: 22 })}` }),
        lines: [
          { by: "kumud", say: "Do we have too few workers?", gap: 0.8, do: (s) => s.cam(230, 220, 1.2) },
          { by: "hari", say: "Seven orders come in a second. We can do two hundred and twenty-eight.", cap: "7 orders come in a second. We can do 228.", gap: 0.6, do: (s) => { s.cam(); s.show("now"); } },
          { by: "kumud", say: "Then are the clocks wrong?", gap: 0.8, do: (s) => { s.hide("now"); s.show("clock", "point"); s.cam(220, 190, 1.2); } },
          { by: "naveen", say: "It's never the clocks.", gap: 0.8, do: (s) => { s.hide("clock", "point"); s.cam(250, 220, 1.25); } },
          { by: "sahana", say: "Who decides which order is first? I wrote this, and I don't know.", gap: 0.8, do: (s) => { s.show("who"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 24, "11:24, and the market closes at 15:30"),
        lines: [
          { say: "Now you. The share is stopped for the moment. How do you repair this for good?", gap: 0.2, ask: [
            { l: "A", t: "Give all machines better clocks" },
            { l: "B", t: "Lock the seller's row before reading it" },
            { l: "C", t: "Give every order a number, and each share one worker" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The clocks made none of the mistakes. C is better: one numbered line, and one worker for each share.",
            B: "That stops the double sale. But luck still decides who is first. C is better: one numbered line, and one worker for each share.",
            C: "Good choice! The number says who is first. And one worker alone can't sell a thing twice." } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#e6d3ae", "#bd9b70")}
          <rect x="232" y="70" width="176" height="170" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="6"/>
          ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<rect x="${240 + (k % 3) * 54}" y="${78 + Math.floor(k / 3) * 52}" width="52" height="50" fill="${k === 4 ? "#ffe9a8" : "#f2e8d0"}" stroke="#8a5a35" stroke-width="2"/>${d.text(266 + (k % 3) * 54, 96 + Math.floor(k / 3) * 52, String(38 + k), { size: 17, w: 700 })}`).join("")}
          ${d.who("ramesh", 148, 262, 1.15)}${d.who("gokul", 492, 262, 1.15)}${d.table()}
          ${d.g("see", 0, 0, `<path d="M186 188L292 160M454 188L348 160" stroke="#46586a" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" fill="none"/>`, { c: "h" })}
          ${d.g("w1", 130, 180, `<path d="M-20 4q6 -18 12 0t12 0t12 0t10 -4" stroke="#2f5d8c" stroke-width="4" fill="none"/>`, { c: "h" })}${d.g("w2", 510, 180, `<path d="M-20 -4q6 18 12 0t12 0t12 0t10 4" stroke="#b0412f" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.person("p1", 46, 378, { style: "short", hair: "#2a211d", cloth: "#4f7a55", skin: "#a96b3d", s: 0.85 })}${d.person("p2", 594, 378, { style: "long", hair: "#1f1b1a", bindi: true, cloth: "#a6583c", skin: "#c58a5a", s: 0.85 })}
          ${ticket(d, "t1", 130, 362, "h")}${ticket(d, "t2", 510, 362, "h")}
          ${d.sign("f1", 122, 112, "42 is free!")}${d.sign("f2", 518, 112, "42 is free!")}
          ${d.rule("Both looked before one wrote.", "One list needs one writer.")}`,
        lines: [
          { say: "Two clerks share one chart. Both look, and both see: forty-two is free.", cap: "Two clerks share one chart. Both look, and both see: 42 is free.", gap: 0.6, do: (s) => s.show("see", "f1", "f2") },
          { say: "Then both write. Two tickets for one berth, and nobody was careless.", gap: 0.8, do: (s) => { s.hide("see", "f1", "f2"); s.show("w1", "w2", "t1", "t2"); s.move("w1", 190, -12); s.move("w2", -190, -8); } },
          { say: "Both looked before one wrote. One list needs one writer.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ buy: [0.79, 2, "Buyers", "🧑", { w: 110 }], num: [1.76, 2, "Number machine", "", { fill: "#ffd54a", w: 158 }], one: [2.79, 2, "One worker", "", { fill: "#ffd54a", w: 126 }], list: [3.91, 2, "Order list", "", { drum: true }], log: [1.76, 3.2, "Log", "📒", { c: "h" }] }, ["buy>num", "num>one", "one>list", "num>log"], `
          ${d.lamp("ok", 535, 108)}${d.then("Before: 23 double sales", "Now: 0", 352)}${d.sign("price", 320, 352, "The price: one machine for all", { size: 22 })}`),
        lines: [
          { say: "Now every order takes a number first, like a token at the bank.", gap: 0.4, do: (s) => { s.hide("ok"); s.go("buy", "num", { t: "buy" }); ["1", "2", "3"].forEach((t, k) => s.send([[208, 158], [208, 70]], { t, wait: 1400 + k * 700 })); } },
          { say: "The numbers go into a log. Then one worker serves them, in that order.", gap: 0.4, do: (s) => { s.show("log", "ok"); ["1", "2", "3"].forEach((t, k) => s.send([[208, 246], [364, 158]], { t, wait: 700 + k * 800 })); } },
          { say: "That day, twenty-three sellers sold too much. In the test, it's none.", cap: "That day, 23 sellers sold too much. In the test, it's 0.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: if the number machine stops, everything stops. It needs a second one later.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); s.on("num", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["If you don't choose who", "decides, luck decides."], "One list, one writer.", "One order, one number.", `
          ${d.g("lamp", 105, 98, `<path d="M0 -40v22" stroke="#7a4b2a" stroke-width="5"/><path d="M-26 4Q0 -40 26 4Z" fill="#c98a3a"/><ellipse cy="8" rx="14" ry="8" fill="#ffe9a0"/>`)}
          <rect x="24" y="284" width="164" height="30" rx="10" fill="#3f6b8c"/><rect x="34" y="314" width="10" height="20" fill="#39434f"/><rect x="168" y="314" width="10" height="20" fill="#39434f"/>
          ${d.sign("no", 105, 358, "42", { size: 26, c: "" })}
          ${d.g("sleep", 60, 268, `<path d="M14 16Q30 -12 128 2V18H14Z" fill="#94485f"/><circle r="19" fill="#c58a5a"/><path d="M-20 -2Q-16 -26 8 -18Q-8 -12 -10 6Z" fill="#2a211d"/><path d="M-3 -1q5 4 10 0M9 -2q5 4 8 0" stroke="#2a211d" stroke-width="2.5" fill="none"/>`, { c: "h" })}
          ${d.g("eye", 72, 266, `<circle r="5" fill="#fff"/><circle r="2.5" fill="#1d1a19"/>`, { c: "h" })}
          ${d.g("bell", 105, 196, bell, { c: "h" })}`),
        lines: [
          { by: "sahana", say: "If you don't choose who decides, luck decides.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So give each list one writer, and each order a number.", gap: 0.6, do: (s) => s.show("l2", "l3", "sleep") },
          { by: "shankar", say: "Our first big client has signed! Now I ring it!", gap: 0.8, do: (s) => { s.show("bell", "eye"); s.on("bell", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("bell", "shake"); s.cam(); } },
        ] },
    ] };
})();
