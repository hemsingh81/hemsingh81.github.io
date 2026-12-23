/* The film of Chapter 6 of AI Chronicles: green dashboard, cold food */
(() => {
  const T = window.LabFilm.people({ customer: ["m43", "A customer", { style: "short", hair: "#1f1b1a", cloth: "#8db6d9", skin: "#b97a4b", tired: true }] });
  const INK = "#22303c";
  const wall = (d) => d.room("#e3ebe6", "#b9c9bf");
  const waves = `<circle r="13" fill="#3b7d8c"/><path d="M-26 -22Q-36 0 -26 22M26 -22Q36 0 26 22M-35 -32Q-49 0 -35 32M35 -32Q49 0 35 32" stroke="#3b7d8c" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const rain = `<g stroke="#eef6fb" stroke-width="2.5" stroke-linecap="round" opacity=".85">${[[512, 40], [540, 62], [566, 36], [590, 74], [518, 92], [550, 100], [598, 38], [574, 108]].map(([x, y]) => `<path d="M${x} ${y}l-5 13"/>`).join("")}</g>`;
  const rainy = (d) => d.room("#dfe4e6", "#b4bfc4", { sky: "#8fa9bb", extra: rain });
  const spoon = `<path d="M0 0L14 -96" stroke="#8d98a5" stroke-width="9" stroke-linecap="round"/><ellipse cx="17" cy="-112" rx="13" ry="20" transform="rotate(9 17 -112)" fill="#c5cdd6" stroke="#8d98a5" stroke-width="3"/>`;
  const lunch = (d, x, y, s, gold = false) => d.g("lunch", x, y, `<rect x="-120" y="-44" width="240" height="92" rx="22" fill="#b9c3cd"/><rect x="-108" y="-34" width="216" height="70" rx="16" fill="#e6ebf0"/><ellipse cx="-66" cy="0" rx="36" ry="28" fill="#fbf6ea"/><ellipse cx="4" cy="2" rx="30" ry="26" fill="#dca23a"/><ellipse cx="68" cy="0" rx="34" ry="27" fill="${gold ? "#f4bf2e" : "#f7f4ec"}" stroke="${gold ? "#c8901a" : "#d5cfc0"}" stroke-width="3"/>${gold ? "" : `<path d="M50 -10q10 -8 20 0M68 12q10 6 18 -2" stroke="#d5cfc0" stroke-width="3" fill="none"/>`}`, { s });
  const screen = (d, x, y) => d.g("screen", x, y, `<rect x="-122" y="-108" width="244" height="212" rx="12" fill="#23282f"/><rect x="-112" y="-98" width="224" height="192" rx="6" fill="#163528"/>${d.text(0, -58, "Solved: 82%", { size: 30, w: 800, fill: "#8ee6ae" })}${[0, 1, 2, 3].map((k) => `<circle cx="-84" cy="${-22 + k * 30}" r="8" fill="#35c46a"/><path d="M-62 ${-22 + k * 30}h${140 - k * 16}" stroke="#35c46a" stroke-width="10" stroke-linecap="round"/>`).join("")}`);
  const photo = `<rect x="-38" y="-52" width="76" height="92" rx="4" fill="#fff"/><ellipse cx="0" cy="14" rx="30" ry="18" fill="#f7f4ec" stroke="#b9c3cd" stroke-width="3"/><g transform="translate(-4 14) scale(.45)">${spoon}</g>`;
  const person = (d, x, y, k) => { const c = ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94", "#b0812f"][k % 5]; return d.g("p" + k, x, y, `<path d="M-16 28C-16 -4 16 -4 16 28Z" fill="${c}"/><circle cy="-14" r="12" fill="#b97a4b"/><rect x="6" y="10" width="20" height="16" rx="4" fill="#c5cdd6"/><g data-id="st${k}" class="h"><rect x="-27" y="-56" width="54" height="22" rx="5" fill="#d9f2e1" stroke="#2f8f5b" stroke-width="2"/>${d.text(0, -40, "Solved", { size: 16, w: 800, fill: "#1f6b42" })}</g>`, { c: "slow" }); };

  window.LabFilm.films["aic-c06"] = { title: "Green dashboard, cold food", cast: { ...T },
    scenes: [
      { name: "The spoon", draw: (d) => `${rainy(d)}
          ${d.text(230, 56, "Green dashboard,", { size: 34, w: 800, fill: "#1f6b42" })}${d.text(230, 96, "cold food", { size: 34, w: 800 })}
          ${d.table(262)}
          ${lunch(d, 320, 320, 1.35)}
          ${d.g("spoon", 410, 320, spoon)}`,
        lines: [
          { say: "This spoon stands by itself. It's a very bad sign for a lunch.", gap: 0.8, do: (s) => s.cam(320, 200, 1.03) },
        ] },
      { name: "The green screen", draw: (d) => `${rainy(d)}
          ${d.who("vaidehi", 92, 262, 1.2)}${d.who("trilok", 548, 262, 1.2)}
          ${screen(d, 320, 170)}
          ${d.table(326)}
          ${d.phone("photo", 456, 270, photo, { s: 0.75, c: "h slow" })}
          ${d.sign("status", 320, 358, "Status: SOLVED", { size: 26, ink: "#1f6b42" })}`,
        lines: [
          { by: "vaidehi", say: "Eighty-two percent solved, without a person. Every number is checked!", cap: "82% solved, without a person. Every number is checked!", gap: 0.8, do: (s) => s.cam(240, 210, 1.2) },
          { by: "trilok", say: "A customer sent me this photo. His ghee should be golden and liquid.", gap: 0.6, do: (s) => { s.show("photo"); s.cam(420, 200, 1.15); } },
          { by: "trilok", say: "What does our screen say about him?", gap: 1, do: (s) => { s.cam(); s.move("photo", -4, -60); s.show("status"); } },
        ] },
      { name: "The chat", draw: (d) => `${rainy(d)}
          ${d.who("customer", 190, 250, 1.3)}
          ${d.table(316)}
          ${lunch(d, 220, 358, 0.8)}${d.g("spoon", 272, 358, spoon, {})}
          ${d.phone("saarthi", 500, 228, `${waves}<g data-id="solved" class="h"><rect x="-44" y="42" width="88" height="30" rx="7" fill="#d9f2e1"/><circle cx="-32" cy="57" r="6" fill="#35c46a"/>${d.text(8, 63, "SOLVED", { size: 16, w: 800, fill: "#1f6b42" })}</g>`)}
          ${d.bubble("cold", 190, 90, "My food is cold", { fill: "#fff1cf" })}${d.bubble("ask", 440, 90, "A photo, please", { fill: "#e1ecfb" })}${d.bubble("fail", 500, 366, "Upload failed", { fill: "#ffd9d2" })}`,
        lines: [
          { by: "customer", say: "My food is cold.", gap: 0.8, do: (s) => { s.show("cold"); s.cam(220, 210, 1.25); } },
          { by: "saarthi", say: "I'm sorry. Please send a photo, and I'll check your refund.", gap: 0.6, do: (s) => { s.cam(); s.show("ask"); } },
          { by: "customer", say: "The photo doesn't work. Leave it.", gap: 0.9, do: (s) => { s.hide("ask", "cold"); s.show("fail"); s.cam(380, 260, 1.15); } },
          { say: "Good answers, no errors, and a green screen. So why is his lunch still cold?", gap: 1, do: (s) => { s.cam(); s.hide("fail"); s.show("solved"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ cust: [1, 2, "Customer", "👤", { c: "h" }], saarthi: [2, 2, "Saarthi", "📱", { c: "h" }], end: [3, 2, "Chat ends", "⏱️", { c: "h" }], sol: [4, 2, "Solved?", "❓", { c: "h" }], rule: [2, 3, "Photo rule", "📷", { c: "h" }] },
          ["cust>saarthi", "saarthi>end", "end>sol", "saarthi>rule"], `${d.sign("min", 450, 232, "30 quiet minutes", { size: 20 })}${d.sign("yes", 500, 92, "Solved ✓", { size: 24, fill: "#c9f2d6", ink: "#14532d" })}`),
        lines: [
          { say: "A customer writes, and Saarthi answers. For a refund, it wants a photo.", gap: 0.6, do: (s) => { s.show("cust", "saarthi", "rule"); s.go("cust", "saarthi", { t: "Cold!", wait: 600 }); s.go("saarthi", "cust", { t: "Photo?", wait: 2400 }); } },
          { say: "After thirty quiet minutes, the chat is closed.", cap: "After 30 quiet minutes, the chat is closed.", gap: 0.6, do: (s) => { s.show("end", "min"); s.go("saarthi", "end", { t: "…", wait: 400 }); } },
          { say: "Did a person help? No? Then the chat counts as solved.", gap: 0.9, do: (s) => { s.hide("min"); s.show("sol"); s.go("end", "sol", { t: "no person came", wait: 500, ms: 1600 }); s.show("yes"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf", { extra: `<g fill="#8a939d"><rect x="40" y="150" width="96" height="62" rx="12"/><rect x="34" y="140" width="108" height="14" rx="6"/><rect x="390" y="158" width="80" height="54" rx="12"/><rect x="384" y="150" width="92" height="12" rx="5"/></g><path d="M70 130q-12 -18 0 -34q12 -16 0 -32M104 130q-12 -18 0 -34M428 140q-10 -16 0 -30q10 -14 0 -28" stroke="#fff" stroke-width="7" fill="none" opacity=".75" stroke-linecap="round"/>` }), ["balram", "sahadev", "sulochana", "abhimanyu"], { tea: false, extra: `
          <ellipse cx="320" cy="368" rx="58" ry="12" fill="#fff"/>${[294, 322, 350].map((x) => `<path transform="translate(${x} 356)" d="M-18 10Q-8 -18 1 -18Q10 -16 18 10Q0 17 -18 10Z" fill="#dd9a3c" stroke="#9a5f1c" stroke-width="2.5"/>`).join("")}
          ${d.g("bal", 92, 356, `<rect x="-22" y="-28" width="44" height="66" rx="8" fill="#23282f"/><rect x="-17" y="-20" width="34" height="50" rx="3" fill="#eef4fa"/>${d.text(0, 10, "3%", { size: 17, w: 800, fill: "#8c2f25" })}`, { c: "h" })}
          ${d.sign("weeks", 244, 92, "Judge tested: 5 weeks", { size: 20 })}
          ${d.g("leave", 0, 0, `${Array.from({ length: 11 }, (_, k) => { const x = k < 6 ? 116 + k * 82 : 157 + (k - 6) * 82, y = k < 6 ? 40 : 80; return `<g transform="translate(${x} ${y})"><rect x="-37" y="-17" width="74" height="34" rx="10" fill="#fff1cf"/><g data-id="g${k}" class="h"><rect x="-37" y="-17" width="74" height="34" rx="10" fill="#c9f2d6" stroke="#2f8f5b" stroke-width="2"/></g>${d.text(0, 6, "Leave it", { size: 16 })}</g>`; }).join("")}`, { c: "h" })}
          ${d.sign("all", 320, 122, "All 11 solved!", { size: 22, fill: "#c9f2d6", ink: "#14532d" })}` }),
        lines: [
          { by: "balram", say: "No errors, no slow calls. Everything is healthy. Except my phone.", gap: 0.8, do: (s) => { s.show("bal"); s.cam(160, 270, 1.3); } },
          { by: "sahadev", say: "And the answers are good. We tested the judge for five weeks.", cap: "And the answers are good. We tested the judge for 5 weeks.", do: (s) => { s.show("weeks"); s.cam(250, 230, 1.2); } },
          { by: "sulochana", say: "I read twenty chats about cold food. In eleven, the customer just stops.", cap: "I read 20 chats about cold food. In 11, the customer just stops.", gap: 0.8, do: (s) => { s.hide("weeks"); s.cam(); s.show("leave"); } },
          { by: "abhimanyu", say: "And those count as solved. All eleven!", cap: "And those count as solved. All 11!", gap: 0.9, do: (s) => { s.show(...Array.from({ length: 11 }, (_, k) => "g" + k)); s.show("all"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(13, 48, "13:48, and lunch is still going out"),
        lines: [
          { say: "Now you. Cold lunches, and a green screen. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Pay small claims without a photo, and call 100 \"solved\" customers" },
            { l: "B", t: "Turn Saarthi off, and send all chats to people" },
            { l: "C", t: "Make Saarthi's words warmer" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The harm stops within the hour. And the calls tell you what happened after the chat.",
            B: { say: "Sixty people can't answer fourteen thousand chats. Everybody would wait. A is better: pay small claims, and call the customers.", cap: "60 people can't answer 14,000 chats. Everybody would wait. A is better: pay small claims, and call the customers." },
            C: "The words were good already. Kind words don't warm the rice. A is better: pay small claims, and call the customers." } },
        ] },
      { name: "The cause", draw: (d) => `${wall(d)}
          ${d.g("path", 0, 0, `<path d="M0 300H640V346H0Z" fill="#d8c29a"/><rect x="290" y="150" width="78" height="170" rx="6" fill="#7a4b2a"/><rect x="298" y="158" width="62" height="162" fill="#a8743f"/><rect x="284" y="112" width="90" height="34" rx="8" fill="#fffdf6"/>${d.text(329, 136, "Photo?", { size: 20, w: 800 })}<rect x="488" y="180" width="152" height="160" rx="16" fill="#8ccf9f"/>${d.text(564, 214, "Solved", { size: 26, w: 800, fill: "#14532d" })}
            ${[0, 1, 2, 3, 4, 5].map((k) => person(d, 40 + k * 46, 312, k)).join("")}`)}
          ${d.sign("count", 160, 190, "1,020 a day give up", { size: 22 })}
          ${d.g("res", 0, 0, d.bars("bars", 110, 140, 420, [["Screen", 82, "82%", "#7fc8b0"], ["Really solved", 50, "50%", "#f2bd6b"]], { ink: INK, c: "" }), { c: "h" })}
          ${d.sign("calls", 320, 80, "500 customers called", { size: 26 })}
          ${d.rule("Silence isn't a thank you.", "Ask what happened next.")}`,
        lines: [
          { say: "At the photo door, many people gave up. Hungry, with sauce on their fingers.", gap: 0.6, do: (s) => { s.show("count"); [3, 4, 5].forEach((k) => s.move("p" + k, -18, 56)); } },
          { say: "Nobody helped them. So the screen counted them as solved!", gap: 0.9, do: (s) => { s.hide("count"); [3, 4, 5].forEach((k) => { s.move("p" + k, 310 + (k - 3) * 14, 0); s.show("st" + k); }); } },
          { say: "The team called five hundred customers. The true number was fifty percent.", cap: "The team called 500 customers. The true number was 50%.", gap: 0.8, do: (s) => { s.hide("path"); s.show("res", "calls"); } },
          { say: "Silence isn't a thank you. Ask what happened after the chat.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ cust: [1, 2, "Customer", "👤"], saarthi: [2, 2, "Saarthi", "📱"], end: [3, 2, "Chat ends", "⏱️"], sol: [3.5, 1, "Solved in 24 hours?", "❓", { fill: "#ffd54a", w: 240 }], person: [2, 3, "Person", "👩", { c: "h" }] },
          ["cust>saarthi", "saarthi>end", "end>sol", "saarthi>person"], `${d.g("sun", 420, 240, `<circle r="24" fill="#ffd98a"/><g transform="translate(64 0)"><circle r="20" fill="#e8eef7"/><circle cx="-9" cy="-5" r="17" fill="#24405f"/></g>`, { c: "h" })}${d.sign("tick", 576, 118, "✓", { size: 30, fill: "#c9f2d6", ink: "#14532d" })}
          ${d.g("bags", 0, 0, `${d.grid()}${d.g("thin", 320, 240, `<path d="M-60 -60H60L48 80H-48Z" fill="#cfdbe6" opacity=".85"/><path d="M-26 -60q26 -44 52 0" stroke="#cfdbe6" stroke-width="7" fill="none"/><path d="M-30 -10h60M-22 18h44M-28 46h56" stroke="#5b8fd1" stroke-width="7" stroke-linecap="round"/>${d.text(0, 112, "thin bag", { size: 22, fill: "#fff" })}`, { c: "slow" })}
            ${d.g("thick", 800, 240, `<path d="M-76 -60H76L64 82H-64Z" fill="#c8793f" stroke="#8a4f22" stroke-width="6"/><path d="M-30 -60q30 -52 60 0" stroke="#8a4f22" stroke-width="10" fill="none"/><path d="M-24 -92q-12 -16 0 -30M8 -96q-12 -16 0 -30M38 -90q-12 -16 0 -30" stroke="#ffd9a0" stroke-width="7" fill="none" stroke-linecap="round"/>${d.text(0, 30, "warm", { size: 30, fill: "#fff" })}`, { c: "slow" })}`, { c: "h" })}
          ${d.g("res", 0, 0, `${d.grid()}${d.bars("bars", 110, 100, 420, [["Before: solved in a day", 64, "64%", "#f2bd6b"], ["Now", 89, "89%", "#7fc8b0"]], { c: "" })}`, { c: "h" })}
          ${d.g("more", 0, 0, `${d.sign("new", 320, 315, "8 new people", { size: 30, c: "" })}${d.sign("hard", 320, 368, "Price: more chats to people", { size: 22, c: "" })}`, { c: "h" })}`),
        lines: [
          { say: "Now a chat is solved only after a real result, and a quiet day.", cap: "Now a chat is solved only after a real result, and a quiet day: 24 hours.", gap: 0.8, do: (s) => { s.go("saarthi", "end", { t: "paid" }); s.go("end", "sol", { t: "paid", wait: 1400 }); s.show("sun", "tick"); } },
          { say: "And the cold food? A new, thin bag. The kitchens get better ones.", gap: 0.8, do: (s) => { s.show("bags"); s.move("thin", -430, 0); s.move("thick", -480, 0); } },
          { say: "Before, sixty-four percent were solved within a day. Now eighty-nine.", cap: "Before, 64% were solved within a day. Now 89%.", gap: 0.8, do: (s) => { s.hide("bags", "sun", "tick", "cust", "saarthi", "end", "sol"); s.show("res"); } },
          { say: "The price: more chats go to people. Trilok hires eight more.", cap: "The price: more chats go to people. Trilok hires 8 more.", gap: 0.8, do: (s) => { s.hide("res"); s.show("cust", "saarthi", "end", "sol", "person"); s.go("saarthi", "person", { t: "Hard one", wait: 500 }); s.show("more"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Count results, not quiet endings.", "Check the records, not only the words.", "A hot lunch is the best answer.", `
          <g transform="translate(96 284) scale(.68)">${lunch(d, 0, 0, 1, true)}</g>
          <path d="M70 232q-14 -18 0 -36q14 -18 0 -34M112 236q-14 -18 0 -36q14 -18 0 -34" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".9"/>
          ${d.g("spoon", 142, 284, `<g data-id="sp">${spoon}</g><g data-id="sp2" class="h" transform="translate(-12 14) rotate(-62) scale(.6)">${spoon}</g>`)}
          <g transform="translate(-150 0)">
          <path d="M180 190V300" stroke="#8d98a5" stroke-width="8" stroke-linecap="round"/><circle cx="180" cy="178" r="17" fill="#fff" stroke="#8d98a5" stroke-width="4"/><path d="M180 178l8 -8" stroke="#c4574a" stroke-width="4"/><path d="M178 196q-18 14 -6 34" stroke="#c8243b" stroke-width="4" fill="none"/></g>`),
        lines: [
          { by: "sulochana", say: "Count results, not quiet endings.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "abhimanyu", say: "Check the records, not only the words.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "trilok", say: "The best answer to a cold lunch is a hot lunch.", gap: 0.9, do: (s) => { s.show("l3"); s.hide("sp"); s.show("sp2"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
