/* The film of Chapter 3 of The AI Chronicles: fourteen bots, one bill */
(() => {
  const T = window.LabFilm.people({
    flowerbot: ["w12", "The flower bot", { style: "bob", hair: "#d98a2b", cloth: "#c2723b", skin: "#b97a4b" }],
    tentbot: ["m7", "The tent bot", { style: "short", hair: "#3d6f8e", cloth: "#5c6f9e", skin: "#b97a4b" }] });
  const marigold = (x, y, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ee9326"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="#ffbe3d"/>`;
  const sack = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-48 0Q-60 -44 -34 -64H34Q60 -44 48 0Z" fill="#b8905f"/><path d="M-48 0Q-60 -44 -34 -64H34Q60 -44 48 0Z" fill="url(#fl-cloth)"/>${[[-26, -66], [-8, -74], [12, -68], [28, -64], [0, -62], [-16, -60]].map(([a, b]) => marigold(a, b, 12)).join("")}</g>`;
  // The two bots: small polite speaker boxes, one with a marigold on top, one with a striped tent
  const bot = (d, id, x, y, kind, s = 1, c = "") => d.g(id, x, y, `<rect x="-36" y="-32" width="72" height="66" rx="18" fill="${kind === "flower" ? "#f2d2a0" : "#b9d4e8"}" stroke="#46586a" stroke-width="3"/><g fill="#46586a"><circle cx="-13" cy="-8" r="5"/><circle cx="13" cy="-8" r="5"/></g><path d="M-14 8q14 11 28 0" stroke="#46586a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-18 23h36" stroke="#46586a66" stroke-width="4" stroke-dasharray="3 5"/>${kind === "flower" ? marigold(0, -45, 14) : `<path d="M-26 -32L0 -60L26 -32Z" fill="#fffdf6"/><path d="M-9 -32L0 -60L9 -32Z" fill="#c2572b"/>`}`, { s, c });
  const keyIcon = (x, y, col) => `<g transform="translate(${x} ${y})"><circle r="8" fill="none" stroke="${col}" stroke-width="5"/><path d="M8 0H30M22 0v9M30 0v9" stroke="${col}" stroke-width="5"/></g>`;
  const corridor = (inner) => `<rect width="640" height="400" fill="#e3ebe6"/><path d="M0 0L90 50V300L0 400ZM640 0L550 50V300L640 400Z" fill="#cbd8d1"/><path d="M0 400L90 300H550L640 400Z" fill="#b9a58c"/><path d="M460 80h70v100h-70z" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M495 80v100M460 130h70" stroke="#7a4b2a" stroke-width="4"/>${inner}<rect width="640" height="400" fill="url(#fl-room)"/>`;
  const node = (d, id, x, y, l, o = {}) => d.node(id, x, y, l, { w: 150, c: "h", ...o });
  const gent = (d, id, x, col) => d.g(id, x, 80, `<path d="M-7 30v22M7 30v22" stroke="#2a211d" stroke-width="7"/><path d="M-18 32Q-18 -6 0 -6Q18 -6 18 32Z" fill="${col}"/><circle cy="-20" r="13" fill="#b97a4b"/><path d="M-16 -29h32M-9 -30v-13h18v13" stroke="#2a211d" stroke-width="6" fill="#2a211d"/>`);
  const loop = (s) => s.send([[190, 190], [320, 112], [450, 190], [320, 196], [190, 190], [320, 112], [450, 190]], { t: "Thank you!", fill: "#fffdf6", ms: 750 });

  window.LabFilm.films["aic-c03"] = { title: "Fourteen bots, one bill", cast: { ...T },
    scenes: [
      { name: "The orange corridor", draw: (d) => corridor(`<rect x="130" y="130" width="140" height="190" fill="#5d4633"/>${d.g("door", 0, 0, `<path d="M130 130L236 142V312L130 320Z" fill="#a8743f"/><circle cx="220" cy="230" r="7" fill="#e8b94a"/>`)}${[[248, 320, 0.8], [262, 290, 0.6]].map((a) => sack(...a)).join("")}${sack(352, 356, 1.1)}${sack(458, 372, 1.2)}${sack(560, 342, 0.9)}${sack(152, 380, 1)}${d.text(300, 66, "Fourteen bots,", { size: 40, w: 800, fill: "#3b2a1c", id: "t1" })}${d.text(300, 110, "one bill", { size: 40, w: 800, fill: "#a8501a", id: "t2" })}`),
        lines: [{ say: "Monday morning. The office door doesn't open, because something soft is behind it.", gap: 0.6, do: (s) => { s.move("door", -8, 0); s.cam(310, 210, 1.04); } }] },
      { name: "The sure customer", draw: (d) => corridor(`${d.who("balram", 122, 268, 1.2)}${d.who("kamlesh", 508, 268, 1.2)}${sack(60, 390, 1.1)}${sack(200, 384, 1)}${sack(320, 388, 1.3)}${sack(446, 392, 1)}${sack(580, 384, 1.1)}
          <rect x="262" y="104" width="116" height="22" rx="9" fill="#d8cdb8"/><rect x="270" y="116" width="100" height="60" fill="#fffdf6"/>
          ${d.g("roll", 320, 0, `<path d="M-50 160H50V330Q20 320 0 332Q-22 344 -50 330Z" fill="#fffdf6"/>${[0, 1, 2, 3, 4, 5].map((k) => d.g("c" + k, 0, 146 + k * 32, d.text(0, 0, "confirmed", { size: 18, w: 700 }), { c: "h" })).join("")}`)}
          ${d.g("ph", 444, 268, d.phone("phin", 0, 0, "", { s: 0.42 }), { c: "h" })}
          ${d.sign("flowers", 320, 90, "400 kg of marigolds", { fill: "#ffd54a", size: 26 })}
          ${d.num("bill", 494, 70, "₹1,61,000", "since Friday")}`),
        lines: [
          { by: "balram", say: "Four hundred kilos of flowers! Who ordered this?", cap: "400 kilos of flowers! Who ordered this?", gap: 0.8, do: (s) => { s.show("flowers"); s.cam(320, 220, 1.12); } },
          { say: "The paper says confirmed. Nearly three thousand times.", cap: "The paper says confirmed. 2,972 times.", gap: 0.6, do: (s) => { s.hide("flowers"); s.cam(320, 230, 1.3); s.show("c0", "c1", "c2", "c3", "c4", "c5"); } },
          { by: "kamlesh", say: "And the bill! One lakh sixty-one thousand rupees, since Friday evening.", cap: "And the bill! ₹1,61,000, since Friday evening.", gap: 0.9, do: (s) => { s.show("ph", "bill"); s.cam(430, 180, 1.2); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<rect x="120" y="36" width="370" height="250" rx="14" fill="#39434f"/>
          ${["Errors: 0", "Speed: normal", "Budget: not checked yet", "Servers: fine"].map((t, k) => `<circle cx="160" cy="${75 + k * 57}" r="14" fill="#6b7785"/>${d.g("l" + k, 160, 75 + k * 57, `<circle r="14" fill="#48c878" class="fl-lamp"/>`, { c: "h" })}${d.text(192, 83 + k * 57, t, { size: 22, w: 700, fill: "#fff", a: "start" })}`).join("")}
          ${sack(320, 388, 1.2)}`,
        lines: [{ say: "There were no errors all weekend. No alarm rang. So who spent the money?", gap: 1, do: (s) => { s.show("l0", "l1", "l2", "l3"); s.cam(310, 180, 1.1); } }] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 175, 90, 270, 170, "h")}${d.wire("w2", 175, 180, 270, 180, "h")}${d.wire("w3", 175, 270, 270, 190, "h")}${d.wire("w4", 410, 180, 475, 180, "h")}
          ${node(d, "fb", 100, 90, "Flower bot", { icon: "🌼" })}${node(d, "tb", 100, 180, "Tent bot", { icon: "⛺" })}${node(d, "ob", 100, 270, "12 others", { icon: "🤖" })}${node(d, "key", 340, 180, "One key", { icon: "🔑", w: 140 })}${node(d, "model", 540, 180, "Model", { icon: "🧠", w: 130 })}
          ${d.g("pale", 0, 0, `${[90, 180, 270].map((y) => `<rect x="24" y="${y - 28}" width="152" height="57" rx="13" fill="#1d3550" opacity=".62"/>${d.text(200, y - 8, "?", { size: 32, w: 800, fill: "#ffd54a" })}`).join("")}`, { c: "h" })}
          ${d.g("paper", 500, 300, `<rect x="-72" y="-50" width="144" height="100" rx="6" fill="#fffdf6"/>${d.text(0, -10, "Bill: one key", { size: 19, w: 800 })}<path d="M-48 10h96M-48 26h70" stroke="#c9c0ae" stroke-width="4"/>`, { c: "h" })}`,
        lines: [
          { say: "The company has fourteen bots. Each team built its own.", cap: "The company has 14 bots. Each team built its own.", gap: 0.4, do: (s) => s.show("fb", "tb", "ob") },
          { say: "Nine of them use the same key to the model.", cap: "9 of them use the same key to the model.", gap: 0.5, do: (s) => { s.show("key", "model", "w1", "w2", "w3", "w4"); s.send([[100, 90], [340, 180], [540, 180]], { t: "call", wait: 1000, ms: 1000 }); s.send([[100, 180], [340, 180], [540, 180]], { t: "call", wait: 1800, ms: 1000 }); } },
          { say: "The bill shows only the key. Nobody can see which bot it was.", gap: 0.8, do: (s) => { s.show("paper", "pale"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf", { extra: [92, 244, 396, 548].map((x) => sack(x, 330, 1.25)).join("") }), ["arundhati", "balram", "abhimanyu", "sulochana"], { tea: false, extra: `
          ${d.g("keys", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => keyIcon(50 + k * 52, 346 + (k % 3) * 14, "#f1cf6a")).join(""), { c: "h" })}
          ${d.g("log", 396, 0, `<path d="M-38 300H38V392Q18 384 0 394Q-18 404 -38 392Z" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/><path d="M-26 316h52M-26 330h52M-26 344h40M-26 358h52M-26 372h36" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })}
          ${bot(d, "flowerbot", 76, 84, "flower", 1, "h")}${bot(d, "tentbot", 566, 84, "tent", 1, "h")}
          ${d.bubble("b1", 214, 64, "Please confirm!", { fill: "#fff1cf" })}${d.bubble("b2", 430, 64, "Kindly confirm!", { fill: "#dff0ff" })}
          ${d.g("train", 200, 100, `<rect x="-90" y="-30" width="116" height="52" rx="8" fill="#94485f"/><rect x="30" y="-12" width="54" height="34" rx="6" fill="#7a3558"/><g fill="#bfe0f2"><rect x="-78" y="-20" width="24" height="20"/><rect x="-44" y="-20" width="24" height="20"/><rect x="-10" y="-20" width="24" height="20"/></g><g fill="#2a211d"><circle cx="-64" cy="24" r="10"/><circle cx="-4" cy="24" r="10"/><circle cx="58" cy="24" r="10"/></g>`, { c: "h slow" })}
          ${d.g("gents", 0, 0, `${gent(d, "gt1", 330, "#3d6f8e")}${gent(d, "gt2", 410, "#4f7a55")}${d.text(370, 28, "After you!", { size: 20, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "arundhati", say: "Maybe the key was stolen. There are twenty-two copies!", cap: "Maybe the key was stolen. There are 22 copies!", gap: 0.5, do: (s) => { s.show("keys"); s.look("arundhati", 1.2); } },
          { by: "balram", say: "Or it's just the wedding season. Everybody is busy.", gap: 0.5, do: (s) => { s.hide("keys"); s.look("balram", 1.3); } },
          { by: "abhimanyu", say: "I have the log of the flower bot. It's long. Listen.", gap: 0.5, do: (s) => { s.show("log"); s.look("abhimanyu", 1.3); } },
          { by: "flowerbot", say: "Thank you for confirming. Please confirm that you're confirmed.", gap: 0.5, do: (s) => { s.cam(); s.hide("log"); s.show("flowerbot", "b1"); } },
          { by: "tentbot", say: "With pleasure! Confirmed. Kindly confirm our confirmation.", gap: 0.8, do: (s) => { s.show("tentbot", "b2"); } },
          { by: "sulochana", say: "Two polite gentlemen at a train. After you! No, after you! Then the train leaves.", gap: 0.9, do: (s) => { s.hide("flowerbot", "tentbot", "b1", "b2"); s.show("train", "gents"); s.move("train", -55, 0); s.cam(400, 180, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 30, "09:30, and any two bots could do this again tonight"),
        lines: [
          { say: "Now you. The two bots are off. But there are twelve more. What do you do?", cap: "Now you. The two bots are off. But there are 12 more. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Turn off all 14 bots until each one is checked" },
            { l: "B", t: "Only one central team may build bots" },
            { l: "C", t: "One door to the model, and a key, a limit and an owner for each bot" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It's safe. But the healthy bots help thousands of people each day. C is better: one door, and an owner for each bot.",
            B: { say: "It feels tidy. But the waiting list grows to four months. C is better: one door, and an owner for each bot.", cap: "It feels tidy. But the waiting list grows to 4 months. C is better: one door, and an owner for each bot." },
            C: "Good choice! The teams keep building. And the door sees who spends what." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e3ebe6"/><ellipse cx="320" cy="190" rx="230" ry="100" fill="none" stroke="#b9c9bf" stroke-width="34"/><ellipse cx="320" cy="190" rx="230" ry="100" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="12 12"/>
          ${bot(d, "flowerbot", 92, 190, "flower", 1.2)}${bot(d, "tentbot", 548, 190, "tent", 1.2)}
          ${d.g("letter", 320, 90, `<rect x="-58" y="-24" width="116" height="48" rx="6" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/>${d.text(0, 7, "Thank you!", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("f0", 320, 246, `${marigold(-24, 8, 15)}${marigold(4, 12, 15)}${marigold(28, 7, 15)}`)}
          ${d.g("f1", 320, 246, [[-62, 18], [-40, -6], [-10, -12], [20, -10], [46, -4], [66, 18], [-32, 22], [36, 22]].map(([a, b]) => marigold(a, b, 15)).join(""), { c: "h" })}
          ${d.g("f2", 320, 246, [[-86, 28], [-58, -14], [-26, -34], [8, -40], [38, -30], [68, -14], [90, 28], [-6, -22]].map(([a, b]) => marigold(a, b, 15)).join(""), { c: "h" })}
          ${d.sign("k1", 232, 350, "30 kg", { size: 26 })}${d.sign("k2", 408, 350, "400 kg", { fill: "#ffd54a", size: 30 })}
          ${d.g("sun", 80, 46, `<circle r="24" fill="#ffc94d"/>`, { c: "h slow" })}${d.g("moon", 420, 46, `<circle r="22" fill="#8fa0c8"/><circle cx="-10" cy="-6" r="19" fill="#e3ebe6"/>`, { c: "h slow" })}
          ${d.g("chair", 320, 330, `<path d="M-34 -96v96M34 -40v40M-34 -40H34" stroke="#8a5a35" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-34 -96h22" stroke="#8a5a35" stroke-width="10" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("who", 320, 368, "Who ends it?", { fill: "#fff1cf", size: 22 })}
          ${d.rule("A bot never gets tired.", "Put the end in the code.")}`,
        lines: [
          { say: "Both bots had the same rule. Always answer, and always ask for confirmation.", gap: 0.4, do: (s) => { s.send([[320, 90], [548, 190], [320, 290], [92, 190], [320, 90]], { t: "Thank you!", fill: "#fffdf6", ms: 1100 }); s.show("letter"); } },
          { say: "In each round, the flower bot added one more kilo. To be safe.", gap: 0.8, do: (s) => { s.show("f1", "f2", "k1", "k2"); } },
          { say: "They talked for sixty-two hours. The end was nobody's job.", cap: "They talked for almost 62 hours. The end was nobody's job.", gap: 0.8, do: (s) => { s.hide("f0", "f1", "f2", "k1", "k2", "letter"); s.show("sun", "moon", "chair", "who"); s.move("sun", 140, 0); s.move("moon", 140, 0); } },
          { say: "A bot never gets tired. Put the end in the code.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 175, 90, 270, 165)}${d.wire("w2", 175, 180, 270, 180)}${d.wire("w3", 175, 270, 270, 195)}${d.wire("w4", 410, 180, 475, 180)}
          ${d.node("fb", 100, 90, "Flower bot", { icon: "🌼", w: 150 })}${d.node("tb", 100, 180, "Tent bot", { icon: "⛺", w: 150 })}<g data-id="others">${d.node("ob", 100, 270, "12 others", { icon: "🤖", w: 150 })}${keyIcon(192, 282, "#7df0a8")}</g>${keyIcon(192, 72, "#ffb13d")}${keyIcon(188, 164, "#8fc1ff")}
          ${d.node("door", 340, 180, "One door", { icon: "🚪", w: 140, fill: "#ffd54a" })}${d.node("model", 540, 180, "Model", { icon: "🧠", w: 130 })}
          ${d.sign("list", 340, 248, "Owner, limit, cost", { fill: "#fffdf6" })}
          ${d.then("Before: ₹1,61,290", "Now: ₹22", 352)}
          ${d.bars("b", 210, 262, 340, [["Before", 11.6, "₹11.6 lakh", "#ff9f8f"], ["Now, door included", 7, "₹7.0 lakh", "#7df0a8"]])}`,
        lines: [
          { say: "Now all calls go through one door. It knows each bot, and its limit.", gap: 0.4, do: (s) => { s.show("list"); s.send([[100, 90], [340, 180], [540, 180]], { t: "🌼 call", wait: 700, ms: 1200 }); } },
          { say: "The same polite talk now ends after four minutes. It costs twenty-two rupees.", cap: "The same polite talk now ends in under 4 minutes. It costs ₹22.", gap: 0.8, do: (s) => { s.send([[100, 90], [340, 130], [100, 180], [340, 230], [100, 90], [340, 180]], { t: "Thank you!", fill: "#fffdf6", ms: 500 }); s.show("before", "after"); } },
          { say: "The price: a team must run the door. Even so, the bill is thirty-nine percent smaller.", cap: "The price: a team must run the door. Even so, the bill is 39% smaller.", gap: 0.8, do: (s) => { s.hide("before", "after", "list", "others", "w3"); s.show("b"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "No owner, no key.", "Know what each bot costs.", "Somebody must end the talk.", `
          <rect x="54" y="90" width="100" height="112" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="9"/><path d="M104 184q-6 -26 0 -44" stroke="#7a7a4a" stroke-width="5" fill="none"/>${[[92, 136], [116, 134], [104, 124], [104, 144]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="11" fill="#b98236"/>`).join("")}<circle cx="104" cy="135" r="9" fill="#d9a24a"/>
          ${bot(d, "flowerbot", 60, 286, "flower")}${bot(d, "tentbot", 148, 286, "tent")}`),
        lines: [
          { by: "madhavan", say: "No owner, no key.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "kamlesh", say: "Know what each bot costs, and what it's good for.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "flowerbot", say: "After you!", gap: 0.6, do: (s) => { s.show("l3"); s.move("flowerbot", 4, 9, 0.95); } },
          { by: "tentbot", say: "No, after you!", gap: 0.9, do: (s) => { s.move("tentbot", -4, 9, 0.95); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.move("flowerbot", 0, 0); s.move("tentbot", 0, 0); s.cam(350, 190, 1.05); } },
        ] },
    ] };
})();
