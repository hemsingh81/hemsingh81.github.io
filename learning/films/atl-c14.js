/* The film of Chapter 14 of The Architecture Atlas: no signal in the valley */
(() => {
  const T = window.LabFilm.team;
  // The Inspector: a langur, a big grey monkey with a black face, and phone 17. The point 0,0 is the place where he sits
  const face = `<circle r="33" fill="#e9e4d8"/><path d="M-30 -14C-36 -40 36 -40 30 -14C18 -26 -18 -26 -30 -14Z" fill="#f7f3ea"/><circle cx="-31" cy="0" r="9" fill="#2a2726"/><circle cx="31" cy="0" r="9" fill="#2a2726"/><ellipse cx="0" cy="3" rx="23" ry="24" fill="#2a2726"/><circle cx="-9" cy="-3" r="7" fill="#fff"/><circle cx="9" cy="-3" r="7" fill="#fff"/><circle cx="-7" cy="-1" r="3.4" fill="#8a4b12"/><circle cx="11" cy="-1" r="3.4" fill="#8a4b12"/><path d="M-8 15q8 6 16 0" stroke="#d9a58c" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const langur = (d, id, x, y, { s = 1, c = "" } = {}) => d.g(id, x, y, `
    <path d="M26 -12C84 -4 92 -70 66 -96C54 -110 40 -96 52 -86" stroke="#8d9096" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="M-34 0C-46 -60 -26 -88 0 -88C26 -88 46 -60 34 0Z" fill="#a3a6ab"/><path d="M-16 0C-22 -44 -12 -62 0 -62C12 -62 22 -44 16 0Z" fill="#d8d6cf"/>
    <ellipse cx="-24" cy="-3" rx="20" ry="8" fill="#2a2726"/><ellipse cx="24" cy="-3" rx="20" ry="8" fill="#2a2726"/><g transform="translate(0 -108)">${face}</g>
    <rect x="-17" y="-70" width="34" height="54" rx="6" fill="#23282f"/><rect x="-13" y="-64" width="26" height="42" rx="2" fill="#bfe6ff"/>${d.text(0, -36, "17", { size: 20, w: 800 })}
    <path d="M-30 -64C-46 -40 -36 -34 -17 -40M30 -64C46 -40 36 -34 17 -40" stroke="#8d9096" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="-17" cy="-40" r="7" fill="#2a2726"/><circle cx="17" cy="-40" r="7" fill="#2a2726"/>`, { s, c });
  const pine = (x, y, s, col = "#2f6b4a") => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="-14" width="8" height="16" fill="#6b452a"/><path d="M0 -70L22 -40H12L28 -12H-28L-12 -40H-22Z" fill="${col}"/></g>`;
  const poster = (d, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-62" y="-72" width="124" height="146" rx="3" fill="#f7ecc9" stroke="#b99a5a" stroke-width="2"/>${d.text(0, -48, "WANTED", { size: 22, w: 800, fill: "#a3241f" })}<g transform="translate(0 3)">${face}</g>${d.text(0, 61, "The Inspector", { size: 17, w: 700 })}<circle cx="0" cy="-70" r="5" fill="#e5484d"/></g>`;
  const camp = (d, inner) => `<rect width="640" height="400" fill="#c89a66"/><g stroke="#a97c4a" stroke-width="3">${[44, 88, 132, 176, 220, 264, 308].map((y) => `<path d="M0 ${y}H640"/>`).join("")}</g>${inner}`;
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="20" fill="#35c46a" stroke="#fff" stroke-width="3"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, { c: "h" });
  const trees = (x0, fill) => Array.from({ length: 30 }, (_, k) => pine(x0 + (k % 6) * 24, 122 + Math.floor(k / 6) * 34, 0.42, fill)).join("");
  const OLD = { style: "old", hair: "#cfcac3", moustache: "#cfcac3", cloth: "#6b7a3c", skin: "#9a6238", s: 1.12 }, YOUNG = { style: "short", hair: "#231c19", cloth: "#4f7f3f", skin: "#b57a4c", s: 1.12 };

  // The way to the ridge: no signal in the valley, two phones, one server. The same picture before and after
  const valley = (d, extra) => `${d.grid()}
    <path d="M0 400V318L96 288L236 184H372L470 292L640 330V400Z" fill="#2c5a48"/><path d="M0 400V352L200 330L420 356L640 350V400Z" fill="#23483a"/>
    ${pine(40, 330, 0.7, "#3c7a5c")}${pine(420, 334, 0.8, "#3c7a5c")}${pine(480, 344, 0.65, "#3c7a5c")}${pine(590, 346, 0.8, "#3c7a5c")}
    ${d.wire("w", 382, 140, 478, 110)}${d.node("server", 546, 104, "Server", { icon: "🗄️", w: 136 })}
    ${d.phone("p16", 110, 344, d.text(0, 16, "16", { size: 48, w: 800 }), { s: 0.42 })}${d.phone("p18", 190, 344, d.text(0, 16, "18", { size: 48, w: 800 }), { s: 0.42 })}${extra}`;
  const P16 = [257, 150], P18 = [337, 150], SV = [530, 104];
  const spuds = (id, d, x0) => d.g(id, 0, 0, Array.from({ length: 30 }, (_, k) => `<ellipse cx="${x0 + (k % 10) * 25}" cy="${326 + Math.floor(k / 10) * 24}" rx="11" ry="8.5" fill="${["#d9a45c", "#cf9650", "#e0b06c"][k % 3]}" stroke="#8a5a2a" stroke-width="1.5"/>`).join(""));
  const card = (id, d, x, y, t, fill, c) => d.g(id, x, y, `<rect x="-62" y="-26" width="124" height="52" rx="9" fill="${fill}" stroke="#0003" stroke-width="2"/>${d.text(0, 8, t, { size: 24, w: 800 })}`, { c });

  window.LabFilm.films["atl-c14"] = {
    title: "No signal in the valley",
    cast: { ...T,
      older: { name: "The older guard", color: "#d7e0a0", voice: "am_fenrir", like: /daniel|george|arthur/i, pitch: 0.85 },
      younger: { name: "The younger guard", color: "#9fe0b0", voice: "am_puck", like: /rishi|aman|alex/i, pitch: 1.2 },
      monkey: { name: "The Inspector", color: "#ffdf57", voice: "bm_fable", like: /daniel|george|arthur/i, pitch: 1.5 } },
    scenes: [
      { name: "The Inspector", draw: (d) => `${d.night()}${pine(70, 350, 1.5, "#22463f")}${pine(170, 340, 1.1, "#22463f")}${pine(560, 350, 1.7, "#22463f")}
          <path d="M300 400C310 330 308 230 304 170H346C340 240 342 330 356 400Z" fill="#6b452a"/><path d="M318 262C370 252 420 262 452 246" stroke="#6b452a" stroke-width="15" fill="none" stroke-linecap="round"/><path d="M326 150L400 196H250Z M326 120L382 166H268Z" fill="#2f6b4a"/>
          ${langur(d, "monkey", 420, 372, { s: 0.95 })}${d.crow("crow", 210, 236, "HOO! HOO!", 1.05)}${d.title("No signal", "in the valley")}`,
        lines: [
          { say: "This is the story of lost trees, and of a monkey with a phone.", gap: 0.5 },
          { by: "monkey", say: "Hoo! Hoo!", gap: 0.6, do: (s) => { s.hide("t1", "t2"); s.move("monkey", -18, -126); s.show("crow"); s.cam(330, 220, 1.3); } },
        ] },
      { name: "The forest camp", draw: (d) => camp(d, `${poster(d, 130, 156, 1.45)}
          ${d.who("janardan", 440, 262, 1.4)}${d.table()}${d.cups(370, 560)}${d.sign("n", 180, 352, "4,200 guards, always in pairs", { size: 18 })}
          ${d.sign("gone", 440, 56, "Where are my trees?", { fill: "#e5484d", ink: "#fff", size: 26 })}`),
        lines: [
          { say: "Janardan leads four thousand two hundred forest guards. They count trees, in pairs.", cap: "Janardan leads 4,200 forest guards. They count trees, in pairs.", gap: 0.4, do: (s) => s.show("n") },
          { by: "janardan", say: "This monkey took phone seventeen. We sang to him. It didn't help.", cap: "This monkey took phone 17. We sang to him. It didn't help.", gap: 0.8, do: (s) => { s.hide("n"); s.cam(200, 175, 1.4); } },
          { by: "janardan", say: "But my real trouble is bigger. We count trees, and then they disappear!", gap: 0.6, do: (s) => { s.cam(440, 150, 1.55); s.show("gone"); } },
        ] },
      { name: "Thirty trees are gone", draw: (d) => `<rect width="640" height="400" fill="#dcebd2"/><path d="M0 300H640V400H0Z" fill="#a9c890"/>
          <rect x="152" y="34" width="336" height="262" rx="16" fill="#23282f"/><rect x="164" y="46" width="312" height="238" rx="6" fill="#f3f8fb"/>${d.text(320, 78, "Plot 4412", { size: 24, w: 800 })}
          ${d.g("ta", 0, 0, trees(182, "#2f7d57"), { c: "h" })}${d.g("tb", 0, 0, trees(338, "#d0762c"), { c: "h" })}
          ${d.person("older", 78, 262, OLD)}${d.person("younger", 562, 262, YOUNG)}${tick(d, "k1", 78, 98)}${tick(d, "k2", 562, 98)}
          ${d.sign("lost", 214, 350, "25,680 trees missing", { fill: "#e5484d", ink: "#fff", size: 24 })}${d.sign("zero", 486, 350, "0 errors", { fill: "#0f3d25", ink: "#7df0a8", size: 24 })}`,
        lines: [
          { by: "older", say: "We worked side by side. I counted trees one to thirty.", cap: "We worked side by side. I counted trees 1 to 30.", gap: 0.3, do: (s) => { s.show("ta"); s.cam(230, 190, 1.2); } },
          { by: "younger", say: "I counted thirty-one to sixty. In the evening, we both had a green tick.", cap: "I counted 31 to 60. In the evening, we both had a green tick.", gap: 0.4, do: (s) => { s.cam(); s.show("tb", "k1", "k2"); } },
          { say: "But the next morning, the app shows only thirty trees. His.", cap: "But the next morning, the app shows only 30 trees. His.", gap: 0.7, do: (s) => { s.hide("ta"); s.on("older", "shake"); s.cam(250, 180, 1.2); } },
          { say: "After one week, more than twenty-five thousand trees are missing. And zero errors. So why?", cap: "After one week, 25,680 trees are missing. And 0 errors. So why?", gap: 0.9, do: (s) => { s.cam(); s.off("older", "shake"); s.show("lost", "zero"); } },
        ] },
      { name: "How the system works", draw: (d) => valley(d, `${d.sign("no", 170, 252, "No signal", { fill: "#e5484d", ink: "#fff" })}${d.sign("yes", 298, 62, "Signal!", { fill: "#ffd54a" })}
          ${tick(d, "k1", 257, 74)}${tick(d, "k2", 337, 74)}${d.sign("ok", 546, 164, "All is well", { fill: "#0f3d25", ink: "#7df0a8", size: 19 })}`),
        lines: [
          { say: "Here's the system. In most of the forest, there's no signal. The phones work alone, all day.", gap: 0.4, do: (s) => { s.show("no"); s.cam(210, 280, 1.35); } },
          { say: "In the evening, the guards climb to the ridge. Here, the phones reach the server.", gap: 0.4, do: (s) => { s.cam(); s.hide("no"); s.move("p16", 350, -462); s.move("p18", 350, -462); s.show("yes"); } },
          { say: "Phone sixteen sends its plot. Green tick.", cap: "Phone 16 sends its plot. Green tick.", gap: 0.5, do: (s) => { s.hide("yes"); s.send([P16, SV], { t: "Plot 4412", fill: "#bfe8cd", ms: 1300 }); s.show("k1"); } },
          { say: "Two minutes later, phone eighteen sends the same plot. Green tick. All is well!", cap: "Two minutes later, phone 18 sends the same plot. Green tick. All is well!", gap: 0.9, do: (s) => { s.send([P18, SV], { t: "Plot 4412", fill: "#ffd2a8", ms: 1300 }); s.show("k2", "ok"); s.on("server", "hot"); } },
        ] },
      { name: "The forest radio", draw: (d) => camp(d, `${d.who("nachiket", 100, 262, 1.12)}${d.who("janardan", 246, 262, 1.12)}${d.who("tukaram", 394, 262, 1.12)}${d.who("maitreyi", 540, 262, 1.12)}${d.table()}${d.cups(60, 560)}
          ${d.g("radio", 320, 372, `<path d="M44 -44V-92" stroke="#333" stroke-width="5" stroke-linecap="round"/><rect x="-62" y="-46" width="124" height="56" rx="9" fill="#4d6b45" stroke="#2c3f27" stroke-width="3"/><circle cx="-32" cy="-18" r="19" fill="#25331f"/><g stroke="#7d9a72" stroke-width="3"><path d="M-44 -24h24M-46 -18h28M-44 -12h24"/></g><rect x="2" y="-36" width="48" height="18" rx="3" fill="#ffd54a"/><circle cx="14" cy="-4" r="6" fill="#e5484d"/><circle cx="36" cy="-4" r="6" fill="#ddd"/>`)}`),
        lines: [
          { by: "nachiket", say: "It's the clocks! Some phones are three hours wrong. Over!", gap: 0.4, do: (s) => { s.cam(180, 235, 1.35); s.on("radio", "shake"); } },
          { by: "janardan", say: "Or the weak signal cuts our work in half. Over.", gap: 0.4, do: (s) => { s.off("radio", "shake"); s.cam(240, 235, 1.4); } },
          { by: "tukaram", say: "No error is not the same as no loss. Over.", gap: 0.5, do: (s) => s.cam(400, 235, 1.4) },
          { by: "maitreyi", say: "What does the server do with the first plot, when the second one comes?", gap: 1.1, do: (s) => s.cam(500, 235, 1.45) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 20, "18:20. At 7:00, all guards go out again"),
        lines: [
          { say: "Now you. It's twenty past six. Tomorrow at seven, the guards go out again. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Keep every upload, and let the server join the plots tree by tree" },
            { l: "B", t: "Use one phone for each pair, until a completely new app is ready" },
            { l: "C", t: "Count only where there's a signal, so the server has the newest plot" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Each tree has a number, so the server can put both halves together.",
            B: "No tree is lost, so it feels safe. But each pair counts far fewer trees, and the new app needs ten weeks. A is better: join the plots tree by tree.",
            C: "It sounds clean. But seven of ten plots have no signal. You would guess most of the forest. A is better: join the plots tree by tree." } },
        ] },
      { name: "The cause", draw: (d) => camp(d, `
          <rect x="228" y="26" width="184" height="184" rx="12" fill="#39434f"/>${d.text(320, 58, "Server", { size: 24, w: 800, fill: "#fff" })}<rect x="246" y="74" width="148" height="80" rx="8" fill="#151d26" stroke="#7f8c99" stroke-width="3" stroke-dasharray="8 6"/>${d.text(320, 188, "1 place for plot 4412", { size: 16, w: 700, fill: "#ffd54a" })}
          ${d.who("tukaram", 84, 262, 1.12)}${d.who("janardan", 556, 262, 1.12)}${d.table(304)}${spuds("pa", d, 38)}${spuds("pb", d, 378)}
          ${card("ca", d, 212, 256, "1 to 30", "#bfe8cd", "h")}${card("cb", d, 428, 256, "31 to 60", "#ffd2a8", "h")}
          ${d.rule("The last phone replaced the first.", "The tick only meant: sent.")}`),
        lines: [
          { say: "Tukaram takes sixty potatoes. Two guards count them, with two phones.", cap: "Tukaram takes 60 potatoes. Two guards count them, with two phones.", gap: 0.4, do: (s) => s.show("ca", "cb") },
          { say: "The first half arrives. The app sends a plot as one piece. And the server has one place for it.", gap: 0.5, do: (s) => { s.cam(320, 200, 1.12); s.move("ca", 108, -142); } },
          { say: "Here comes the second half. And the first one flies out!", gap: 0.8, do: (s) => { s.cam(); s.move("cb", -108, -142); s.move("ca", -30, 104, 0.8); s.hide("pa"); } },
          { by: "janardan", say: "So it isn't the forest. And it isn't us!", gap: 0.6, do: (s) => { s.hide("ca"); s.cam(470, 165, 1.35); } },
          { say: "That's the cause. The last phone replaced the other one's work. The tick only meant: sent.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => valley(d, `${d.sign("own", 170, 246, ["Each phone has", "its own database"], { fill: "#ffd54a", size: 19 })}
          ${d.sign("all", 546, 168, "60 of 60", { fill: "#0f3d25", ink: "#7df0a8", size: 19 })}${d.sign("same", 300, 252, ["Same tree twice?", "A rule or a person decides"], { size: 19 })}
          ${d.sign("before", 172, 356, "Before: 25,680 lost", { fill: "#e5484d", ink: "#fff", size: 23 })}${d.sign("after", 480, 356, "Now: 0 lost", { fill: "#2f9e5b", ink: "#fff", size: 23 })}`),
        lines: [
          { say: "Now each phone has its own database. It keeps every tree, even without a signal.", gap: 0.4, do: (s) => { s.show("own"); s.cam(200, 280, 1.45); } },
          { say: "On the ridge, it sends small changes, tree by tree. The server joins them.", gap: 0.5, do: (s) => { s.cam(); s.hide("own"); s.move("p16", 350, -462); s.move("p18", 350, -462);
            [["1", "31"], ["2", "32"], ["3", "33"]].forEach(([a, b], k) => { s.send([P16, SV], { t: "🌲 " + a, fill: "#bfe8cd", wait: 900 + k * 700, ms: 1100 }); s.send([P18, SV], { t: "🌲 " + b, fill: "#ffd2a8", wait: 1250 + k * 700, ms: 1100 }); }); s.show("all"); } },
          { say: "Did both change the same tree? Then a rule decides, or a person.", gap: 0.4, do: (s) => { s.show("same"); } },
          { say: "Before, twenty-five thousand lost trees in a week. Now, zero. But the app was twice the work.", cap: "Before, 25,680 lost trees in a week. Now, 0. But the app was twice the work.", gap: 0.8, do: (s) => { s.hide("same"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Send small changes.", "Give each field a rule."], "A tick is a promise.", "Say what is safe, and where.",
          langur(d, "monkey", 104, 340, { s: 1.15 }) + d.sign("thanks", 105, 112, ["Thank you for", "your cooperation"], { size: 15.5, fill: "#f7ecc9" })),
        lines: [
          { by: "janardan", say: "Phone seventeen is back, with a bite in it! But its work was honest. Thank you, Inspector.", cap: "Phone 17 is back, with a bite in it! But its work was honest. Thank you, Inspector.", gap: 0.6, do: (s) => { s.show("thanks"); s.on("monkey", "shake"); } },
          { by: "gargi", say: "Send small changes, and give each field a rule.", gap: 0.4, do: (s) => { s.off("monkey", "shake"); s.show("l1"); } },
          { say: "A tick is a promise. Say exactly what is safe, and where.", gap: 0.8, do: (s) => s.show("l2", "l3") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.on("monkey", "hop") },
        ] },
    ],
  };
})();
