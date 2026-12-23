/* The film of one interview question: perf-m03-q122 */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -34 -96 -30 -104C-8 -90 0 -66 0 -40C0 -76 8 -108 16 -118C28 -94 18 -62 0 -40C12 -62 30 -72 42 -72C38 -50 20 -40 0 -40Z" fill="#4f7a55"/><path d="M-20 -40H20L14 0H-14Z" fill="#b5653f"/></g>`;
  const talk = (d, back = "", front = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${back}${d.who("madhavi", 150, 262, 1.3)}${d.who("tanay", 490, 262, 1.3)}${d.table()}${d.cups(215, 395)}${front}`;
  const mad = (s) => s.cam(200, 200, 1.35), tan = (s) => s.cam(440, 200, 1.35);
  const arm = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 34} ${x2} ${y2}" stroke="#3c8a78" stroke-width="19" fill="none" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="11" fill="#b67a4c"/>`;

  const COL = ["#e5663f", "#3d6f8e", "#f0b429", "#8fbf4a", "#c0455f", "#f4f7fb"];
  const car = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-17 0V-9L-9 -11L-4 -20H10L16 -11L20 -9V0Z" fill="${COL[k % 6]}"/><path d="M-3 -17H3V-11H-7ZM6 -17H9L13 -11H6Z" fill="#cfe8f5"/><circle cx="-9" r="5" fill="#2b2f36"/><circle cx="11" r="5" fill="#2b2f36"/></g>`;
  const booth = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-10" y="-30" width="20" height="30" fill="#f4e6c8"/><rect x="-6" y="-24" width="12" height="11" fill="#46586a"/><path d="M-15 -30H15L10 -40H-10Z" fill="#c8503c"/><path d="M10 -8L26 -16" stroke="#e5484d" stroke-width="4" stroke-linecap="round"/></g>`;
  const booths = () => Array.from({ length: 20 }, (_, k) => booth(30 + (k % 10) * 30 + (k < 10 ? 0 : 14), k < 10 ? 244 : 322)).join("");
  const bridge = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0H300V40H0Z" fill="#8a8f99"/><path d="M0 20H300" stroke="#ffe9a0" stroke-width="3" stroke-dasharray="14 10"/><path d="M0 -4H300M0 44H300" stroke="#6b4a35" stroke-width="7"/><path d="M50 46V92M150 46V92M250 46V92" stroke="#6b4a35" stroke-width="14"/><path d="M10 -4Q150 -96 290 -4" stroke="#b5653f" stroke-width="9" fill="none"/><path d="M70 -40V-4M150 -50V-4M230 -40V-4" stroke="#b5653f" stroke-width="5"/></g>`;
  const river = () => `<rect width="640" height="400" fill="#587f9f"/><circle cx="560" cy="152" r="30" fill="#ffd98a"/><path d="M0 190H640V400H0Z" fill="#c9b48f"/><path d="M340 190H640V400H340Z" fill="#6fa8c4"/><path d="M370 240h40M520 370h50M460 210h36M590 250h30" stroke="#fff6" stroke-width="4" stroke-linecap="round"/>`;
  const bag = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-15 -20L-7 -16L0 -22L8 -16L15 -20L13 24H-13Z" fill="#d8a566" stroke="#8a5a28" stroke-width="2"/><ellipse cx="-3" cy="-21" rx="6" ry="4" fill="#e8c48a" stroke="#8a5a28"/><ellipse cx="7" cy="-20" rx="5" ry="4" fill="#e8c48a" stroke="#8a5a28"/><ellipse cy="6" rx="7" ry="9" fill="#e8c48a"/></g>`;
  const bags = (x, y) => bag(x - 30, y) + bag(x, y - 12) + bag(x + 30, y + 2);
  const shoe = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -4L-24 -20L-6 -14L6 -4L28 2C34 6 32 12 26 12H-30Z" fill="#c0455f"/><path d="M-30 12H28V17H-30Z" fill="#fff"/><path d="M-10 -10l6 -5M-3 -6l6 -5" stroke="#fff" stroke-width="3"/></g>`;
  const mini = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-17" width="26" height="34" rx="4" fill="#e8eef5" stroke="#46586a" stroke-width="2"/><path d="M-7 -8h14M-7 -2h14" stroke="#8793a0" stroke-width="3"/><circle cy="9" r="4" fill="#35c46a"/></g>`;
  const pay = (d, x, y, w = 176, c = "") => d.node("pay", x, y, "Payment company", { w, fill: "#ffd9a0", c });
  const light = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M0 0V44" stroke="#46586a" stroke-width="7"/><rect x="-14" y="-58" width="28" height="60" rx="9" fill="#2b2f36"/><circle cy="-44" r="7" fill="#7a3a36"/><circle cy="-28" r="7" fill="#7a6a36"/><circle cy="-11" r="8" fill="#3be07c"/>`, { c });

  window.LabFilm.films["perf-m03-q122"] = { title: "Twenty booths, one small bridge", cast: { ...T },
    scenes: [
      { name: "The bridge", draw: (d) => `${river()}${booths()}${bridge(340, 270)}
          ${Array.from({ length: 30 }, (_, k) => car(36 + (k % 10) * 31 + (k % 3) * 5, 272 + Math.floor(k / 10) * 17 + (Math.floor(k / 10) === 2 ? 40 : 0), k, 0.75)).join("")}
          ${car(366, 286, 1, 0.8)}${car(430, 286, 2, 0.8)}${car(520, 306, 3, 0.8)}
          ${d.title("Twenty booths,", "one small bridge", 56)}`,
        lines: [
          { say: "Twenty toll booths are open. So why is everybody still late?", cap: "20 toll booths are open. So why is everybody still late?", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => talk(d, "", `${d.g("held", 0, 0, `${bags(416, 290)}${arm(462, 322, 416, 312)}`)}${d.g("down", 0, 0, bags(316, 340), { c: "h" })}`),
        lines: [
          { say: "Tanay has an interview today. He brings three bags of peanuts from the traffic jam.", cap: "Tanay has an interview today. He brings 3 bags of peanuts from the traffic jam.", gap: 0.5 },
          { by: "madhavi", say: "On sale day, a shop adds many servers. But fewer payments succeed. Why?", gap: 0.8, do: (s) => mad(s) },
          { by: "tanay", say: "More helpers, and less gets done? That's my family in the kitchen!", gap: 0.8, do: (s) => { s.cam(400, 230, 1.35); s.hide("held"); s.show("down"); } },
        ] },
      { name: "Sale day", draw: (d) => `${d.room("#e6dccb", "#b9a58a", { sky: "" })}
          <path d="M30 100H250" stroke="#7a4b2a" stroke-width="8"/>${d.parcel("p1", 80, 96, { s: 0.6, label: "" })}${d.parcel("p2", 190, 96, { s: 0.5, label: "" })}
          <rect x="362" y="24" width="258" height="178" rx="10" fill="#22303c"/>
          ${d.g("few", 0, 0, Array.from({ length: 10 }, (_, k) => `<rect x="${380 + (k % 5) * 24}" y="${42 + Math.floor(k / 5) * 22}" width="17" height="15" rx="3" fill="#7df0a8"/>`).join(""))}
          ${d.g("many", 0, 0, Array.from({ length: 40 }, (_, k) => `<rect x="${380 + (k % 10) * 23}" y="${90 + Math.floor(k / 10) * 20}" width="17" height="14" rx="3" fill="#7df0a8"/>`).join(""), { c: "h" })}
          ${d.g("cnt", 556, 62, d.text(0, 0, "40 > 220", { size: 23, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.who("chitralekha", 120, 262, 1.25)}${d.table()}
          ${d.laptop("lap", 268, 296, d.g("down", 0, 0, `<path d="M-84 -34L-50 -28L-16 -30L20 -8L52 6L84 34" stroke="#ffb0a0" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${d.text(-44, 34, "-18%", { size: 34, w: 800, fill: "#ffb0a0" })}`, { c: "h" }), { s: 0.85 })}
          ${d.phone("ph", 482, 292, `${shoe(0, -40, 1.1)}${d.text(0, 14, "Payment", { size: 19, w: 800, fill: "#b3362c" })}${d.text(0, 40, "failed", { size: 19, w: 800, fill: "#b3362c" })}`, { c: "h" })}`,
        lines: [
          { say: "It's sale day. Chitralekha looks after the checkout of a shop.", gap: 0.4 },
          { by: "chitralekha", say: "All is green! We went from forty servers to two hundred and twenty.", cap: "All is green! We went from 40 servers to 220.", gap: 0.5, do: (s) => { s.cam(420, 170, 1.3); s.show("many", "cnt"); } },
          { by: "chitralekha", say: "But the successful payments went down by eighteen percent.", cap: "But the successful payments went down by 18%.", gap: 0.6, do: (s) => { s.cam(220, 250, 1.4); s.show("down"); } },
          { say: "All servers are healthy. So why do fewer people get their shoes?", gap: 1, do: (s) => { s.cam(450, 260, 1.4); s.show("ph"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}${d.wire("sc", 156, 170, 228, 170, "h")}${d.wire("cp", 378, 170, 432, 170, "h")}
          ${d.g("more", 302, 170, [3, 2, 1].map((k) => `<rect x="${-72 + k * 12}" y="${-27 - k * 17}" width="144" height="54" rx="12" fill="#c8d8ec" stroke="#1d3550" stroke-width="3"/>`).join(""), { c: "h" })}
          ${d.node("sh", 84, 170, "Shoppers", { icon: "🛍️", w: 144, c: "h" })}${d.node("co", 302, 170, "Checkout", { icon: "🖥️", w: 150, c: "h" })}${pay(d, 522, 170, 180, "h")}
          ${d.sign("cap", 522, 250, "2,000 a second", { fill: "#ffd54a", size: 21 })}${d.bubble("no", 432, 112, "No", { fill: "#ffc1b8", w: 60 })}`,
        lines: [
          { say: "A shopper pays. A checkout server sends the payment to a payment company.", gap: 0.4, do: (s) => { s.show("sh", "co", "pay", "sc", "cp"); s.send([[84, 170], [302, 170], [522, 170]], { t: "pay", wait: 900, ms: 1100 }); } },
          { say: "That company takes two thousand payments a second. That's the agreed number.", cap: "That company takes 2,000 payments a second. That's the agreed number.", gap: 0.4, do: (s) => s.show("cap") },
          { say: "When the checkout is busy, new servers start by themselves.", gap: 0.4, do: (s) => s.show("more") },
          { say: "And when a payment is refused, the server tries again. Often three times.", cap: "And when a payment is refused, the server tries again. Often 3 times.", gap: 0.6, do: (s) => { s.show("no"); s.send([[522, 190], [302, 190], [522, 190], [302, 190], [522, 190]], { t: "pay", fill: "#ffc1b8", ms: 800 }); } },
        ] },
      { name: "Tanay thinks", draw: (d) => talk(d, "", `${d.g("pile", 0, 0, [[268, 300], [298, 300], [328, 300], [358, 300], [283, 264], [313, 264], [343, 264], [298, 228], [328, 228], [313, 192]].map(([x, y]) => mini(x, y)).join(""), { c: "h" })}
          ${d.g("road", 0, 0, `${Array.from({ length: 20 }, (_, k) => booth(232 + (k % 5) * 22, 170 + Math.floor(k / 5) * 44, 0.65)).join("")}<path d="M344 232H416V268H344Z" fill="#8a8f99"/><path d="M344 250H416" stroke="#ffe9a0" stroke-width="3" stroke-dasharray="9 7"/><path d="M344 232H416M344 268H416" stroke="#6b4a35" stroke-width="5"/><path d="M344 232Q380 200 416 232" stroke="#b5653f" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.g("loop", 0, 0, `<path d="M388 280C384 384 250 384 236 322" stroke="#6b5a80" stroke-width="5" stroke-dasharray="11 9" fill="none"/><path d="M226 332L236 312L250 328Z" fill="#6b5a80"/>`, { c: "h" })}
          ${d.g("turn", 378, 288, car(0, 0, 0, 1.1), { c: "h slow" })}`),
        lines: [
          { by: "tanay", say: "Maybe there are still too few servers?", gap: 0.6, do: (s) => { s.cam(400, 210, 1.3); s.show("pile"); } },
          { by: "madhavi", say: "And how wide is the road behind them?", gap: 0.8, do: (s) => s.cam(240, 210, 1.3) },
          { by: "tanay", say: "Oh. The bridge! Twenty booths this morning, but only two lanes.", cap: "Oh. The bridge! 20 booths this morning, but only 2 lanes.", gap: 0.6, do: (s) => { s.cam(380, 220, 1.35); s.hide("pile"); s.show("road"); } },
          { by: "madhavi", say: "What did the drivers do who had to turn back?", gap: 0.8, do: (s) => { s.cam(260, 220, 1.3); s.show("turn"); } },
          { by: "tanay", say: "They drove round, and queued again. And I bought peanuts.", gap: 0.8, do: (s) => { s.cam(340, 250, 1.25); s.show("loop"); s.move("turn", -138, 24); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 0, "Sale day, and 18% fewer payments"),
        lines: [
          { say: "Now you. The sale goes on. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send only what the company can take, and let the rest wait" },
            { l: "B", t: "Start even more checkout servers" },
            { l: "C", t: "Try every refused payment again at once" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The company can work in peace. Shoppers wait some seconds, and see no error.",
            B: "They all send to the same small bridge. A is better: send only what fits.",
            C: "Then even more payments arrive, and more are refused. A is better: send only what fits." } },
        ] },
      { name: "The narrow place", draw: (d) => `${river()}${booths()}${bridge(340, 270)}
          ${d.g("wait", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => car(40 + k * 40, 290 + (k % 2) * 20, k, 0.9)).join(""))}
          ${d.g("out", 0, 0, Array.from({ length: 10 }, (_, k) => car(38 + k * 30, 260 + (k % 2) * 8, k + 2, 0.75)).join(""), { c: "h" })}
          ${d.g("jam", 0, 0, Array.from({ length: 12 }, (_, k) => car(208 + (k % 4) * 38, 328 + Math.floor(k / 4) * 24, k, 0.85)).join(""), { c: "h" })}
          ${car(392, 286, 1, 0.9)}${d.g("cross", 0, 0, car(470, 306, 4, 0.9))}
          ${d.g("guard", 352, 206, `<rect x="-30" y="34" width="60" height="30" rx="4" fill="#6b4a35"/>${d.person("gd", 0, 0, { style: "cap", cloth: "#d9a92f", skin: "#a96b3d", s: 0.55 })}${d.g("stop", 34, -46, `<path d="M0 14V62" stroke="#7a4b2a" stroke-width="5"/><rect x="-24" y="-18" width="48" height="34" rx="9" fill="#fff" stroke="#c0453c" stroke-width="4"/>${d.text(0, 6, "No", { size: 20, w: 800, fill: "#b3362c" })}`)}`, { c: "h" })}
          ${d.sign("s22", 170, 110, "2,200 at once", { size: 26 })}${d.sign("s5", 500, 130, "About 500", { fill: "#ffd54a", size: 26 })}
          ${d.rule("More booths don't make a wider bridge.", "Find the narrow place first.")}`,
        lines: [
          { say: "Here's the cause. All servers together can send twenty-two hundred payments at once.", cap: "Here's the cause. All servers together can send 2,200 payments at once.", gap: 0.4, do: (s) => { s.cam(330, 240, 1.1); s.show("out", "s22"); s.move("out", 24, 8); } },
          { say: "In our example, the company can work on about five hundred.", cap: "In our example, the company can work on about 500.", gap: 0.5, do: (s) => { s.cam(360, 240, 1.1); s.show("s5", "jam"); } },
          { say: "It must refuse the others. And saying no is work, too.", gap: 0.6, do: (s) => { s.cam(350, 210, 1.35); s.hide("s22", "s5", "cross"); s.show("guard"); s.on("stop", "shake"); } },
          { say: "More booths don't make a wider bridge. Find the narrow place first.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${d.wire("sc", 134, 110, 146, 110)}${d.wire("cp", 274, 110, 455, 110)}${d.wire("tq", 362, 137, 362, 203, "h")}
          ${d.node("sh", 70, 110, "Shoppers", { icon: "🛍️", w: 128 })}${d.node("co", 210, 110, "Checkout", { icon: "🖥️", w: 128 })}${pay(d, 540, 110, 170)}
          ${d.node("tl", 362, 110, "Traffic light", { w: 140, fill: "#c9f2d6", c: "h" })}${d.node("qu", 362, 230, "Queue", { icon: "⏳", w: 130, c: "h" })}
          ${d.phone("ph", 130, 272, `${shoe(0, -46, 1)}${d.text(0, -2, "Saved.", { size: 19, w: 800, fill: "#1f6b45" })}${d.text(0, 30, "Payment", { size: 18, w: 700 })}${d.text(0, 54, "pending.", { size: 18, w: 700 })}`, { c: "h" })}
          ${d.sign("must", 362, 318, "Must always work", { fill: "#ffd54a", size: 23 })}
          ${d.then("Before: 220 servers", "Now: about 90", 344)}`,
        lines: [
          { by: "chitralekha", say: "Now one small service sends all payments. It's our traffic light.", gap: 0.4, do: (s) => s.show("tl") },
          { by: "chitralekha", say: "It lets a little less than two thousand through each second. The rest waits in a queue.", cap: "It lets a little less than 2,000 through each second. The rest waits in a queue.", gap: 0.4, do: (s) => { s.show("qu", "tq"); s.send([[362, 110], [362, 230]], { t: "pay", wait: 700, ms: 1100 }); s.send([[362, 230], [362, 110], [540, 110]], { t: "pay", wait: 2800, ms: 900 }); } },
          { say: "The shopper reads: your order is saved, and the payment follows.", gap: 0.5, do: (s) => s.show("ph") },
          { say: "And the checkout stops at about ninety servers, not at two hundred and twenty.", cap: "And the checkout stops at about 90 servers, not at 220.", gap: 0.6, do: (s) => { s.hide("ph"); s.show("before", "after"); } },
          { say: "The price: some shoppers wait for their answer. And the traffic light must always work.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("must"); s.on("tl", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Ask the next service first", "One limit, one queue", "Few new tries", `<g transform="translate(18 240) scale(.6)">${bridge(0, 0)}</g>${light(d, "lt", 40, 182)}${d.g("cars", 0, 0, `${car(62, 252, 0, 0.8)}${car(122, 252, 2, 0.8)}`, { c: "slow" })}`)}
          ${d.who("tanay", 420, 362, 0.55)}${d.who("madhavi", 592, 362, 0.55)}${d.g("bag", 0, 0, bag(466, 366))}${bag(360, 374)}${bag(384, 366)}`,
        lines: [
          { by: "tanay", say: "Before I add servers, I ask what the next service can take.", gap: 0.4, do: (s) => { s.show("l1"); s.move("cars", 26, 0); } },
          { by: "tanay", say: "Then I set one shared limit, one queue, and only few new tries.", gap: 0.5, do: (s) => { s.show("l2", "l3"); s.move("cars", 52, 0); } },
          { by: "madhavi", say: "And the peanuts?", gap: 0.8, do: (s) => s.cam(480, 290, 1.35) },
          { by: "tanay", say: "One bag for you. It was a very long bridge!", gap: 0.8, do: (s) => { s.cam(480, 290, 1.35); s.move("bag", 78, -4); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
