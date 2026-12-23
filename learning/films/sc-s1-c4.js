/* The film of Chapter 4 of The Scale Chronicles: twenty-seven times */
(() => {
  const T = window.LabFilm.team;
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const runner = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-40 10C-42 -12 -36 -22 -28 -22C-18 -10 -6 -12 2 -18C14 -4 30 -4 38 2C48 6 48 14 44 16H-40Z" fill="#e0a92e"/><path d="M-42 15H46Q44 24 34 24H-34Q-42 24 -42 15Z" fill="#fbf3e2"/><path d="M-8 -10l12 -2M-2 -4l12 -2" stroke="#fbf3e2" stroke-width="3"/></g>`;
  const human = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 40C-22 8 -12 0 0 0S22 8 22 40Z" fill="${c}"/><circle cy="-14" r="14" fill="#b97a4b"/><path d="M-14 -17Q-12 -32 0 -30Q13 -32 14 -17Q0 -25 -14 -17Z" fill="#2a211d"/></g>`;
  const phoneSet = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 20Q-26 -8 0 -8T30 20Z" fill="#22262d"/><path d="M-36 -10Q0 -34 36 -10L28 0Q0 -16 -28 0Z" fill="#22262d"/><circle cy="7" r="8" fill="#c9cfd8"/></g>`;
  const q = (x, y, s = 26) => `<text x="${x}" y="${y}" font-size="${s}" font-weight="800" text-anchor="middle" fill="#8a3f2a">?</text>`;
  const hall = (d, extra = "") => `<rect width="640" height="400" fill="#efdcc0"/>${[80, 240, 400, 560].map((x) => `<path d="M${x - 56} 250V90Q${x} 30 ${x + 56} 90V250" fill="#cfe4ee" stroke="#8a5a35" stroke-width="8"/>`).join("")}<path d="M0 300H640V400H0Z" fill="#b8967a"/>${extra}`;
  const counter = (x, w) => `<rect x="${x}" y="290" width="${w}" height="80" rx="8" fill="#8a5a35"/><rect x="${x - 6}" y="282" width="${w + 12}" height="14" rx="5" fill="#a8743f"/>`;
  const four = (d) => `${d.who("shyam", 92, 262, 1.1)}${d.who("ajay", 244, 262, 1.1)}${d.who("prabhu", 396, 262, 1.1)}${d.who("bhavani", 548, 262, 1.1)}${d.table()}`;
  const tie = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-9 0H9L5 12H-5Z M-5 12H5L14 56L0 72L-14 56Z" fill="#c2452f"/></g>`;
  const cup = (x, y) => `<path d="M${x} ${y}h24l-3 28h-18z" fill="#fff"/><path d="M${x + 3} ${y + 8}h18l-1 7h-16z" fill="#a85f2c"/>`;

  window.LabFilm.films["sc-s1-c4"] = { title: "Twenty-seven times", cast: { ...T },
    scenes: [
      { name: "The question", draw: (d) => `${hall(d)}${human(230, 250, "#3d6f8e", 1.8)}${counter(120, 320)}${d.g("tel", 360, 262, phoneSet(0, 0, 1.3))}${human(520, 280, "#4f7a55", 2.1)}<rect x="560" y="330" width="56" height="46" rx="6" fill="#b0503a"/><path d="M574 330v-12h28v12" stroke="#7a4b2a" stroke-width="6" fill="none"/>${d.sign("calls", 360, 194, "27 calls", { size: 28 })}`,
        lines: [
          { say: "One passenger asks one question. And the telephone rings twenty-seven times.", cap: "One passenger asks one question. And the telephone rings 27 times.", gap: 0.8, do: (s) => { s.show("calls"); s.on("tel", "shake"); s.cam(380, 240, 1.2); } },
        ] },
      { name: "Before the sale", draw: (d) => `${wall(d)}
          <rect x="190" y="20" width="270" height="100" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M208 96l40 -20l36 8l44 -30l40 14l64 -26" stroke="#7fc8b0" stroke-width="5" fill="none"/>
          ${d.g("c1", 70, 66, d.wallClock(0, 0, 10, 25, 1.1) + d.text(0, 58, "Bengaluru", { size: 18, w: 800 }))}${d.g("c3", 70, 66, d.wallClock(0, 0, 10, 32, 1.1) + d.text(0, 58, "Bengaluru", { size: 18, w: 800 }), { c: "h" })}${d.g("c2", 560, 66, `<rect x="-52" y="-38" width="104" height="114" rx="10" fill="#efe6da"/>` + d.wallClock(0, 0, 0, 55, 1.1) + d.text(0, 58, "New York", { size: 18, w: 800 }), { c: "h" })}
          ${d.g("pages", 0, 0, [0, 1, 2, 3, 4].map((k) => `<g transform="translate(${218 + k * 54} 70)"><rect x="-23" y="-40" width="46" height="80" rx="5" fill="#fff" stroke="#35617f" stroke-width="2"/>${runner(0, 0, 0.42)}</g>`).join(""), { c: "h" })}
          ${d.g("team", 0, 0, d.who("shyam", 120, 262, 1.2) + `<path d="M112 290h16l-4 9h-8z M116 299h8l6 26h-20z" fill="#c2452f"/>` + d.who("ajay", 320, 262, 1.2) + d.who("bhavani", 520, 262, 1.2) + d.table() + cup(568, 326) + `<rect x="290" y="332" width="60" height="44" rx="4" fill="#fffdf6" stroke="#35617f" stroke-width="3"/>`)}
          ${d.g("shoe", 300, 340, `<g opacity=".6">${runner(0, 0, 1.6)}</g>`, { c: "h" })}
          ${d.phone("ph", 432, 318, `<circle cy="-8" r="24" fill="none" stroke="#c3d0dc" stroke-width="8"/><path d="M0 -32a24 24 0 0 1 24 24" stroke="#35617f" stroke-width="8" fill="none"/>`, { s: 0.75, c: "h" })}
          ${d.laptop("lap", 250, 320, `<rect x="-86" y="-48" width="172" height="94" fill="#c9ced6"/>${d.text(0, 8, "Error", { size: 30, w: 800, fill: "#3a414c" })}`, { s: 0.8, c: "h" })}`,
        lines: [
          { say: "It's morning in Bengaluru, and almost midnight in New York. Haat sells to the whole world now.", gap: 0.5, do: (s) => { s.show("c2"); s.cam(320, 110, 1.05); } },
          { by: "shyam", say: "I'm wearing a tie for the camera. And a hoodie for the team.", gap: 0.8, do: (s) => s.cam(180, 225, 1.4) },
          { say: "Everybody wants one shoe, the Golden Runner. Its picture is on every page.", gap: 0.5, do: (s) => { s.cam(); s.show("pages"); } },
          { say: "The sale opens. After two minutes, the phones show only a turning circle.", cap: "The sale opens. After 2 minutes, the phones show only a turning circle.", gap: 0.8, do: (s) => { s.cam(); s.hide("c1"); s.show("c3", "shoe", "ph"); } },
          { by: "shyam", say: "They're showing our error page live, in America!", gap: 0.8, do: (s) => { s.hide("ph", "shoe"); s.show("lap"); s.cam(200, 290, 1.55); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${[0, 1, 2, 3, 4, 5].map((k) => human(62 + (k % 3) * 66, 252 + Math.floor(k / 3) * 74, ["#3d6f8e", "#4f7a55", "#7d5a94", "#94485f", "#2f7f7c", "#b0812f"][k])).join("")}
          <g transform="translate(548 290)"><rect x="-58" y="-86" width="116" height="172" rx="12" fill="#46586a"/>${[0, 1, 2].map((k) => `<rect x="-42" y="${-66 + k * 40}" width="84" height="24" rx="6" fill="#2c3947"/>`).join("")}<circle cx="30" cy="66" r="7" fill="#35c46a"/></g>
          ${d.g("panel", 320, 96, `<rect x="-280" y="-76" width="560" height="152" rx="14" fill="#2a3b52"/>`, { c: "h" })}${d.g("ppl", 62, 48, d.text(0, 0, "People", { size: 18, a: "start", fill: "#fff" }) + `<rect y="10" width="230" height="28" rx="8" fill="#a9ecc4"/>`, { c: "h" })}
          ${d.g("q1", 62, 116, d.text(0, 0, "Questions", { size: 18, a: "start", fill: "#fff" }) + `<rect y="10" width="230" height="28" rx="8" fill="#8fc1ff"/>` + d.text(242, 31, "310,000 a second", { size: 19, w: 800, a: "start", fill: "#fff" }), { c: "h" })}
          ${d.g("q2", 62, 116, d.text(0, 0, "Questions", { size: 18, a: "start", fill: "#fff" }) + `<rect y="10" width="445" height="28" rx="8" fill="#ffd54a"/>` + d.text(222, 31, "600,000 a second", { size: 19, w: 800 }), { c: "h" })}
          ${d.g("qs", 0, 0, [0, 1, 2].map((k) => `<circle cx="${62 + k * 66}" cy="204" r="19" fill="#fff"/>${q(62 + k * 66, 213)}`).join(""), { c: "h" })}`,
        lines: [
          { by: "bhavani", say: "Look. The number of people is the same. But the questions have almost doubled.", gap: 0.8, do: (s) => { s.show("panel", "ppl", "q1"); setTimeout(() => { s.hide("q1"); s.show("q2"); }, 2600); } },
          { say: "Nobody new has come. So who is asking all these questions?", gap: 1, do: (s) => { s.hide("q1"); s.show("q2", "qs"); } },
        ] },
      { name: "How the shop works", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱", { c: "h" }], front: [2, 2, "Front server", "🚪", { c: "h", w: 150 }], cat: [3, 2, "Catalogue", "📚", { c: "h" }], seven: [4, 2, "Shelf 7", "", { c: "h" }] }, ["phone>front", "front>cat", "cat>seven"], `
          ${d.g("shelves", 0, 0, Array.from({ length: 12 }, (_, k) => d.g("s" + k, 74 + k * 45, 260, `<rect x="-19" y="-24" width="38" height="48" rx="5" fill="${k === 6 ? "#ffd54a" : "#dfe8f5"}"/>${d.text(0, 7, String(k + 1), { size: 18, w: 800 })}`)).join(""), { c: "h" })}
          ${d.g("shoe", 548, 96, runner(0, 0, 0.9), { c: "h" })}`),
        lines: [
          { say: "The phone asks the front server. The front server asks the catalogue.", gap: 0.5, do: (s) => { s.show("phone", "front", "cat"); s.send([[92, 158], [244, 158], [396, 158]], { t: "shoe?", ms: 1800, wait: 700 }); } },
          { say: "The catalogue looks into the quick memory. It has twelve shelves.", cap: "The catalogue looks into the quick memory. It has 12 shelves.", gap: 0.5, do: (s) => s.show("shelves") },
          { say: "The Golden Runner lies on one shelf only. That's shelf seven.", cap: "The Golden Runner lies on one shelf only. That's shelf 7.", gap: 0.8, do: (s) => { [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11].forEach((k) => s.on("s" + k, "dead")); document.querySelectorAll('.fl-stage [data-id^="s"].dead').forEach((e) => { e.style.opacity = ".3"; }); s.show("seven", "shoe"); s.go("cat", "seven", { t: "shoe?", wait: 600 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${wall(d)}${four(d)}
          ${d.g("glass", 396, 345, `<path d="M-17 -18H17L13 26H-13Z" fill="#fff" stroke="#8fb0c8" stroke-width="3"/><path d="M-14 0H14L12 23H-12Z" fill="#8fd0e8"/>`, { c: "slow" })}
          ${d.laptop("bars", 510, 356, `<rect x="-70" y="-30" width="50" height="62" fill="#f2bd6b"/><rect x="20" y="-30" width="50" height="62" fill="#f2bd6b"/>${d.text(-45, -40, "Old app", { size: 17, w: 800, fill: "#fff" })}${d.text(45, -40, "New app", { size: 17, w: 800, fill: "#fff" })}`, { s: 0.75, c: "h" })}
          ${d.g("nb", 244, 330, `<rect x="-86" y="-32" width="172" height="66" rx="6" fill="#fffdf6" stroke="#35617f" stroke-width="3"/>${d.text(0, -6, "One shoe,", { size: 20, w: 800 })}${d.text(0, 22, "one shelf", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("nb2", 244, 290, `<rect x="-62" y="-40" width="124" height="86" rx="6" fill="#fffdf6" stroke="#35617f" stroke-width="3"/><path d="M-44 -18H44M-44 4H44M-44 26H20" stroke="#8a9bb0" stroke-width="5"/>`, { c: "h" })}`,
        lines: [
          { by: "shyam", say: "It's the new app from this morning. Take it back!", gap: 0.8 },
          { by: "bhavani", say: "The old app has the same errors. It's not the new one.", gap: 0.8, do: (s) => { s.show("bars"); s.cam(470, 260, 1.3); } },
          { by: "ajay", say: "Shelf seven is full. It's on page ten of my notebook!", cap: "Shelf 7 is full. It's on page 10 of my notebook!", gap: 0.8, do: (s) => { s.hide("bars"); s.show("nb"); s.cam(260, 250, 1.4); } },
          { by: "prabhu", say: "Good. But who asks again, when an answer is late?", gap: 1, do: (s) => { s.hide("nb"); s.move("glass", 0, 12); s.cam(396, 250, 1.4); } },
          { by: "ajay", say: "The phone does. The front server does. And, um, I built that one.", gap: 1, do: (s) => { s.show("nb2"); s.cam(260, 230, 1.5); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 42, "10:42, and it's just after midnight in New York"),
        lines: [
          { say: "Now you. Shelf seven gets far too many questions. What do you do first?", cap: "Now you. Shelf 7 gets far too many questions. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Add more shelves to the quick memory" },
            { l: "B", t: "Tell the servers and phones not to ask again" },
            { l: "C", t: "Take back the new app" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "They did that in June. But one shoe still lies on one shelf. B is better: first stop the repeated questions.",
            B: "Good choice! It's only a setting, and it needs no new machine. A few short errors become visible. But the flood gets smaller.",
            C: "The old app has the same errors, so nothing changes. B is better: first stop the repeated questions." } },
        ] },
      { name: "The cause", draw: (d) => `${hall(d)}
          ${human(60, 280, "#4f7a55", 1.6)}${human(216, 270, "#3d6f8e", 1.6)}${human(380, 262, "#7d5a94", 1.8)}${human(556, 250, "#94485f", 2)}
          ${d.g("tel", 556, 340, phoneSet(0, 0, 1.3))}
          ${d.g("a", 0, 0, [0, 1, 2].map((k) => q(108 + k * 22, 262 - k * 8, 30)).join(""), { c: "h slow" })}
          ${d.g("b", 0, 0, Array.from({ length: 9 }, (_, k) => q(268 + (k % 3) * 24, 196 + Math.floor(k / 3) * 28, 28)).join(""), { c: "h" })}
          ${d.g("c", 0, 0, Array.from({ length: 27 }, (_, k) => q(454 + (k % 9) * 22, 140 + Math.floor(k / 9) * 28, 26)).join(""), { c: "h" })}
          ${d.num("nine", 320, 70, "9", "questions")}${d.num("tw", 320, 70, "27", "questions")}
          ${d.g("prab", 0, 0, `<rect x="100" y="14" width="440" height="152" rx="14" fill="#2a3b52"/>${d.text(120, 50, "Shelf 7 questions", { size: 20, a: "start", fill: "#fff" })}<rect x="120" y="70" width="36" height="34" fill="#a9ecc4"/><rect x="156" y="70" width="364" height="34" fill="#ffd54a"/>${d.text(138, 132, "New", { size: 18, fill: "#fff" })}${d.text(340, 94, "Repeats: 91%", { size: 22, w: 800 })}${d.who("prabhu", 320, 290, 1.2)}`, { c: "h" })}
          ${d.rule("3 × 3 × 3 = 27.", "Only one may ask again.")}`,
        lines: [
          { say: "The passenger gets no answer. So he asks three times.", cap: "The passenger gets no answer. So he asks 3 times.", gap: 0.6, do: (s) => s.show("a") },
          { say: "Each time, the clerk asks his senior three times. That makes nine.", cap: "Each time, the clerk asks his senior 3 times. That makes 9.", gap: 0.6, do: (s) => s.show("b", "nine") },
          { say: "And each time, the senior phones three times. That makes twenty-seven.", cap: "And each time, the senior phones 3 times. That makes 27.", gap: 0.8, do: (s) => { s.hide("nine"); s.show("c", "tw"); s.on("tel", "shake"); } },
          { by: "prabhu", say: "Nine of ten questions on shelf seven were repeats. We were politely attacking ourselves.", cap: "9 of 10 questions on shelf 7 were repeats. We were politely attacking ourselves.", gap: 0.8, do: (s) => { s.off("tel", "shake"); s.hide("tw", "a", "b", "c"); s.show("prab"); } },
          { say: "Three times three times three is twenty-seven. Only one may ask again.", cap: "3 × 3 × 3 = 27. Only one may ask again.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ phone: [1, 2, "Phone", "📱"], front: [2, 2, "Front server", "🚪", { w: 150 }], cat: [3, 2, "Catalogue", "📚", { fill: "#ffd54a" }], seven: [4, 2, "Shelf 7", ""] }, ["phone>front", "front>cat", "cat>seven"], `
          ${d.g("loop1", 92, 100, `<path d="M-18 12A22 22 0 1 1 18 12" stroke="#ffd54a" stroke-width="6" fill="none"/><path d="M10 6l8 10l8 -12z" fill="#ffd54a"/>` + d.wallClock(0, -2, 10, 10, 0.4), { c: "h" })}
          ${[["loop2", 244], ["loop3", 396]].map(([id, x]) => d.g(id, x, 100, `<path d="M-18 12A22 22 0 1 1 18 12" stroke="#c3d0dc" stroke-width="6" fill="none"/><path d="M10 6l8 10l8 -12z" fill="#c3d0dc"/>`)).join("")}
          ${d.g("shoe", 396, 232, `<rect x="-50" y="-32" width="100" height="64" rx="8" fill="#fffdf6"/>${runner(0, 0, 0.8)}`, { c: "h" })}
          ${d.sign("price", 320, 320, "The price: 1 second old", { size: 22 })}
          ${d.then("Before: 22% can buy", "Now: 99% can buy", 362)}`),
        lines: [
          { say: "Now only the phone asks again. And it waits a random moment before that.", gap: 0.5, do: (s) => { s.show("loop1"); s.hide("loop2", "loop3"); } },
          { say: "And every catalogue server keeps its own small picture of the shoe.", gap: 0.6, do: (s) => { s.show("shoe"); s.send([[92, 158], [396, 158], [396, 232]], { t: "shoe?", ms: 1700, wait: 600 }); s.on("seven", "hot"); } },
          { say: "The price: a picture can be one second old. So the final price never comes from there.", cap: "The price: a picture can be 1 second old. So the final price never comes from there.", gap: 0.8, do: (s) => { s.off("seven", "hot"); s.show("price"); } },
          { say: "In the test with double the load, checkout works again.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Asking again is polite.", "Asking again everywhere is a flood."], "Let one place ask again.", "And hang the answer on the wall.", `
          <rect x="36" y="86" width="140" height="92" rx="8" fill="#20303f" stroke="#8a5a35" stroke-width="5"/>${d.text(106, 112, "Timetable", { size: 18, w: 800, fill: "#ffd54a" })}<path d="M54 130H158M54 146H158M54 162H128" stroke="#a9ecc4" stroke-width="5"/>
          ${human(58, 252, "#4f7a55", 1.3)}${human(150, 252, "#3d6f8e", 1.3)}${counter(26, 160).replace(/290/, "290")}
          ${d.g("tie", 58, 246, tie(0, 0), { c: "h slow" })}
          ${d.g("qq", 0, 0, q(54, 214) + q(78, 204) + q(102, 214), { c: "h" })}
          ${d.g("one", 166, 232, `<path d="M0 30V0" stroke="#b97a4b" stroke-width="10" stroke-linecap="round"/><circle cy="32" r="11" fill="#b97a4b"/>`, { c: "h" })}`),
        lines: [
          { by: "prabhu", say: "Asking again is polite. Asking again everywhere is a flood.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So let one place ask again. And hang the answer on the wall.", gap: 1.1, do: (s) => { s.show("l2", "l3"); s.cam(); } },
          { by: "shyam", say: "Can I take the tie off now? Can I? Can I?", gap: 1, do: (s) => { s.show("tie", "qq", "one"); s.move("tie", 50, 40); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
