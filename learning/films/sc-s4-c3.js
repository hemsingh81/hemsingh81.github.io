/* When the cook shouts: Stop! */
(() => {
  const T = window.LabFilm.team;
  const bg = (wall, floor) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const kitchen = () => bg("#f0d9b0", "#b98a5c");
  const plate = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="30" ry="7" fill="#fffdf6" stroke="#8b97a5" stroke-width="2"/><path d="M${x - 8} ${y}h11" stroke="#c98a3a" stroke-width="3"/>`;
  const basin = `<path d="M-62 0H62L50 48H-50Z" fill="#aab4bf"/><rect x="-68" y="-6" width="136" height="11" rx="5" fill="#7d8894"/><path d="M-40 48v28M40 48v28" stroke="#5d656f" stroke-width="8"/>`;
  const pot = (x) => `<path d="M${x - 30} 312h60l-7 40h-46z" fill="#7d8894"/><rect x="${x - 34}" y="306" width="68" height="9" rx="4" fill="#5d656f"/>`;
  const hatcook = (d, id, x, y, s, c = "") => d.g(id, x, y, `${d.person(id + "p", 0, 0, { style: "side", hair: "#8d8681", moustache: "#8d8681", cloth: "#fffaf0", skin: "#b97a4b", s })}<g transform="scale(${s})"><path d="M-24 -88V-118Q-44 -124 -32 -142Q-22 -154 -8 -146Q0 -162 14 -148Q38 -154 34 -132Q36 -122 24 -118V-88Q0 -96 -24 -88Z" fill="#fff" stroke="#c9ced6" stroke-width="2.5"/></g>`, { c });
  const cooks = (d, at = 60) => [0, 1, 2].map((k) => d.g("cook" + k, at + k * 80, 272, `${d.person("cp" + k, 0, 0, { style: ["short", "curly", "short"][k], hair: "#2a211d", moustache: k === 1 ? "" : "#2a211d", cloth: ["#4f7a55", "#a6583c", "#5c6f9e"][k], skin: ["#a96b3d", "#c58a5a", "#94592f"][k], s: 0.85 })}<path d="M-22 -92h44v-12q-22 -10 -44 0z" fill="#fff"/>`)).join("");
  const car = `<path d="M-24 0V-8L-14 -10L-8 -20H10L18 -10L26 -8V0Z" fill="#4fd07a"/><circle cx="-13" cy="1" r="6" fill="#20303f" stroke="#cfd8e3" stroke-width="2"/><circle cx="15" cy="1" r="6" fill="#20303f" stroke="#cfd8e3" stroke-width="2"/>`;
  const guest = (d, k, x) => d.person("g" + k + x, x, 288, { style: ["short", "bun", "curly", "long"][k % 4], hair: "#2a211d", cloth: ["#7d5a94", "#2f7f7c", "#b0812f", "#94485f"][k % 4], skin: ["#b97a4b", "#a96b3d", "#c58a5a"][k % 3], s: 0.5 });
  const sys = (d, extra, o = {}) => d.system({ cus: [0.87, 2, "Customers", "🧑", o], num: [1.99, 2, "Number machine", "", { ...o, w: 160 }], eng: [3.1, 2, "Engine", "⚙️", o.eng || o], scr: [4.08, 2, "Screens", "", o] }, ["cus>num", "num>eng", "eng>scr"], extra);

  window.LabFilm.films["sc-s4-c3"] = { title: "When the cook shouts: Stop!", cast: { ...T },
    scenes: [
      { name: "The kitchen", draw: (d) => `${bg("#6b4a5a", "#8a5f48")}${d.title("When the cook", "shouts: Stop!", 52)}
          ${cooks(d)}${hatcook(d, "head", 340, 278, 0.95)}${d.table()}${pot(60)}${pot(140)}${pot(220)}
          ${d.g("steam", 0, 0, [60, 140, 220].map((x) => `<path d="M${x - 6} 296q-10 -12 0 -24t0 -22M${x + 12} 296q-10 -12 0 -24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>`).join(""))}
          <g transform="translate(530 306)">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => plate((k % 3 - 1) * 9, -10 - k * 11)).join("")}${basin}</g>
          ${d.sign("stop", 446, 140, "Stop!", { size: 30, fill: "#fff" })}`,
        lines: [
          { say: "It's a big wedding. Then the head cook shouts: stop!", gap: 0.8, do: (s) => { s.show("stop"); s.hide("steam"); [0, 1, 2].forEach((k) => s.move("cook" + k, 18, 0)); } },
        ] },
      { name: "The rush", draw: (d) => `${bg("#e3d3cf", "#c4a9a1")}
          ${[40, 492].map((x) => `<rect x="${x}" y="34" width="108" height="72" rx="6" fill="#20303f" stroke="#39434f" stroke-width="6"/><path d="M${x + 14} 86l22 -14l18 6l20 -26l20 8" stroke="#8fc1ff" stroke-width="4" fill="none"/>`).join("")}
          ${d.g("big", 320, 74, `<rect x="-140" y="-58" width="280" height="116" rx="8" fill="#20303f" stroke="#39434f" stroke-width="7"/><path d="M-118 40L-60 32L-30 18L0 -10L26 -36" stroke="#5fe08a" stroke-width="6" fill="none"/>${d.g("car", 72, 30, car, { c: "h" })}${d.g("flat", 0, 0, `<path d="M26 -36H118" stroke="#ffd54a" stroke-width="6"/>`, { c: "h" })}`)}
          ${d.who("shankar", 130, 262, 1.25)}${d.who("hari", 510, 262, 1.25)}${d.table()}
          ${d.g("bell", 320, 324, `<path d="M-26 0C-22 -6 -23 -48 0 -48C23 -48 22 -6 26 0Z" fill="#d6a53c"/><rect x="-31" y="-2" width="62" height="8" rx="4" fill="#b4862a"/>`)}
          ${d.cups(548)}${d.g("timer", 430, 338, `<circle r="28" fill="#fffaf0" stroke="#e8a317" stroke-width="6"/><path d="M-5 -36h10" stroke="#e8a317" stroke-width="7"/>`)}${d.g("sec", 430, 338, d.text(0, 7, "2.9", { size: 22, w: 800 }), { c: "h" })}
          ${d.g("arms", 130, 262, `<path d="M-42 22Q-74 0 -68 -44M42 22Q74 0 68 -44" stroke="#3d6f8e" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="-68" cy="-54" r="10" fill="#b97a4b"/><circle cx="68" cy="-54" r="10" fill="#b97a4b"/>`, { c: "h" })}
          ${d.num("acc", 320, 76, "1 million", "accounts")}`,
        lines: [
          { say: "Tvara is in year two, with a million accounts.", cap: "Tvara is in year 2, with 1 million accounts.", gap: 0.4, do: (s) => { s.hide("big"); s.show("acc"); s.cam(320, 180, 1.1); } },
          { say: "This morning, everybody wants one share: a small maker of electric cars.", gap: 0.4, do: (s) => { s.hide("acc"); s.show("big", "car"); s.cam(320, 150, 1.2); } },
          { by: "shankar", say: "Thirty-eight thousand orders a second! On the trading floor, we'd be dancing!", cap: "38,000 orders a second! On the trading floor, we'd be dancing!", gap: 0.8, do: (s) => { s.show("arms"); s.on("shankar", "hop"); s.cam(220, 190, 1.2); } },
          { say: "And then the line stops. For three seconds, nothing moves.", cap: "And then the line stops. For 2.9 seconds, nothing moves.", gap: 1, do: (s) => { s.off("shankar", "hop"); s.hide("arms"); s.show("flat", "sec"); s.cam(330, 190, 1.1); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#e3d3cf", "#c4a9a1")}${d.who("kishore", 110, 262, 1.25)}${d.table()}
          ${d.phone("ph", 270, 190, `${d.text(0, -28, "₹412.00", { size: 20, w: 800 })}<rect x="-34" y="10" width="68" height="34" rx="9" fill="#2f8f5b"/>${d.g("tap", 0, 27, `<rect x="-34" y="-17" width="68" height="34" rx="9" fill="#1d6440"/>`, { c: "h" })}${d.text(0, 34, "Buy", { size: 20, w: 800, fill: "#fff" })}`, { s: 1.1 })}
          ${d.sign("paid", 510, 190, ["You paid", "up to ₹444.10"], { size: 22, fill: "#fffdf6" })}
          ${d.g("ask", 380, 212, d.text(0, 0, "?", { size: 64, w: 800, fill: "#b4571d" }), { c: "h" })}`,
        lines: [
          { say: "One customer sees four hundred and twelve rupees, and taps: buy.", cap: "One customer sees ₹412, and taps: buy.", gap: 0.5, do: (s) => s.show("tap") },
          { say: "Some shares cost four hundred and forty-four. But nobody cheated. So what happened?", cap: "Some shares cost ₹444. But nobody cheated. So what happened?", gap: 1, do: (s) => s.show("paid", "ask") },
        ] },
      { name: "How an order travels", draw: (d) => sys(d, "", { c: "h" }),
        lines: [
          { say: "Every order gets a number, like in the first story.", gap: 0.4, do: (s) => { s.show("cus", "num"); s.go("cus", "num", { t: "1", wait: 500 }); s.go("cus", "num", { t: "2", wait: 1400 }); } },
          { say: "Then the engine matches buyers and sellers.", gap: 0.4, do: (s) => { s.show("eng"); s.go("num", "eng", { t: "1", wait: 300 }); s.go("num", "eng", { t: "2", wait: 1100 }); } },
          { say: "And the screens show the new price.", gap: 0.5, do: (s) => { s.show("scr"); s.go("eng", "scr", { t: "412", wait: 400 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#e3d3cf", "#c4a9a1"), ["naveen", "kumud", "sahana", "hari"], { tea: false, extra: `
          ${d.g("pager", 92, 340, `<rect x="-20" y="-36" width="40" height="66" rx="6" fill="#39434f"/><rect x="-13" y="-29" width="26" height="19" rx="3" fill="#a9d8a0"/><path d="M-9 2h18M-9 14h18" stroke="#8b97a5" stroke-width="5" stroke-dasharray="4 3"/>`)}
          ${d.g("book", 236, 345, `<rect x="-48" y="-20" width="96" height="40" rx="5" fill="#94485f"/>${d.text(0, 6, "Why Book", { size: 17, w: 800, fill: "#fff" })}<path d="M38 14L70 -22" stroke="#2f5d8c" stroke-width="7" stroke-linecap="round"/>`)}
          ${d.g("tea", 500, 306, `<path d="M-11 -12h22l-3 26h-16z" fill="#fff"/><path d="M-8 -7h16l-1 8h-14z" fill="#a85f2c"/>`)}
          ${d.sign("board", 290, 78, ["10:31 stop", "10:44 stop again"], { size: 24, fill: "#20303f", ink: "#ffd54a" })}
          ${d.g("lap", 396, 306, d.laptop("l", 0, 0, d.text(0, 8, "0 wrong sales", { size: 28, w: 800, fill: "#7df0a8" }), { s: 0.62 }), { c: "h" })}
          ${d.sign("note", 420, 92, "Fine at 50", { size: 20, fill: "#ffe9a8" })}` }),
        lines: [
          { by: "naveen", say: "Someone says it's this morning's new version. We took it back. It stopped again.", gap: 0.5, do: (s) => { s.show("board"); s.cam(250, 190, 1.15); } },
          { by: "kumud", say: "Then did we match against a wrong list?", gap: 0.8, do: (s) => { s.hide("board"); s.cam(240, 250, 1.4); } },
          { by: "sahana", say: "No. I played everything again. Every sale fits the true list.", gap: 0.5, do: (s) => { s.show("lap"); s.cam(400, 250, 1.4); } },
          { by: "hari", say: "I once said: this engine is fine at fifty orders a second. That was my mistake.", cap: "I once said: this engine is fine at 50 orders a second. That was my mistake.", gap: 0.8, do: (s) => { s.hide("lap"); s.show("note"); s.move("tea", 0, 44); s.cam(420, 200, 1.25); } },
          { by: "kumud", say: "Why? What does it do with every order?", gap: 0.8, do: (s) => { s.hide("note"); s.cam(380, 240, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 52, "10:52, and the engine can stop again at any time"),
        lines: [
          { say: "Now you. The engine makes rubbish, and must stop to clean. What's the real repair?", gap: 0.2, ask: [
            { l: "A", t: "Turn off the extra notes that the engine writes" },
            { l: "B", t: "Take back this morning's new version" },
            { l: "C", t: "Build the engine so that it uses the same memory again and again" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The team did it. But the big stop still comes, only later. C is better: make almost no rubbish.",
            B: "The team tried that too, and the engine stopped again. C is better: make almost no rubbish.",
            C: "Good choice! It takes some weeks. But without rubbish, nobody has to stop and clean." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen()}
          ${d.g("door", 0, 0, `<rect x="20" y="140" width="150" height="190" rx="70" fill="#5c3a4a"/>${[0, 1, 2].map((k) => guest(d, k, 54 + k * 40)).join("")}${d.g("more", 0, 0, [3, 4, 5].map((k) => guest(d, k, 74 + (k - 3) * 40)).join(""), { c: "h" })}`)}
          ${cooks(d, 230)}
          ${d.g("sink", 548, 306, `${[0, 1, 2].map((k) => plate(0, -10 - k * 11)).join("")}${d.g("pile", 0, 0, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => plate((k % 3 - 1) * 9, -10 - k * 11)).join(""), { c: "h" })}${basin}`)}
          ${d.g("hari", 110, 262, d.who("hari", 0, 0, 1.3), { c: "h" })}
          ${d.table()}
          ${d.g("old", 300, 210, d.phone("op", 0, 0, d.text(0, 8, "₹412", { size: 26, w: 800, fill: "#9aa3ad" }), { s: 1.05 }), { c: "h" })}
          ${d.sign("gb", 290, 80, "1.4 GB a second", { size: 24 })}
          ${d.bars("b1", 230, 70, 174, [["Stop 2.9", 1, "", "#e8a317"]], { ink: "#22303c" })}${d.bars("b2", 230, 140, 300, [["Line 5.0", 1, "", "#4f8fd0"]], { ink: "#22303c" })}
          ${d.rule("Rubbish now is a stop later.", "The line lasts longer than the stop.")}`,
        lines: [
          { say: "For every order, the engine takes new plates. One point four gigabytes, every second.", cap: "For every order, the engine takes new plates. 1.4 GB, every second.", gap: 0.5, do: (s) => { s.show("gb", "pile"); [0, 1, 2].forEach((k) => s.send([[230 + k * 80, 250], [548, 190]], { t: "plate", fill: "#fffdf6", wait: k * 450 })); } },
          { say: "When the sink is full, everybody must stop and wash. Outside, the line grows.", gap: 0.6, do: (s) => { s.hide("gb"); [0, 1, 2].forEach((k) => s.move("cook" + k, 60, 8)); s.show("more"); } },
          { by: "hari", say: "Three seconds to clean. And five more, until the line is gone.", cap: "2.9 seconds to clean. And 5 more, until the line is gone.", gap: 0.8, do: (s) => { s.hide("door", "cook0", "cook1", "cook2", "sink"); s.show("hari", "b1", "b2"); } },
          { say: "The customer's screen was old. Earlier orders had already bought the cheap shares.", gap: 0.6, do: (s) => { s.hide("hari", "b1", "b2"); s.show("old", "door"); [0, 1, 2].forEach((k) => s.send([[250, 200], [60 + k * 40, 236]], { t: "₹412", wait: 500 + k * 600, ms: 1400 })); } },
          { say: "Rubbish now is a stop later. And the line lasts longer than the stop.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("ring", 400, 292, `<circle r="52" fill="none" stroke="#8b97a5" stroke-width="15"/><g>${[0, 1, 2, 3, 4, 5].map((k) => `<circle cx="${Math.round(52 * Math.cos(k * Math.PI / 3))}" cy="${Math.round(52 * Math.sin(k * Math.PI / 3))}" r="14" fill="#fffdf6" stroke="#5d656f" stroke-width="3"/>`).join("")}<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="12s" repeatCount="indefinite"/></g>`, { c: "h" })}
          ${d.g("empty", 548, 280, basin, { c: "h" })}
          ${d.then("Before: 2.9 seconds", "Now: 0.0004 seconds", 352)}
          ${d.g("buy", 250, 296, d.phone("bp", 0, 0, `<rect x="-34" y="-18" width="68" height="36" rx="9" fill="#2f8f5b"/>${d.text(0, 7, "Buy", { size: 24, w: 800, fill: "#fff" })}`, { s: 0.9 }), { c: "h" })}
          ${d.g("fence", 400, 296, `<path d="M-60 40V4M-30 40V4M0 40V4M30 40V4M60 40V4M-70 16H70" stroke="#d9a15a" stroke-width="8" stroke-linecap="round"/>${d.sign("lim", 0, -26, "Limit +5%", { size: 22, c: "" })}`, { c: "h" })}
          ${d.g("part", 250, 296, d.phone("pp", 0, 0, [0, 1, 2, 3].map((k) => `<rect x="-30" y="${36 - k * 30}" width="60" height="24" rx="5" fill="${k < 2 ? "#e8a317" : "#cfd6de"}"/>`).join(""), { s: 0.9 }), { c: "h" })}
          ${d.sign("price", 320, 62, "The price: maybe only a part", { size: 22 })}`, { eng: { fill: "#ffd54a" } }),
        lines: [
          { say: "The new engine has a ring of plates. Each plate is used, washed and used again.", gap: 0.4, do: (s) => s.show("ring", "empty") },
          { say: "The test has double the orders. The longest stop is under a thousandth of a second.", cap: "The test has 76,000 orders a second. The longest stop is 0.4 milliseconds.", gap: 0.8, do: (s) => { s.hide("ring", "empty"); s.show("before", "after"); } },
          { say: "And nobody pays more than five percent above the last price.", cap: "And nobody pays more than 5% above the last price.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("buy", "fence"); } },
          { say: "The price: sometimes you get only a part of what you wanted.", gap: 0.6, do: (s) => { s.hide("buy", "fence"); s.show("price", "part"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Every small piece of rubbish", "comes back as waiting time."], "So reuse what you have,", "and give every buy a limit.", `
          <g transform="translate(74 268) scale(.85)">${basin}${plate(0, -12)}</g>
          ${d.g("shine", 74, 236, `<path d="M-42 -4l-12 -10M42 -4l12 -10M0 -18v-18" stroke="#e8a317" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${hatcook(d, "head", 164, 318, 0.8, "h")}${d.sign("rice", 106, 104, "More rice?", { size: 22 })}`),
        lines: [
          { by: "hari", say: "Every small piece of rubbish comes back as waiting time.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So reuse what you have, and give every purchase a limit.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "shankar", say: "And the head cook? What does he shout now?", gap: 0.8, do: (s) => s.show("head", "rice") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.show("shine"); s.cam(); } },
        ] },
    ] };
})();
