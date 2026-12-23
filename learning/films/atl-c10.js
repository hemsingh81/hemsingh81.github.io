/* The film of Chapter 10 of The Architecture Atlas: the ship with twelve rooms */
(() => {
  const T = window.LabFilm.team;
  // The speaker box: it has a face, and its mouth moves when it speaks
  const face = (dead) => `<rect x="-62" y="-104" width="124" height="104" rx="22" fill="${dead ? "#8b95a1" : "#ff8a3d"}"/><rect x="-62" y="-22" width="124" height="22" rx="11" fill="#0002"/><path d="M38 -102V-134" stroke="#46586a" stroke-width="6" stroke-linecap="round"/><circle cx="38" cy="-138" r="7" fill="${dead ? "#5b6673" : "#35c46a"}"/>
    <circle cy="-46" r="35" fill="#2b3440"/><g fill="#5b6673">${[[-18, -62], [0, -68], [18, -62], [-25, -46], [25, -46], [-18, -30], [0, -24], [18, -30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4"/>`).join("")}</g>
    ${dead ? `<path d="M-32 -92l10 8M-22 -92l-10 8M22 -92l10 8M32 -92l-10 8" stroke="#2b3440" stroke-width="4" stroke-linecap="round"/><path d="M-10 -44h20" stroke="#cfd6de" stroke-width="5" stroke-linecap="round"/>` : `<circle cx="-27" cy="-88" r="7.5" fill="#fff"/><circle cx="27" cy="-88" r="7.5" fill="#fff"/><circle cx="-26" cy="-87" r="3.6" fill="#1d1a19"/><circle cx="28" cy="-87" r="3.6" fill="#1d1a19"/><path class="smile" d="M-12 -49q12 11 24 0" stroke="#ffd54a" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse class="mouth" cy="-46" rx="13" ry="10" fill="#ffd54a"/>`}`;
  const speaker = (d, id, x, y, s, { c = "", dead = false } = {}) => d.g(id, x, y, face(dead), { s, c });
  // The boat made from an ice-cube tray: 12 rooms, a paper flag
  const boat = (d, id, x, y, s, { c = "", hole = false } = {}) => d.g(id, x, y, `
    <path d="M0 -44V-128" stroke="#8a5a35" stroke-width="5"/><path d="M2 -126L50 -110L2 -92Z" fill="#e5484d"/>
    <path d="M-124 -44H124L100 22Q98 28 90 28H-90Q-98 28 -100 22Z" fill="#7cc6e8"/><path d="M-130 -50H130V-36H-130Z" rx="5" fill="#a9def5"/>
    ${Array.from({ length: 12 }, (_, k) => { const x0 = -100 + (k % 6) * 34, y0 = -29 + Math.floor(k / 6) * 27; return `<rect x="${x0}" y="${y0}" width="29" height="22" rx="4" fill="${hole && k === 6 ? "#1f5fa8" : "#e9f7fd"}"/>`; }).join("")}
    ${hole ? `<circle cx="-86" cy="11" r="6" fill="#0d2b4d"/>` : ""}`, { s, c });
  // Harishchandra: a second pair of glasses on his forehead, until he needs only one
  const G = (y) => `<g fill="#ffffff2e" stroke="#2b2b2b" stroke-width="2.4"><circle cx="-12" cy="${y}" r="10"/><circle cx="12" cy="${y}" r="10"/><path d="M-2 ${y - 1}h4M-22 ${y - 2}l-9 -2M22 ${y - 2}l9 -2"/></g>`;
  const harish = (d, x, y, s) => d.who("harishchandra", x, y, s, { glasses: true }).replace('<g class="smile">', G(-97) + '<g class="smile">');
  const mini = (d, id, x, y, dead) => d.g(id, x, y, `<rect x="-15" y="-15" width="30" height="30" rx="7" fill="${dead ? "#4b5a70" : "#ff8a3d"}"/><circle r="7" fill="${dead ? "#2b3648" : "#ffd54a"}"/>`, { c: dead ? "" : "lit" });
  // The platform, drawn once; the repair cuts the big room into 12
  const N = 28, P = (k) => [82 + (k % 7) * 79, 104 + Math.floor(k / 7) * 62];

  window.LabFilm.films["atl-c10"] = { title: "The ship with twelve rooms", cast: { ...T, box: { name: "The speaker box", color: "#ffb27a", voice: "af_bella", like: /samantha|tessa|karen/i, pitch: 1.5 } },
    scenes: [
      { name: "The box that talks", draw: (d) => `${d.night()}${d.title("The ship with", "twelve rooms", 70)}
          <path d="M0 330H640V400H0Z" fill="#8a5a35"/><path d="M0 330H640V342H0Z" fill="#a8703f"/>
          ${speaker(d, "box", 320, 334, 1.45, { c: "person" })}${d.crow("pay", 320, 76, "60 rupees!", 1.35)}`,
        lines: [
          { say: "This is the story of a small box that talks all day. One evening, it stops.", gap: 0.4 },
          { by: "box", say: "Payment received! Sixty rupees!", gap: 0.6, do: (s) => { s.hide("t1", "t2"); s.show("pay"); s.on("box", "hop"); } },
        ] },
      { name: "Two of everything", draw: (d) => `${d.naksha()}
          ${harish(d, 190, 262, 1.32)}${d.who("gargi", 508, 262, 1.25)}${d.table()}
          ${speaker(d, "b1", 330, 352, 0.62)}${speaker(d, "b2", 414, 352, 0.62)}
          ${d.sign("two", 347, 160, ["24 servers, not 12", "2 regions, not 1"], { fill: "#2f5d8c", ink: "#fff", size: 18 })}
          ${boat(d, "boat", 356, 316, 0.95, { c: "h" })}${d.sign("one", 344, 170, "One?", { fill: "#ffd54a", size: 34 })}`,
        lines: [
          { say: "Harishchandra builds these boxes. He likes things in pairs. Just look at his glasses.", gap: 0.4, do: (s) => s.cam(220, 200, 1.4) },
          { by: "harishchandra", say: "When a customer pays by phone, my box says it aloud. Eight hundred thousand shops have one.", cap: "When a customer pays by phone, my box says it aloud. 800,000 shops have one.", gap: 0.3, do: (s) => { s.cam(330, 250, 1.3); s.on("b1", "hop"); } },
          { by: "harishchandra", say: "I need twelve servers, and I have twenty-four. My platform can't fail!", gap: 0.4, do: (s) => { s.cam(); s.off("b1", "hop"); s.show("two"); } },
          { by: "gargi", say: "And what do you have one of?", gap: 1.1, do: (s) => { s.hide("two"); s.show("one"); s.cam(420, 200, 1.25); } },
          { by: "harishchandra", say: "Hm. This boat? My granddaughter made it. She made a hole in it, and it still floats!", gap: 0.6, do: (s) => { s.hide("one", "b1", "b2"); s.show("boat"); s.cam(300, 220, 1.12); } },
        ] },
      { name: "The silence", draw: (d) => `<rect width="640" height="400" fill="#16233a"/>${d.text(320, 50, "All shops, 17:12", { size: 26, w: 800, fill: "#fff", id: "hd", c: "h" })}
          ${Array.from({ length: N }, (_, k) => mini(d, "g" + k, ...P(k), true) + mini(d, "o" + k, ...P(k), false)).join("")}
          ${d.sign("quiet", 320, 358, "800,000 boxes: silent", { fill: "#e5484d", ink: "#fff", size: 26 })}
          ${d.sign("down", 320, 358, "24 of 24 servers: down", { fill: "#ffd54a", size: 26 })}
          <g data-id="big" class=""><rect width="640" height="400" fill="#f3d9a8"/><path d="M0 312H640V400H0Z" fill="#8a5a35"/><path d="M0 312H640V324H0Z" fill="#a8703f"/><g fill="none" stroke="#c9975a" stroke-width="9"><circle cx="110" cy="190" r="52"/><circle cx="250" cy="190" r="52"/><path d="M110 190L156 120H226L250 190M156 120L182 190H110M182 190L226 120" stroke-linejoin="round"/></g>
          ${speaker(d, "alive", 450, 330, 1.35, { c: "" })}${speaker(d, "gone", 450, 330, 1.35, { c: "h", dead: true })}${d.phone("ph", 330, 246, `${d.text(0, -8, "Paid", { size: 26, w: 800 })}<circle cy="34" r="19" fill="#35c46a"/><path d="M-9 34l7 7l12 -14" stroke="#fff" stroke-width="5" fill="none"/>`, { s: 0.78 })}${d.g("dots", 556, 160, d.text(0, 0, ". . .", { size: 54, w: 800, fill: "#7a4b2a" }), { c: "h" })}</g>`,
        lines: [
          { say: "That evening, a customer pays in the bicycle shop downstairs. The box says nothing.", gap: 0.7, do: (s) => { s.hide("alive"); s.show("gone", "dots"); s.cam(410, 220, 1.2); } },
          { say: "In twenty seconds, every box in the country goes silent.", gap: 0.6, do: (s) => { s.cam(); s.hide("big"); s.hide(...Array.from({ length: N }, (_, k) => "o" + (k * 11) % N)); s.show("hd", "quiet"); } },
          { by: "harishchandra", say: "Twenty-four of twenty-four servers are down! But I have two of each. Two!", cap: "24 of 24 servers are down! But I have two of each. Two!", gap: 0.7, do: (s) => { s.hide("quiet"); s.show("down"); s.on("down", "shake"); } },
        ] },
      { name: "How the platform works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 140, 110, 206, 110)}${d.wire("w2", 434, 110, 500, 110)}${d.wire("w3", 320, 268, 320, 190)}${d.wire("w4", 380, 296, 436, 296)}
          ${d.node("bank", 80, 110, "Bank", { icon: "🏦", w: 112 })}
          ${d.g("mumbai", 320, 110, `<rect x="-114" y="-80" width="228" height="160" rx="16" fill="#f4f7fb"/>${d.text(0, -50, "Mumbai: 24 servers", { size: 20, w: 800 })}${Array.from({ length: 24 }, (_, k) => `<rect x="${-100 + (k % 8) * 25.5}" y="${-34 + Math.floor(k / 8) * 34}" width="21" height="28" rx="4" fill="#46586a"/><circle cx="${-89.5 + (k % 8) * 25.5}" cy="${-14 + Math.floor(k / 8) * 34}" r="4.5" fill="#35c46a"/>`).join("")}`)}
          ${speaker(d, "sb", 556, 158, 0.78)}${speaker(d, "sbx", 556, 158, 0.78, { c: "h", dead: true })}
          ${d.node("set", 320, 296, "Settings", { icon: "📄", w: 138, fill: "#ffd54a" })}
          ${d.g("hyd", 534, 296, `<rect x="-94" y="-56" width="188" height="112" rx="16" fill="#f4f7fb"/>${d.text(0, -26, "Hyderabad", { size: 20, w: 800 })}<g fill="#46586a">${Array.from({ length: 12 }, (_, k) => `<rect x="${-80 + (k % 6) * 27}" y="${-14 + Math.floor(k / 6) * 31}" width="22" height="26" rx="4"/>`).join("")}</g>`)}
          ${d.g("mx", 320, 110, `<rect x="-114" y="-80" width="228" height="160" rx="16" fill="#e5484dcc"/><path d="M-36 -24L36 48M36 -24L-36 48" stroke="#fff" stroke-width="16" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("hx", 534, 296, `<rect x="-94" y="-56" width="188" height="112" rx="16" fill="#e5484dcc"/><path d="M-26 -12L26 40M26 -12L-26 40" stroke="#fff" stroke-width="14" stroke-linecap="round"/>`, { c: "h" })}`,
        lines: [
          { say: "The bank tells the servers in Mumbai. They tell the box, and the box speaks.", gap: 0.4, do: (s) => { s.send([[80, 110], [320, 110], [556, 110]], { t: "Paid", fill: "#c9f2d6" }); s.on("sb", "hop"); } },
          { say: "Each shop can choose its own text. A full copy of everything waits in Hyderabad.", gap: 0.5, do: (s) => { s.off("sb", "hop"); s.on("set", "hot"); s.send([[320, 296], [320, 120]], { t: "Text", fill: "#fff1cf" }); s.send([[320, 296], [534, 296]], { t: "Copy", fill: "#fff1cf", wait: 900 }); } },
          { say: "Mumbai is down, so the team switches to Hyderabad. And it goes down too!", gap: 1, do: (s) => { s.off("set", "hot"); s.show("mx"); s.on("w1", "dead"); s.on("w2", "dead"); s.show("hx"); s.hide("sb"); s.show("sbx"); s.on("hx", "shake"); } },
        ] },
      { name: "The war room", draw: (d) => `${d.naksha("#4a4482")}
          ${d.who("nachiket", 74, 262, 0.98)}${d.who("lopamudra", 197, 262, 0.98)}${harish(d, 320, 262, 0.98)}${d.who("dhananjay", 443, 262, 0.98)}${d.who("gargi", 566, 262, 0.98)}${d.table()}${d.cups(125, 250, 372, 500)}
          ${d.sign("cake", 320, 84, ["A birthday text", "for 1,140 sweet shops"], { fill: "#ff8fbb", size: 22 })}
          ${d.sign("all", 330, 84, "Every server reads every file", { fill: "#22303c", ink: "#ffd54a", size: 23 })}`,
        lines: [
          { by: "nachiket", say: "A mobile network in Pune has a fault!", gap: 0.3, do: (s) => s.cam(150, 245, 1.5) },
          { by: "lopamudra", say: "But the boxes are silent in all states.", gap: 0.4, do: (s) => s.cam(200, 240, 1.6) },
          { by: "dhananjay", say: "Hyderabad was asleep. It woke up, and it read something.", gap: 0.6, do: (s) => s.cam(420, 240, 1.5) },
          { by: "harishchandra", say: "The last change was a birthday text, for one chain of sweet shops.", gap: 0.4, do: (s) => { s.cam(320, 180, 1.12); s.show("cake"); } },
          { by: "gargi", say: "And how many servers read it?", gap: 0.8, do: (s) => { s.hide("cake"); s.cam(480, 235, 1.45); } },
          { by: "harishchandra", say: "All of them.", gap: 0.8, do: (s) => { s.cam(320, 180, 1.12); s.show("all"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(17, 33, "17:33, and 800,000 boxes are silent"),
        lines: [
          { say: "Now you. The bad file is found, but every server stops when it reads it. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Give all 24 servers four times the memory, and start them again" },
            { l: "B", t: "Build a clean third region from the newest copy" },
            { l: "C", t: "Start from last night's saved settings, stop all changes, let the boxes back in slowly" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It sounds quick. But this file fills any memory. You'd have the same trouble on bigger machines. C is better: start from last night's settings. They're known to work.",
            B: "Be careful. The newest copy has the bad file inside. So the third region goes down too. C is better: start from last night's settings. They're known to work.",
            C: "Good choice! These settings are known to work. And slowly is right, because all boxes knock at the same door." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#dbe6ee"/><path d="M0 340H640V400H0Z" fill="#9fb2c0"/>
          ${d.g("file", 142, 176, `<rect x="-112" y="-118" width="224" height="236" rx="12" fill="#fff" stroke="#0002" stroke-width="2"/><rect x="-112" y="-118" width="224" height="42" rx="12" fill="#ff8fbb"/>${d.text(0, -90, "Birthday text", { size: 23, w: 800 })}${d.text(0, -40, "Thank you!", { size: 25, w: 800 })}${d.text(0, -8, "And again:", { size: 20, w: 600 })}<path d="M46 16A46 46 0 1 1 -10 22" stroke="#e5484d" stroke-width="10" fill="none" stroke-linecap="round" transform="translate(0 4)"/><path d="M-26 8L10 14L-10 44Z" fill="#e5484d"/>`)}
          ${d.g("srv", 460, 356, `<rect x="-140" y="-316" width="280" height="316" rx="22" fill="#46586a"/><rect x="-120" y="-206" width="240" height="190" rx="12" fill="#20303f"/><circle cx="-44" cy="-262" r="20" fill="#fff"/><circle cx="44" cy="-262" r="20" fill="#fff"/><circle cx="-46" cy="-258" r="9" fill="#1d1a19"/><circle cx="42" cy="-258" r="9" fill="#1d1a19"/><path d="M-20 -224q20 -12 40 0" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`)}
          ${[0, 1, 2, 3, 4].map((k) => d.g("ty" + k, 460, 318 - k * 35, `<rect x="-110" y="-15" width="220" height="31" rx="6" fill="${["#ffd54a", "#ffb7d2", "#c9f2d6", "#bfe0f2", "#ffc9a3"][k]}"/>${d.text(0, 7, "Thank you! Thank you!", { size: 18, w: 800 })}`, { c: "h" })).join("")}
          ${d.sign("full", 455, 30, "Memory full after 6 seconds", { fill: "#e5484d", ink: "#fff", size: 21 })}
          ${d.g("many", 446, 190, [["Mumbai", -86], ["Hyderabad", 80]].map(([n, y]) => `<rect x="-162" y="${y - 72}" width="324" height="146" rx="16" fill="#46586a"/>${d.text(0, y - 44, n, { size: 21, w: 800, fill: "#fff" })}${Array.from({ length: 24 }, (_, k) => `<rect x="${-146 + (k % 8) * 37.5}" y="${y - 30 + Math.floor(k / 8) * 33}" width="30" height="27" rx="4" fill="#20303f"/><rect x="${-140 + (k % 8) * 37.5}" y="${y - 26 + Math.floor(k / 8) * 33}" width="18" height="19" rx="2" fill="#ff8fbb"/>`).join("")}`).join(""), { c: "h" })}
          ${d.rule("A copy repeats the mistake.", "Only a wall stops it.")}`,
        lines: [
          { say: "The birthday text contains itself. So it says thank you for ever.", gap: 0.5, do: (s) => { s.on("file", "shake"); s.show("ty0", "ty1"); } },
          { say: "Each server reads it. Six seconds later, its memory is full.", gap: 0.5, do: (s) => { s.off("file", "shake"); s.show("ty2", "ty3", "ty4", "full"); s.on("srv", "shake"); } },
          { say: "Many servers, two regions, and one bad file for all of them.", gap: 0.4, do: (s) => { s.off("srv", "shake"); s.hide("srv", "full", "ty0", "ty1", "ty2", "ty3", "ty4"); s.show("many"); s.send([[142, 176], [446, 110]], { t: "Text", fill: "#ff8fbb" }); s.send([[142, 176], [446, 270]], { t: "Text", fill: "#ff8fbb", wait: 400 }); } },
          { say: "A copy repeats the mistake. Only a wall stops it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 132, 150, 190, 150)}${d.wire("w2", 282, 150, 314, 150, "h")}
          ${d.node("bank", 74, 150, "Bank", { icon: "🏦", w: 112 })}
          ${d.g("one", 408, 150, `<rect x="-200" y="-124" width="400" height="248" rx="18" fill="#f4f7fb"/>${d.text(0, -20, "One big room", { size: 32, w: 800 })}${d.text(0, 20, "for 800,000 shops", { size: 24, w: 700, fill: "#46586a" })}`)}
          ${d.node("router", 236, 150, "Router", { w: 92, c: "h", fill: "#c9e4ff" })}
          ${Array.from({ length: 12 }, (_, k) => d.g("c" + (k + 1), 350 + (k % 4) * 80, 68 + Math.floor(k / 4) * 82, `<rect x="-35" y="-36" width="70" height="72" rx="10" fill="#e9f7fd"/>${d.text(0, -10, String(k + 1), { size: 22, w: 800 })}<rect x="-22" y="2" width="12" height="22" rx="3" fill="#46586a"/><rect x="-6" y="2" width="12" height="22" rx="3" fill="#46586a"/><rect x="10" y="2" width="12" height="22" rx="3" fill="#46586a"/>`, { c: "h node" })).join("")}
          ${d.g("bad", 350 + 2 * 80, 150, `<rect x="-35" y="-36" width="70" height="72" rx="10" fill="#e5484d"/>${d.text(0, -10, "7", { size: 22, w: 800, fill: "#fff" })}<path d="M-12 6L12 26M12 6L-12 26" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("back", 320, 340, "Last box back after 47 minutes", { fill: "#ffd54a", size: 25 })}
          ${d.sign("cells", 440, 340, "12 cells, each one complete", { fill: "#ffd54a", size: 22 })}
          ${d.sign("wave", 430, 340, "First 1 room, then 3, then 8", { fill: "#7df0a8", size: 23 })}
          ${d.g("before", 30, 318, `<rect x="0" y="-19" width="580" height="38" rx="8" fill="#ff8f8f"/>${d.text(290, 8, "Before: 800,000 shops, 47 minutes", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("after", 30, 364, `<rect x="0" y="-19" width="47" height="38" rx="8" fill="#7df0a8"/>${d.text(60, 8, "Now: 64,300 shops, 9 minutes", { size: 22, w: 800, fill: "#fff", a: "start" })}`, { c: "h" })}`,
        lines: [
          { say: "The servers start with last night's settings. After forty-seven minutes, the last box is back.", gap: 0.5, do: (s) => s.show("back") },
          { say: "Then they build walls. Twelve small, complete systems. Such a room is called a cell.", gap: 0.4, do: (s) => { s.hide("one", "back"); s.show("cells", ...Array.from({ length: 12 }, (_, k) => "c" + (k + 1))); } },
          { say: "A thin router knows which shop lives where. Each change goes to one room first.", gap: 0.5, do: (s) => { s.hide("cells"); s.show("router", "w2", "wave"); s.on("c1", "hot"); s.send([[74, 150], [236, 150], [350, 68]], { t: "Paid", fill: "#c9f2d6" }); } },
          { say: "In September, a certificate has a wrong date. Only room seven goes silent.", gap: 0.7, do: (s) => { s.off("c1", "hot"); s.hide("wave", "c7"); s.show("bad"); s.on("bad", "shake"); s.cam(440, 160, 1.3); } },
          { say: "Before: all shops, for forty-seven minutes. Now: one in twelve, for nine minutes.", cap: "Before: all shops, for 47 minutes. Now: one in twelve, for 9 minutes.", gap: 0.8, do: (s) => { s.off("bad", "shake"); s.cam(); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["A copy repeats the mistake.", "A wall keeps it in one room."], "Walls cost a third more money.", "Ask first: what breaks together?", `
          ${d.g("ship", 106, 212, `<g transform="rotate(-7) scale(.62)">${boat(d, "bt", 0, 0, 1, { hole: true })}</g>`)}
          <path d="M22 238H190L174 342H38Z" fill="#c0563b"/><path d="M22 238H190L188 252H24Z" fill="#4aa3d8"/><path d="M16 230H196V240H16Z" fill="#a5452e"/>
          ${speaker(d, "box", 262, 392, 0.62, { c: "person" })}${d.who("harishchandra", 440, 372, 0.6, { glasses: true, c: "h" })}`),
        lines: [
          { by: "gargi", say: "A copy repeats the mistake. A wall keeps it in one room.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Walls cost a third more. So ask first: what breaks together?", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "box", say: "Payment received! Twenty rupees!", gap: 0.4, do: (s) => { s.on("box", "hop"); s.on("ship", "shake"); } },
          { say: "And Harishchandra? He needs only one pair of glasses now.", gap: 0.7, do: (s) => { s.off("box", "hop"); s.off("ship", "shake"); s.on("ship", "hop"); s.show("harishchandra"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.off("ship", "hop") },
        ] },
    ] };
})();
