/* The film of Chapter 21 of AI Chronicles: the parrot who said yes */
(() => {
  const T = window.LabFilm.team;
  const INK = "#22303c";
  const wall = (d) => d.room("#e3ebe6", "#b9c9bf");
  // Mithu: a big green parrot who looks like a judge. His head is its own group (id mh), so he can turn it
  const mithu = (d, x, y, s = 1) => d.g("mithu", x, y, `
    <path d="M-10 40L-34 112L-12 104L-4 118L14 44Z" fill="#2f8f5b"/><path d="M-40 6C-40 -34 -18 -52 6 -50C34 -46 44 -14 36 20C28 50 6 60 -12 54C-32 46 -40 28 -40 6Z" fill="#48b26c"/>
    <path d="M-34 0C-16 -6 4 6 6 44C-20 46 -36 28 -34 0Z" fill="#35945a"/><path d="M-12 56v12M10 56v12" stroke="#d98a4a" stroke-width="7" stroke-linecap="round"/>
    <g data-id="mh"><g class="head"><circle cx="6" cy="-60" r="31" fill="#5cc47c"/><circle cx="-3" cy="-68" r="7" fill="#fff"/><circle cx="-2" cy="-68" r="3.5" fill="#1d1a19"/><circle cx="21" cy="-68" r="7" fill="#fff"/><circle cx="22" cy="-68" r="3.5" fill="#1d1a19"/>
      <path d="M-11 -80l15 3M30 -80l-15 3" stroke="#245c3b" stroke-width="4" stroke-linecap="round"/><path d="M0 -58C4 -66 20 -66 24 -56C28 -44 20 -34 12 -30C14 -40 8 -46 0 -46Z" fill="#d9573f"/><g class="mouth"><path d="M-2 -44Q8 -38 12 -30Q0 -26 -2 -44Z" fill="#a8362a"/></g></g></g>
    <path d="M-18 -34L4 -26L-4 2L-14 0ZM28 -32L8 -26L14 2L24 -2Z" fill="#fffdf6"/>`, { s });
  const cage = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="#a8843f" stroke-width="4"><path d="M-80 90V-60C-80 -150 80 -150 80 -60V90M-54 90V-102M-27 90V-119M0 90V-124M27 90V-119M54 90V-102" opacity=".55"/><path d="M0 -124v-20" /><path d="M-90 92H90" stroke-width="12"/><path d="M-60 72H60" stroke="#7a4b2a" stroke-width="7"/></g>`;
  const phoneSet = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-44 20C-40 -18 40 -18 44 20Z" fill="#5b4a63"/><path d="M-34 -22C-34 -40 34 -40 34 -22L22 -16C16 -28 -16 -28 -22 -16Z" fill="#40344a"/><circle cy="2" r="13" fill="#e9dfee"/></g>`;
  const cup = (x, y) => `<path d="M${x} ${y}h28l-4 28h-20z" fill="#fff"/><path d="M${x + 27} ${y + 5}q13 3 -3 14" stroke="#fff" stroke-width="4" fill="none"/>`;
  const waves = `<circle r="13" fill="#3b7d8c"/><path d="M-26 -22Q-36 0 -26 22M26 -22Q36 0 26 22M-36 -32Q-52 0 -36 32M36 -32Q52 0 36 32" stroke="#3b7d8c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const pillars = `<g fill="#f7e3bd"><rect x="18" y="0" width="26" height="326"/><rect x="596" y="130" width="26" height="196"/></g><path d="M0 0H640V20Q600 48 560 20Q520 48 480 20Q440 48 400 20Q360 48 320 20Q280 48 240 20Q200 48 160 20Q120 48 80 20Q40 48 0 20Z" fill="#d9a066"/>`;
  const veranda = (d) => d.room("#f3e6c8", "#d8bd94", { extra: pillars });
  const flow = { caller: [1, 2, "Caller", "👵", { c: "h" }], listen: [2, 2, "Listen", "👂", { c: "h" }], timer: [3, 2, "Timer", "⏱️", { c: "h" }], think: [4, 2, "Think", "💭", { c: "h" }], speak: [4, 3, "Speak", "🔊", { c: "h" }] };

  window.LabFilm.films["aic-c21"] = { title: "The parrot who said yes", cast: { ...T,
      mithu: { name: "Mithu, the parrot", color: "#a9ecc4", voice: "am_puck", like: /daniel/i, pitch: 1.5 },
      saarthi: { name: "Saarthi, the bank's phone line", color: "#b7d7ff", voice: "am_michael", like: /daniel/i, pitch: 1 } },
    scenes: [
      { name: "The veranda", draw: (d) => `${veranda(d)}
          ${mithu(d, 190, 196, 1.05)}${cage(190, 212, 1.15)}${d.table(326)}${phoneSet(430, 312)}${cup(494, 300)}
          ${d.g("book", 370, 352, `<path d="M-44 -18L0 -12L44 -18V18L0 24L-44 18Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M0 -12V24M-34 -4h24M10 -4h24M-34 8h24M10 8h24" stroke="#9fb3c4" stroke-width="3"/>`)}
          ${d.bubble("haan", 300, 80, "Haan!", { fill: "#fff1cf" })}${d.sign("yes", 190, 334, "Haan = yes", { size: 22 })}`,
        lines: [
          { say: "An old woman calls her bank. Somebody else says yes for her.", gap: 0.5, do: (s) => s.cam(340, 220, 1.08) },
          { by: "mithu", say: "Haan!", gap: 0.8, do: (s) => { s.cam(280, 190, 1.2); s.move("mithu", 0, -6, 1.1); s.show("haan", "yes"); } },
        ] },
      { name: "The call", draw: (d) => `${veranda(d)}
          ${cage(116, 210, 0.85)}${mithu(d, 116, 198, 0.75)}
          ${d.who("lajwanti", 320, 262, 1.3)}
          <path d="M366 150q22 8 14 56q-3 14 -16 10q10 -30 -8 -56q-2 -12 10 -10z" fill="#40344a"/><path d="M374 214q20 80 60 96" stroke="#40344a" stroke-width="3" fill="none"/>
          ${d.table(326)}${phoneSet(450, 320)}
          ${d.g("book", 270, 362, `<path d="M-130 -28L0 -22L130 -28V26L0 32L-130 26Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 8, "4107  8000  2316", { size: 24, w: 800 })}`)}
          ${d.g("finger", 186, 374, `<path d="M-7 30V-6a7 7 0 0 1 14 0V30Z" fill="#bd8050"/>`, { c: "h slow" })}
          ${d.g("light", 0, 0, `<rect width="640" height="400" fill="#3b3560" opacity=".2"/>`, { c: "h" })}
          ${d.phone("saarthi", 540, 214, waves, { s: 0.8, c: "h" })}
          ${d.bubble("ask", 494, 116, "12 digits, please", { fill: "#e1ecfb" })}${d.bubble("send", 494, 68, "Send money to Nandan?", { fill: "#ffe3b8" })}${d.bubble("haan", 176, 70, "Haan!", { fill: "#fff1cf" })}`,
        lines: [
          { say: "This is Lajwanti. She's seventy-four. She only wants to know if her pension has come.", cap: "This is Lajwanti. She's 74. She only wants to know if her pension has come.", gap: 0.4, do: (s) => s.cam(320, 240, 1.25) },
          { by: "saarthi", say: "Please say your twelve-digit pension number.", cap: "Please say your 12-digit pension number.", gap: 0.4, do: (s) => { s.cam(); s.show("saarthi", "ask"); } },
          { by: "lajwanti", say: "I read it slowly, because it's long. And that boy started to talk!", gap: 0.8, do: (s) => { s.hide("ask"); s.cam(300, 280, 1.4); s.show("finger"); s.move("finger", 150, 0); } },
          { say: "Suddenly the line wants to send money to her grandson. And Mithu says yes.", gap: 0.8, do: (s) => { s.cam(); s.hide("finger"); s.show("send", "haan"); } },
          { by: "lajwanti", say: "I thought that I'm too old for the telephone.", gap: 0.8, do: (s) => { s.hide("send", "haan", "saarthi"); s.show("light"); s.cam(260, 210, 1.2); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${d.text(250, 70, "Callers who get help", { size: 30, w: 800 })}
          ${d.sign("zero", 250, 200, "Money sent: 0", { size: 30, c: "h" })}
          ${d.bars("bars", 50, 150, 300, [["Under 60", 88, "88%", "#7fc8b0"], ["60 and older", 52, "52%", "#f2bd6b"]], { ink: INK })}
          ${d.phone("line", 500, 250, `<circle cy="-26" r="14" fill="#35c46a"/>${d.text(0, 24, "No errors", { size: 17, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "No money moved. The bank doesn't allow it by phone.", gap: 0.4, do: (s) => s.show("zero") },
          { say: "But under sixty, eighty-eight percent of the callers get help. From sixty on, only fifty-two.", cap: "But under 60, 88% of the callers get help. From 60 on, only 52%.", gap: 0.6, do: (s) => { s.hide("zero"); s.show("bars"); } },
          { say: "The line has no errors. So why does it fail the older callers?", gap: 1, do: (s) => { s.show("line"); } },
        ] },
      { name: "How the line works", draw: (d) => d.system(flow, [], `${d.wire("a", 146, 158, 186, 158, "h")}${d.wire("b", 300, 158, 344, 158, "h")}${d.wire("c", 448, 158, 494, 158, "h")}${d.wire("e", 548, 185, 548, 219, "h")}
          ${d.sign("num", 244, 226, "4107", { size: 22 })}${d.g("clk", 396, 232, `<circle r="26" fill="#fffaf0" stroke="#ffd54a" stroke-width="6"/><path d="M0 -16V0L11 7" stroke="#22303c" stroke-width="4" fill="none"/>`, { c: "h" })}`),
        lines: [
          { say: "The line listens, and turns the voice into words.", gap: 0.4, do: (s) => { s.show("caller", "a", "listen", "num"); s.go("caller", "listen", { t: "4107", wait: 500 }); } },
          { say: "A timer waits for silence. Then the assistant thinks, and speaks.", gap: 0.5, do: (s) => { s.hide("num"); s.show("b", "timer", "clk", "c", "think", "e", "speak"); s.send([[244, 158], [396, 158], [548, 158], [548, 246]], { t: "words", fill: "#c9f2d6", wait: 900 }); } },
        ] },
      { name: "The team talks", auto: false, draw: (d) => d.talk(wall(d), ["madhavan", "sahadev", "sulochana", "abhimanyu"], { extra: `
          ${d.g("ear", 270, 340, `<path d="M-24 40C-60 -10 -40 -62 4 -60C48 -58 52 -12 28 6C12 18 20 46 -2 48C-12 49 -18 46 -24 40Z" fill="#d9a071" stroke="#8a5a35" stroke-width="4"/><path d="M-18 -8C-18 -40 26 -42 24 -12C22 4 4 4 4 22" stroke="#8a5a35" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.sign("board", 130, 66, "9 of 12: two voices", { fill: "#23463a", ink: "#fff", size: 20 })}${d.sign("we", 130, 66, "We do.", { fill: "#23463a", ink: "#ffd54a", size: 30 })}
          <path d="M262 122H378" stroke="#8a5a35" stroke-width="8"/>${mithu(d, 320, 80, 0.45)}${cage(320, 80, 0.45)}` }),
        lines: [
          { say: "The team meets. Mithu is invited too, as a witness.", gap: 0.6, do: (s) => s.cam(320, 140, 1.15) },
          { by: "madhavan", say: "We could block animal sounds. There are filters.", gap: 0.4, do: (s) => { s.cam(230, 190, 1.2); s.move("mh", -8, 3); } },
          { by: "sahadev", say: "Or we take a bigger speech model. It may hear more words correctly.", gap: 0.4, do: (s) => { s.cam(270, 250, 1.2); s.move("mh", 0, 0); s.show("ear"); } },
          { by: "sulochana", say: "How many of the callers have a parrot?", gap: 0.9, do: (s) => { s.hide("ear"); s.cam(380, 210, 1.3); } },
          { by: "abhimanyu", say: "I've heard twelve calls. In nine of them, two people talk at the same time.", cap: "I've heard 12 calls. In 9 of them, two people talk at the same time.", gap: 0.6, do: (s) => { s.cam(); s.show("board"); } },
          { by: "sulochana", say: "Who starts?", gap: 0.8, do: (s) => s.cam(440, 230, 1.35) },
          { by: "abhimanyu", say: "We do.", gap: 0.9, do: (s) => { s.cam(); s.hide("board"); s.show("we"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 51, "12:51, and the line is busy until 18:00"),
        lines: [
          { say: "Now you. Fourteen hundred older people call each day. What do you do?", cap: "Now you. 1,400 older people call each day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Filter out parrots, dogs and TV sets" },
            { l: "B", t: "Move to a larger speech model" },
            { l: "C", t: "Wait longer during a number, and read it back to the caller" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "Mithu would be quiet. But only seven percent of these calls have such noise. C is better: wait longer, and read the number back.", cap: "Mithu would be quiet. But only 7% of these calls have such noise. C is better: wait longer, and read the number back." },
            B: { say: "It costs three times as much, and the words are already heard quite well. C is better: wait longer, and read the number back.", cap: "It costs 3 times as much, and the words are already heard quite well. C is better: wait longer, and read the number back." },
            C: "Good choice! It's one number in a file and one sentence. A mistake is heard at once." } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}
          ${d.who("lajwanti", 70, 320, 0.85)}<path d="M0 376H640V400H0Z" fill="#8fa596"/>
          <path d="M140 260H610" stroke="#5c7a6b" stroke-width="6" stroke-linecap="round"/>
          ${[["d1", 200, "4107"], ["d2", 370, "8000"], ["d3", 540, "2316"]].map(([id, x, t]) => d.g(id, x, 260, `<rect x="-48" y="-28" width="96" height="56" rx="10" fill="#fffdf6" stroke="#5c7a6b" stroke-width="3"/>${d.text(0, 10, t, { size: 28, w: 800 })}`, { c: "slow" })).join("")}
          ${d.g("hand", 204, 360, `<path d="M-8 30V-46a8 8 0 0 1 16 0V30Z" fill="#bd8050"/>`, { c: "h slow" })}
          ${d.sign("s11", 285, 190, "1.1 seconds", { size: 20 })}
          ${d.g("gate", 285, 260, `<path d="M-7 -46H7V46H-7Z" fill="#c4574a"/>${d.text(0, -58, "0.5 seconds", { size: 20, w: 800, fill: "#8c2f25" })}`, { c: "h" })}
          ${d.bubble("send", 370, 92, "Send 8000?", { fill: "#ffe3b8", w: 180 })}
          ${d.g("pale", 540, 260, `<rect x="-52" y="-32" width="104" height="64" rx="10" fill="#e3ebe6" opacity=".7"/>${d.text(0, 60, "never heard", { size: 20, w: 800, fill: "#8c2f25" })}`, { c: "h" })}
          ${d.num("n46", 340, 130, "46%", "of older callers cut off")}
          ${d.rule("A pause isn't the end.", "Know what you're waiting for.")}`,
        lines: [
          { say: "Lajwanti says four digits. Then her finger moves to the next group.", gap: 0.4, do: (s) => { s.show("hand", "s11"); s.move("hand", 81, 0); s.on("d1", "hot"); } },
          { say: "After half a second of silence, the line thinks she's finished. It takes the next digits for money!", gap: 0.8, do: (s) => { s.hide("hand", "s11"); s.show("gate", "send"); s.move("d2", 0, -122); } },
          { say: "It cut off forty-six of a hundred older callers.", cap: "It cut off 46 of 100 older callers.", gap: 0.6, do: (s) => { s.hide("send"); s.move("d2", 0, 0); s.show("pale", "n46"); } },
          { say: "A pause isn't the end. Know what you're waiting for.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ caller: [1, 2, "Caller", "👵"], listen: [2, 2, "Listen", "👂"], timer: [3, 2, "12 digits?", "⏱️", { fill: "#ffd54a" }], think: [4, 2, "Think", "💭"], speak: [4, 3, "Speak", "🔊"] }, ["caller>listen", "listen>timer", "timer>think", "think>speak"],
          `<g data-id="slots">${[["p1", "4107", 250], ["p2", "8000", 346], ["p3", "2316", 442]].map(([id, t, x]) => `<rect x="${x - 42}" y="206" width="84" height="44" rx="9" fill="none" stroke="#8fc1ff" stroke-width="3" stroke-dasharray="7 6"/>${d.sign(id, x, 228, t, { size: 22 })}`).join("")}</g>
          ${d.phone("saarthi", 548, 338, waves, { s: 0.55, c: "h" })}${d.bubble("go", 390, 320, "Please go on", { fill: "#e1ecfb" })}
          ${d.g("res", 0, 0, `${d.bars("bars", 90, 100, 420, [["Before: 60 and older", 52, "52%", "#f2bd6b"], ["Now: 60 and older", 89, "89%", "#7fc8b0"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 310, "3.4 minutes, not 3", { size: 26 })}`),
        lines: [
          { say: "Now the line waits for all twelve digits, and reads them back.", cap: "Now the line waits for all 12 digits, and reads them back.", gap: 0.4, do: (s) => { s.show("p1", "p2"); s.go("caller", "timer", { t: "4107" }); s.go("caller", "timer", { t: "8000", wait: 1300 }); } },
          { by: "saarthi", say: "I have eight digits. Please go on.", cap: "I have 8 digits. Please go on.", gap: 0.8, do: (s) => { s.show("saarthi", "go", "p3"); s.send([[92, 158], [396, 158]], { t: "2316", wait: 1500 }); s.send([[548, 246], [548, 158], [92, 158]], { t: "Is that right?", fill: "#c9f2d6", wait: 3300 }); } },
          { say: "From sixty on, eighty-nine percent get help now.", cap: "From 60 on, 89% get help now.", gap: 0.6, do: (s) => { s.hide("saarthi", "go", "slots", "p1", "p2", "p3", "caller", "listen", "timer", "think", "speak", "caller-listen", "listen-timer", "timer-think", "think-speak"); s.show("res"); } },
          { say: "The price: calls are a little longer. And sending money needs a person, not a bird.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Let people finish.", "A yes isn't enough for money.", "Test with real people.", `
          ${cage(104, 190, 0.85)}${mithu(d, 104, 178, 0.75)}
          <g transform="translate(104 312)"><rect x="-58" y="-40" width="116" height="80" rx="10" fill="#39434f"/>${Array.from({ length: 12 }, (_, k) => `<rect x="${-46 + (k % 3) * 33}" y="${-32 + Math.floor(k / 3) * 17}" width="25" height="13" rx="4" fill="#eef4fa"/>`).join("")}</g>`),
        lines: [
          { by: "sulochana", say: "Let people finish.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "arundhati", say: "And a yes isn't enough for money. A parrot can say yes.", gap: 0.6, do: (s) => { s.show("l2"); s.move("mh", -2, 8); } },
          { say: "And test with real people, in real kitchens, with real parrots.", gap: 0.6, do: (s) => { s.move("mh", 0, 0); s.show("l3"); } },
          { by: "mithu", say: "Haan!", gap: 0.8, do: (s) => { s.on("mithu", "hop"); s.cam(); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("mithu", "hop"); s.cam(); } },
        ] },
    ] };
})();
