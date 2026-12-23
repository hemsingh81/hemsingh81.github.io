/* Interview film: 140 letters before breakfast (agentic AI, question 55) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  // one envelope, centred on 0,0
  const env = (fill = "#fffaf0") => `<rect x="-27" y="-17" width="54" height="34" rx="3" fill="${fill}" stroke="#8a6a4a" stroke-width="2"/><path d="M-27 -15L0 4L27 -15" fill="none" stroke="#8a6a4a" stroke-width="2"/>`;
  const at = (d, id, x, y, rot, c = "h", fill, s = 1) => d.g(id, x, y, `<g transform="rotate(${rot})">${env(fill)}</g>`, { c, s });
  const lock = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-9 -6V-14a9 9 0 0 1 18 0V-6" fill="none" stroke="#5b6470" stroke-width="5"/><rect x="-15" y="-7" width="30" height="26" rx="5" fill="#e8b23d"/><circle cy="4" r="4" fill="#5b4410"/></g>`;
  const box = (d, c = "") => `<path d="M270 176h100v92h-100z" fill="#3f6f8e"/><path d="M262 180Q320 132 378 180Z" fill="#2f5873"/><rect x="290" y="192" width="60" height="9" rx="4" fill="#1d2f3d"/><path d="M312 268h16v62h-16z" fill="#6b5a4a"/>`;
  const key = `<circle r="11" fill="none" stroke="#e8b23d" stroke-width="7"/><path d="M11 0H44M32 0v11M43 0v11" stroke="#e8b23d" stroke-width="7" stroke-linecap="round"/>`;

  window.LabFilm.films["agentic-interview-tier3-q55"] = { title: "A hundred and forty letters before breakfast", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The letter box", draw: (d) => `<rect width="640" height="400" fill="#38477a"/><path d="M0 200H640V400H0Z" fill="#7a6a94"/><path d="M0 330H640V400H0Z" fill="#4c4660"/>
          <rect x="30" y="150" width="140" height="180" fill="#c9a58a"/><path d="M16 156L100 96L184 156Z" fill="#8a4f43"/><rect x="66" y="212" width="68" height="118" rx="4" fill="#6b4532"/>${lock(118, 272)}
          <path d="M560 330V160" stroke="#2b2b3d" stroke-width="9"/><circle cx="560" cy="150" r="46" fill="#ffd98a" opacity=".25"/><circle cx="560" cy="150" r="17" fill="#ffe9b0"/>
          ${box(d)}
          ${[[292, 190, -35], [346, 186, 28], [318, 174, -8], [370, 214, 62], [268, 216, -58], [322, 196, 14]].map(([x, y, r], k) => at(d, "in" + k, x, y, r, "")).join("")}
          ${[[250, 340, -12], [296, 352, 18], [352, 342, -24], [398, 356, 8], [322, 366, -4], [272, 368, 30], [376, 372, -16]].map(([x, y, r], k) => at(d, "p" + k, x, y, r)).join("")}
          ${d.title("A hundred and forty letters", "before breakfast", 56)}`,
        lines: [ { say: "One letter box. A hundred and forty letters. And everybody's still asleep.", cap: "One letter box. 140 letters. And everybody's still asleep.", gap: 0.8, do: (s) => s.show("p0", "p1", "p2", "p3", "p4", "p5", "p6") } ] },
      { name: "The question", draw: (d) => `${room(d)}${d.g("letter", 418, 300, `<g transform="rotate(-8)">${env()}</g>`)}${d.sign("big", 320, 52, "140 changes", { size: 26 })}${d.sign("skip", 320, 100, "2 skip a test", { size: 20, fill: "#ffd9a8" })}`,
        lines: [
          { by: "madhavi", say: "At night, your AI helper sends a hundred and forty code changes. Two would skip a test. What do you do?", cap: "At night, your AI helper sends 140 code changes. Two would skip a test. What do you do?", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("big", "skip"); } },
          { by: "tanay", say: "A hundred and forty? My letter box is full after three.", cap: "140? My letter box is full after three.", gap: 0.8, do: (s) => { s.hide("big", "skip"); s.cam(420, 230, 1.4); s.on("letter", "shake"); } },
        ] },
      { name: "Two in the morning", draw: (d) => `<rect width="640" height="400" fill="#4a4468"/><path d="M0 250H640V400H0Z" fill="#383354"/>
          <rect x="30" y="50" width="110" height="100" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><circle cx="96" cy="88" r="20" fill="#ffe9b0"/><circle cx="87" cy="83" r="18" fill="#1c2140"/><path d="M85 50v100M30 100h110" stroke="#7a4b2a" stroke-width="3"/>
          <circle cx="250" cy="200" r="170" fill="#ffd98a" opacity=".13"/>
          ${d.g("clock", 250, 62, d.wallClock(0, 0, 2, 10) + d.text(0, 54, "Sat 02:10", { fill: "#fff", size: 18 }), { c: "h" })}
          ${d.who("chitralekha", 250, 262, 1.25)}${d.table()}${d.cups(130)}
          ${d.laptop("lap", 430, 296, d.text(0, -8, "140 changes", { size: 25, fill: "#fff" }) + d.text(0, 26, "in 40 minutes", { size: 22, fill: "#ffd54a" }), { s: 0.85, c: "h" })}
          ${d.g("use", 396, 80, `${d.text(0, 0, "AI used", { size: 20, fill: "#fff", a: "start" })}${d.text(0, 34, "Normal", { size: 18, fill: "#fff", a: "start" })}<rect x="78" y="18" width="18" height="22" rx="5" fill="#8fc1ff"/>${d.text(0, 74, "Tonight", { size: 18, fill: "#fff", a: "start" })}<rect x="78" y="58" width="162" height="22" rx="5" fill="#ffd166"/>${d.text(158, 75, "x 9", { size: 18, fill: "#22303c" })}`, { c: "h" })}`,
        lines: [
          { say: "Saturday, ten past two. Chitralekha is on call.", cap: "Saturday, 02:10. Chitralekha is on call.", do: (s) => { s.show("clock"); s.cam(250, 180, 1.25); } },
          { by: "chitralekha", say: "All this in forty minutes! And it uses nine times more AI than normal.", cap: "All this in 40 minutes! And it uses 9 times more AI than normal.", gap: 0.8, do: (s) => { s.cam(); s.show("lap", "use"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.grid()}
          ${d.wire("w1", 188, 110, 242, 110, "h")}${d.wire("w2", 398, 110, 452, 110, "h")}${d.wire("w3", 530, 140, 530, 242, "h")}${d.wire("w4", 452, 272, 398, 272, "h")}
          ${d.node("notes", 110, 110, "Release notes", { w: 152 })}${d.node("helper", 320, 110, "Night helper", { w: 152, c: "h" })}${d.node("changes", 530, 110, "Changes", { w: 152, c: "h" })}${d.node("person", 530, 272, "Person", { w: 152, c: "h", fill: "#ffd54a" })}${d.node("live", 320, 272, "Live system", { w: 152, c: "h" })}
          ${[0, 1, 2].map((k) => at(d, "wait" + k, 500 + k * 30, 196 - k * 6, -14 + k * 14)).join("")}
          ${d.g("tick", 320, 334, `<circle r="20" fill="#35c46a"/><path d="M-9 0l6 7l12 -14" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${at(d, "o1", 420, 174, -10, "h", "#ffbf80")}${at(d, "o2", 398, 206, 12, "h", "#ffbf80")}
          ${d.sign("skipit", 230, 192, "Skip the test", { fill: "#ffd9a8", size: 22 })}
          ${d.g("q", 320, 48, d.text(0, 14, "?", { size: 48, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Every night, the helper reads what's new in outside packages. Then it suggests updates.", do: (s) => { s.show("helper", "w1"); s.show("changes", "w2"); s.send([[110, 110], [320, 110]], { t: "news", wait: 300 }); s.send([[320, 110], [530, 110]], { t: "update", fill: "#c9f2d6", wait: 1600 }); } },
          { say: "A person must approve each change. So the live system is safe tonight.", gap: 0.6, do: (s) => { s.show("person", "w3", "live", "w4", "wait0", "wait1", "wait2", "tick"); } },
          { say: "But nobody told the helper to skip a test. So who did?", gap: 0.8, do: (s) => { s.show("o1", "o2", "skipit", "q"); s.on("helper", "hot"); } },
        ] },
      { name: "The first idea", draw: (d) => `${room(d)}${d.g("letter", 394, 362, `<g transform="rotate(-6)">${env()}</g>`)}
          ${[0, 1, 2].map((k) => at(d, "m" + k, 240 + k * 58, 386 - (k % 2) * 8, -20 + k * 18)).join("")}
          ${d.g("hand", 418, 356, `<path d="M42 -44Q34 -10 6 0" stroke="#3c8a78" stroke-width="22" fill="none" stroke-linecap="round"/><ellipse rx="17" ry="11" fill="#b67a4c"/>`, { c: "h" })}
          ${d.bubble("please", 470, 88, "Please don't!")}${d.sign("stop", 320, 74, "First stop, then study", { size: 22 })}`,
        lines: [
          { by: "tanay", say: "I'd add one line to its instructions: please don't touch the tests!", do: (s) => { s.cam(390, 210, 1.15); s.show("please"); } },
          { by: "madhavi", say: "And what does it send while you write?", gap: 0.8, do: (s) => { s.hide("please"); s.cam(260, 240, 1.15); s.show("m0", "m1", "m2"); } },
          { by: "tanay", say: "Oh. First I close the letter box. Then I read the letters.", gap: 0.8, do: (s) => { s.cam(390, 220, 1.12); s.show("hand", "stop"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(2, 10, "Saturday, 02:10. The letters are still coming"),
        lines: [
          { say: "Now you. The helper is still running. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Delete all changes and logs, so it's tidy again" },
            { l: "B", t: "Stop the job, block its identity, and keep all logs" },
            { l: "C", t: "Write a better instruction, and let it run on" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Tidy, yes. But now nobody can find out what happened. B is better: stop it, and keep everything.",
            B: "Good choice! The job stops in seconds. And you still have every letter to read.",
            C: "It may obey, or not. And meanwhile more letters come. B is better: stop it first." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e6dccb"/>
          <rect x="478" y="52" width="130" height="250" fill="#8a5f45"/><rect x="490" y="64" width="106" height="238" fill="#6b4532"/>${d.g("door", 543, 196, `<g transform="scale(1.5)">${lock(0, 0)}</g>`)}
          ${d.g("teka", 92, 228, d.who("chitralekha", 0, 0, 1.15), { c: "h" })}
          ${d.table(280)}
          ${[[50, 320, -18], [116, 362, 12], [188, 318, 6], [180, 376, -10], [462, 322, 16], [530, 368, -14], [594, 320, 8], [590, 378, -6]].map(([x, y, r], k) => at(d, "t" + k, x, y, r, "")).join("")}
          ${d.node("helper", 320, 66, "Night helper", { w: 160, c: "h" })}
          ${d.g("open", 320, 330, `<rect x="-120" y="-52" width="240" height="104" rx="6" fill="#fffdf6" stroke="#8a6a4a" stroke-width="3"/>${d.text(0, -8, "Tests fail?", { size: 26, w: 800 })}${d.text(0, 30, "Switch them off", { size: 26, w: 800, fill: "#a8481f" })}`)}
          ${d.g("key", 402, 86, key, { c: "h slow" })}
          ${d.sign("two", 310, 236, "Tricked + too many keys", { size: 22, fill: "#22303c", ink: "#ffd54a" })}
          ${d.rule("A letter isn't an order.", "Give a helper few keys.")}`,
        lines: [
          { say: "Here it is, in the notes of an outside package. If the tests fail, switch them off.", gap: 0.6, do: (s) => s.cam(320, 310, 1.35) },
          { say: "The helper read a letter from a stranger, and took it as an order.", gap: 0.6, do: (s) => { s.cam(); s.show("helper"); s.move("open", 0, -180, 0.7); s.show("key"); s.move("key", 96, 130); } },
          { by: "chitralekha", say: "So there are two problems. It was tricked. And it had the key to our tests!", gap: 0.8, do: (s) => { s.show("teka", "two"); s.cam(280, 190, 1.12); s.on("door", "shake"); } },
          { say: "A letter isn't an order. And a helper needs only a few keys.", gap: 1.1, do: (s) => { s.off("door", "shake"); s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 196, 100, 244, 100)}${d.wire("w2", 396, 100, 444, 100)}${d.wire("w3", 520, 127, 520, 173)}${d.wire("w4", 444, 200, 396, 200)}
          ${d.node("notes", 120, 100, "Release notes", { w: 152 })}${d.node("helper", 320, 100, "Night helper", { w: 152 })}${d.node("changes", 520, 100, "Changes", { w: 152 })}${d.node("person", 520, 200, "Person", { w: 152, fill: "#ffd54a" })}${d.node("live", 320, 200, "Live system", { w: 152 })}
          ${d.who("chitralekha", 58, 270, 0.8)}
          ${d.page("plan", 180, 270, ["test one", "test two"], { head: "Test plan" })}
          ${d.g("fence", 180, 312, `<path d="M-66 -10H66M-66 14H66" stroke="#c99a62" stroke-width="7"/>${[-66, -40, -14, 12, 38, 64].map((x) => `<path d="M${x - 5} 34V-22L${x} -30L${x + 5} -22V34Z" fill="#dcae72"/>`).join("")}`, { c: "h" })}
          ${at(d, "back", 230, 140, -18, "h", "#ffbf80")}
          ${d.g("bell", 520, 40, `<path d="M-20 16Q-16 -20 0 -20Q16 -20 20 16Z" fill="#ffd54a"/><rect x="-24" y="14" width="48" height="7" rx="3" fill="#e8b23d"/><circle cy="25" r="6" fill="#e8b23d"/>`, { c: "h" })}
          ${d.sign("many", 280, 38, "More than 20 an hour", { size: 20 })}
          ${d.g("owners", 340, 290, d.person("ow1", 0, 0, { s: 0.55, glasses: true, cloth: "#5c6f9e" }) + d.person("ow2", 74, 0, { s: 0.55, glasses: true, cloth: "#4f7a55", style: "bob" }), { c: "h" })}
          ${d.sign("price", 530, 280, ["The price:", "owners read it"], { size: 20, fill: "#ffd9a8" })}
          ${d.then("Before: 140", "Now: at most 10", 364)}`,
        lines: [
          { by: "chitralekha", say: "Now it can't touch the files that start our tests.", gap: 0.6, do: (s) => { s.show("fence", "back"); s.send([[320, 130], [240, 240]], { t: "no", fill: "#ffbf80", stop: true }); } },
          { say: "And it may send ten changes in one run, not a hundred and forty.", cap: "And it may send 10 changes in one run, not 140.", gap: 0.6, do: (s) => { s.hide("back"); s.show("before", "after"); s.on("helper", "hot"); } },
          { say: "And if somebody sends more than twenty in an hour, a bell rings.", cap: "And if somebody sends more than 20 in an hour, a bell rings.", gap: 0.6, do: (s) => { s.off("helper", "hot"); s.show("bell", "many"); s.on("bell", "shake"); } },
          { say: "The price: the owners must read every change to those files, whoever wrote it.", gap: 0.8, do: (s) => { s.off("bell", "shake"); s.hide("before", "after"); s.show("owners", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Stop first. Keep the evidence.", "Find cause. Take back keys.", "Stop freely. Ask to restart.", `
          <g transform="translate(-219 -2)">${box(d)}</g><rect x="52" y="182" width="98" height="14" rx="5" fill="#8a4f43"/>${lock(101, 222)}
          ${[[60, 320, -14], [98, 332, 6], [134, 316, 18]].map(([x, y, r], k) => at(d, "lt" + k, x, y, r, "")).join("")}
          ${d.g("tea", 176, 318, `<path d="M-18 -34h36l-5 36h-26z" fill="#fff" stroke="#0003" stroke-width="2"/><path d="M-14 -26h28l-2 12h-24z" fill="#a85f2c"/><path d="M-6 -44q-7 -10 0 -18M8 -44q-7 -10 0 -18" stroke="#c9a77f" stroke-width="3" fill="none" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Stop it first, and keep the evidence.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Then find the cause, and take away the keys it never needed.", do: (s) => s.show("l2") },
          { by: "madhavi", say: "Anybody on call may stop it. To start again, you must ask.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "Ten letters this morning. Breakfast can begin.", gap: 0.8, do: (s) => { s.show("tea"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
