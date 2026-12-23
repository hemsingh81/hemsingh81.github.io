/* War story film: the elephant at the small gate (the 6,800 invisible invoices) */
(() => {
  const T = window.LabFilm.team;
  const TRIO = ["raghunandan", "jyotsna", "phoolchand"];
  // an elephant that looks to the right; 0 0 is on the ground under its middle
  const elephant = (body = "#9aa6b2", dark = "#7f8c99") => `
    <path d="M-92 -96q-30 8 -26 52" stroke="${dark}" stroke-width="8" fill="none" stroke-linecap="round"/>
    <g fill="${dark}"><rect x="-72" y="-60" width="30" height="60" rx="10"/><rect x="8" y="-60" width="30" height="60" rx="10"/></g>
    <ellipse cx="-20" cy="-92" rx="84" ry="62" fill="${body}"/>
    <g fill="${body}"><rect x="-48" y="-62" width="32" height="62" rx="10"/><rect x="32" y="-62" width="32" height="62" rx="10"/></g>
    <path d="M92 -104C122 -78 104 -30 126 -20Q140 -18 142 -32" stroke="${body}" stroke-width="22" fill="none" stroke-linecap="round"/>
    <circle cx="62" cy="-116" r="46" fill="${body}"/>
    <path d="M52 -154C2 -176 -6 -76 46 -74C66 -82 70 -130 52 -154Z" fill="${dark}"/><path d="M42 -140C18 -146 14 -98 42 -90C52 -100 54 -126 42 -140Z" fill="#c9a0a8"/>
    <circle cx="82" cy="-126" r="6" fill="#fff"/><circle cx="84" cy="-125" r="3.5" fill="#1d1a19"/><path d="M70 -143q12 -7 24 0" stroke="#3a434d" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M86 -88q12 8 14 18" stroke="#fff6dd" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  const milkcan = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-14 0V-28Q-14 -36 -7 -40V-48H7V-40Q14 -36 14 -28V0Z" fill="#cfd6de" stroke="#6b7682" stroke-width="2.5"/><path d="M-10 -52H10" stroke="#6b7682" stroke-width="5" stroke-linecap="round"/></g>`;
  const milkman = (d, id, x, y, s, c = "") => d.g(id, x, y, `${d.person(id + "m", 0, -62, { style: "cap", hair: "#c0453a", moustache: "#2a211d", cloth: "#f3efe2", skin: "#a96b3d", s: 0.8 })}<path d="M-28 -12h56V0h-56z" fill="#8a5a35"/>${milkcan(-38, 0)}${milkcan(38, 0)}`, { s, c });
  const stones = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#b8a68a"/>${Array.from({ length: Math.floor(h / 30) }, (_, k) => `<path d="M${x} ${y + 30 + k * 30}h${w}" stroke="#8c7a60" stroke-width="3"/>`).join("")}`;
  const lane = `<rect width="640" height="400" fill="#bfe0f2"/><circle cx="584" cy="170" r="30" fill="#ffd76a"/><path d="M0 300H640V400H0Z" fill="#e3c48d"/><path d="M0 344Q320 326 640 350" stroke="#cfae74" stroke-width="10" fill="none"/>`;
  // a pale paper, like a scan
  const scan = (x, y, o = 0.62) => `<g transform="translate(${x} ${y})" opacity="${o}"><rect x="-44" y="-9" width="88" height="17" rx="2" fill="#fff" stroke="#7f8c99" stroke-width="1.5"/><path d="M-32 -1h38M14 -1h18" stroke="#a9b2bd" stroke-width="3"/></g>`;
  // the pile: rounded like the back of an elephant; 0 0 is its bottom middle
  const pile = `${[5, 5, 5, 4, 4, 4, 3, 3, 2, 2, 1].map((n, r) => Array.from({ length: n }, (_, k) => scan((k - (n - 1) / 2) * 46 + (r % 2 ? 6 : -6), -10 - r * 17)).join("")).join("")}`;
  const office = (d, dark) => `${d.room(dark ? "#4a4470" : "#e8ecdf", dark ? "#3a3357" : "#c6b99a", { sky: "" })}<rect x="30" y="30" width="112" height="96" rx="6" fill="${dark ? "#2a2350" : "#bfe0f2"}" stroke="#7a4b2a" stroke-width="7"/><path d="M86 30v96M30 78h112" stroke="#7a4b2a" stroke-width="4"/>${dark ? '<circle cx="62" cy="54" r="13" fill="#ffe9b0"/>' : ""}`;
  const desk = `<rect x="80" y="300" width="380" height="22" rx="6" fill="#8a5a35"/><path d="M104 322h18v78h-18zM418 322h18v78h-18z" fill="#6b4329"/>`;
  const box = (d, id, x, y, label, c = "", w = 150) => d.node(id, x, y, label, { w, c });

  window.LabFilm.films["rag-ingestion-war1"] = { title: "The elephant at the small gate", cast: { ...T },
    scenes: [
      { name: "The gate", draw: (d) => `${lane}
          ${d.text(320, 56, "The elephant", { size: 42, w: 800, fill: "#4a2c1a", id: "t1" })}${d.text(320, 102, "at the small gate", { size: 40, w: 800, fill: "#a6402c", id: "t2" })}
          ${stones(430, 220, 42, 126)}${stones(552, 220, 42, 126)}<path d="M430 232Q512 150 594 232L560 236Q512 200 464 236Z" fill="#a8957a"/>
          ${milkman(d, "milk", 134, 350, 0.95)}
          ${d.g("ele", 208, 346, elephant(), { s: 1.1 })}`,
        lines: [
          { say: "An elephant wants to walk through a small gate. And behind it, the milkman waits.", gap: 0.8, do: (s) => { s.move("ele", 56, 0); s.move("milk", -62, -6); s.on("milk", "shake"); } },
        ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), TRIO, { extra: `${d.kettle()}
          ${d.g("scan", 225, 340, `<rect x="-34" y="-44" width="68" height="88" rx="4" fill="#e6e8ea" stroke="#8793a0" stroke-width="2"/><path d="M-22 -26h44M-22 -10h36M-22 6h44M-22 22h28" stroke="#b7bdc4" stroke-width="5"/>`, { c: "h" })}
          ${d.sign("photo", 320, 100, "Scan = a photo", { size: 24 })}
          ${d.num("many", 320, 88, "6,800", "documents, about 4 pages each")}
          ${d.g("oh", 392, 160, d.text(0, 0, "!", { size: 46, w: 800, fill: "#ffd54a" }), { c: "h" })}` }),
        lines: [
          { by: "raghunandan", say: "A company had an assistant that answers questions from their papers.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "Then they found many scans, photos of papers.", gap: 0.5, do: (s) => { s.cam(); s.show("scan", "photo"); } },
          { by: "raghunandan", say: "The assistant couldn't read them. Six thousand eight hundred documents!", cap: "The assistant couldn't read them. 6,800 documents!", gap: 0.8, do: (s) => { s.hide("photo"); s.show("many", "oh"); s.cam(320, 200, 1.1); } },
        ] },
      { name: "The big wish", draw: (d) => `${office(d)}
          ${d.g("pile", 262, 300, pile)}${desk}
          ${d.person("kale", 538, 308, { style: "side", hair: "#8d8681", glasses: true, cloth: "#46698a", skin: "#b97a4b", s: 1.15 })}
          ${d.bubble("all", 90, 186, "All!", { fill: "#fff1cf", w: 100 })}${d.bubble("now", 262, 62, "Now!", { fill: "#fff1cf", w: 100 })}
          ${d.bubble("stop", 508, 150, "Stop, please.", { fill: "#fff", w: 160 })}`,
        lines: [
          { say: "Invoices that nobody could find! The first wish was: read them all, now.", gap: 0.5, do: (s) => { s.show("all", "now"); } },
          { say: "But Pradyumna Kale looked at the pile, and said: stop.", gap: 0.8, do: (s) => { s.hide("all", "now"); s.show("stop"); s.cam(440, 220, 1.25); } },
        ] },
      { name: "How papers get in", draw: (d) => `${d.grid()}
          ${d.wire("w1", 190, 110, 245, 110)}${d.wire("w2", 395, 110, 450, 110, "h")}${d.wire("w3", 525, 137, 525, 223, "h")}
          ${box(d, "new", 115, 110, "New papers")}${box(d, "que", 320, 110, "Queue")}${box(d, "wor", 525, 110, "Workers", "h")}${box(d, "rea", 525, 250, "Reading service", "h", 180)}
          ${d.g("old", 130, 376, `<g transform="scale(.85)">${pile}</g>`, { c: "h" })}
          ${d.sign("whyn", 296, 310, "Why not?", { fill: "#ffd54a", size: 28 })}`,
        lines: [
          { say: "New papers come in all the time, and wait in a queue.", gap: 0.4, do: (s) => { s.go("new", "que", { t: "paper" }); s.cam(230, 140, 1.25); } },
          { say: "Workers, small programs, send them to a service that reads pages.", gap: 0.4, do: (s) => { s.cam(); s.show("wor", "rea", "w2", "w3"); s.go("wor", "rea", { t: "page", wait: 500 }); } },
          { say: "This works well. So why not send the old papers too?", gap: 0.9, do: (s) => { s.show("old", "whyn"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), TRIO, { extra: `${d.kettle()}
          ${d.g("inset", 320, 84, `<rect x="-160" y="-60" width="320" height="116" rx="14" fill="#cfe6f4" stroke="#fff" stroke-width="5"/><path d="M-157 36H157V44Q157 53 148 53H-148Q-157 53 -157 44Z" fill="#e3c48d"/>
            ${milkman(d, "mm", -108, 46, 0.55, "h")}
            <g transform="translate(16 46) scale(.55)">${elephant()}</g>
            ${stones(-18, -38, 20, 84)}${stones(94, -38, 20, 84)}<path d="M-18 -34Q48 -76 114 -34V-24Q48 -60 -18 -24Z" fill="#a8957a"/>`, { c: "h" })}
          ${d.g("rings", 0, 0, `<g fill="none" stroke="#ffd54a" stroke-width="4"><circle cx="225" cy="352" r="24"/><circle cx="415" cy="352" r="24"/></g>`, { c: "h" })}` }),
        lines: [
          { by: "jyotsna", say: "Start more workers! Then it's all finished tonight.", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "Last year, an elephant came through our market gate. Slowly.", gap: 0.5, do: (s) => { s.cam(); s.show("inset"); } },
          { by: "phoolchand", say: "The elephant was happy. But where was the milkman?", gap: 0.9, do: (s) => { s.show("mm"); s.cam(330, 190, 1.15); } },
          { by: "jyotsna", say: "Behind the elephant! And nobody had milk for their tea.", gap: 0.8, do: (s) => { s.hide("inset"); s.cam(320, 280, 1.35); s.show("rings"); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, true)}${d.g("pile", 190, 300, pile)}${desk}
          ${d.sign("old", 462, 190, "6,800 old papers", { fill: "#fffdf6", size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The old papers must be read, and new papers keep coming. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send all, with more workers" }, { l: "B", t: "Put them into the same queue" }, { l: "C", t: "A second queue, slow, at night" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It sounds fast. But the reading service has a limit, and then the new papers wait too. C is better: a queue of their own, slow and at night.",
            B: "It's simple. But then every new paper stands behind thousands of old ones. C is better: a queue of their own, slow and at night.",
            C: "Good choice! The new papers never stand behind the old ones." } },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}<path d="M0 340H640V400H0Z" fill="#2c4a68"/>
          ${d.text(440, 368, "Reading service", { size: 22, w: 800, fill: "#fff" })}
          ${stones(374, 178, 28, 162)}
          ${d.g("ele", 130, 340, `${elephant("#c3cbd4", "#aab4bf")}<g stroke="#fff" stroke-width="4" opacity=".8" fill="none"><path d="M-78 -112h44M-70 -96h58M-60 -80h40M-20 -128h30"/></g>`)}
          ${stones(478, 178, 28, 162)}<path d="M374 186Q440 124 506 186V200Q440 146 374 200Z" fill="#a8957a"/>
          ${d.sign("lim", 440, 100, "Limit", { fill: "#ffd54a", size: 30, c: "" })}
          ${[0, 1, 2].map((k) => d.g("n" + k, 40 + k * 10, 316, `<rect x="-18" y="-23" width="36" height="46" rx="4" fill="#fff"/><path d="M-11 -11h22M-11 0h22M-11 11h14" stroke="#8793a0" stroke-width="3"/>`, { c: "h" })).join("")}
          ${d.rule("Old papers are real work.", "Give them their own way.")}`,
        lines: [
          { say: "The reading service has a limit. The old papers would have reached it within minutes.", gap: 0.5, do: (s) => { s.move("ele", 268, 0); } },
          { say: "Then the new papers would have stopped too.", gap: 0.7, do: (s) => { s.show("n0", "n1", "n2"); s.move("n0", 214, 0); s.move("n1", 148, 0); s.move("n2", 82, 0); } },
          { say: "Old papers are real work. Give them their own way.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 190, 110, 245, 110)}${d.wire("w2", 395, 110, 450, 110)}${d.wire("w3", 525, 137, 525, 223)}${d.wire("w4", 190, 250, 245, 250, "h")}${d.wire("w5", 370, 225, 480, 137, "h")}
          ${box(d, "new", 115, 110, "New papers")}${box(d, "que", 320, 110, "Queue")}${box(d, "wor", 525, 110, "Workers")}${box(d, "rea", 525, 250, "Reading service", "", 180)}
          ${box(d, "old", 115, 250, "Old papers", "h")}${box(d, "nig", 320, 250, "Night queue", "h")}
          ${d.sign("first", 160, 180, "New papers first", { fill: "#a9ecc4" })}
          ${d.then("Before: invisible", "Thursday: every scan found", 350)}
          <g data-id="sat" class="h">${office(d)}
            ${d.person("satish", 190, 270, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#4f7a55", skin: "#94592f", s: 1.35 })}${d.table()}
            ${d.page("list", 330, 292, ["page ?", "page ?", "page ?", "page ?"], { head: "By hand" })}
            ${d.sign("hand", 468, 180, "212 pages by hand", { fill: "#ffd54a", size: 26, c: "" })}</g>`,
        lines: [
          { say: "So the old papers got their own queue, slowly, overnight. New papers went first.", gap: 0.5, do: (s) => { s.show("old", "nig", "w4", "w5", "first"); s.send([[115, 250], [320, 250], [525, 110]], { t: "old", fill: "#c3cbd4", ms: 2200 }); s.send([[115, 110], [320, 110], [525, 110]], { t: "new", fill: "#fff", ms: 900, wait: 900 }); } },
          { say: "By Thursday morning, every scan could be found.", gap: 0.7, do: (s) => { s.show("before", "after"); } },
          { say: "Two hundred twelve pages were hard to read. Satish's team got that list.", cap: "212 pages were hard to read. Satish's team got that list.", gap: 0.6, do: (s) => { s.hide("first", "before", "after", "new", "que", "wor", "rea", "old", "nig"); s.show("sat"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Reading old papers", "again is real work."], "Its own queue. Live work goes first.", "The elephant walks at night", `
          <rect x="20" y="70" width="170" height="270" rx="14" fill="#2a2f5c"/><circle cx="148" cy="112" r="20" fill="#ffe9b0"/><circle cx="139" cy="106" r="17" fill="#2a2f5c"/><path d="M20 306H190V326Q190 340 176 340H34Q20 340 20 326Z" fill="#8c7a60"/>
          ${milkman(d, "mm", 60, 318, 0.6, "h")}
          ${d.g("ele", 72, 320, `<g transform="scale(.36)">${elephant()}</g>`)}
          ${stones(110, 232, 16, 88)}${stones(166, 232, 16, 88)}<path d="M110 236Q146 196 182 236V244Q146 212 110 244Z" fill="#a8957a"/>`),
        lines: [
          { by: "raghunandan", say: "Reading old papers again is real work.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Give it its own queue and its own speed. Live work goes first.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "The elephant walks at night. And in the morning, there's milk!", gap: 0.8, do: (s) => { s.show("l3", "mm"); s.move("ele", 72, 0); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
