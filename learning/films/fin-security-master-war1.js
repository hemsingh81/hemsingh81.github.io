/* War story of the security master chapter: the letter on the door mat */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  // A closed letter and an open one, centre at (0,0)
  const env = (s = 1, col = "#fffdf6") => `<g transform="scale(${s})"><rect x="-30" y="-19" width="60" height="38" rx="4" fill="${col}" stroke="#8a6a3a" stroke-width="2.5"/><path d="M-30 -17L0 5L30 -17" fill="none" stroke="#8a6a3a" stroke-width="2.5"/></g>`;
  const letter = (d, id, x, y, s = 1, r = 0, c = "") => d.g(id, x, y, `<g transform="rotate(${r})">${env(s)}</g>`, { c });
  const mat = (x, y, w, h) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="10" fill="#8a6b45"/><rect x="${-w / 2 + 8}" y="${-h / 2 + 6}" width="${w - 16}" height="${h - 12}" rx="6" fill="none" stroke="#c9a873" stroke-width="3" stroke-dasharray="6 5"/></g>`;
  const door = (x, y, w, h, col = "#5c3b2a") => `<rect x="${x - w / 2 - 9}" y="${y - 9}" width="${w + 18}" height="${h + 9}" rx="6" fill="#e8d3b0"/><rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="4" fill="${col}"/><g fill="none" stroke="#0004" stroke-width="4"><rect x="${x - w / 2 + 14}" y="${y + 16}" width="${w - 28}" height="${h * 0.36}" rx="4"/><rect x="${x - w / 2 + 14}" y="${y + h * 0.56}" width="${w - 28}" height="${h * 0.34}" rx="4"/></g><circle cx="${x + w / 2 - 15}" cy="${y + h * 0.52}" r="6" fill="#f1cf6a"/>`;
  const openLetter = (d, id, x, y) => d.g(id, x, y, `<path d="M-40 -10L0 -44L40 -10Z" fill="#e9dcc0" stroke="#8a6a3a" stroke-width="2.5"/><rect x="-30" y="-48" width="60" height="52" rx="3" fill="#fff" stroke="#8a6a3a" stroke-width="2"/><path d="M-20 -36h40M-20 -26h40M-20 -16h26" stroke="#9fb3c4" stroke-width="3"/><path d="M-40 -10L0 14L40 -10V34H-40Z" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2.5"/>`);
  const sys = (d, repair) => {
    const boxes = { va: [1, 1, "Vendor A", "📰"], vb: [1, 3, "Vendor B", "📰"], rd: [2.5, 2, repair ? "Compare" : "Reader", repair ? "⚖️" : "🤖", repair ? { fill: "#ffd54a" } : {}], list: [4, 2, "Share list", "📋"] };
    if (repair) boxes.person = [2.5, 3.5, "A person", "🧑", { c: "h" }];
    return d.system(boxes, ["rd>list"].concat(repair ? ["va>rd", "vb>rd", "rd>person"] : []));
  };

  window.LabFilm.films["fin-security-master-war1"] = { title: "The letter on the door mat", cast: { ...T },
    scenes: [
      { name: "The door mat", draw: (d) => `${d.room("#97705f", "#c9a27c", { sky: "" })}<path d="M640 0L420 400H640Z" fill="#ffe3a8" opacity=".2"/>
          ${door(320, 136, 124, 192)}${d.title("The letter", "on the door mat", 58)}${mat(320, 362, 280, 62)}
          ${letter(d, "a", 232, 362, 1, -14)}${letter(d, "b", 278, 352, 1, 9)}${letter(d, "c", 376, 366, 1, -6)}${letter(d, "e", 412, 350, 0.9, 16)}
          <ellipse cx="326" cy="362" rx="52" ry="34" fill="#ffe27a" opacity=".55"/>${letter(d, "f", 326, 362, 1.15, 3)}
          ${d.sign("six", 506, 246, "6 weeks", { size: 28, fill: "#ffd54a" })}`,
        lines: [
          { say: "A letter lies on a door mat for six weeks. It says: something big is coming!", cap: "A letter lies on a door mat for 6 weeks. It says: something big is coming!", gap: 0.8, do: (s) => s.show("six") },
        ] },
      { name: "The stall", draw: (d) => stall(d, `${d.g("one", 320, 362, `<circle r="32" fill="#ffd54a" stroke="#a87a1d" stroke-width="4"/>${d.text(0, 6, "share", { size: 18, w: 800 })}`)}
          ${d.g("many", 320, 364, [-48, -16, 16, 48].map((x) => `<g transform="translate(${x} 0)"><circle r="14" fill="#ffd54a" stroke="#a87a1d" stroke-width="3"/><path d="M-7 0h14M0 -7v14" stroke="#a87a1d" stroke-width="3"/></g>`).join(""), { c: "h" })}
          ${d.bubble("wow", 388, 100, "Oh?!", { fill: "#fff1cf" })}`),
        lines: [
          { by: "raghunandan", say: "It was at an investment company. One of its shares had a split.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "That means: one share becomes several smaller ones.", gap: 0.5, do: (s) => { s.cam(270, 250, 1.22); s.hide("one"); s.show("many"); } },
          { by: "raghunandan", say: "And the company's own system? It was the last one to hear.", gap: 0.8, do: (s) => { s.cam(340, 210, 1.22); s.show("wow"); } },
        ] },
      { name: "The split day", draw: (d) => `${d.room("#dfe6e2", "#bda78a")}
          <rect x="164" y="292" width="360" height="18" rx="5" fill="#8a5a35"/><path d="M182 310v52M506 310v52" stroke="#7a4b2a" stroke-width="11"/>
          ${d.laptop("lap", 344, 198, `${d.text(0, -30, "All our shares", { size: 20, w: 700, fill: "#cfe0f0" })}<path d="M-72 -16h144" stroke="#ffffff40" stroke-width="2"/>`, { s: 1.15 })}
          ${d.g("nonews", 344, 220, d.text(0, 0, "No news", { size: 34, w: 800, fill: "#fff" }), { c: "h" })}
          <rect x="22" y="80" width="142" height="150" rx="10" fill="#fffdf6" stroke="#c9b48f" stroke-width="3"/><rect x="22" y="80" width="142" height="32" rx="10" fill="#c8614a"/><path d="M54 72v18M132 72v18" stroke="#5a4a40" stroke-width="7"/>
          ${d.g("cal1", 93, 176, d.text(0, -8, "Split", { size: 30, w: 800 }) + d.text(0, 28, "day", { size: 30, w: 800 }), { c: "h" })}
          ${d.g("cal2", 93, 176, d.text(0, -14, "6 weeks", { size: 27, w: 800, fill: "#b23b28" }) + d.text(0, 22, "before", { size: 27, w: 800, fill: "#b23b28" }), { c: "h" })}
          ${mat(344, 364, 250, 50)}${letter(d, "l1", 300, 322, 1, -12, "h")}${letter(d, "l2", 390, 322, 1, 10, "h")}`,
        lines: [
          { say: "The split day comes. The list of all shares knows nothing about it.", gap: 0.5, do: (s) => s.show("cal1", "nonews") },
          { say: "But the news was announced six weeks before! It was even in two files.", cap: "But the news was announced 6 weeks before! It was even in 2 files.", gap: 0.8, do: (s) => { s.hide("cal1"); s.show("cal2", "l1", "l2"); s.move("l1", 0, 42); s.move("l2", 0, 42); } },
        ] },
      { name: "How the news comes in", draw: (d) => `${sys(d, false)}
          ${letter(d, "na", 92, 122, 0.85, 0, "h")}${letter(d, "nb", 92, 298, 0.85, 0, "h")}${d.g("sell", 92, 182, d.text(0, 0, "sell news", { size: 19, w: 700, fill: "#fff" }), { c: "h" })}
          ${letter(d, "wait", 222, 158, 0.95, 0, "h")}
          ${d.g("q", 548, 262, d.text(0, 0, "?", { size: 90, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Vendors are companies that sell such news. Here there are two.", gap: 0.4, do: (s) => { s.cam(200, 175, 1.4); s.show("na", "nb", "sell"); } },
          { say: "A program should bring the news into the list.", gap: 0.4, do: (s) => { s.hide("sell"); s.cam(320, 180, 1.06); s.show("wait"); } },
          { say: "No error, no red lamp. So why did nobody know?", gap: 1, do: (s) => { s.cam(); s.show("q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.g("milk", 320, 388, `<path d="M-30 0V-42Q-30 -52 -16 -58V-70H16V-58Q30 -52 30 -42V0Z" fill="#c3cad1" stroke="#6d7781" stroke-width="3"/><rect x="-21" y="-78" width="42" height="10" rx="4" fill="#8d97a1"/>${d.text(0, -18, "milk", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("tmat", 320, 366, `${mat(0, 0, 150, 52)}<g transform="translate(-34 -2) rotate(-14)">${env(0.8)}</g><g transform="translate(6 4) rotate(8)">${env(0.8)}</g><g transform="translate(38 -6) rotate(-4)">${env(0.8)}</g>`, { c: "h" })}
          ${d.crow("oh", 320, 102, "Oh!", 0.85)}`),
        lines: [
          { by: "jyotsna", say: "The news was too slow! We need a faster line.", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "Six weeks? My milk comes in one night.", cap: "6 weeks? My milk comes in one night.", gap: 0.5, do: (s) => { s.cam(420, 250, 1.25); s.show("milk"); } },
          { by: "phoolchand", say: "My neighbour's door mat was full of letters. The post was fast. But who picks them up?", gap: 0.8, do: (s) => { s.hide("milk"); s.show("tmat"); } },
          { by: "jyotsna", say: "Oh! The letter was there. Nobody looked!", gap: 0.8, do: (s) => { s.cam(320, 215, 1.18); s.show("oh"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#3b4060", "#2b2f48", { sky: "#1c2140" })}
          ${letter(d, "a", 130, 330, 1.2, -12)}${letter(d, "b", 320, 346, 1.2, 7)}${letter(d, "c", 508, 326, 1.2, -5)}
          ${d.sign("s", 320, 190, "The next news will come", { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The next big news will come. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Compare both files, report every gap" }, { l: "B", t: "Buy a faster news line" }, { l: "C", t: "Only practise the day before" }] },
          { best: "A", say: "", gap: 0.7, do: (s) => s.cam(320, 195, 1.12), answers: {
            A: "Good choice! If one file has the news and the list doesn't, a person hears about it. And there's still time.",
            B: "The news came six weeks early. A faster letter only lies on the mat a little longer. A is better: compare both files, and report every gap.",
            C: "A practice run is useful, so keep it. But one day is very short for a repair. A is better: compare both files, and report every gap." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e9d8bc", "#c7a376", { sky: "" })}
          ${door(170, 110, 130, 210)}${door(470, 110, 130, 210, "#3f5a6e")}
          ${d.sign("va", 170, 172, "Vendor A", { size: 20, c: "" })}${d.sign("vb", 470, 172, "Vendor B", { size: 20, c: "" })}
          ${letter(d, "half", 170, 308, 1.3, -8)}${mat(170, 350, 190, 46)}${mat(470, 352, 210, 62)}
          ${[[402, 348, -14], [446, 362, 8], [490, 344, -5], [532, 360, 13], [470, 334, 4]].map(([x, y, r], k) => letter(d, "m" + k, x, y, 0.95, r)).join("")}
          ${d.rule("The problem wasn't speed.", "It was silence.")}`,
        lines: [
          { say: "Here's the cause. The program skipped one record, and told nobody.", gap: 0.6, do: (s) => { s.cam(188, 262, 1.7); s.move("half", 0, 20); } },
          { say: "The second file had the same news. But only one vendor was read.", gap: 0.6, do: (s) => s.cam(452, 262, 1.7) },
          { say: "The problem wasn't speed. It was silence.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${sys(d, true)}${d.sign("brk", 468, 281, "a break", { size: 22, fill: "#ffc1b8" })}
          ${d.then("Before: silent for 6 weeks", "Now: seen within a day", 362)}`,
        lines: [
          { say: "Now both files are compared. A difference is called a break, and people see it.", gap: 0.5, do: (s) => { s.show("person", "brk"); s.send([[92, 70], [320, 158]], { t: "news A", fill: "#fffdf6" }); s.send([[92, 246], [320, 158]], { t: "news B", fill: "#fffdf6" }); s.send([[320, 158], [320, 290]], { t: "break", fill: "#ffc1b8", wait: 1200 }); } },
          { say: "The same kind of news now shows up within one day.", cap: "The same kind of news now shows up within 1 day.", gap: 0.8, do: (s) => s.show("before", "after") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "A skipped record must say something.", "Read a second source, and compare.", "The practice run is the last defence, not the first.", `${mat(106, 296, 160, 48)}${openLetter(d, "open", 106, 260)}`)
          .replace('fill="#ffd54a"', 'fill="none"').replace(/(data-id="l2" class="h">)/, '$1<rect x="-190" y="-30" width="380" height="46" rx="10" fill="#ffd54a"/>')
          .replace(/(data-id="l3" class="h">)[\s\S]*?<\/text>/, `$1${d.text(0, -10, "The practice run is the last", { size: 19, w: 800 })}${d.text(0, 14, "defence, not the first.", { size: 19, w: 800 })}`),
        lines: [
          { by: "raghunandan", say: "A skipped record must say something.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Read a second source, and compare.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "The practice run is the last defence, not the first.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "And please, look at your door mat.", gap: 0.8, do: (s) => s.on("open", "hop") },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("open", "hop"); s.cam(); } },
        ] },
    ] };
})();
