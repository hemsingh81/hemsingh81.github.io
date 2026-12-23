/* The film of The Scale Chronicles, season 2, chapter 5: the server that held its breath */
(() => {
  const T = window.LabFilm.team;
  const WALL = "#efe6da", FLOOR = "#cdb89d";
  const bg = (w, f) => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/>`;
  const raider = (col) => `<circle cy="-52" r="15" fill="#b97a4b"/><path d="M-15 -55C-12 -72 12 -72 15 -55C5 -62 -5 -62 -15 -55Z" fill="#241c1a"/><path d="M0 -36V8" stroke="${col}" stroke-width="28" stroke-linecap="round"/><path d="M-8 -26L-40 -10M8 -26L38 -44M-6 14L-34 34M8 14L40 22" stroke="#b97a4b" stroke-width="10" stroke-linecap="round" fill="none"/>`;
  const cup = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -74H30C30 -40 18 -26 6 -22V-8H22V4H-22V-8H-6V-22C-18 -26 -30 -40 -30 -74Z" fill="#e8b93d" stroke="#a87a18" stroke-width="3"/><path d="M-30 -66C-52 -66 -46 -38 -22 -40M30 -66C52 -66 46 -38 22 -40" stroke="#a87a18" stroke-width="5" fill="none"/></g>`;
  const mug = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<rect x="-58" y="-24" width="116" height="46" rx="8" fill="#fffaf0" stroke="#3b6ea5" stroke-width="3"/><path d="M58 -12q20 2 0 24" stroke="#3b6ea5" stroke-width="6" fill="none"/>${d.text(0, 5, "It's not DNS", { size: 17, w: 800 })}`, { s, c });
  const mob = (dark = false) => `<rect x="-9" y="-15" width="18" height="30" rx="4" fill="#23282f"/><rect x="-6" y="-11" width="12" height="21" rx="2" fill="${dark ? "#000" : "#bfe0f2"}"/>`;
  const lampOff = (d, id, x, y) => d.g(id, x, y, `<circle r="13" fill="#4a4f58" stroke="#22262d" stroke-width="3"/>`, { c: "h" });
  const sys = (d, extra) => d.system({ ph: [1, 2, "Phones", "📱"], vid: [2.5, 1, "Video servers"], chat: [2.5, 3, "Chat servers"], pass: [4, 2, "Pass office", "", { c: "h" }] }, ["vid>ph", "chat>ph", "pass>vid", "pass>chat"], extra);

  window.LabFilm.films["sc-s2-c5"] = { title: "The server that held its breath", cast: { ...T },
    scenes: [
      { name: "The final", draw: (d) => `${bg("#2b2748", "#4a3a5c")}<g fill="#ffe2a0">${Array.from({ length: 70 }, (_, k) => `<circle cx="${(k * 97) % 640}" cy="${150 + (k * 37) % 96}" r="${2 + k % 3}" class="fl-lamp" style="--d:${(k % 9) * 0.4}s"/>`).join("")}</g>
          <path d="M60 268H580L640 400H0Z" fill="#a9553f"/><path d="M100 290H540L580 385H60Z" fill="none" stroke="#fff" stroke-width="4"/>${cup(320, 366, 1.35)}
          ${d.text(320, 70, "The server", { size: 40, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 118, "that held its breath", { size: 40, w: 800, fill: "#ffd54a", id: "t2" })}`,
        lines: [{ say: "For ten seconds, one computer tidied its memory. A million people saw a black screen.", cap: "For 10 seconds, one computer tidied its memory. 1 million people saw a black screen.", gap: 0.8 }] },
      { name: "The big night", draw: (d) => `${bg("#d9d3e0", "#a99c95")}
          ${[[24, 30], [24, 110], [500, 30], [500, 110]].map(([x, y]) => `<rect x="${x}" y="${y}" width="116" height="68" rx="6" fill="#1f3350" stroke="#39434f" stroke-width="4"/><path d="M${x + 14} ${y + 48}l24 -14l22 8l40 -22" stroke="#7df0a8" stroke-width="3" fill="none"/>`).join("")}
          <rect x="170" y="20" width="300" height="170" rx="10" fill="#14243a" stroke="#39434f" stroke-width="7"/><path d="M200 120H440L466 180H174Z" fill="#a9553f"/>
          ${[240, 400].map((x) => `<g transform="translate(${x} 150) scale(.6)">${raider("#e0903a")}</g>`).join("")}
          ${d.g("leap", 320, 134, `<g transform="rotate(20) scale(.75)">${raider("#4c8fd1")}</g>`)}
          ${d.who("raghunath", 566, 262, 0.85)}<path d="M524 282q42 22 84 0" stroke="#4a5a86" stroke-width="15" fill="none" stroke-linecap="round"/>
          ${d.table(316)}<g fill="#fff" stroke="#8793a0" stroke-width="2"><path d="M180 334h80l8 40h-96z"/><path d="M194 346h52M192 356h56" fill="none"/></g>
          <g transform="translate(410 356)"><rect x="-42" y="-18" width="84" height="32" rx="6" fill="#c8243b"/>${[-24, -8, 8, 24].map((x) => `<circle cx="${x}" cy="-20" r="8" fill="#f0a02a"/>`).join("")}</g>
          ${mug(d, "mug", 92, 352)}
          ${d.num("big", 320, 78, "27 million", "watching live")}
          ${[0, 1, 2, 3, 4, 5].map((k) => d.bubble("ch" + k, 210 + (k % 3) * 110, 184 - Math.floor(k / 3) * 120 - (k % 2) * 8, ["Wow!", "Go!", "Super!", "Yes!", "What!", "Raid!"][k], { fill: "#fff1cf", w: 90 })).join("")}
          ${d.g("amma", 320, 420, `<g transform="translate(0 -190)"><rect x="-74" y="-126" width="148" height="276" rx="24" fill="#23282f"/><rect x="-62" y="-104" width="124" height="226" rx="8" fill="#000"/><g transform="translate(0 2)"><g class="hands"><circle r="30" fill="none" stroke="#fff" stroke-width="8" stroke-dasharray="130 60" stroke-linecap="round"/></g></g>${d.text(0, 92, "Amma's phone", { size: 16, fill: "#fff" })}</g>`, { c: "h" })}`,
        lines: [
          { say: "It's the final. Twenty-seven million people watch it live on Chitra.", cap: "It's the final. 27 million people watch it live on Chitra.", gap: 0.4, do: (s) => s.show("big") },
          { by: "raghunath", say: "In broadcast, there is no retry.", gap: 0.8, do: (s) => { s.hide("big"); s.cam(510, 230, 1.45); } },
          { say: "Then comes the super raid. Everybody writes in the chat at once!", gap: 0.5, do: (s) => { s.cam(); s.move("leap", 40, -34); s.show("ch0", "ch1", "ch2", "ch3", "ch4", "ch5"); } },
          { by: "gokul", say: "Amma has a spinning wheel. Is it buffering? Then it's broken.", gap: 0.8, do: (s) => { [0, 1, 2, 3, 4, 5].forEach((k) => s.hide("ch" + k)); s.show("amma"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#d9d3e0", "#a99c95")}
          ${d.g("screens", 0, 0, `<rect x="40" y="160" width="260" height="170" rx="12" fill="#1f3350" stroke="#39434f" stroke-width="6"/>${d.text(170, 194, "Video", { size: 26, w: 800, fill: "#fff" })}<circle cx="170" cy="262" r="34" fill="#35c46a" class="fl-lamp"/>
            <rect x="340" y="160" width="260" height="170" rx="12" fill="#1f3350" stroke="#39434f" stroke-width="6"/>${d.text(470, 194, "Phones", { size: 26, w: 800, fill: "#fff" })}${Array.from({ length: 10 }, (_, k) => `<g transform="translate(${390 + (k % 5) * 40} ${238 + Math.floor(k / 5) * 52}) scale(1.25)">${mob(k === 1 || k === 7)}</g>`).join("")}`)}
          ${d.g("vw", 320, 80, `<rect x="-90" y="-62" width="180" height="120" rx="10" fill="#c9bfae" stroke="#23282f" stroke-width="6"/><path d="M-60 -62V58M60 -62V58" stroke="#a89c88" stroke-width="6"/>${d.who("damini", 0, 28, 0.7)}<circle cx="23" cy="-20" r="6" fill="#23282f"/><path d="M23 -20q6 22 -12 28" stroke="#23282f" stroke-width="3" fill="none"/>`, { c: "h" })}
          ${d.g("sq", 320, 200, `<rect x="-130" y="-140" width="260" height="270" rx="14" fill="#fffdf6"/>${Array.from({ length: 25 }, (_, k) => `<g transform="translate(${-88 + (k % 5) * 44} ${-102 + Math.floor(k / 5) * 46}) scale(1.15)">${mob(k === 12)}</g>`).join("")}`, { c: "h" })}
          ${d.sign("one", 540, 200, "1 in 25", { fill: "#22303c", ink: "#ffd54a", size: 30 })}`,
        lines: [
          { by: "damini", say: "The truck says video is fine. The hall says black screens. Which is it?", gap: 0.8, do: (s) => s.show("vw") },
          { by: "murali", say: "Both. The video is fine. But one viewer in twenty-five can't open it.", cap: "Both. The video is fine. But 1 viewer in 25 can't open it.", gap: 0.8, do: (s) => { s.hide("vw", "screens"); s.show("sq", "one"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `
          ${d.g("vp", 320, 340, `<rect x="-106" y="-30" width="212" height="60" rx="10" fill="#fff1cf"/>${d.text(-16, -4, "video pass", { size: 19, w: 800 })}${d.text(-16, 19, "10 minutes", { size: 17 })}${d.clockFace(70, 0, 21, "#7a4b2a", 0)}`, { c: "h" })}`),
        lines: [
          { say: "The phones get their video from one side, and the chat from the other.", gap: 0.4, do: (s) => { s.go("vid", "ph", { t: "film", wait: 600 }); s.go("chat", "ph", { t: "Wow!", fill: "#dff5e3", wait: 1600 }); } },
          { say: "Both need a pass. One office gives out all passes.", gap: 0.4, do: (s) => { s.show("pass"); s.go("pass", "ph", { t: "video pass", fill: "#fff1cf", wait: 800 }); s.go("pass", "ph", { t: "chat pass", fill: "#dff5e3", wait: 2100 }); } },
          { say: "A video pass lasts ten minutes. Then the phone asks for a new one.", cap: "A video pass lasts 10 minutes. Then the phone asks for a new one.", gap: 0.6, do: (s) => { s.show("vp"); s.go("ph", "pass", { t: "new pass?", wait: 2400 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room(WALL, FLOOR, { sky: "#33407a" }), ["murali", "sharada", "raghunath", "pavitra"], { tea: false, extra: `
          ${mug(d, "mug", 92, 300, 1)}
          ${d.g("why", 320, 66, `<rect x="-140" y="-48" width="280" height="96" rx="10" fill="#14243a"/>${d.text(0, -10, "Why did they leave?", { size: 21, w: 800, fill: "#fff" })}${d.text(0, 28, "Silence: 96%", { size: 27, w: 800, fill: "#ffd54a" })}`, { c: "h" })}` }),
        lines: [
          { by: "sharada", say: "The pass office is completely full. Is somebody attacking us?", gap: 0.8 },
          { by: "pavitra", say: "No. These are our own phones! They all left the same chat server.", gap: 0.6, do: (s) => { s.cam(); s.show("why"); } },
          { by: "raghunath", say: "That server was silent for ten seconds. In television, we call it dead air.", cap: "That server was silent for 9.8 seconds. In television, we call it dead air.", gap: 0.7, do: (s) => { s.hide("why"); s.cam(325, 240, 1.06); } },
          { by: "murali", say: "Video first, chat second.", gap: 0.8, do: (s) => { s.cam(300, 270, 1.09); s.move("mug", 0, 52); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 16, "21:16, and the trophy comes at 21:44"),
        lines: [
          { say: "Now you. Phones without chat knock again every second. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Restart all chat servers at once" }, { l: "B", t: "Tell every phone to wait a random time, up to thirty seconds" }, { l: "C", t: "Give the chat servers more memory" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then nine million phones come back together. The storm gets bigger. B is better.",
            B: { say: "Good choice! Some fans have no chat for half a minute. But the office can breathe. Up to thirty seconds.", cap: "Good choice! Some fans have no chat for half a minute. But the office can breathe. Up to 30 seconds." },
            C: "You can't change that during a match. And the crowd still comes. B is better." } },
        ] },
      { name: "The cause", draw: (d) => `${bg("#e7a878", "#a98a72")}<rect width="640" height="110" fill="#8a6f9e"/><rect x="0" y="100" width="500" height="160" fill="#c9b08e"/><path d="M0 100h500" stroke="#8a5a35" stroke-width="10"/>
          ${[0, 1, 2, 3, 4].map((k) => `<path d="M${22 + k * 96} 260V168q34 -34 68 0V260Z" fill="#5f4632"/>`).join("")}
          ${d.g("sweep", 56, 214, `${d.person("sw", -6, 8, { s: 0.5, cloth: "#3d6f8e" })}<rect x="10" y="20" width="24" height="22" rx="2" fill="#d8a566"/><rect x="-32" y="26" width="18" height="18" rx="2" fill="#c48d4c"/>`, { c: "h" })}
          ${[0, 1, 2, 3, 4].map((k) => `<circle cx="${56 + k * 96}" cy="132" r="13" fill="#35c46a" stroke="#22262d" stroke-width="3"/>`).join("")}
          ${lampOff(d, "off0", 56, 132)}${lampOff(d, "off1", 152, 132)}${lampOff(d, "off2", 248, 132)}
          <rect x="520" y="150" width="108" height="160" rx="8" fill="#7a4b2a"/><rect x="532" y="194" width="84" height="66" rx="4" fill="#bfe0f2"/>${d.text(574, 178, "Tickets", { size: 19, w: 800, fill: "#fff" })}
          <g transform="translate(574 240)"><path d="M-26 20L-18 -4H18L26 20Z" fill="#c8243b"/><circle cy="8" r="8" fill="#fffaf0"/><path d="M-26 -12H26" stroke="#22262d" stroke-width="7"/><circle cx="-26" cy="-10" r="8" fill="#22262d"/><circle cx="26" cy="-10" r="8" fill="#22262d"/></g>
          ${d.g("lines", 0, 0, [56, 152, 248, 344, 440].map((x) => `<path d="M${x} 190Q${(x + 560) / 2} 290 560 244" stroke="#fff1cf" stroke-width="3" fill="none" stroke-dasharray="7 7"/>`).join(""), { c: "h" })}
          ${[0, 1, 2, 3, 4].map((c) => d.g("cr" + c, 56 + c * 96, 282, Array.from({ length: 8 }, (_, k) => `<g transform="translate(${-30 + (k % 4) * 20} ${Math.floor(k / 4) * 36})">${mob()}</g>`).join(""))).join("")}
          ${d.g("run", 56, 282, Array.from({ length: 12 }, (_, k) => `<g transform="translate(${-30 + (k % 4) * 20} ${(k % 3) * 24 + 8})">${mob()}</g>`).join(""), { c: "h" })}
          ${d.g("wait", 570, 318, `<circle cy="-8" r="13" fill="#b97a4b"/><path d="M-20 40C-20 10 -12 6 0 6S20 10 20 40Z" fill="#4d6b45"/><g opacity=".55"><rect x="-52" y="42" width="104" height="26" rx="5" fill="#fff"/>${d.text(0, 60, "video pass", { size: 16, w: 800 })}</g>`, { c: "h" })}
          ${d.sign("five", 250, 58, "Dark for 5 seconds? Run!", { fill: "#fffaf0", size: 23 })}
          ${d.rule("Silence isn't the end.", "Don't come back together.")}`,
        lines: [
          { say: "Think of gates with a small lamp. If it's dark for five seconds, run to another gate.", cap: "Think of gates with a small lamp. If it's dark for 5 seconds, run to another gate.", gap: 0.4, do: (s) => { s.show("five"); s.cam(180, 180, 1.25); } },
          { say: "One server had to tidy its memory. Its lamp went dark for ten.", cap: "One server had to tidy its memory. Its lamp went dark for 9.8 seconds.", gap: 0.5, do: (s) => { s.hide("five"); s.cam(120, 200, 1.6); s.show("off0", "sweep"); } },
          { say: "Sixty thousand phones ran together. The next gates filled up, and went dark too.", cap: "60,000 phones ran together. The next gates filled up, and went dark too.", gap: 0.5, do: (s) => { s.cam(); s.hide("cr0"); s.show("run"); s.move("run", 136, 0); s.show("off1", "off2"); } },
          { say: "And every gate called the same ticket office. People with a seat couldn't get a new pass.", gap: 0.6, do: (s) => s.show("lines", "wait") },
          { say: "A short silence isn't the end. So wait, and don't come back together.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("vline", 0, 0, `<path d="M474 147L382 92" stroke="#ffd54a" stroke-width="6" fill="none"/>`, { c: "h" })}
          ${d.sign("w25", 320, 340, "Wait: 25 seconds", { fill: "#fff1cf", size: 25 })}
          ${d.sign("price", 320, 308, "The price: phones notice later", { fill: "#ffd1a8", size: 22 })}
          ${d.then("Before: 15 minutes without chat", "Test: back in 6 seconds", 368)}`).replace(/class="node h"/g, 'class="node"').replace(/class="wire h"/g, 'class="wire "'),
        lines: [
          { say: "Now a phone waits twenty-five seconds, then a random moment more.", cap: "Now a phone waits 25 seconds, then a random moment more.", gap: 0.4, do: (s) => { s.show("w25"); [0, 800, 1900, 2600].forEach((w) => s.go("ph", "chat", { t: "📱", wait: w })); } },
          { say: "The chat server checks the chat pass itself. Video has its own line at the office.", gap: 0.4, do: (s) => { s.hide("w25", "pass-chat"); s.show("vline"); s.on("chat", "hot"); } },
          { say: "In the test, ten servers stopped. Six seconds later, everybody was back.", cap: "In the test, 10 servers stopped. 6 seconds later, everybody was back.", gap: 0.6, do: (s) => { s.off("chat", "hot"); s.show("before", "after"); } },
          { say: "The price: if a server is really dead, phones notice it later.", gap: 0.6, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Practise the wildest minute,", "not the quiet hour."], "The chat may never stop the video.", "The chat is very quiet.", `
          <rect x="50" y="178" width="130" height="9" rx="3" fill="#7a4b2a"/>${mug(d, "mug", 110, 154)}${cup(104, 318, 1.05)}${d.bubble("hello", 104, 92, "Hello?", { fill: "#fff", w: 100 })}`),
        lines: [
          { by: "raghunath", say: "Practise the wildest minute, not the quiet hour.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "sharada", say: "And the chat may never stop the video.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "murali", say: "Good news: the chat is no longer toxic. Bad news: it's no longer anything.", gap: 0.8, do: (s) => { s.show("l3", "hello"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.move("hello", 0, -30); } },
        ] },
    ] };
})();
