/* Scale Chronicles 3.3: One joke for five million doors */
(() => {
  const T = window.LabFilm.team;
  // Shared by the six films: Duckworth, Ma, the whiteboard
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const keyboard = (x, y, w = 170) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2} -10H${w / 2}L${w / 2 + 10} 16H${-w / 2 - 10}Z" fill="#4a5260"/><path d="M${-w / 2 + 8} -3H${w / 2 - 8}M${-w / 2 + 5} 5H${w / 2 - 5}" stroke="#d5dbe4" stroke-width="5" stroke-dasharray="9 4"/></g>`;
  const ma = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "knot", hair: "#f4f2ee", glasses: true, bindi: true, cloth: "#f1e3bd", shawl: "#f8edd0", trim: "#c0392b", skin: "#b97a4b" })}
    <path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70" stroke="#c0392b" stroke-width="6" fill="none"/>
    <g transform="translate(40 30) rotate(8)"><rect x="-14" y="-24" width="28" height="46" rx="5" fill="#23282f"/><rect x="-10" y="-19" width="20" height="34" rx="2" fill="#dcecf8"/><ellipse cx="0" cy="22" rx="17" ry="10" fill="#b97a4b"/></g>`, { s, c });
  const board = (d, id, x, y, days, c = "") => d.g(id, x, y, `<rect x="-100" y="-38" width="200" height="76" rx="7" fill="#fdfefe" stroke="#8d99a6" stroke-width="6"/>${d.text(0, -8, "Fan-out incident:", { size: 19, w: 700 })}${d.text(0, 24, days + " days ago", { size: 24, w: 800, fill: "#b4432f" })}`, { c });
  const win = (x, y, sky = "#bfe0f2", rain = false) => `<g transform="translate(${x} ${y})"><rect width="112" height="96" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/>${rain ? `<path d="M14 12l-6 16M38 26l-6 16M70 10l-6 16M96 30l-6 16M22 58l-6 16M80 62l-6 16M50 68l-6 16M102 68l-5 14" stroke="#e8f2ff" stroke-width="3" stroke-linecap="round"/>` : ""}<path d="M56 0v96M0 48h112" stroke="#7a4b2a" stroke-width="4"/></g>`;
  const wall = (w = "#efe6da", f = "#cdb89d") => `<rect width="640" height="400" fill="${w}"/><path d="M0 250H640V400H0Z" fill="${f}"/><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const roundMa = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="60" fill="#f6d9b0" stroke="#7a4b2a" stroke-width="6"/>${ma(d, id + "-m", 0, 18, 0.5)}`, { c });
  const comic = (d, id, x, y, s) => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "curly", cloth: "#7a3fa0", skin: "#b97a4b" })}<path d="M28 44L14 -4" stroke="#222" stroke-width="7"/><circle cx="12" cy="-12" r="11" fill="#555"/><circle cx="28" cy="44" r="10" fill="#b97a4b"/><g transform="translate(-42 36) rotate(-10)"><rect x="-12" y="-20" width="24" height="40" rx="4" fill="#23282f"/><rect x="-8" y="-15" width="16" height="29" fill="#dcecf8"/></g>`, { s });
  const bell = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-22" y="-30" width="44" height="60" rx="9" fill="#b98a5c"/><circle r="13" fill="#c8912f"/><circle r="6" fill="#fff3c9"/><path d="M30 -16q10 16 0 32M40 -24q16 24 0 48M-30 -16q-10 16 0 32M-40 -24q-16 24 0 48" stroke="#ffd98a" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
  const card = (d, id, x, y, c = "h", cls = "") => d.g(id, x, y, `<rect x="-70" y="-28" width="140" height="56" rx="10" fill="#fffdf6" stroke="#c8912f" stroke-width="3"/>${d.text(0, 7, "Backstage!", { size: 21, w: 800 })}`, { c: c + " " + cls });
  const city = () => `${wall("#232a4a", "#3d3a55")}<rect x="16" y="14" width="608" height="236" fill="#1c2140"/>${Array.from({ length: 70 }, (_, k) => `<rect x="${28 + (k * 89) % 584}" y="${150 + (k * 37) % 92}" width="6" height="8" fill="#ffd98a" opacity="${0.35 + (k % 3) * 0.2}"/>`).join("")}<path d="M16 14h608v236H16z" fill="none" stroke="#8d99a6" stroke-width="5"/>`;
  const boxes = (extra = {}) => ({ author: [1, 1, "Author", "🎤"], app: [2, 1, "App", "🖥️"], work: [3, 1, "Workers", "📮"], feeds: [4, 1, "Feeds", "📱"], db: [2.5, 3, "Database", "", { drum: true }], ...extra });
  const WIRES = ["author>app", "app>work", "work>feeds", "app>db", "work>db"];
  const small = (d, id, x, y, s, k, c = "") => d.person(id, x, y, { s, c, style: ["short", "side", "curly"][k % 3], cloth: "#f4f1ea", trim: "#7a3558", moustache: k % 3 === 1 ? "#1f1b1a" : "" });
  const plate = (x, y, full = true) => `<g transform="translate(${x} ${y})"><ellipse rx="20" ry="7" fill="#eef1f5" stroke="#8793a0" stroke-width="2"/>${full ? `<circle cx="-8" cy="-6" r="6" fill="#e8a33d"/><circle cx="6" cy="-6" r="6" fill="#e8a33d"/><circle cx="-1" cy="-13" r="6" fill="#f0b552"/>` : ""}</g>`;
  window.LabFilm.films["sc-s3-c3"] = { title: "One joke for five million doors", cast: { ...T },
    scenes: [
      { name: "The stage", draw: (d) => `<rect width="640" height="400" fill="#7a3430"/><g stroke="#5f2623" stroke-width="16">${Array.from({ length: 12 }, (_, k) => `<path d="M${22 + k * 54} 0V330"/>`).join("")}</g><path d="M0 330H640V400H0Z" fill="#8a5b3f"/><ellipse cx="320" cy="260" rx="150" ry="120" fill="#ffd98a" opacity=".22"/>
          ${comic(d, "com", 320, 300, 1.15)}
          ${d.g("bells", 0, 0, bell(90, 190) + bell(550, 190) + bell(150, 280) + bell(490, 280), { c: "h" })}
          ${d.title("One joke", "for five million doors", 66)}${d.sign("five", 320, 366, "5 million doorbells", { fill: "#ffd54a", size: 22 })}`,
        lines: [
          { say: "She tells one little joke. Then five million doorbells ring.", cap: "She tells one little joke. Then 5 million doorbells ring.", gap: 0.9, do: (s) => { s.show("bells", "five"); s.cam(320, 205, 1.03); } },
        ] },
      { name: "Friday evening", draw: (d) => `${wall("#efe6da", "#cdb89d")}
          <path d="M54 130V300" stroke="#39434f" stroke-width="5"/><path d="M28 134L40 96H68L80 134Z" fill="#e8a33d"/>
          <rect x="72" y="230" width="272" height="110" rx="24" fill="#94485f"/>
          ${ma(d, "ma", 140, 272, 1.1)}${d.who("kalyani", 272, 272, 1.1)}<g transform="translate(316 308) rotate(8)"><rect x="-13" y="-22" width="26" height="42" rx="5" fill="#23282f"/><rect x="-9" y="-17" width="18" height="30" rx="2" fill="#dcecf8"/></g>
          <rect x="64" y="318" width="288" height="44" rx="14" fill="#7d3a50"/>
          <rect x="398" y="322" width="204" height="56" rx="6" fill="#8a5b3f"/><rect x="392" y="140" width="216" height="180" rx="12" fill="#2b2f36"/><rect x="402" y="150" width="196" height="160" rx="4" fill="#7a3430"/>${comic(d, "tvc", 500, 268, 0.6)}<path d="M402 290H598V310H402Z" fill="#8a5b3f"/>
          ${d.g("logo", 500, 172, `<rect x="-62" y="-18" width="124" height="36" rx="8" fill="#ffd54a"/>${d.text(0, 8, "Sangam", { size: 23, w: 800 })}`, { c: "h" })}
          ${card(d, "post", 500, 230, "h", "")}
          ${d.phone("big", 140, 80, `<circle cy="-20" r="20" fill="none" stroke="#c9d3dd" stroke-width="7"/><path d="M0 -40a20 20 0 0 1 20 20" stroke="#3b6ea5" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-30 30h60M-30 48h40" stroke="#dde4ec" stroke-width="7"/>`, { s: 0.7, c: "h" })}`,
        lines: [
          { say: "A comedian is on national TV. She posts from behind the stage.", gap: 0.5, do: (s) => { s.cam(440, 190, 1.2); s.show("post"); s.move("post", -90, -150); } },
          { by: "kalyani", say: "Five million fans follow her with us. Our logo will be on TV!", cap: "5 million fans follow her with us. Our logo will be on TV!", gap: 0.6, do: (s) => { s.cam(320, 200, 1.06); s.hide("post"); s.show("logo"); } },
          { say: "Then Kalyani's mother holds up her phone. No posts. No likes. Nothing.", gap: 0.9, do: (s) => { s.cam(300, 190, 1.1); s.show("big"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${city()}${board(d, "bd", 320, 66, 61)}
          ${d.who("keerthi", 108, 266, 1.15)}${d.who("ramesh", 532, 266, 1.15)}${d.table()}${duck(d, "duck", 320, 326, 0.62)}${d.cups(200, 420)}
          ${d.g("scr", 320, 180, `<rect x="-106" y="-52" width="212" height="104" rx="9" fill="#20303f" stroke="#8d99a6" stroke-width="5"/>${d.text(0, 12, "31% fail", { size: 34, w: 800, fill: "#ffb7a8" })}`, { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="182" y="120" width="276" height="140" rx="12" fill="#101830"/>${d.bars("b", 200, 148, 240, [["Normal", 38, "38,000", "#8fc1ff"], ["Tonight", 46, "46,000", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${card(d, "post", 320, 362)}`,
        lines: [
          { by: "keerthi", say: "Every third page fails. Sixty-one good days, and now this.", cap: "31% of the feeds fail. 61 good days, and now this.", gap: 0.7, do: (s) => { s.cam(280, 200, 1.08); s.show("scr"); } },
          { say: "There are only a few more visitors than on a normal evening.", cap: "Only a few more visitors: 38,000 to 46,000 requests a second.", gap: 0.6, do: (s) => { s.cam(); s.hide("scr"); s.show("cmp"); } },
          { say: "So how can one joke stop everything?", gap: 1, do: (s) => { s.hide("cmp"); s.show("post"); s.cam(320, 300, 1.5); } },
        ] },
      { name: "How a post reaches you", draw: (d) => d.system(boxes(), WIRES, `${d.sign("door", 320, 340, "300 places", { c: "", fill: "#ffd54a", size: 21 })}
          ${d.g("many", 548, 160, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<rect x="${-50 + (k % 3) * 36}" y="${-30 + Math.floor(k / 3) * 24}" width="28" height="18" rx="3" fill="#fffdf6"/>`).join(""), { c: "h" })}`),
        lines: [
          { say: "Somebody writes a post. Workers carry it into the feed of every follower.", gap: 0.5, do: (s) => { s.send([[92, 70], [244, 70], [396, 70], [548, 70]], { t: "post", wait: 200, ms: 700 }); s.show("many"); } },
          { say: "To find the followers, they ask the database.", gap: 0.4, do: (s) => s.send([[396, 70], [320, 246]], { t: "who follows?", fill: "#ffc98f", wait: 300, ms: 1500 }) },
          { say: "The website asks there too. Everybody uses the same door.", gap: 0.7, do: (s) => { s.send([[244, 70], [320, 246]], { t: "page", fill: "#c9e4ff", wait: 300, ms: 1500 }); s.move("door", 0, 0, 1.2); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(d.room("#efe6da", "#cdb89d"), ["ramesh", "kishore", "lalita", "keerthi"], { tea: false, extra: `
          ${d.cups(160, 318, 468)}
          ${d.laptop("lap", 112, 346, d.text(0, -6, "One post,", { size: 24, w: 800, fill: "#fff" }) + d.text(0, 24, "very busy", { size: 24, w: 800, fill: "#ffd54a" }), { s: 0.75, c: "h" })}
          ${d.g("napkin", 396, 340, `<path d="M-90 -48L88 -52L92 46L-86 50Z" fill="#fffdf6" stroke="#d8cfc0" stroke-width="2"/><g fill="none" stroke="#3b6ea5" stroke-width="3"><circle cx="-48" cy="-2" r="33"/><circle cx="36" cy="-2" r="44"/></g>${d.text(-48, 3, "Her post", { size: 15, w: 800 })}${d.text(36, 4, "Waiting", { size: 19, w: 800, fill: "#b4432f" })}`, { c: "h" })}
          ${d.sign("places", 548, 350, "300 places", { fill: "#ffd54a", size: 22 })}` })}
          ${d.g("seats", 0, 0, `${d.room("#efe6da", "#cdb89d")}${d.who("kishore", 110, 300, 1.3)}<rect x="232" y="132" width="346" height="186" rx="10" fill="#fffdf6" stroke="#8d99a6" stroke-width="5"/>${Array.from({ length: 300 }, (_, k) => `<rect x="${245 + (k % 20) * 16}" y="${139 + Math.floor(k / 20) * 11.5}" width="12" height="8.5" rx="2" fill="${k >= 291 && k < 298 ? "#3b7dd8" : k >= 298 ? "#dfe4ea" : "#ee9a3a"}"/>`).join("")}
            ${d.sign("w291", 320, 356, "Workers 291", { c: "", fill: "#ee9a3a", size: 22 })}${d.sign("w7", 496, 356, "Website 7", { c: "", fill: "#3b7dd8", ink: "#fff", size: 22 })}`, { c: "h" })}`,
        lines: [
          { by: "ramesh", say: "Is it her post? Everybody reads the same one.", gap: 0.5, do: (s) => { s.cam(230, 240, 1.25); s.show("lap"); } },
          { by: "lalita", say: "That's loud, but it's the smaller part. Most pages wait for the database.", gap: 0.6, do: (s) => { s.cam(320, 230, 1.04); s.show("napkin"); } },
          { by: "keerthi", say: "Who has the three hundred places?", cap: "Who has the 300 places?", gap: 0.8, do: (s) => { s.cam(440, 240, 1.3); s.hide("napkin", "lap"); s.show("places"); } },
          { by: "kishore", say: "The workers have two hundred and ninety-one. The website has seven.", cap: "The workers have 291. The website has 7.", gap: 1, do: (s) => { s.cam(); s.hide("lap", "napkin", "places"); s.show("seats"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 16, "21:16, and the logo is on TV at 21:30"),
        lines: [
          { say: "Now you. The workers block the door. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send even more workers" },
            { l: "B", t: "Give the database a wider door" },
            { l: "C", t: "Stop carrying posts for very big authors" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "They'd only stand in the same queue. There are already two thousand four hundred. C is better: stop the biggest job first.", cap: "They'd only stand in the same queue. There are already 2,400. C is better: stop the biggest job first." },
            B: "But the database itself is full. More people inside only makes it slower. C is better: stop the biggest job first.",
            C: "Good choice! Her fans miss her joke for a few minutes. But everybody else has their app back." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f6dfc0"/><path d="M0 0H640V52Q600 80 560 52Q520 80 480 52Q440 80 400 52Q360 80 320 52Q280 80 240 52Q200 80 160 52Q120 80 80 52Q40 80 0 52Z" fill="#b5485a"/><path d="M0 70Q160 112 320 80Q480 112 640 70" stroke="#7a4b2a" stroke-width="2" fill="none"/>${Array.from({ length: 13 }, (_, k) => `<circle class="fl-lamp" style="--d:${k * 0.3}s" cx="${20 + k * 50}" cy="${87 + (k % 3) * 4}" r="5" fill="#ffc531"/>`).join("")}
          <path d="M0 326H640V400H0Z" fill="#b98a5c"/><rect y="120" width="250" height="206" fill="#d9c3a0"/>
          ${d.g("pot", 66, 300, `<path d="M-50 -60H50Q52 30 0 30Q-52 30 -50 -60Z" fill="#8d99a6"/><ellipse cy="-60" rx="54" ry="12" fill="#aab6c2"/><path d="M-40 -64Q0 -100 40 -64Z" fill="#fffdf6"/>`, { c: "h" })}
          <rect x="250" y="120" width="44" height="206" fill="#5f3820"/><rect x="242" y="108" width="60" height="16" fill="#7a4b2a"/>
          ${d.g("w0", 112, 280, small(d, "p0", 0, 0, 0.6, 0) + plate(26, 8), { c: "slow" })}
          ${[[210, 242], [190, 300], [262, 240], [258, 306], [152, 262]].map(([x, y], k) => d.g("w" + (k + 1), x - 90, y, small(d, "p" + (k + 1), 0, 0, 0.55, k + 1) + plate(22, 6), { c: "h slow" })).join("")}
          ${[[402, 240, 0], [560, 240, 1]].map(([x, y, k]) => `${d.person("g" + k, x, y + 30, { s: 0.7, style: k ? "long" : "knot", cloth: k ? "#2f7f7c" : "#7d5a94", shawl: "#f0c75e" })}<ellipse cx="${x}" cy="320" rx="62" ry="22" fill="#fffaf0"/><path d="M${x} 340v40" stroke="#7a4b2a" stroke-width="10"/>`).join("")}
          ${d.g("empties", 0, 0, plate(402, 318, false) + plate(560, 318, false), { c: "h" })}
          ${d.rule("Small posts: carry them.", "Big posts: let people fetch them.")}`,
        lines: [
          { say: "Think of a wedding. Waiters bring sweets to every table. That works for fifty guests.", gap: 0.5, do: (s) => s.move("w0", 214, 30) },
          { say: "Now five thousand come, and all the waiters stand in one kitchen door.", cap: "Now 5,000 come, and all the waiters stand in one kitchen door.", gap: 0.6, do: (s) => { s.move("w0", 120, -6); s.show("w1", "w2", "w3", "w4", "w5"); [1, 2, 3, 4, 5].forEach((k) => s.move("w" + k, 90, 0)); } },
          { say: "Nobody gets sweets. And nobody gets dinner.", gap: 0.8, do: (s) => { s.show("empties", "pot"); } },
          { say: "Small posts, carry them. Big posts, let people fetch them.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({ star: [1, 2.3, "Star list", "⭐", { fill: "#ffd54a", c: "h" }] }), [...WIRES, "star>feeds"], `
          ${d.sign("web", 150, 312, "🚪 Website", { c: "", fill: "#3b7dd8", ink: "#fff", size: 21 })}${d.sign("wrk", 490, 312, "🚪 Workers", { c: "", fill: "#ee9a3a", size: 21 })}${d.lamp("free", 246, 312, true, 10).replace('class=""', 'class="h"')}
          ${d.sign("once", 92, 240, "1 time", { size: 20 })}${d.sign("price", 470, 150, "The price: 2 places to look", { size: 19 })}${d.then("Before: 5 million writes", "Now: 1 write", 370)}`),
        lines: [
          { say: "Now a star's post is written down once, in one list.", gap: 0.5, do: (s) => { s.show("star", "once"); s.send([[92, 70], [92, 184]], { t: "post", wait: 500, ms: 1400 }); } },
          { say: "When you open your feed, the app fetches it from there.", gap: 0.4, do: (s) => s.send([[92, 184], [548, 70]], { t: "post", wait: 300, ms: 1600 }) },
          { say: "And the workers get their own small door.", gap: 0.5, do: (s) => { s.move("wrk", 0, 0, 0.82); s.show("free"); } },
          { say: "The price: every feed now has to look in two places.", gap: 0.5, do: (s) => { s.hide("once"); s.show("price"); s.send([[396, 70], [548, 70]], { t: "1", ms: 1400 }); s.send([[92, 184], [548, 70]], { t: "2", ms: 1400, wait: 600 }); } },
          { say: "In the test, a star with six million fans posts. Nobody has to wait.", cap: "In the test, a star with 6 million fans posts. 1 write. Nobody has to wait.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "What does one post cost?", ["Every kind of work: its own door."], "Popularity is not an answer.", `
          ${ma(d, "ma", 72, 262, 0.95, "h")}
          <rect x="22" y="290" width="170" height="80" rx="6" fill="#7a4b2a"/><ellipse cx="128" cy="288" rx="46" ry="11" fill="#c9d3dd"/>${[[108, 280], [128, 281], [148, 280], [118, 265], [138, 265]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#e8a33d"/>`).join("")}
          <g transform="translate(160 150) scale(.8)">${bell(0, 0)}</g>${d.g("sweet", 128, 250, `<circle r="10" fill="#f0b552"/>`, { c: "slow" })}`),
        lines: [
          { by: "lalita", say: "Ask what one post costs, before a star writes it.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "keerthi", say: "And never let one job take every door.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "kalyani", say: "Ma asked why we were down. I said \"popularity\". She said that's not an answer.", gap: 0.9, do: (s) => { s.show("l3", "ma"); s.move("sweet", -20, 26); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 200, 1.03) },
        ] },
    ] };
})();
