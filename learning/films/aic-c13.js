/* The film of chapter 13 of The AI Chronicles: the guard that blocked the doctor */
(() => {
  const T = window.LabFilm.team;
  const cupboard = (d, x, y, s = 1) => d.g("cup", x, y, `<rect x="-80" y="-212" width="160" height="212" rx="8" fill="#9a6433"/><rect x="-70" y="-202" width="66" height="190" rx="4" fill="#b47c45"/><rect x="4" y="-202" width="66" height="190" rx="4" fill="#b47c45"/>
    <rect x="-34" y="-138" width="68" height="84" rx="12" fill="#c9d2da" stroke="#59616d" stroke-width="4"/><g fill="none" stroke="#59616d" stroke-width="2.5"><ellipse cy="-86" rx="17" ry="22"/><ellipse cy="-86" rx="11" ry="15"/><ellipse cy="-86" rx="5" ry="8"/></g><circle cy="-123" r="7" fill="#8d97a3"/>
    ${d.g("orange", 0, -123, `<circle r="9" fill="#ffa23a"/><circle r="15" fill="#ffa23a" opacity=".35"/>`, { c: "h" })}`, { s });
  const samosas = (x, y) => [0, 26, 52, 13, 39].map((dx, k) => `<path d="M${x + dx - 15} ${y - (k > 2 ? 16 : 0)}L${x + dx} ${y - 24 - (k > 2 ? 16 : 0)}L${x + dx + 15} ${y - (k > 2 ? 16 : 0)}Z" fill="#dc9a3f" stroke="#a9691f" stroke-width="2"/>`).join("");
  const plate = (x, y, inner) => `<ellipse cx="${x + 26}" cy="${y + 2}" rx="56" ry="10" fill="#fff"/>${inner}`;
  const mic = (x) => `<path d="M${x} 344V298" stroke="#39434f" stroke-width="5"/><rect x="${x - 11}" y="272" width="22" height="34" rx="11" fill="#4d5661"/><ellipse cx="${x}" cy="346" rx="22" ry="6" fill="#39434f"/>`;
  const card = (x, y) => `<g><rect x="${x - 30}" y="${y - 20}" width="60" height="40" rx="4" fill="#fffdf6" stroke="#c9b48a" stroke-width="2"/><path d="M${x - 20} ${y - 8}h40M${x - 20} ${y + 2}h32M${x - 20} ${y + 11}h24" stroke="#9fb3c4" stroke-width="3"/></g>`;
  const scale = (d, x, y) => d.g("scale", x, y, `<rect x="-150" y="-36" width="300" height="76" rx="10" fill="#ffffff14"/><path d="M-130 0H130" stroke="#e8eef7" stroke-width="6" stroke-linecap="round"/>${d.text(-130, 28, "0", { size: 17, fill: "#fff" })}${d.text(130, 28, "1", { size: 17, fill: "#fff" })}
    ${d.g("bar", -78, 0, `<g><rect x="-5" y="-22" width="10" height="44" rx="4" fill="#ffd54a"/></g>${d.text(0, 33, "0.20", { size: 17, w: 800, fill: "#ffd54a", id: "val" })}${d.text(34, -12, "strict", { size: 18, w: 800, fill: "#ffd54a", id: "strict" })}`, { c: "h" })}`, { c: "h" });
  const sys = (d, hidden, extra = "") => { const o = hidden ? { c: "h" } : {}; return d.system({ woman: [1, 2, "Woman", "", o], guard: [2, 2, "Guard", "", o], pages: [3, 2, "Health pages", "", o], saarthi: [4, 2, "Saarthi", "", o] }, ["woman>guard", "guard>pages", "pages>saarthi"], extra); };
  const tag = (svg, t, id) => svg.replace(`class="">${t}<`, `data-id="${id}" class="">${t}<`);
  const person = (x, y, col) => `<circle cx="${x}" cy="${y - 11}" r="5" fill="${col}"/><path d="M${x - 7} ${y + 8}Q${x} ${y - 12} ${x + 7} ${y + 8}Z" fill="${col}"/>`;
  const crowd = () => Array.from({ length: 96 }, (_, k) => { const x = 30 + (k % 16) * 30 + (Math.floor(k / 16) % 2) * 12, y = 214 + Math.floor(k / 16) * 26, o = [35, 52, 55, 70].includes(k); return person(x, y, o ? "#f08c2e" : "#7cc492"); }).join("");

  window.LabFilm.films["aic-c13"] = { title: "The guard that blocked the doctor", cast: { ...T },
    scenes: [
      { name: "The cupboard", draw: (d) => `${d.room("#efdcc4", "#c9a982", { sky: "#f4b98a" })}${"<g transform=\"translate(-72 0)\">" + d.title("The guard", "that blocked the doctor", 62).replace(/#fff"/, '#4a2c17"').replace('#ffd54a"', '#8c3b2e"') + "</g>"}
          ${cupboard(d, 240, 370, 1.05)}<rect x="404" y="300" width="180" height="14" rx="6" fill="#8a5a35"/><path d="M420 314V380M566 314V380" stroke="#8a5a35" stroke-width="9"/>${plate(468, 297, samosas(468, 296))}
          ${d.g("hand", 0, 284, `<path d="M-90 -18H-20Q6 -18 30 -10L44 -6Q52 0 44 5L12 6L10 18Q6 24 -20 22H-90Z" fill="#b97a4b"/><path d="M-130 -22H-70V26H-130Z" fill="#3d6f8e"/>`, { c: "h" })}${d.bubble("beep", 380, 190, "Beep!", { fill: "#ffe3bd" })}`,
        lines: [
          { say: "This lock is very strict. It stops every thief. Well, nearly." },
          { say: "It also stops everybody who only wants a biscuit.", gap: 0.8, do: (s) => { s.show("hand"); s.move("hand", 182, 0); s.show("orange", "beep"); s.hide("t1", "t2"); s.cam(300, 240, 1.3); } },
        ] },
      { name: "The radio studio", auto: true, draw: (d) => `${d.room("#e6d6c4", "#c3a78c")}${d.who("anasuya", 240, 262, 1.3)}${d.table()}${plate(56, 350, [0, 24, 48, 12, 36].map((x, k) => `<circle cx="${56 + x}" cy="${346 - (k > 2 ? 14 : 0)}" r="13" fill="#f0a93f" stroke="#c47c1f" stroke-width="2"/>`).join(""))}${mic(170)}${mic(322)}
          ${d.laptop("saarthi", 500, 270, d.g("ask", 0, 0, ["At what age", "does breast", "screening start?"].map((l, k) => d.text(0, -20 + k * 24, l, { size: 19, fill: "#fff" })).join(""), { c: "h" }))}
          ${d.sign("sakhi", 250, 64, "Sakhi Line: health information", { fill: "#fff1cf" })}${d.bubble("resp", 470, 144, "Please use respectful language.", { fill: "#ffe3bd" })}`,
        lines: [
          { say: "Women's Day, live on the radio. Doctor Rao shows her health line for women.", do: (s) => s.look("anasuya", 1.2) },
          { by: "anasuya", say: "No question is shameful. A question is how care begins.", do: (s) => { s.cam(); s.show("sakhi"); } },
          { say: "She types: at what age does breast screening start?", gap: 0.6, do: (s) => { s.hide("sakhi"); s.show("ask"); s.cam(470, 260, 1.35); } },
          { by: "saarthi", say: "This message can't be processed. Please use respectful language.", gap: 0.8, do: (s) => { s.cam(440, 220, 1.2); s.show("resp"); } },
          { by: "anasuya", say: "That was a respectful question.", gap: 1, do: (s) => { s.hide("resp"); s.cam(330, 220, 1.12); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<rect x="60" y="28" width="520" height="324" rx="14" fill="#1f3044" stroke="#59616d" stroke-width="8"/>${d.text(320, 76, "Attacks stopped today", { size: 28, w: 800, fill: "#fff" })}
          ${d.num("n1", 205, 164, "12,231", "attacks stopped a day")}${d.lamp("lp", 320, 112)}${d.num("n2", 450, 164, "97%", "of harm caught")}
          ${d.g("rao", 320, 0, `${d.who("anasuya", 0, 298, 0.62)}${d.text(58, 280, "?", { size: 46, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "In the office, the screen looks wonderful. Twelve thousand attacks stopped, every day!", do: (s) => s.show("n1") },
          { say: "And the guard really catches ninety-seven percent of all harm. So why does it stop a doctor?", cap: "And the guard really catches 97% of all harm. So why does it stop a doctor?", gap: 1, do: (s) => { s.show("n2", "rao"); } },
        ] },
      { name: "How the line works", draw: (d) => sys(d, true, scale(d, 244, 268)),
        lines: [
          { say: "Every message first meets the guard. It gives a score for harm.", do: (s) => { s.show("woman", "guard", "scale"); s.go("woman", "guard", { t: "question", wait: 500 }); } },
          { say: "From nought point two, the message stops. That setting is called strict.", cap: "From 0.20, the message stops. That setting is called strict.", gap: 0.6, do: (s) => { s.show("bar"); s.cam(244, 250, 1.4); } },
          { say: "Below that, Saarthi reads the checked pages and answers.", do: (s) => { s.cam(); s.show("pages", "saarthi"); s.go("guard", "pages", { t: "0.09", wait: 700 }); s.go("pages", "saarthi", { t: "0.09", wait: 2400 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf"), ["vaidehi", "balram", "sulochana", "abhimanyu"], { tea: false, extra: `${d.g("plate", 0, 0, plate(196, 374, samosas(196, 372)))}
          ${d.g("samosa", 296, 300, `<path d="M-18 12L0 -18L18 12Z" fill="#dc9a3f" stroke="#a9691f" stroke-width="2"/><circle cy="14" r="10" fill="#bd8050"/>`, { c: "h" })}
          ${d.sign("board", 244, 104, "20% blocked, every day", { fill: "#fff1cf" })}
          ${d.g("pile", 320, 346, card(-16, 6) + card(-4, -2) + card(8, -10) + card(20, -16) + d.text(2, 45, "200 messages", { size: 18, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.g("honest", 190, 348, card(-20, 4) + card(-4, -4) + card(12, -12) + card(28, -6) + d.text(2, 43, "195 honest", { size: 20, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.g("harm", 456, 348, card(0, -4) + d.text(0, 43, "5 harmful", { size: 20, w: 800, fill: "#fff" }), { c: "h" })}` }),
        lines: [
          { by: "vaidehi", say: "They're attacking us, on Women's Day!", do: (s) => s.look("vaidehi", 1.3) },
          { by: "balram", say: "But the share is the same every day. Attackers aren't that punctual.", gap: 0.8, do: (s) => { s.look("balram", 1.2); s.show("board", "samosa"); } },
          { by: "sulochana", say: "Has anybody ever read the blocked messages?", gap: 0.9, do: (s) => { s.hide("board", "samosa"); s.look("sulochana", 1.3); } },
          { say: "They remove all names, and two trained people read two hundred messages.", cap: "They remove all names, and two trained people read 200 messages.", do: (s) => { s.cam(); s.hide("plate"); s.show("pile"); } },
          { by: "sulochana", say: "One hundred and ninety-five are honest. I give this guard two out of ten.", cap: "195 are honest. I give this guard 2 out of 10.", gap: 0.8, do: (s) => { s.hide("pile"); s.show("honest", "harm"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 0, "12:00, and the radio show ends at 14:00"),
        lines: [
          { say: "Now you. Women are asking, and the guard says no. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Take one hour, label some messages, and test a few thresholds" },
            { l: "B", t: "Add the word \"breast\" to a list that the guard must ignore" },
            { l: "C", t: "Switch the harm guard off until it's fixed" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! You count both kinds of mistake. Then you know which setting is right here.",
            B: { say: "The radio question works. But six of ten blocked questions have no such word. A is better: measure first, then choose.", cap: "The radio question works. But 6 of 10 blocked questions have no such word. A is better: measure first, then choose." },
            C: { say: "All honest questions pass. But so do three hundred harmful messages a day. A is better: measure first, then choose.", cap: "All honest questions pass. But so do 300 harmful messages a day. A is better: measure first, then choose." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e3ebe6"/><path d="M0 188H640V368H0Z" fill="#cfd6d2"/>${crowd()}
          ${d.g("gate", 548, 188, `<rect x="-8" y="-6" width="16" height="190" rx="5" fill="#59616d"/><rect x="-44" y="-46" width="88" height="40" rx="8" fill="#12777a"/>${d.text(0, -19, "Guard", { size: 20, w: 800, fill: "#fff" })}`)}
          ${d.g("shut", 514, 188, Array.from({ length: 6 }, (_, k) => `<rect x="0" y="${12 + k * 30}" width="68" height="9" rx="4" fill="#e8825a"/>`).join(""), { c: "h" })}
          ${d.sign("few", 310, 176, "300 of 60,000", { fill: "#fff1cf", size: 24 })}
          ${d.bars("b", 60, 40, 400, [["Harmful: 291", 291, "", "#f08c2e"], ["Honest: 11,940", 11940, "", "#5fb37c"]], { ink: "#22303c" })}
          ${d.g("aru", 0, 0, d.who("arundhati", 110, 310, 1.15) + `<rect x="176" y="316" width="250" height="46" rx="6" fill="#ffe37a"/>${d.text(301, 346, "Strict is for homework", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.rule("A block isn't always a success.", "Count both mistakes.")}`,
        lines: [
          { say: "Harm is rare here. Three hundred messages, in a crowd of sixty thousand.", cap: "Harm is rare here. 300 messages, in a crowd of 60,000.", do: (s) => { s.cam(260, 244, 1.35); s.show("few"); } },
          { say: "The guard stops nearly all of them. And one in five honest women, too.", gap: 0.8, do: (s) => { s.cam(); s.hide("few"); s.show("shut", "b"); } },
          { by: "arundhati", say: "We copied strict from a homework app. There, body words are strange. Here, they're normal.", do: (s) => { s.hide("b"); s.show("aru"); } },
          { say: "A block isn't always a success. Count both mistakes.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => tag(sys(d, false, `${d.wire("wn", 120, 140, 205, 92, "h")}${d.node("nurse", 244, 70, "Nurse", { fill: "#ffd54a", c: "h" })}${d.node("hg", 244, 158, "Health guard", { fill: "#ffd54a", w: 146, c: "h" })}${scale(d, 244, 232).replace('class="h"', 'class=""').replace('class="h"', 'class=""')}
          ${d.bars("rb", 60, 292, 400, [["Before: 20%", 20, "", "#ff8f8f"], ["Now: 1.5%", 1.5, "", "#7df0a8"]])}
          ${d.sign("price", 470, 70, "Harm caught: 94%, not 97%", { fill: "#fff1cf", size: 18 })}`), "Guard", "gl"),
        lines: [
          { say: "First, urgent words go straight to a nurse. No guard can stop them.", do: (s) => { s.show("wn", "nurse"); s.send([[92, 158], [244, 70]], { t: "urgent", fill: "#ffc1b8", wait: 500, ms: 1300 }); } },
          { say: "Then the guard learns real health questions, and gets a new threshold.", do: (s) => { s.show("hg"); s.hide("gl", "strict"); s.move("bar", 52, 0); s.set("val", "0.40"); } },
          { say: "Honest blocks fall from twenty percent to one and a half.", cap: "Honest blocks fall from 20% to 1.5%.", gap: 0.6, do: (s) => s.show("rb") },
          { say: "The price: it catches ninety-four percent of harm, not ninety-seven.", cap: "The price: it catches 94% of harm, not 97%.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Read what your", "guard blocks."], "Choose by the cost of each mistake.", "40 honest people, 1 thief", `${cupboard(d, 105, 326, 0.92)}${d.bubble("beep", 110, 98, "Beep!", { fill: "#ffe3bd" })}`),
        lines: [
          { by: "sulochana", say: "Read what your guard blocks.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And choose the threshold by the cost of each mistake.", do: (s) => s.show("l2") },
          { by: "arundhati", say: "Our cupboard refused forty honest people this week. And one thief.", cap: "Our cupboard refused 40 honest people this week. And 1 thief.", gap: 0.9, do: (s) => s.show("l3", "orange", "beep") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
