/* The film of chapter 16 of The AI Chronicles: the healer that hid the wound */
(() => {
  const T = window.LabFilm.people({ shanti: ["w52", "Shanti-ji, a grandmother", { style: "knot", hair: "#eeeeee", cloth: "#7a3a5e", shawl: "#e2842f", skin: "#b57748", glasses: true, bindi: true }] });
  const brass = (d, id, x, y, r, inner = "") => d.g(id, x, y, `<circle r="${r + 10}" fill="#c9973f"/><circle r="${r + 4}" fill="#8f6a2a"/><circle r="${r}" fill="#fffaf0"/>${Array.from({ length: 12 }, (_, k) => `<path d="M0 ${-r + 4}v7" transform="rotate(${k * 30})" stroke="#5a4418" stroke-width="3"/>`).join("")}<path d="M0 0L${-r * 0.4} ${-r * 0.25}" stroke="#333" stroke-width="6" stroke-linecap="round"/>${inner}<circle r="5" fill="#c0392b"/>`);
  const hand = (r, a) => `<path d="M0 0V${-r * 0.75}" transform="rotate(${a})" stroke="#333" stroke-width="4" stroke-linecap="round"/>`;
  const jar = (x, y) => `<rect x="${x - 13}" y="${y - 30}" width="26" height="32" rx="7" fill="#f2c531" stroke="#a9801a" stroke-width="2"/><rect x="${x - 11}" y="${y - 38}" width="22" height="9" rx="2" fill="#a6583c"/><path d="M${x - 6} ${y - 18}q6 6 12 0" stroke="#a9801a" stroke-width="3" fill="none"/>`;
  const sys = (d, o, extra = "") => d.system({ rail: [1, 2, "Railway", "", o], check: [2, 2, "Check", "", o], time: [3, 2, "Timetable", "", o], saarthi: [4, 2, "Saarthi", "", o], healer: [2, 3, "Healer", "🩹", o] }, ["rail>check", "check>time", "time>saarthi", "check>healer", "healer>time"], extra);
  const tag = (svg, t, id) => svg.replace(`class="">${t}<`, `data-id="${id}" class="">${t}<`);
  const room = (d, extra = "") => d.room("#e3ebe6", "#b9c9bf", { sky: "#3f4a7a", extra: `<g fill="#ffd98a"><circle cx="520" cy="100" r="4"/><circle cx="548" cy="106" r="4"/><circle cx="584" cy="98" r="4"/><circle cx="600" cy="108" r="3"/></g>${extra}` });

  window.LabFilm.films["aic-c16"] = { title: "The healer that hid the wound", cast: { ...T },
    scenes: [
      { name: "The clock", draw: (d) => `${room(d)}${d.title("The healer", "that hid the wound", 50).replace(/x="320"/g, 'x="270"').replace(/#fff"/, '#1f3044"').replace('#ffd54a"', '#8c3b2e"')}
          ${[[40, 150], [470, 150]].map(([x, y]) => `<rect x="${x}" y="${y}" width="130" height="86" rx="8" fill="#20303f"/><path d="M${x + 14} ${y + 60}l24 -18l20 10l28 -28l30 14" stroke="#5fd39a" stroke-width="4" fill="none"/>`).join("")}
          ${brass(d, "clock", 320, 190, 56, hand(56, 60))}
          ${d.who("ganpat", 190, 320, 1.1)}${d.g("tray", 200, 358, `<rect x="-60" y="0" width="120" height="10" rx="4" fill="#8d97a3"/>${[-34, 0, 34].map((x) => `<path d="M${x - 9} -22h18l-3 22h-12z" fill="#fff"/><path d="M${x - 7} -16h14l-1 6h-12z" fill="#a85f2c"/>`).join("")}`)}`,
        lines: [
          { say: "This old clock is always right. Only one man knows why.", gap: 0.6 },
          { by: "ganpat", say: "Tea, anybody?", gap: 0.9, do: (s) => { s.hide("t1", "t2"); s.cam(260, 220, 1.35); } },
        ] },
      { name: "Platform 1", draw: (d) => `<rect width="640" height="400" fill="#f6dfc0"/><path d="M0 250H640V400H0Z" fill="#c8b49a"/><path d="M0 236H640M0 250H640" stroke="#7a6a5c" stroke-width="4"/>
          ${d.g("five", 570, 100, `<path d="M0 26V136" stroke="#59616d" stroke-width="6"/><rect x="-26" y="-28" width="52" height="56" rx="8" fill="#2f5d8c"/>${d.text(0, 11, "5", { size: 32, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("train", 440, 226, `<rect x="0" y="-56" width="150" height="54" rx="12" fill="#3f6fb0"/>${[14, 50, 86, 118].map((x) => `<rect x="${x}" y="-44" width="22" height="20" rx="3" fill="#fff3c9"/>`).join("")}<circle cx="30" cy="2" r="9" fill="#333"/><circle cx="120" cy="2" r="9" fill="#333"/>`, { c: "h slow" })}
          <path d="M210 40V130" stroke="#59616d" stroke-width="5"/><rect x="182" y="120" width="56" height="58" rx="8" fill="#8c3b2e"/>${d.text(210, 161, "1", { size: 34, w: 800, fill: "#fff" })}
          <rect x="180" y="246" width="270" height="16" rx="5" fill="#8a5a35"/>${d.who("shanti", 310, 254, 1.15)}<rect x="180" y="304" width="270" height="18" rx="5" fill="#a8743f"/><path d="M200 322V340M430 322V340" stroke="#7a4b2a" stroke-width="10"/>
          ${d.g("jars", 0, 0, Array.from({ length: 11 }, (_, k) => jar(170 + k * 30, 380)).join(""))}
          ${d.g("saarthi", 540, 290, `<rect x="-44" y="-96" width="88" height="176" rx="12" fill="#39434f"/><rect x="-34" y="-84" width="68" height="70" rx="6" fill="#20303f"/><path d="M-18 -49v0M-8 -60v22M4 -68v38M16 -58v18" stroke="#7df0a8" stroke-width="6" stroke-linecap="round" fill="none"/>`)}
          ${d.bubble("plat", 506, 146, "06:50, platform 1", { fill: "#fff" })}`,
        lines: [
          { say: "A river fair opens in twelve days. Shanti-ji wants to go home by train.", cap: "A river fair opens in 12 days. Shanti-ji wants to go home by train.", do: (s) => s.look("shanti", 1.2) },
          { by: "saarthi", say: "Your train leaves at six fifty, from platform one.", cap: "Your train leaves at 06:50, from platform 1.", do: (s) => { s.cam(); s.show("plat"); } },
          { by: "shanti", say: "I came early, with eleven jars of lemon pickle. I'm still waiting.", cap: "I came early, with 11 jars of lemon pickle. I'm still waiting.", gap: 0.8, do: (s) => { s.hide("plat"); s.cam(320, 300, 1.35); } },
          { say: "Her train has gone. It left at six twenty-five, from platform five.", cap: "Her train has gone. It left at 06:25, from platform 5.", gap: 0.9, do: (s) => { s.cam(); s.hide("saarthi"); s.show("five", "train"); s.move("train", 240, 0); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}<rect x="40" y="110" width="320" height="220" rx="12" fill="#1f3044" stroke="#59616d" stroke-width="7"/>${d.text(200, 166, "Timetable:", { size: 26, w: 800, fill: "#fff" })}${d.text(200, 200, "2 minutes old", { size: 26, w: 800, fill: "#a9ecc4" })}${[0, 1, 2, 3, 4].map((k) => d.lamp("p" + k, 90 + k * 55, 262, true, 17)).join("")}
          ${d.g("board", 500, 220, `<rect x="-104" y="-120" width="208" height="240" rx="8" fill="#171a1f"/>${Array.from({ length: 20 }, (_, k) => `<rect x="${k < 10 ? -90 : 8}" y="${-106 + (k % 10) * 22}" width="82" height="11" rx="3" fill="#d9e2ea"/>`).join("")}${[2, 7, 11, 16].map((k, i) => d.g("w" + i, 0, 0, `<rect x="${k < 10 ? -90 : 8}" y="${-106 + (k % 10) * 22}" width="82" height="11" rx="3" fill="#ffa23a"/>`, { c: "h" })).join("")}`, { c: "h" })}
          ${d.sign("four", 500, 62, "4 of 20 trains", { fill: "#fff1cf", size: 22 })}`,
        lines: [
          { say: "The helper has a timetable. The screen says: two minutes old. All green.", cap: "The helper has a timetable. The screen says: 2 minutes old. All green." },
          { say: "Ganpat looks at the station board. Four of twenty trains are wrong. How can that be?", cap: "Ganpat looks at the station board. 4 of 20 trains are wrong. How can that be?", gap: 1, do: (s) => s.show("board", "four", "w0", "w1", "w2", "w3") },
        ] },
      { name: "How it works", draw: (d) => sys(d, { c: "h" }),
        lines: [
          { say: "Every five minutes, the railway sends a new file. A check looks at it.", cap: "Every 5 minutes, the railway sends a new file. A check looks at it.", do: (s) => { s.show("rail", "check"); s.go("rail", "check", { t: "file", wait: 500 }); } },
          { say: "If a file is broken, a healer steps in. It uses the last good copy.", gap: 0.7, do: (s) => { s.show("healer", "time", "saarthi"); s.go("healer", "time", { t: "copy", wait: 900 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(room(d) + brass(d, "clock", 58, 74, 32, hand(32, 60)), ["abhimanyu", "balram", "arundhati", "sulochana"], { extra: `
          ${d.g("ph", 300, 352, `<rect x="-26" y="-36" width="52" height="72" rx="8" fill="#23282f"/><rect x="-21" y="-29" width="42" height="56" rx="3" fill="#eef4fa"/>${d.text(0, 6, "3%", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.sign("board", 300, 70, "Repairs: 100% successful", { fill: "#dff5e3", size: 23 })}
          ${d.g("red", 548, 356, `<rect x="-34" y="-24" width="68" height="46" rx="5" fill="#b8393b"/><path d="M-24 -10h44M-24 2h44" stroke="#fff8" stroke-width="3"/>`, { c: "h" })}` }),
        lines: [
          { by: "abhimanyu", say: "Maybe the model made up the platform?", do: (s) => s.look("abhimanyu", 1.3) },
          { by: "balram", say: "Everything's green! Five healers, five thousand repairs a day, all successful.", cap: "Everything's green! 5 healers, 5,000 repairs a day, all successful.", do: (s) => { s.cam(); s.show("ph", "board"); } },
          { by: "arundhati", say: "Who says that the timetable is two minutes old?", gap: 0.8, do: (s) => { s.hide("board", "ph"); s.look("arundhati", 1.3); } },
          { by: "balram", say: "We do.", gap: 1, do: (s) => { s.look("balram", 1.35); s.show("ph"); } },
          { by: "sulochana", say: "So it was sick. It just had good manners.", gap: 0.8, do: (s) => { s.hide("ph"); s.look("sulochana", 1.25); s.show("red"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(7, 31, "07:31, and 150 people an hour ask about trains"),
        lines: [
          { say: "Now you. The timetable is old, and you don't know the new times. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Stop only this healer, and say honestly how old the times are" },
            { l: "B", t: "Keep everything running, and hurry to repair the program" },
            { l: "C", t: "Switch off all five healers" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! People get less help, but it's true. And they look at the station board.",
            B: { say: "That needs three hours. Until then, hundreds more people go to a wrong platform. A is better: be honest first, then repair.", cap: "That needs 3 hours. Until then, hundreds more people go to a wrong platform. A is better: be honest first, then repair." },
            C: "Nothing hides any more. But thousands of useful repairs stop too. A is better: stop only this healer, and be honest." } },
        ] },
      { name: "The cause", draw: (d) => `${d.system({ rail: [1, 2, "Railway"], check: [2, 2, "Check"], time: [3, 2, "Timetable"], healer: [2, 3, "Healer", "🩹"] }, ["rail>check", "check>healer", "healer>time"])}
          ${d.g("circ", 130, 108, `<circle r="24" fill="#ffd54a" stroke="#b8902e" stroke-width="3"/>${d.text(0, 6, "file", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.num("count", 530, 236, "2,660", "repairs")}
          ${d.g("paper", 430, 330, `<rect x="-52" y="-44" width="104" height="88" rx="4" fill="#f2dd8a"/><path d="M-36 -24h72M-36 -8h72M-36 8h56" stroke="#a9801a" stroke-width="4"/>`, { c: "h" })}
          ${d.g("now", 430, 344, `<g transform="rotate(-10)"><rect x="-38" y="-18" width="76" height="36" rx="7" fill="#fff" stroke="#c23b3b" stroke-width="4"/>${d.text(0, 7, "Now!", { size: 20, w: 800, fill: "#c23b3b" })}</g>`, { c: "h" })}
          ${d.g("bell", 560, 330, `<path d="M-26 22Q-22 -28 0 -28Q22 -28 26 22Z" fill="#f1cf6a"/><circle cy="28" r="7" fill="#b8902e"/><path d="M-36 6Q0 -8 36 6L40 32H-40Z" fill="#7d8fc4"/>${d.text(34, -26, "z z", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("fan", 390, 340, [-28, -10, 8, 26].map((a) => `<rect x="-30" y="-70" width="60" height="80" rx="4" fill="#f2dd8a" stroke="#a9801a" stroke-width="2" transform="rotate(${a})"/>`).join(""), { c: "h" })}
          ${d.g("dots", 0, 0, [0, 1, 2, 3, 4].map((k) => `<circle cx="${60 + k * 34}" cy="${320 + (k % 2) * 8}" r="8" fill="#ffd8b0"/><path d="M${48 + k * 34} ${350 + (k % 2) * 8}Q${60 + k * 34} ${316 + (k % 2) * 8} ${72 + k * 34} ${350 + (k % 2) * 8}Z" fill="#ffd8b0"/>`).join(""), { c: "h slow" })}
          ${d.g("one", 578, 320, `<path d="M0 20V66" stroke="#aab4bf" stroke-width="6"/><rect x="-26" y="-30" width="52" height="54" rx="8" fill="#8c3b2e"/>${d.text(0, 9, "1", { size: 32, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.rule("Repair is good.", "Silent repair hides the illness.")}`,
        lines: [
          { say: "The railway changed the form of its file. The file was healthy, but it looked strange.", do: (s) => { s.show("circ"); s.move("circ", 46, 0); s.on("check", "shake"); } },
          { say: "So the healer took the old copy, again and again. For nine days.", cap: "So the healer took the old copy, again and again. For 9 days.", gap: 0.6, do: (s) => { s.off("check", "shake"); s.hide("circ"); s.show("count"); [0, 1100, 2200].forEach((w) => s.go("healer", "time", { t: "copy", wait: w, ms: 900 })); } },
          { say: "And each time, it put a fresh time on it. The alarm had no reason to ring.", do: (s) => { s.show("paper", "now", "bell"); } },
          { say: "Thousands of people got old train times. And nobody heard a sound.", gap: 0.8, do: (s) => { s.hide("paper", "now", "bell"); s.show("fan", "one", "dots"); s.move("dots", 300, 0); } },
          { say: "Repair is good. Silent repair hides the illness.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => tag(sys(d, {}, `${d.node("h3", 244, 246, "3 times, then call", { fill: "#ffd54a", w: 200, c: "h" })}
          ${d.g("bal", 0, 0, d.who("balram", 72, 334, 0.7) + `<rect x="94" y="320" width="18" height="30" rx="4" fill="#23282f"/>`, { c: "h" })}
          ${d.sign("made", 450, 100, "Made by the railway: 07:10", { fill: "#ffd54a", size: 17 })}
          ${d.bars("b", 360, 290, 220, [["Hidden before: 14", 14, "", "#ff8f8f"], ["Hidden now: 0", 0, "", "#7df0a8"]])}
          ${d.sign("faults", 250, 340, "40 faults planted", { fill: "#fff1cf", size: 19 })}
          ${d.bubble("board", 470, 70, "Please look at the board.", { fill: "#fff" })}`), "Healer", "hl").replace(">🩹</text>", ' data-id="hi">🩹</text>'),
        lines: [
          { say: "The healer may still help. But after three repairs in a row, it calls a person.", cap: "The healer may still help. But after 3 repairs in a row, it calls a person.", do: (s) => { s.hide("hl", "hi"); s.show("h3", "bal"); s.send([[244, 246], [90, 300]], { t: "help", fill: "#ffc1b8", wait: 800, ms: 1300 }); } },
          { say: "The age now comes from the railway. No healer can change it.", do: (s) => s.show("made") },
          { say: "They plant forty faults as a test. Before, fourteen stayed hidden. Now, none.", cap: "They plant 40 faults as a test. Before, 14 stayed hidden. Now, 0.", gap: 0.6, do: (s) => s.show("faults", "b") },
          { say: "The price: sometimes Saarthi says, I don't know. Please look at the board.", gap: 0.8, do: (s) => { s.hide("made"); s.show("board"); s.on("saarthi", "hot"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Never repair", "in secret."], "Check with the world outside.", "Pushed 26 times. Please tell somebody.", `
          ${d.g("gan", 0, 0, d.who("ganpat", 142, 262, 0.82), { c: "h" })}
          ${brass(d, "clock", 72, 132, 46, d.g("h1", 0, 0, hand(46, 60)) + d.g("h2", 0, 0, hand(46, 110), { c: "h" }))}
          ${d.g("arm", 0, 0, `<path d="M184 244Q204 120 96 128" stroke="#5c6f9e" stroke-width="16" fill="none" stroke-linecap="round"/><circle cx="96" cy="128" r="9" fill="#94592f"/>`, { c: "h" })}<g transform="translate(52 318) scale(1.8) translate(-52 -318)">${jar(52, 318)}</g>`),
        lines: [
          { by: "sulochana", say: "Let machines repair. But never in secret.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And ask somebody outside if it's true.", do: (s) => s.show("l2") },
          { by: "ganpat", say: "Madam, the clock is slow. I push it every morning. For twenty-six days.", cap: "Madam, the clock is slow. I push it every morning. For 26 days.", gap: 0.9, do: (s) => { s.show("gan", "arm", "h2", "l3"); s.hide("h1"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
