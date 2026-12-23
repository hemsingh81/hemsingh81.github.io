/* The film of Chapter 17 of the AI Chronicles: the rumour that became a fact */
(() => {
  const T = window.LabFilm.people({ dinanath: ["m55", "Dinanath, keeper of Bridge 3", { style: "side", hair: "#8d8681", moustache: "#8d8681", cloth: "#b3a06a", trim: "#7a6a3a", skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const capped = (svg) => svg.replace('<g class="smile">', `<path d="M-35 -88C-36 -126 36 -126 35 -88Z" fill="#4f7a55"/><path d="M-37 -90Q0 -100 46 -88L44 -83Q0 -92 -37 -84Z" fill="#3b5e40"/><g class="smile">`);
  const waves = `<g stroke="#2f7f7c" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-22 -10v20M-8 -24v48M6 -16v32M20 -6v12"/></g>`;
  const umbrella = `<path d="M-120 0C-112 -104 112 -104 120 0Q90 -18 60 0Q30 -18 0 0Q-30 -18 -60 0Q-90 -18 -120 0Z" fill="#3b6ea5"/><path d="M0 -78Q-50 -54 -60 0M0 -78Q50 -54 60 0M0 -78V0" stroke="#22456b" stroke-width="3" fill="none"/><path d="M0 -78v-10" stroke="#22456b" stroke-width="6"/><path d="M0 0V60" stroke="#7a4b2a" stroke-width="9"/>`;
  const duck = `<ellipse cx="0" cy="8" rx="30" ry="20" fill="#c99a5b"/><circle cx="20" cy="-14" r="15" fill="#c99a5b"/><path d="M32 -16L52 -10L32 -6Z" fill="#e8862c"/><circle cx="24" cy="-18" r="3" fill="#3b2416"/><path d="M-20 6Q0 22 14 6" stroke="#8a5f37" stroke-width="3" fill="none"/>`;
  const tiny = (x, y, c) => `<path d="M${x - 11} ${y + 28}Q${x} ${y - 6} ${x + 11} ${y + 28}Z" fill="${c}"/><circle cx="${x}" cy="${y - 2}" r="8" fill="#a96b3d"/>`;
  const COL = ["#c2574b", "#3d6f8e", "#d9a92f", "#4f7a55", "#7d5a94"];
  const river = (sky, water) => `<rect width="640" height="400" fill="${sky}"/><path d="M0 170Q320 150 640 170V400H0Z" fill="${water}"/><g stroke="#ffffff55" stroke-width="4" fill="none" stroke-linecap="round">${[[40, 230], [210, 370], [420, 215], [560, 350], [100, 355]].map(([x, y]) => `<path d="M${x} ${y}q14 -7 28 0t28 0"/>`).join("")}</g>`;
  const bridge = (x1, x2, y) => `${Array.from({ length: Math.round((x2 - x1) / 46) }, (_, k) => `<ellipse cx="${x1 + 23 + k * 46}" cy="${y + 26}" rx="19" ry="11" fill="#6d4a2c"/>`).join("")}<rect x="${x1}" y="${y}" width="${x2 - x1}" height="22" fill="#b8894f"/><path d="M${x1} ${y - 16}H${x2}" stroke="#7a4b2a" stroke-width="4"/>${Array.from({ length: Math.round((x2 - x1) / 46) + 1 }, (_, k) => `<path d="M${x1 + k * ((x2 - x1) / Math.round((x2 - x1) / 46))} ${y}v-18" stroke="#7a4b2a" stroke-width="4"/>`).join("")}`;
  const boxes = { visitors: [1, 2, "Visitors", "", { c: "h" }], saarthi: [2, 2, "Saarthi", "", { c: "h" }] };

  window.LabFilm.films["aic-c17"] = { title: "The rumour that became a fact", cast: { ...T },
    scenes: [
      { name: "The umbrella", draw: (d) => `${d.room("#e9d3b4", "#c8a57c", { sky: "#e6a86a" })}
          <g stroke="#8a5a35" stroke-width="8"><path d="M26 150H200M26 236H200"/></g>
          ${[50, 100, 150].map((x) => `<ellipse cx="${x}" cy="138" rx="10" ry="26" fill="#a6583c" transform="rotate(68 ${x} 138)"/><ellipse cx="${x + 14}" cy="140" rx="10" ry="24" fill="#94485f" transform="rotate(74 ${x + 14} 140)"/>`).join("")}
          <g stroke="#7a4b2a" stroke-width="6" fill="none" stroke-linecap="round">${[50, 90, 130, 170].map((x) => `<path d="M${x} 232V172q0 -12 14 -8"/>`).join("")}</g>
          <circle cx="440" cy="160" r="60" fill="#ffd36a55"/><path d="M416 170L428 138H452L464 170Z" fill="#e0a93a"/>
          ${d.who("jahnavi", 500, 270, 1.2)}${d.table(318, "#96643c")}
          ${d.g("umb", 290, 270, umbrella + d.g("duck", 0, 62, duck))}
          ${d.g("hand", 330, 322, `<path d="M122 -26Q70 24 6 6" stroke="#8a5b3f" stroke-width="22" fill="none" stroke-linecap="round"/><ellipse cx="4" cy="4" rx="15" ry="11" fill="#a96b3d"/>`, { c: "h" })}
          ${d.text(276, 52, "The rumour", { size: 40, w: 800, fill: "#4a3014", id: "t1" })}${d.text(276, 98, "that became a fact", { size: 40, w: 800, fill: "#9a4a22", id: "t2" })}`,
        lines: [
          { say: "Eleven people say that this umbrella is theirs. Is that proof?", cap: "11 people say that this umbrella is theirs. Is that proof?", gap: 0.8 },
          { by: "jahnavi", say: "It's proof that it's a nice umbrella.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.cam(410, 260, 1.4); s.show("hand"); } },
        ] },
      { name: "The empty bridge", draw: (d) => `${river("#cfe6f3", "#7fb3cc")}<path d="M0 270Q70 262 130 300L150 400H0Z" fill="#d9c08f"/>${bridge(130, 640, 252)}
          <path d="M40 262v60M100 262v60M40 262h60M38 262v-60" stroke="#7a4b2a" stroke-width="8" fill="none"/>
          ${capped(d.who("dinanath", 76, 232, 0.95))}
          ${d.g("paper", 96, 248, `<rect x="-46" y="-34" width="92" height="66" rx="3" fill="#fffdf6" stroke="#0004"/><path d="M-36 -20H36M-36 -6H-4M6 -6H36M-36 6H-4M6 6H36M-36 18H36" stroke="#9aa5b0" stroke-width="4"/>`)}
          ${d.g("duck", 230, 345, duck, { s: 0.8 })}
          ${d.sign("name", 390, 180, "Bridge 3", { size: 28, fill: "#4f7a55", ink: "#fff", c: "" })}
          ${d.g("chart", 0, -20, `<rect x="180" y="28" width="300" height="128" rx="14" fill="#22303cf0"/>${d.bars("b", 200, 58, 250, [["Normal: 7,200 an hour", 7200, "7,200", "#8fc1ff"], ["Today: 700", 700, "700", "#ffd166"]], { c: "" })}`, { c: "h" })}`,
        lines: [
          { say: "This is Dinanath. He keeps Bridge Three, at a very big river fair.", cap: "This is Dinanath. He keeps Bridge 3, at a very big river fair.", do: (s) => { s.cam(170, 230, 1.35); } },
          { by: "dinanath", say: "Is it a holiday? My bridge is empty. I've read the newspaper twice.", gap: 0.8, do: (s) => { s.move("paper", 0, 42); s.move("duck", 260, 0); s.cam(230, 250, 1.2); } },
          { say: "On a normal day, seven thousand people cross here every hour.", cap: "On a normal day, 7,200 people cross here every hour.", do: (s) => { s.cam(); s.show("chart"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${river("#cfe6f3", "#7fb3cc")}${bridge(0, 270, 252)}${bridge(370, 640, 252)}
          ${Array.from({ length: 9 }, (_, k) => tiny(386 + k * 30, 222, COL[k % 5])).join("")}
          <path d="M320 0V400" stroke="#4a2c1766" stroke-width="5" stroke-dasharray="12 10"/>
          ${d.sign("n3", 130, 310, "Bridge 3", { size: 24, fill: "#4f7a55", ink: "#fff", c: "" })}${d.sign("n5", 505, 310, "Bridge 5", { size: 24, fill: "#3d6f8e", ink: "#fff", c: "" })}
          ${d.phone("saarthi", 320, 150, waves, { s: 0.75, c: "h" })}${d.bubble("closed", 320, 50, "Bridge 3 is closed", { fill: "#fff1cf" })}
          ${d.sign("open", 130, 170, "Open", { size: 30, fill: "#c9f2d6" })}${d.g("q", 130, 100, d.text(0, 18, "?", { size: 64, w: 800, fill: "#9a4a22" }), { c: "h" })}`,
        lines: [
          { say: "Everybody walks to Bridge Five, a long way round. Because Saarthi tells them to.", cap: "Everybody walks to Bridge 5, a long way round. Because Saarthi tells them to.", do: (s) => { s.cam(470, 240, 1.45); } },
          { by: "saarthi", say: "Bridge Three is closed. Please use Bridge Five.", cap: "Bridge 3 is closed. Please use Bridge 5.", gap: 0.8, do: (s) => { s.cam(); s.show("saarthi", "closed"); } },
          { say: "But the bridge is open. Who said that it's closed?", gap: 0.9, do: (s) => { s.show("open", "q"); s.cam(320, 185, 1.04); } },
        ] },
      { name: "How it learns", draw: (d) => d.system({ ...boxes, counter: [3, 3, "Counter", "", { c: "h" }], memory: [4, 2, "Shared memory", "", { c: "h" }] },
          ["visitors>saarthi", "saarthi>counter", "counter>memory", "memory>saarthi"],
          d.g("dots", 396, 300, `<rect x="-78" y="-16" width="156" height="56" rx="10" fill="#ffffff1c"/>${Array.from({ length: 10 }, (_, k) => `<circle cx="${-52 + (k % 5) * 26}" cy="${2 + Math.floor(k / 5) * 22}" r="8" fill="#ffd166"/>`).join("")}`, { c: "h" })),
        lines: [
          { say: "Visitors know useful things. A tap has moved, or a path is muddy.", do: (s) => { s.show("visitors", "saarthi"); s.go("visitors", "saarthi", { t: "tap moved", wait: 700 }); } },
          { say: "If ten people say the same thing in one hour, it becomes a fact.", cap: "If 10 people say the same thing in 1 hour, it becomes a fact.", do: (s) => { s.show("counter", "dots", "memory"); s.go("counter", "memory", { t: "fact", wait: 1600 }); } },
          { say: "Then Saarthi tells it to everybody.", gap: 0.8, do: (s) => { s.hide("dots"); s.send([[548, 158], [244, 158], [92, 158]], { t: "fact", ms: 1400, wait: 300 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(room(d), ["abhimanyu", "balram", "arundhati", "sulochana"], { extra: `
          ${d.g("samosa", 238, 340, `<path d="M-22 14L0 -20L22 14Z" fill="#d9993a" stroke="#a86a1c" stroke-width="3"/>`)}
          ${d.sign("board", 320, 80, "1,889 say: closed", { size: 30, fill: "#22303c", ink: "#ffd54a" })}` }),
        lines: [
          { by: "abhimanyu", say: "Our memory has one thousand, eight hundred and eighty-nine reports! It's very sure.", cap: "Our memory has 1,889 reports! It's very sure.", do: (s) => { s.show("board"); s.cam(180, 180, 1.2); } },
          { by: "sulochana", say: "And the bridge disagrees. I believe the bridge." },
          { by: "abhimanyu", say: "I've deleted it.", gap: 0.8, do: (s) => { s.hide("board"); s.cam(180, 180, 1.2); } },
          { by: "balram", say: "It's back.", gap: 0.9, do: (s) => { s.show("board"); s.move("samosa", 0, 18); s.cam(280, 190, 1.2); } },
          { by: "arundhati", say: "Is somebody lying to us?" },
          { by: "sulochana", say: "Or is somebody just loud?", gap: 0.8, do: (s) => { s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(13, 40, "13:40, and the wrong fact came back in 4 minutes"),
        lines: [
          { say: "Now you. The rumour returns by itself. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Delete it again, with a small program that does it every minute" },
            { l: "B", t: "Switch off all memory until the fair is over" },
            { l: "C", t: "Stop new shared facts, block this one, and let the official bridge news win" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Between two deletions, people hear it again and repeat it. So it always comes back. C is better: close the way from visitors to shared facts.",
            B: "The rumour stops. But Saarthi also forgets your train and your walking stick. C is better: stop only the shared memory.",
            C: "Good choice! You cut the circle exactly where it closes. Everything else goes on." } },
        ] },
      { name: "The cause", draw: (d) => `${river("#f6dcc0", "#8fb0bf")}<circle cx="560" cy="80" r="34" fill="#ffd98a"/>${bridge(0, 640, 270)}
          ${d.g("crowd", 0, 0, Array.from({ length: 8 }, (_, k) => tiny(400 + k * 30, 240, COL[k % 5])).join(""), { c: "slow" })}
          ${d.g("flag", 320, 268, `<path d="M26 4V-58" stroke="#7a4b2a" stroke-width="5"/><path d="M26 -58L66 -46L26 -32Z" fill="#35a86a"/>`)}
          ${tiny(320, 238, "#d9a92f")}
          ${d.g("walk", -60, 0, d.who("fufa", 120, 222, 0.75) + `<path d="M172 270V190" stroke="#7a4b2a" stroke-width="5"/><path d="M140 196Q172 152 204 196Z" fill="#3b6ea5"/>`, { c: "slow" })}
          ${d.g("arrow", 260, 170, `<path d="M50 0H-30" stroke="#a8433a" stroke-width="12" stroke-linecap="round"/><path d="M-22 -18L-50 0L-22 18Z" fill="#a8433a"/>`, { c: "h" })}
          ${d.bubble("msg", 190, 90, "Bridge 3 is closed!", { fill: "#fff1cf" })}
          ${d.g("loop", 0, 0, `<rect width="640" height="400" fill="#22303cee"/><circle cx="320" cy="200" r="140" fill="none" stroke="#ffd54a88" stroke-width="5" stroke-dasharray="14 12"/>${d.phone("saarthi", 320, 200, waves, { s: 0.7 })}${Array.from({ length: 19 }, (_, k) => { const a = k / 19 * Math.PI * 2; return `<g transform="translate(${320 + 140 * Math.cos(a)} ${200 + 140 * Math.sin(a)})"><rect x="-17" y="-12" width="34" height="24" rx="9" fill="#dff5e3"/><path d="M-7 0h14" stroke="#4f7a55" stroke-width="4"/></g>`; }).join("")}`, { c: "h" })}
          ${d.g("cnt", 535, 70, `<rect x="-58" y="-34" width="116" height="62" rx="14" fill="#fffdf6"/>${d.text(0, 10, "19", { size: 32, w: 800, id: "count" })}`, { c: "h" })}
          ${d.rule("Many voices can be one source.", "Ask who really saw it.")}`,
        lines: [
          { say: "Six in the morning. The bridge is one-way, like every day. One man comes from the wrong side.", do: (s) => { s.move("walk", 60, 0); s.move("crowd", -40, 0); s.move("flag", 0, -26); s.show("arrow"); } },
          { by: "fufa", say: "He said: not this way, sir! So I told my family that it's closed.", gap: 0.8, do: (s) => { s.hide("arrow"); s.show("msg"); s.cam(180, 180, 1.4); } },
          { say: "Nineteen relatives repeat it to Saarthi. Saarthi tells the others. And they ask: oh, is it closed?", cap: "19 relatives repeat it to Saarthi. Saarthi tells the others. And they ask: oh, is it closed?", do: (s) => { s.cam(); s.hide("msg"); s.show("loop", "cnt"); s.send([[60, 200], [320, 200]], { t: "closed", ms: 1200 }); s.send([[320, 200], [460, 200]], { t: "closed?", wait: 1500, ms: 900 }); s.send([[460, 200], [320, 200]], { t: "closed", wait: 2800, ms: 900 }); } },
          { say: "Saarthi counts each question as a new proof. It hears its own voice.", gap: 0.8, do: (s) => { s.set("count", "1,889"); s.send([[320, 60], [460, 200], [320, 340], [180, 200], [320, 60]], { t: "closed", ms: 2600 }); } },
          { say: "Many voices can be one source. Ask who really saw it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ visitors: [1, 2, "Visitors"], saarthi: [2, 2, "Saarthi"], counter: [3, 3, "Counter"], memory: [4, 2, "Shared memory"], wait: [4, 3, "Waiting room", "", { fill: "#ffd54a", c: "h" }] },
          ["visitors>saarthi", "saarthi>counter", "counter>wait", "wait>memory", "memory>saarthi"],
          `${d.node("who", 396, 246, "Who saw it?", { w: 146, fill: "#ffd54a", c: "h" })}${d.sign("news", 548, 50, "Official news", { size: 19, fill: "#c9f2d6" })}
          ${d.g("cmp", 0, 0, `<rect x="0" y="0" width="640" height="400" fill="#13263ff2"/>${d.bars("b", 130, 140, 340, [["Before: 21 of 30", 21, "21 of 30", "#ff9f8f"], ["Now: 0 of 30", 0, "0 of 30", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 340, "22 minutes, not 4", { size: 30, fill: "#ffd54a" })}`),
        lines: [
          { say: "Now Saarthi counts sources, not voices. Did you see it, or did you hear it from me? Its own echo counts as nothing.", cap: "Now Saarthi counts sources, not voices. Did you see it, or hear it from me? Its own echo counts as nothing.", do: (s) => { s.hide("counter"); s.show("who"); s.send([[92, 158], [244, 158], [396, 246]], { t: "echo", wait: 900, ms: 1600, stop: true }); } },
          { say: "A new claim waits until somebody has checked it. For bridges, only the official news counts.", gap: 0.8, do: (s) => { s.show("wait", "news"); s.send([[548, 70], [548, 158]], { t: "official", fill: "#c9f2d6", wait: 1400, ms: 900 }); } },
          { say: "In the test, twenty-one of thirty false claims became facts. Now, none.", cap: "In the test, 21 of 30 false claims became facts. Now, 0.", gap: 0.8, do: (s) => { s.hide("news"); s.show("cmp"); } },
          { say: "The price: a good tip needs twenty-two minutes, not four.", cap: "The price: a good tip needs 22 minutes, not 4.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", "Count witnesses, not voices.", "Every fact: a source, an end date.", "Property of Fufa-ji. Do not touch.",
          d.g("umb", 108, 228, umbrella.replace(/V60"/, 'V60"') + d.g("duck", 0, 62, duck) + d.g("inside", 0, -30, `<rect x="-88" y="-34" width="176" height="68" rx="8" fill="#fffdf6"/>${d.text(0, -5, "Fufa-ji's.", { size: 25, w: 800 })}${d.text(0, 24, "Don't touch!", { size: 25, w: 800 })}`, { c: "h" }), { s: 0.72 })),
        lines: [
          { by: "sulochana", say: "Count witnesses, not voices.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "And give every fact a source and an end date.", do: (s) => s.show("l2") },
          { by: "jahnavi", say: "The umbrella? Inside it says: property of Fufa-ji. Do not touch.", gap: 0.8, do: (s) => { s.show("l3", "inside"); s.move("umb", 0, -8, 1.08); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
