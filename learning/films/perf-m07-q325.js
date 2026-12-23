/* The interview film perf-m07-q325: only ten minutes, said the airport */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const man = (d, id, x, y, col, s = 1, c = "") => d.g(id, x, y, `<path d="M-15 40V-6Q-15 -20 0 -20T15 -6V40Z" fill="${col}"/><circle cy="-33" r="12" fill="#b97a4b"/><path d="M-12 -35Q-10 -49 4 -46Q13 -43 12 -33Q4 -40 -12 -35Z" fill="#2a211d"/><rect x="11" y="16" width="14" height="24" rx="3" fill="#7a4b2a"/>`, { s, c });
  const C = ["#5c6f9e", "#c96f4a", "#3c8a78", "#8a5a94", "#b08a3a"];
  const pillow = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-30 -14C-52 26 -20 40 0 26C20 40 52 26 30 -14C24 -24 12 -18 17 -8C28 14 8 18 0 8C-8 18 -28 14 -17 -8C-12 -18 -24 -24 -30 -14Z" fill="#4a7fd0" stroke="#2f5796" stroke-width="3"/>`, { s: 1.15, c });
  const gates = (x, y) => `<g transform="translate(${x} ${y})">${[0, 1, 2].map((k) => `<g transform="translate(${k * 58} 0)"><rect x="-10" y="-52" width="16" height="92" rx="5" fill="#56657a"/><circle cx="-2" cy="-38" r="5" fill="#7df0a8"/></g>`).join("")}<path d="M6 -8h30M64 -8h30" stroke="#d98a3a" stroke-width="7" stroke-linecap="round"/></g>`;
  const hall = (d) => `<rect width="640" height="400" fill="#dcd3e4"/><path d="M0 270H640V400H0Z" fill="#b7a896"/><rect x="40" y="96" width="560" height="120" rx="8" fill="#e99a70"/><path d="M40 170H600V216H40Z" fill="#8a5f86"/><path d="M160 96v120M280 96v120M400 96v120M520 96v120" stroke="#6b5f78" stroke-width="6"/><path d="M196 144h56l20 -18h9l-9 18h22q12 4 0 9h-42l-22 20h-9l9 -20h-30l-9 -10h8z" fill="#fff6e8"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const speech = (d, id, t, c = "h") => d.sign(id, 320, 72, t, { size: 24, c });

  window.LabFilm.films["perf-m07-q325"] = { title: "Only ten minutes, said the airport", cast: { ...T },
    scenes: [
      { name: "The passport hall", draw: (d) => `${hall(d)}${gates(466, 300)}${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => man(d, "m" + k, 42 + k * 46, 312 + (k % 2) * 6, C[k % 5])).join("")}${d.sign("back", 510, 222, "Back in 10 minutes", { size: 19, c: "", fill: "#ffd54a" })}<rect x="100" y="8" width="440" height="100" rx="18" fill="#2a2350"/>${d.title("Only ten minutes,", "said the airport", 50)}`,
        lines: [
          { say: "The gates in this hall rested for ten minutes. How long will the queue need?", gap: 0.8 },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${pillow(d, "pil", 462, 262)}${d.sign("q", 260, 70, "Stopped: 10 minutes", { size: 21 })}`),
        lines: [
          { by: "madhavi", say: "Order workers stopped for ten minutes. How long until everything is on time again?", gap: 0.8, do: (s) => { s.look("madhavi", 1.1); s.cam(270, 200, 1.14); s.show("q"); } },
          { by: "tanay", say: "Ten minutes? I know that number. So I always bring my pillow.", gap: 0.4, do: (s) => { s.hide("q"); s.cam(420, 240, 1.35); s.on("pil", "hop"); } },
        ] },
      { name: "The marketplace", draw: (d) => `${d.room("#e4ddd0", "#c2b39b", { sky: "#34406e" })}<g fill="#ffd98a">${[[512, 46], [538, 60], [574, 44], [586, 90], [524, 96]].map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="11"/>`).join("")}</g>${d.who("chitralekha", 320, 254, 1.2)}${d.table(316)}${d.laptop("lap", 320, 330, `<path d="M-60 -20h120M-60 4h90M-60 28h105" stroke="#8fc1ff" stroke-width="8" stroke-linecap="round"/>`, { s: 0.55 })}${d.g("pile", 120, 316, [0, 1, 2].map((k) => `<rect x="${-46 + (k % 2) * 6}" y="${-14 - k * 13}" width="92" height="12" rx="2" fill="#fffdf6" stroke="#b9a98a" stroke-width="2"/>`).join(""))}${d.g("pile2", 120, 277, [0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${-46 + (k % 2) * 6}" y="${-14 - k * 13}" width="92" height="12" rx="2" fill="#fffdf6" stroke="#b9a98a" stroke-width="2"/>`).join(""), { c: "h" })}${d.g("top", 120, 188, `<rect x="-42" y="-13" width="84" height="12" rx="2" fill="#f2a9a0"/>`, { c: "h" })}${d.phone("ph", 522, 228, `${d.text(0, -30, "Delay ends", { size: 16, w: 800 })}${d.text(0, -6, "in 10", { size: 22, w: 800, fill: "#c0392b" })}${d.text(0, 20, "minutes", { size: 18, w: 800 })}`, { s: 1.15, c: "h" })}${d.g("clk", 128, 74, `<circle r="50" fill="#fffaf0" stroke="#8a5a35" stroke-width="7"/><path data-id="h1" d="M0 0V-28" transform="rotate(120)" stroke="#2a2350" stroke-width="7" stroke-linecap="round"/><path data-id="h2" class="h" d="M0 0V-28" transform="rotate(150)" stroke="#c0392b" stroke-width="7" stroke-linecap="round"/><path d="M0 0V-38" stroke="#2a2350" stroke-width="4" stroke-linecap="round"/><circle r="5" fill="#2a2350"/>`, { c: "h" })}${d.sign("hour", 128, 152, "One hour later", { size: 20 })}`,
        lines: [
          { say: "Chitralekha looks after a big marketplace. For ten minutes, no order reached the warehouse.", gap: 0.4, do: (s) => { s.cam(230, 250, 1.2); s.show("pile2"); } },
          { say: "Now the workers run again. The customers read: we need about ten minutes.", gap: 0.4, do: (s) => { s.cam(); s.show("ph"); } },
          { by: "chitralekha", say: "An hour later, orders are still late. And the workers are working very well!", gap: 0.4, do: (s) => { s.show("clk", "hour"); s.hide("h1", "top"); s.show("h2"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ sh: [1, 2, "Shoppers", "", { w: 126 }], qu: [2, 2, "Queue", "", { w: 116 }], wo: [3, 2, "Workers", "", { w: 116 }], wh: [4, 2, "Warehouse", "", { w: 132 }] }, ["sh>qu", "qu>wo", "wo>wh"], `${d.sign("in", 150, 240, "In: 900 a second", { size: 21, fill: "#ffd54a" })}${d.sign("out", 420, 240, "Out: 1,000 a second", { size: 21, fill: "#a9ecc4" })}${d.g("full", 244, 232, Array.from({ length: 24 }, (_, k) => `<rect x="${-72 + (k % 8) * 19}" y="${-22 + Math.floor(k / 8) * 17}" width="15" height="12" rx="2" fill="#fffdf6"/>`).join(""), { c: "h" })}${d.g("qm", 244, 112, d.text(0, 0, "?", { size: 48, w: 800, fill: "#ffd54a" }), { c: "h" })}`),
        lines: [
          { say: "Orders wait in a queue. The workers take them out, and send them to the warehouse.", gap: 0.4, do: (s) => { s.go("sh", "qu", { t: "order" }); s.go("qu", "wo", { t: "order", wait: 1500 }); s.go("wo", "wh", { t: "order", wait: 3000 }); } },
          { say: "Nine hundred orders come in every second. The workers can do a thousand.", cap: "900 orders come in every second. The workers can do 1,000.", gap: 0.4, do: (s) => { s.show("in", "out"); s.cam(); } },
          { say: "The stop was short, and the workers are faster. So why is the queue still there?", gap: 0.8, do: (s) => { s.cam(); s.hide("in", "out"); s.show("full", "qm"); } },
        ] },
      { name: "Back in the room", draw: (d) => interview(d, `${pillow(d, "pil", 462, 262)}${speech(d, "nine", "About 9 minutes")}${d.g("mini", 320, 62, `<rect x="-200" y="-80" width="400" height="152" rx="22" fill="#fff" transform="translate(0 -4) scale(1 .7)"/><path d="M-176 44H176" stroke="#d9cdbb" stroke-width="6"/>${[0, 1, 2, 3].map((k) => `<g transform="translate(${20 + k * 34} 14) scale(.75)"><path d="M-12 36V4Q-12 -8 0 -8T12 4V36Z" fill="${C[k]}"/><circle cy="-18" r="10" fill="#b97a4b"/></g>`).join("")}<path d="M160 -30v72M184 -30v72" stroke="#56657a" stroke-width="9"/>${d.text(-108, -30, "New people", { size: 20, w: 800, fill: "#c0392b" })}`, { c: "h" })}${[0, 1].map((k) => man(d, "new" + k, 150 + k * 30, 78, C[4 - k], 0.7, "h")).join("")}${speech(d, "io", "1,000 out, 900 in")}${speech(d, "few", "Only 100 fewer")}`),
        lines: [
          { by: "tanay", say: "Ten minutes of orders, a thousand a second. That's nine minutes. Easy!", gap: 0.4, do: (s) => { s.show("nine"); } },
          { by: "madhavi", say: "And who walks into the hall meanwhile?", gap: 0.8, do: (s) => { s.hide("nine"); s.show("mini", "new0", "new1"); s.move("new0", 60, 0); s.move("new1", 60, 0); } },
          { by: "tanay", say: "New people! A thousand go out, but nine hundred come in.", cap: "New people! 1,000 go out, but 900 come in.", gap: 0.4, do: (s) => { s.hide("new0", "new1", "mini"); s.show("io"); } },
          { by: "tanay", say: "That's only a hundred fewer. Oh, my poor pillow.", cap: "That's only 100 fewer. Oh, my poor pillow.", gap: 0.4, do: (s) => { s.hide("io"); s.show("few"); s.on("pil", "shake"); s.cam(380, 220, 1.12); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 30, "20:30, and new orders keep coming"),
        lines: [
          { say: "Now you. More than half a million orders are waiting. What do you do?", cap: "Now you. More than half a million orders are waiting. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Add more workers, if the warehouse can take the extra orders" },
            { l: "B", t: "Wait, because the workers are faster than the new orders" },
            { l: "C", t: "Send the newest orders first, and the old ones later" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! With two thousand a second, the queue is empty in about eight minutes. But check the warehouse first.", cap: "Good choice! With 2,000 a second, the queue is empty in about 8 minutes. But check the warehouse first." },
            B: { say: "They are, but only a little. Orders stay late for ninety minutes. A is better: add workers, if the warehouse can take it.", cap: "They are, but only a little. Orders stay late for 90 minutes. A is better: add workers, if the warehouse can take it." },
            C: "New customers are happy. But the oldest orders may wait and wait. A is better: add workers, if the warehouse can take it." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e6ddd0"/><path d="M0 0H640V400H0Z" fill="url(#fl-room)"/><path d="M0 140H640M0 300H640" stroke="#c8b89c" stroke-width="8"/>${gates(470, 226)}${Array.from({ length: 27 }, (_, k) => man(d, "c" + k, 190 + (k % 9) * 30 + (Math.floor(k / 9) % 2) * 12, 184 + Math.floor(k / 9) * 46, C[k % 5], 0.7)).join("")}${[0, 1, 2].map((k) => man(d, "w" + k, 34 + k * 36, 208 + k * 16, C[k], 0.7, "h")).join("")}${d.num("spare", 320, 76, "1,000 - 900 = 100", "spare, every second")}${d.sign("wait", 320, 344, ["540,000 waiting", "90 minutes"], { size: 24, fill: "#ffd54a" })}${d.rule("Don't look at the full speed.", "Look at the spare speed.")}`,
        lines: [
          { say: "Only the spare speed makes the crowd smaller. That's just one hundred a second.", cap: "Only the spare speed makes the crowd smaller. That's just 100 a second.", gap: 0.4, do: (s) => { s.show("spare", "w0", "w1", "w2"); } },
          { say: "Five hundred and forty thousand orders, one hundred a second. That's ninety minutes.", cap: "540,000 orders, 100 a second. That's 90 minutes.", gap: 0.4, do: (s) => { s.show("wait"); } },
          { say: "Don't look at the full speed. Look at the spare speed.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ sh: [1, 1, "Shoppers", "", { w: 126 }], qu: [2, 1, "Queue", "", { w: 116 }], wo: [3, 1, "Workers", "", { w: 116 }], wh: [4, 1, "Warehouse", "", { w: 132 }] }, ["sh>qu", "qu>wo", "wo>wh"], `${d.who("chitralekha", 74, 268, 0.95)}${d.phone("msg", 320, 240, `${d.text(0, -28, "Up to", { size: 18, w: 800 })}${d.text(0, 0, "10 minutes", { size: 17, w: 800, fill: "#c0392b" })}${d.text(0, 28, "late", { size: 20, w: 800 })}`, { c: "h" })}${d.sign("goal", 320, 180, "Goal: 15 minutes", { size: 24, fill: "#a9ecc4" })}${d.g("big", 396, 70, `<rect x="-70" y="-36" width="140" height="72" rx="14" fill="#ffd54a"/>${d.text(0, -5, "Workers", { size: 22, w: 800 })}${d.text(0, 24, "1,500 / s", { size: 19, w: 800 })}`, { c: "h" })}${d.bars("bars", 180, 250, 400, [["Before", 90, "90 minutes", "#ff8f8f"], ["Goal", 15, "15 minutes", "#7df0a8"]])}${d.g("tea", 360, 262, [0, 1].map((k) => `<g transform="translate(${k * 130} 0)"><path d="M-24 46V4Q-24 -14 0 -14T24 4V46Z" fill="${C[k + 2]}"/><circle cy="-30" r="18" fill="#b97a4b"/><path d="M-18 -34Q-14 -54 8 -49Q20 -44 18 -32Q4 -42 -18 -34Z" fill="#2a211d"/><path d="M30 14h24l-4 24h-16z" fill="#fff"/><path d="M36 6q-6 -9 0 -16M46 6q-6 -9 0 -16" stroke="#fff" stroke-width="3" fill="none"/></g>`).join("") + `<path d="M-50 46H210" stroke="#a8743f" stroke-width="10" stroke-linecap="round"/>`, { c: "h" })}${d.sign("price", 420, 360, "The price: spare workers", { size: 21, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "First we tell customers the truth: for a while, orders may be ten minutes late.", gap: 0.4, do: (s) => { s.show("msg"); } },
          { by: "chitralekha", say: "Then we choose a goal. After a ten-minute stop, we recover in fifteen minutes.", gap: 0.4, do: (s) => { s.hide("msg"); s.show("goal"); } },
          { say: "For that, the workers need fifteen hundred a second, not a thousand.", cap: "For that, the workers need 1,500 a second, not 1,000.", gap: 0.4, do: (s) => { s.hide("goal", "wo"); s.show("big", "bars"); } },
          { say: "The price: spare workers cost money every hour, also when it's quiet.", gap: 0.4, do: (s) => { s.hide("bars"); s.show("tea", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["A queue shrinks only", "by the spare speed."], "So choose how fast you want to recover.", "Then plan the workers for it.", `${d.who("tanay", 100, 250, 1.1)}${d.table(318)}${pillow(d, "tp", 100, 350)}`))}${d.g("back", 0, 0, interview(d, `${d.g("desk", 0, 0, pillow(d, "pd", 462, 350))}${pillow(d, "on", 462, 262, "h")}`), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A queue shrinks only by the spare speed.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So choose how fast you want to recover. Then plan the workers for it.", gap: 0.4, do: (s) => { s.show("l2", "l3"); } },
          { by: "madhavi", say: "Very clear. Please wait outside. Only ten minutes!", gap: 0.8, do: (s) => { s.hide("les"); s.show("back"); s.cam(300, 220, 1.08); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); s.hide("desk", "pd"); s.show("on"); s.on("on", "hop"); } },
        ] },
    ] };
})();
