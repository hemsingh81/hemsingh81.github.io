/* The film of Chapter 3 of The Scale Chronicles: midnight diyas */
(() => {
  const T = window.LabFilm.team;
  const wall = (d, extra = "") => d.room("#efe6da", "#cdb89d", { extra });
  const office = (d, extra = "") => d.room("#efe6da", "#cdb89d", { sky: "#1c2140", extra });
  const diya = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-15 0Q0 18 15 0Q0 5 -15 0Z" fill="#b7633f"/><path d="M0 -20C9 -10 7 -1 0 0C-7 -1 -9 -10 0 -20Z" fill="#f2bd3b" class="fl-lamp"/></g>`;
  const tray = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-112 6H112L100 24H-100Z" fill="#8a5a35"/>${[-90, -60, -30, 0, 30, 60, 90].map((a) => diya(a, -2)).join("")}</g>`;
  const cables = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-44 14C-30 -22 -8 26 8 -6S36 -16 44 10" stroke="#2c3947" stroke-width="7" fill="none"/><path d="M-40 -2C-20 24 14 -20 40 18" stroke="#5f8fb5" stroke-width="7" fill="none"/></g>`;
  const lampPic = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 26H22L16 36H-16Z M-5 4H5V26H-5Z M-28 -6Q0 22 28 -6Z" fill="#c9942e"/><path d="M0 -36C11 -24 9 -12 0 -8C-9 -12 -11 -24 0 -36Z" fill="#f2bd3b"/></g>`;
  const sheet = (d, x, y, t) => `<g transform="translate(${x} ${y})"><rect x="-80" y="-24" width="160" height="48" rx="5" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 7, t, { size: 19, w: 800 })}</g>`;
  const person = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-20 34C-20 6 -12 -2 0 -2S20 6 20 34Z" fill="${c}"/><circle cy="-14" r="13" fill="#b97a4b"/></g>`;
  const plate = (x, y, full = true) => `<ellipse cx="${x}" cy="${y + 8}" rx="44" ry="12" fill="#fffaf0" stroke="#c9b99a" stroke-width="2"/>${full ? [[-20, 2], [0, 6], [20, 2], [-10, -10], [10, -10]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="11" fill="#e9a53a"/>`).join("") : ""}`;
  const four = (d) => `${d.who("shyam", 92, 262, 1.1)}${d.who("ajay", 244, 262, 1.1)}${d.who("prabhu", 396, 262, 1.1)}${d.who("bhavani", 548, 262, 1.1)}${d.table()}`;
  const glass = (x, y) => `<path d="M${x - 20} ${y}H${x + 20}L${x + 15} ${y + 48}H${x - 15}Z" fill="#fff" stroke="#8fb0c8" stroke-width="3"/><path d="M${x - 18} ${y + 4}H${x + 18}L${x + 14} ${y + 45}H${x - 14}Z" fill="#8fd0e8"/>`;

  window.LabFilm.films["sc-s1-c3"] = { title: "Midnight diyas", cast: { ...T },
    scenes: [
      { name: "The lamps", draw: (d) => `<rect width="640" height="400" fill="#2a3358"/><rect x="60" y="40" width="520" height="236" rx="8" fill="#141a34" stroke="#8a5a35" stroke-width="10"/>${Array.from({ length: 22 }, (_, k) => `<circle cx="${90 + (k * 97) % 460}" cy="${130 + (k * 53) % 120}" r="3" fill="#ffe9b0" class="fl-lamp" style="--d:${k * 0.21}s"/>`).join("")}<path d="M320 40V276" stroke="#8a5a35" stroke-width="6"/><rect x="30" y="276" width="580" height="24" rx="6" fill="#a8743f"/>${tray(280, 248, 1.4)}${cables(512, 258)}`,
        lines: [
          { say: "Seven little lamps for luck. And a sale that needs more than luck.", gap: 0.8, do: (s) => s.cam(330, 240, 1.2) },
        ] },
      { name: "Five to midnight", draw: (d) => `${office(d)}${d.wallClock(66, 62, 11, 55)}
          <rect x="120" y="128" width="200" height="12" rx="4" fill="#8a5a35"/>${d.g("tray", 244, 108, tray(0, 0, 0.6) + "", { c: "slow" })}${cables(318, 112)}
          ${d.g("team", 0, 0, d.who("shyam", 120, 262, 1.2) + d.who("prabhu", 360, 262, 1.2) + d.who("bhavani", 536, 262, 1.2) + d.table())}${d.g("glass", 420, 330, glass(0, 0), { c: "h" })}
          ${d.laptop("lap", 130, 334, `${lampPic(0, -14, 0.9)}${d.text(0, 46, "Only 99 rupees", { size: 24, w: 800, fill: "#ffd54a" })}`, { s: 0.75 })}
          ${d.g("phones", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${508 + (k % 4) * 21}" y="${40 + Math.floor(k / 4) * 34}" width="9" height="16" rx="2" fill="#ffe9b0" class="fl-lamp" style="--d:${k * 0.2}s"/>`).join(""), { c: "h" })}
          ${d.g("err", 0, 0, `<rect width="640" height="400" fill="#2a3358"/>${d.laptop("lap2", 320, 160, d.text(0, 8, "Please try again", { size: 22, w: 800, fill: "#fff" }), { s: 1.4 })}${[190, 320, 450].map((x, k) => `<rect x="${x - 40}" y="300" width="80" height="80" rx="6" fill="${k === 2 ? "#8a909c" : "#fff"}"/><path d="M${x - 24} 320h48M${x - 24} 338h48M${x - 24} 356h30" stroke="#8fa0b8" stroke-width="6"/>`).join("")}`, { c: "h" })}`,
        lines: [
          { say: "It's Haat's first big Diwali sale. Ten thousand sets of brass lamps cost only ninety-nine rupees.", cap: "Haat's first big Diwali sale. 10,000 sets of brass lamps cost only 99 rupees.", gap: 0.5, do: (s) => s.cam(150, 300, 1.5) },
          { by: "bhavani", say: "Who put the lamps next to the cables again?", gap: 0.8, do: (s) => { s.cam(380, 160, 1.25); s.move("tray", -68, 0); } },
          { by: "prabhu", say: "I'm drinking water tonight. That means I'm worried.", gap: 0.8, do: (s) => { s.show("glass"); s.hide("lap"); s.cam(390, 250, 1.4); } },
          { say: "The advert is on TV. At midnight, two hundred and ten thousand people come.", cap: "The advert is on TV. At midnight, 210,000 people come.", gap: 0.6, do: (s) => { s.cam(); s.show("phones", "lap"); } },
          { say: "And then almost one page in three doesn't open.", gap: 1, do: (s) => { s.show("err"); s.hide("team", "lap", "glass", "phones"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#24304f"/>${d.drum("db", 96, 130, "Database")}
          ${[0, 1, 2, 3].map((k) => d.node("a" + k, 230 + k * 108, 60, "App", { w: 92 })).join("")}
          ${d.g("more", 0, 0, [4, 5, 6, 7, 8, 9, 10, 11].map((k) => d.node("a" + k, 230 + (k % 4) * 108, 60 + Math.floor(k / 4) * 66, "App", { w: 92 })).join(""), { c: "h" })}
          ${d.g("climb", 0, 0, `<path d="M70 384C200 380 320 372 420 350S540 316 580 300" stroke="#f2bd6b" stroke-width="6" fill="none"/>${d.text(170, 362, "Pages that fail", { size: 20, w: 800, fill: "#f2bd6b" })}`, { c: "h" })}
          ${d.bars("work", 60, 260, 420, [["Places taken", 1000, "1,000", "#8fc1ff"], ["Really working", 24, "24", "#ffd54a"]])}
          ${d.g("q", 100, 232, d.text(0, 0, "?", { size: 72, w: 800, fill: "#fff" }), { c: "h" })}`,
        lines: [
          { say: "The system adds more and more copies of the app. But it gets worse.", gap: 0.6, do: (s) => s.show("more", "climb") },
          { say: "The database has one thousand places. All are taken. But only twenty-four do real work.", cap: "The database has 1,000 places. All are taken. But only 24 do real work.", gap: 1, do: (s) => { s.hide("climb"); s.show("work", "q"); } },
        ] },
      { name: "How the shop works", draw: (d) => d.system({ buyers: [1, 1, "Buyers", "🧑", { c: "h" }], app: [2, 1, "App", "📱", { c: "h" }], mem: [4, 1, "Quick memory", "⚡", { c: "h", w: 172 }], db: [2, 3, "Database", "", { drum: true, c: "h" }], lamp: [4, 3, "Lamp stock", "🪔", { c: "h" }] }, ["buyers>app", "app>mem", "app>db", "db>lamp"],
          `${d.sign("places", 92, 246, "1,000 places", { size: 20 })}${d.g("sh", 540, 330, sheet(d, 0, 0, "Lamps: 10,000"), { c: "h" })}`),
        lines: [
          { say: "A buyer opens a page. The app looks into its quick memory first.", gap: 0.5, do: (s) => { s.show("buyers", "app", "mem"); s.send([[92, 70], [244, 70], [548, 70]], { t: "page?", ms: 1500, wait: 600 }); s.send([[548, 70], [244, 70]], { t: "here!", wait: 2300 }); } },
          { say: "If nothing is there, it asks the database. For that, it needs a place.", gap: 0.5, do: (s) => { s.show("db", "places"); s.go("app", "db", { t: "page?", wait: 600 }); } },
          { say: "And the cheap lamps? Their number stands in one single row.", gap: 0.8, do: (s) => { s.show("lamp", "sh"); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${office(d)}
          <rect x="120" y="128" width="200" height="12" rx="4" fill="#8a5a35"/>${tray(204, 108, 0.6)}${cables(302, 112)}${four(d)}
          ${d.phone("ph", 92, 340, d.text(0, 6, "Attack?", { size: 20, w: 800, fill: "#b0503a" }), { s: 0.6, c: "h" })}
          ${d.laptop("lb", 510, 340, [0, 1, 2, 3].map((k) => `<rect x="${-80 + k * 46}" y="-36" width="24" height="42" rx="4" fill="#eef4fa"/>${d.text(-68 + k * 46, -10, "🙂", { size: 16 })}`).join(""), { s: 0.6, c: "h" })}
          ${d.g("nb", 244, 346, `<rect x="-38" y="-30" width="76" height="60" rx="4" fill="#fffdf6" stroke="#35617f" stroke-width="3"/><path d="M-24 -12H24M-24 2H24M-24 16H8" stroke="#8a9bb0" stroke-width="4"/>`, { c: "h" })}
          ${d.g("shelf", 440, 66, `<path d="M-90 26H90" stroke="#8a5a35" stroke-width="10"/><path d="M-60 26v14M60 26v14" stroke="#8a5a35" stroke-width="6"/>${d.text(0, -2, "Emptied at 00:00", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("full", 396, 320, glass(0, 0) + `<path d="M-20 0q-8 2 -9 22M20 0q8 2 9 22" stroke="#5fb8d8" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M0 -44V0" stroke="#5fb8d8" stroke-width="8"/>`, { c: "h" })}`,
        lines: [
          { by: "shyam", say: "Is this an attack? The internet says it's an attack!", gap: 0.8, do: (s) => { s.show("ph"); s.cam(160, 250, 1.3); } },
          { by: "bhavani", say: "No, Rajesh. These are real people. They saw your advert.", gap: 0.8, do: (s) => { s.hide("ph"); s.show("lb"); s.cam(470, 250, 1.3); } },
          { by: "ajay", say: "Is the quick memory broken?", gap: 0.6, do: (s) => { s.hide("lb"); s.show("nb"); s.cam(250, 260, 1.3); } },
          { by: "bhavani", say: "It answers very fast. But somebody emptied it at midnight. Our own price job.", gap: 0.8, do: (s) => { s.hide("nb"); s.show("shelf"); s.cam(470, 160, 1.3); } },
          { by: "prabhu", say: "And each new app copy wants thirty-two places. We're pouring water into a full glass.", cap: "And each new app copy wants 32 places. We're pouring water into a full glass.", gap: 1, do: (s) => { s.hide("shelf"); s.show("full"); s.cam(396, 260, 1.5); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(0, 4, "00:04, and the advert comes again at 00:15"),
        lines: [
          { say: "Now you. The database is full, and new people keep coming. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Fewer app copies, and one helper who shares the places" },
            { l: "B", t: "Even more copies of the app" },
            { l: "C", t: "A faster disk for the database" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: { say: "Good choice! The helper gives a place only to somebody who works right now. Two minutes later, there are fewer errors.", cap: "Good choice! The helper gives a place only to somebody who works right now. 2 minutes later, there are fewer errors." },
            B: { say: "Each copy takes thirty-two more places, and there are none. A is better: fewer copies, and a helper who shares the places.", cap: "Each copy takes 32 more places, and there are none. A is better: fewer copies, and a helper who shares the places." },
            C: { say: "Today the lamp row allows two hundred and fifty sales a second. Then it would be three hundred and thirty-three. That's not enough. A is better: share the places.", cap: "The lamp row would go from 250 to 333 sales a second. That's not enough. A is better: share the places." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#2a3358"/><path d="M0 90L320 20L640 90Z" fill="#c2784a"/><rect y="90" width="640" height="310" fill="#e8cfa6"/><path d="M0 300H640V400H0Z" fill="#c9a17e"/>
          ${d.g("door", 56, 190, `<rect x="-40" y="-60" width="80" height="150" rx="36" fill="#7a4b2a"/>`)}${d.sign("kit", 66, 108, "Kitchen", { size: 20 })}
          ${d.g("helper", 320, 196, `${person(0, 0, 1.7, "#e2703a")}`)}<rect x="260" y="250" width="120" height="66" rx="6" fill="#8a5a35"/>
          ${d.g("p1", 130, 260, plate(0, 0))}${d.g("e1", 130, 260, plate(0, 0, false), { c: "h" })}${d.g("p2", 200, 312, plate(0, 0))}${d.g("e2", 200, 312, plate(0, 0, false), { c: "h" })}${plate(320, 248)}
          ${d.g("queue", 0, 0, [0, 1, 2, 3].map((k) => d.g("q" + k, 420 + k * 56, 270, `${person(0, 0, 1.2, ["#3d6f8e", "#4f7a55", "#7d5a94", "#94485f"][k])}<circle cx="20" cy="8" r="9" fill="#ffd54a" class="fl-lamp"/>`, { c: "slow" })).join(""))}
          ${d.sign("ls", 320, 128, "Lamp stock", { size: 24 })}
          ${d.g("panel", 280, 92, `<rect x="-216" y="-74" width="432" height="148" rx="14" fill="#2a3358"/>`, { c: "h" })}
          ${d.bars("can", 80, 40, 400, [["They want, a second", 1500, "1,500", "#8fc1ff"], ["He can serve", 250, "250", "#ffd54a"]], { ink: "#fff" })}
          ${d.g("fam", 586, 352, `${person(-24, 0, 1, "#2f7f7c")}${person(20, 10, 0.75, "#b0812f")}<rect x="-12" y="14" width="20" height="24" rx="3" fill="#b0503a"/>`, { c: "h" })}
          ${d.rule("Never empty all the plates.", "And never have only one.")}`,
        lines: [
          { say: "Think of a sweets counter. At midnight, somebody takes all the full plates away.", gap: 0.6, do: (s) => { s.hide("p1", "p2"); s.show("e1", "e2"); } },
          { say: "Everybody runs to the kitchen at once. That's the empty quick memory.", gap: 0.8, do: (s) => { s.show("kit"); [0, 1, 2, 3].forEach((k) => s.move("q" + k, -340, 0)); } },
          { say: "And the best laddoos lie on one plate. One helper gives them out, one by one.", gap: 0.6, do: (s) => { s.hide("kit"); [0, 1, 2, 3].forEach((k) => s.move("q" + k, 0, 0)); s.show("ls"); s.cam(320, 210, 1.4); } },
          { say: "Fifteen hundred people a second want them. He can serve about two hundred and fifty.", cap: "1,500 people a second want them. He can serve about 250.", gap: 0.8, do: (s) => { s.cam(); s.hide("ls"); s.show("panel", "can"); } },
          { say: "Everyone who waits keeps a place. So nobody else can come in.", gap: 0.8, do: (s) => { s.hide("can", "panel"); s.show("fam"); } },
          { say: "Never empty all the plates. And never have only one.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ buyers: [1, 1, "Buyers", "🧑"], wait: [2, 1, "Waiting room", "🎟️", { w: 172 }], app: [3, 1, "App", "📱"], mem: [4, 1, "Quick memory", "⚡", { fill: "#ffd54a", w: 172 }], db: [3, 3, "Database", "", { drum: true }] }, ["buyers>wait", "wait>app", "app>mem", "app>db"], `
          ${d.g("old", 548, 134, sheet(d, 0, 0, "old page"))}${d.g("new", 548, 134, sheet(d, 0, 0, "new page"), { c: "h" })}
          ${d.g("plates", 540, 246, Array.from({ length: 16 }, (_, k) => `<rect x="${-58 + (k % 4) * 30}" y="${-58 + Math.floor(k / 4) * 30}" width="24" height="24" rx="5" fill="#e9a53a"/>`).join("") + d.text(0, 82, "16 plates", { size: 19, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.g("tk", 0, 0, [0, 1, 2].map((k) => d.g("t" + k, 190 + k * 54, 130, `<rect x="-24" y="-12" width="48" height="24" rx="4" fill="#ffe3b8" stroke="#a96b22" stroke-width="2"/>`, { c: "slow" })).join(""), { c: "h" })}
          ${d.sign("price", 130, 254, ["The price:", "waiting and counting"], { size: 18 })}
          ${d.then("Before: 250 a second", "Now: up to 4,000 a second", 362)}${d.sign("zero", 196, 254, "Sold too many: 0", { size: 20 })}`),
        lines: [
          { say: "Now old pages stay until the new ones are ready. Only one request makes the new page.", gap: 0.6, do: (s) => { s.send([[396, 246], [548, 134]], { t: "new page", ms: 1500 }); s.hide("old"); s.show("new"); } },
          { say: "The lamps lie on sixteen plates. Buyers for them wait outside with a ticket.", cap: "The lamps lie on 16 plates. Buyers for them wait outside with a ticket.", gap: 0.6, do: (s) => { s.show("plates", "tk"); [0, 1, 2].forEach((k) => s.move("t" + k, 54, 0)); } },
          { say: "The price: some people wait, and sixteen plates are harder to count.", cap: "The price: some people wait, and 16 plates are harder to count.", gap: 0.8, do: (s) => { s.hide("tk"); s.show("price"); } },
          { say: "In the test, ten thousand lamps are gone in three and a half seconds. Not one too many.", cap: "In the test, 10,000 lamps are gone in 3.4 seconds. Not one too many.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after", "zero"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "More app copies can make it worse.", "Count the places first.", "And share the busy row.", `${cables(150, 306)}${d.g("tray", 104, 250, tray(0, 0, 0.7), { c: "slow" })}${d.g("hand", 168, 250, `<path d="M22 34L2 6" stroke="#2f7f7c" stroke-width="20" stroke-linecap="round"/><circle r="12" fill="#b97a4b"/>`, { c: "h slow" })}`),
        lines: [
          { by: "prabhu", say: "More app copies can make it worse.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "So count the places first. And share the busy row.", gap: 1.1, do: (s) => s.show("l2", "l3") },
          { by: "bhavani", say: "The lamps are lit. And tonight, they stay away from my cables.", gap: 0.8, do: (s) => { s.show("hand"); s.move("tray", -4, -110); s.move("hand", -4, -110); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
