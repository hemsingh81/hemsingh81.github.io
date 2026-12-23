/* The film of Chapter 19 of the AI Chronicles: the night of ten million */
(() => {
  const T = window.LabFilm.people({ girija: ["w52", "Girija, a grandmother", { style: "knot", hair: "#e4e4e4", cloth: "#7a2f38", shawl: "#8f2f3f", bindi: 1, skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const horse = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-46 0L-38 44M-22 4L-24 46M20 4L26 46M42 0L50 42" stroke="#f4f1ea" stroke-width="13" stroke-linecap="round"/><ellipse cy="-8" rx="58" ry="30" fill="#fbf9f3"/><path d="M32 -20L48 -74Q62 -92 76 -70L94 -52Q92 -40 76 -44L56 -6Z" fill="#fbf9f3"/><path d="M50 -74L46 -94L62 -80Z" fill="#fbf9f3"/><circle cx="68" cy="-66" r="3.5" fill="#3b2416"/><path d="M48 -76Q28 -52 34 -22" stroke="#c9b9a0" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M-56 -14Q-84 -4 -72 28" stroke="#d8cbb3" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-34 -34H22L28 12Q-6 24 -40 12Z" fill="#d9a92f"/><path d="M-38 6Q-6 18 26 6" stroke="#a8433a" stroke-width="5" fill="none"/>${[-30, -6, 18].map((a) => `<circle cx="${a}" cy="20" r="6" fill="#f1cf6a" stroke="#8a6a2a" stroke-width="2"/>`).join("")}`, { s });
  const spark = (d, id, x, y) => d.g(id, x, y, `<g stroke="#ffe9b0" stroke-width="4" stroke-linecap="round">${[[-40, 0], [0, 12], [40, -4]].map(([a, b]) => `<path d="M${a - 8} ${b}h16M${a} ${b - 8}v16"/>`).join("")}</g>`, { c: "h" });
  const tent = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-60 40L0 -44L60 40Z" fill="${c}"/><path d="M-18 40L0 -8L18 40Z" fill="#3a2a2a"/></g>`;
  const lamps = (n, y0, h) => Array.from({ length: n }, (_, k) => `<circle cx="${(k * 137.5) % 630 + 6}" cy="${y0 + (k * 61.8 + (k % 5) * 7) % h}" r="${2.5 + k % 3}" fill="#ffc96b" class="fl-lamp" style="--d:${(k % 7) * 0.3}s"/>`).join("");
  const nightSky = `<rect width="640" height="400" fill="#1c2140"/><path d="M0 200Q320 184 640 200V400H0Z" fill="#2b3a66"/>`;
  const pole = (x, on) => `<path d="M${x} 330V90" stroke="#8a93a6" stroke-width="10"/><path d="M${x - 24} 92L${x - 14} 66H${x + 14}L${x + 24} 92Z" fill="${on ? "#ffd54a" : "#565f73"}"/>`;
  const card = (x, y, inner = "") => `<rect x="${x - 17}" y="${y - 24}" width="34" height="48" rx="4" fill="#fff" stroke="#0004"/>${inner}`;
  const tick = (x, y) => `<path d="M${x - 9} ${y}l6 7l12 -14" stroke="#2f9a5a" stroke-width="5" fill="none"/>`;

  window.LabFilm.films["aic-c19"] = { title: "The night of ten million", cast: { ...T },
    scenes: [
      { name: "The river", draw: (d) => `${nightSky}<circle cx="96" cy="70" r="36" fill="#ffe9b0"/>${tent(40, 210, "#a6583c")}${tent(120, 196, "#5c6f9e", 0.7)}${tent(512, 196, "#7c7a3e", 0.7)}${lamps(110, 210, 186)}
          ${tent(560, 260, "#c2574b", 1.9)}${horse(d, "chandni", 558, 300, 0.55)}${spark(d, "spk", 558, 312)}
          ${d.text(320, 56, "The night", { size: 40, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 102, "of ten million", { size: 40, w: 800, fill: "#ffd54a", id: "t2" })}`,
        lines: [
          { say: "Ten million people come to the river tonight. And one little horse.", cap: "10 million people come to the river tonight. And one little horse.", gap: 0.8 },
          { say: "Nobody has the horse on the list.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.cam(500, 280, 1.8); s.move("chandni", 0, 7); s.show("spk"); } },
        ] },
      { name: "The empty card", draw: (d) => `${room(d)}${[60, 200, 340].map((x) => `<rect x="${x}" y="30" width="126" height="78" rx="8" fill="#31465c"/><path d="M${x + 16} 90l24 -22l22 12l40 -34" stroke="#7df0a8" stroke-width="4" fill="none"/>`).join("")}
          ${d.who("sulochana", 130, 262, 1.2)}${d.who("abhimanyu", 510, 262, 1.2)}${d.table()}
          ${d.g("hold", 190, 300, card(-14, 0) + card(0, -4) + card(14, 0))}
          ${d.g("book", 450, 344, `<rect x="-36" y="-22" width="72" height="50" rx="5" fill="#3d6f8e"/><path d="M-26 -10H26M-26 2H26M-26 14H10" stroke="#fff8" stroke-width="3"/>`)}
          ${d.g("twelve", 0, 0, Array.from({ length: 12 }, (_, k) => card(100 + k * 40, 355, tick(100 + k * 40, 355))).join(""), { c: "h" })}
          ${d.g("empty", 236, 190, `<rect x="-40" y="-56" width="80" height="112" rx="8" fill="#fff" stroke="#0005" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("count", 320, 140, "Known: 37, calling: 38", { size: 28, fill: "#22303c", ink: "#ffd54a" })}
          ${d.g("note", 320, 214, `<rect x="-92" y="-32" width="184" height="62" rx="4" fill="#ffe27a" transform="rotate(-3)"/>${d.text(0, 7, "Low priority. Friday.", { size: 18, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "In the morning, the team practises. Sulochana has planted twelve faults. All twelve are found.", cap: "In the morning, the team practises. Sulochana has planted 12 faults. All 12 are found.", do: (s) => { s.show("twelve"); } },
          { by: "sulochana", say: "And this card is empty. It's for the thing that I didn't think of.", gap: 0.8, do: (s) => { s.hide("twelve"); s.show("empty"); s.cam(190, 200, 1.45); } },
          { by: "abhimanyu", say: "We know thirty-seven programs that call Saarthi. But thirty-eight are calling.", cap: "We know 37 programs that call Saarthi. But 38 are calling.", gap: 0.8, do: (s) => { s.hide("empty"); s.show("count"); s.cam(420, 190, 1.25); } },
          { say: "It's one tiny call a minute. So they write a note: low priority, Friday.", cap: "It's 1 tiny call a minute. So they write a note: low priority, Friday.", gap: 0.8, do: (s) => { s.cam(320, 180, 1.2); s.show("note"); } },
        ] },
      { name: "The night", draw: (d) => `${nightSky}${tent(70, 240, "#a6583c")}${tent(580, 240, "#5c6f9e")}<path d="M0 300H640V400H0Z" fill="#4a3f4a"/>${lamps(40, 206, 60)}
          ${pole(250, false)}${d.who("girija", 250, 290, 1.15)}
          ${d.g("ph", 325, 322, `<rect x="-26" y="-42" width="52" height="84" rx="9" fill="#23282f"/><rect x="-21" y="-34" width="42" height="68" rx="4" fill="#eef4fa"/>`)}
          ${d.g("dots", 325, 322, `<g fill="#3d6f8e"><circle cx="-11" r="4.5"/><circle r="4.5"/><circle cx="11" r="4.5"/></g>`, { c: "h" })}
          ${d.g("big", 490, 150, `<rect x="-128" y="-92" width="256" height="184" rx="14" fill="#0f1830" stroke="#8a93a6" stroke-width="4"/>${Array.from({ length: 37 }, (_, k) => `<circle cx="${-105 + (k % 10) * 23.3}" cy="${-68 + Math.floor(k / 10) * 22}" r="7" fill="#35c46a"/>`).join("")}<rect x="-108" y="28" width="216" height="24" rx="8" fill="#ff9f6b"/>${d.text(0, 78, "Urgent lane: full", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { say: "One in the morning. Girija has lost her husband in the crowd.", do: (s) => { s.cam(260, 260, 1.4); } },
          { by: "girija", say: "He wears a green shawl. I asked the phone. Now I'm waiting for an answer.", gap: 0.8, do: (s) => { s.show("dots"); s.cam(300, 280, 1.55); } },
          { say: "The lane for urgent questions is full. But all thirty-seven programs look normal. Who fills it?", cap: "The lane for urgent questions is full. But all 37 programs look normal. Who fills it?", gap: 0.9, do: (s) => { s.cam(); s.show("big"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ visitors: [1, 2, "Visitors", "", { c: "h" }], gate: [2, 2, "Gateway", "", { c: "h" }], urgent: [3, 1, "Urgent lane", "", { c: "h" }], normal: [3, 3, "Normal lane", "", { c: "h" }], saarthi: [4, 2, "Saarthi", "", { c: "h" }] },
          ["visitors>gate", "gate>urgent", "urgent>saarthi", "gate>normal", "normal>saarthi"],
          d.g("key", 244, 108, `<circle cx="-14" r="11" fill="none" stroke="#ffd54a" stroke-width="6"/><path d="M-3 0H26M15 0v10M25 0v10" stroke="#ffd54a" stroke-width="6"/>`, { c: "h" })),
        lines: [
          { say: "Every question goes through a gateway. It looks at the key of the caller.", do: (s) => { s.show("visitors", "gate", "key"); s.go("visitors", "gate", { t: "question", wait: 700 }); } },
          { say: "Lost people go into the urgent lane. Everything else takes the normal one.", gap: 0.8, do: (s) => { s.show("urgent", "normal", "saarthi"); s.send([[244, 158], [396, 70], [548, 158]], { t: "lost", wait: 800, ms: 1600 }); s.send([[244, 158], [396, 246], [548, 158]], { t: "bus?", fill: "#c9f2d6", wait: 2600, ms: 1600 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#c9cfdc", "#9aa3b8", { sky: "#1c2140" }), ["balram", "madhavan", "jahnavi", "sulochana"], { extra: `
          ${d.g("lit", 0, 0, [515, 535, 577, 598].map((x, k) => `<circle cx="${x}" cy="${k % 2 ? 52 : 98}" r="8" fill="#ffd54a" class="fl-lamp" style="--d:${k * 0.3}s"/>`).join(""), { c: "h" })}
          ${d.g("board", 240, 84, `<rect x="-96" y="-44" width="192" height="88" rx="10" fill="#22303c"/>`)}
          ${d.g("back", 240, 84, `<path d="M50 0H-30" stroke="#ffd54a" stroke-width="11" stroke-linecap="round"/><path d="M-24 -18L-52 0L-24 18Z" fill="#ffd54a"/>`, { c: "h" })}
          ${d.g("whistle", 440, 318, `<path d="M-34 -30Q-10 24 6 0" stroke="#c2373f" stroke-width="5" fill="none"/><rect x="0" y="-12" width="40" height="20" rx="7" fill="#b9c2cc"/><circle cx="10" cy="4" r="14" fill="#b9c2cc"/><circle cx="10" cy="4" r="5" fill="#5a6470"/>`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="90" y="22" width="460" height="162" rx="16" fill="#22303cf7"/>${d.text(120, 56, "Known: 5.2 million", { size: 19, a: "start", fill: "#fff" })}<rect x="120" y="66" width="236" height="26" rx="7" fill="#8fc1ff"/>${d.text(120, 128, "Lane: 8.4 million", { size: 19, a: "start", fill: "#fff" })}<rect x="120" y="138" width="236" height="26" rx="7" fill="#ffd166"/><rect x="360" y="138" width="144" height="26" rx="7" fill="#ffd16633" stroke="#ffd166" stroke-width="3" stroke-dasharray="7 5"/>${Array.from({ length: 8 }, (_, k) => `<path d="M${364 + k * 17} 162l14 -22" stroke="#ffd166" stroke-width="3"/>`).join("")}${d.text(432, 128, "Nobody", { size: 22, w: 800, fill: "#ffd166" })}`, { c: "h" })}` }),
        lines: [
          { by: "balram", say: "The big model was slow. I moved some work to the small one. I'll move it back!", do: (s) => { s.show("back"); s.cam(180, 180, 1.25); } },
          { by: "balram", say: "No change. It isn't that.", gap: 0.8, do: (s) => { s.hide("back"); s.cam(160, 210, 1.4); } },
          { by: "madhavan", say: "Then people must help. Now, not later." },
          { by: "jahnavi", say: "Good. Cover your ears.", gap: 0.9, do: (s) => { s.show("whistle", "lit"); s.cam(440, 190, 1.2); } },
          { by: "sulochana", say: "Our programs use five point two million. The lane says eight point four. Who's the rest?", cap: "Our programs use 5.2 million. The lane says 8.4 million. Who's the rest?", gap: 0.9, do: (s) => { s.cam(); s.hide("whistle", "board"); s.show("cmp"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(1, 24, "01:24, and lost people are waiting"),
        lines: [
          { say: "Now you. Caller thirty-eight fills the urgent lane. Nobody knows who it is. What do you do?", cap: "Now you. Caller 38 fills the urgent lane. Nobody knows who it is. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Give the urgent lane more room" },
            { l: "B", t: "Hold caller 38 at one call a minute, like yesterday" },
            { l: "C", t: "First find out who it is, because it may be important" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It helps for a moment. But this caller has no limit, and may take that room too. B is better: hold the caller, then look for it.",
            B: "Good choice! It works in seconds, and you can undo it in seconds. You don't need to know who it is.",
            C: { say: "That sounds careful. But every minute, a hundred and fifty more people wait. B is better: hold it first, then ask calmly.", cap: "That sounds careful. But every minute, 150 more people wait. B is better: hold it first, then ask calmly." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d3b4"/>${Array.from({ length: 8 }, (_, k) => `<path d="M${k * 80} 0h80v60q-40 34 -80 0Z" fill="${["#c2574b", "#d9a92f", "#4f7a55", "#5c6f9e"][k % 4]}"/>`).join("")}<path d="M0 320H640V400H0Z" fill="#b8905f"/>
          ${d.sign("began", 320, 92, "Where it all began", { size: 24, c: "" })}
          <rect x="220" y="260" width="240" height="90" fill="#4a3528"/>
          ${d.laptop("lap", 340, 312, d.text(0, 6, ">_", { size: 30, fill: "#7df0a8" }), { s: 0.55 })}
          ${d.g("curtain", 340, 308, `<path d="M-118 -38H118V42Q98 30 78 42T38 42T-2 42T-42 42T-82 42T-118 42Z" fill="#7d5a94"/>`, { c: "slow" })}
          <rect x="200" y="246" width="280" height="18" rx="5" fill="#8a5a35"/><path d="M214 264V352M466 264V352" stroke="#8a5a35" stroke-width="12"/>
          ${horse(d, "chandni", 320, 207, 0.85)}${spark(d, "spk", 320, 250)}
          ${d.g("fu", -200, 0, d.who("fufa", 90, 270, 1.1) + `<path d="M162 340V200" stroke="#7a4b2a" stroke-width="6"/><path d="M122 214Q162 150 202 214Z" fill="#3b6ea5"/>`, { c: "slow" })}
          ${d.bubble("ask", 530, 258, "Ready?", { fill: "#fff" })}${d.bubble("yes", 530, 310, "ready")}${d.bubble("yes2", 530, 310, "Ready!", { fill: "#ffe27a" })}
          ${d.g("vai", 0, 0, d.who("vaidehi", 555, 262, 1.15) + `<path d="M470 330Q500 380 530 320" stroke="#333" stroke-width="5" fill="none"/><rect x="518" y="298" width="30" height="24" rx="6" fill="#444"/><path d="M526 298v-12M540 298v-12" stroke="#aaa" stroke-width="5"/>`, { c: "h" })}
          ${d.rule("Not always an enemy.", "Sometimes a thing without an owner.")}`,
        lines: [
          { by: "fufa", say: "I'm here to complain. I can't sleep. In that tent, a horse is dancing!", gap: 0.8, do: (s) => { s.move("fu", 200, 0); s.on("chandni", "hop"); s.show("spk"); } },
          { say: "Under the table, an old laptop asks: are you ready? The big model always said: ready.", do: (s) => { s.off("chandni", "hop"); s.hide("spk", "began"); s.move("curtain", -230, 0); s.cam(440, 280, 1.45); s.show("ask", "yes"); } },
          { say: "The small model said it with a big letter. So the laptop began to practise a very old show.", gap: 0.8, do: (s) => { s.hide("yes"); s.show("yes2", "spk"); s.cam(380, 240, 1.25); s.move("chandni", 0, -18, 1.08); [0, 500, 1000, 1500].forEach((w, k) => s.send([[380, 300], [590, 160 + k * 40]], { t: "show!", wait: w, ms: 1100 })); } },
          { by: "vaidehi", say: "I found it in a box. It just started. I thought that was so sweet.", gap: 0.8, do: (s) => { s.hide("ask", "yes2", "spk"); s.show("vai"); s.cam(470, 250, 1.3); } },
          { say: "The danger isn't always an enemy. Sometimes it's a thing without an owner.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ visitors: [1, 2, "Visitors"], gate: [2, 2, "Gateway"], urgent: [3, 1, "Urgent lane"], normal: [3, 3, "Normal lane"], saarthi: [4, 2, "Saarthi"] },
          ["visitors>gate", "gate>urgent", "urgent>saarthi", "gate>normal", "normal>saarthi"],
          `${d.node("owner", 244, 158, "No owner, no entry", { w: 170, fill: "#ffd54a", c: "h" })}${horse(d, "h2", 70, 300, 0.5)}
          ${d.node("sum", 396, 158, "Sum check", { w: 120, fill: "#ffd54a", c: "h" })}${d.sign("eq", 396, 330, "5.2 = 5.2  ✓", { size: 26, fill: "#c9f2d6" })}
          ${d.sign("price", 320, 370, "One owner, 10 minutes", { size: 26, fill: "#ffd54a" })}`),
        lines: [
          { say: "Now an unknown caller stops at the gateway. A person hears about it in three minutes.", cap: "Now an unknown caller stops at the gateway. A person hears about it in 3 minutes.", gap: 0.8, do: (s) => { s.hide("gate"); s.show("owner"); s.send([[90, 280], [244, 165]], { t: "ready?", wait: 700, ms: 1500, stop: true }); } },
          { say: "And every minute, a small program adds up the parts. Do they make the whole?", gap: 0.8, do: (s) => { s.show("sum", "eq"); s.cam(320, 215, 1.05); } },
          { say: "The price: each new program needs an owner and ten minutes of work.", cap: "The price: each new program needs an owner and 10 minutes of work.", gap: 0.8, do: (s) => { s.cam(); s.hide("eq"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Look for what isn't on the list.", "People must know what to do.", "51 years, and a horse",
          `<circle cx="164" cy="112" r="40" fill="#ffd54a44"/>${pole(164, true)}${horse(d, "chandni", 76, 278, 0.8)}${spark(d, "spk", 68, 300)}`),
        lines: [
          { by: "sulochana", say: "Look for the things that aren't on your list.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "And when the clever thing stops, people with lamps must know what to do.", do: (s) => s.show("l2") },
          { by: "girija", say: "Fifty-one years married. And he leaves me for a horse!", cap: "51 years married. And he leaves me for a horse!", gap: 0.8, do: (s) => { s.show("l3", "spk"); s.move("chandni", 0, 8); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
