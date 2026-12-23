/* War story of the ledger chapter: the yen customer who got rich (the piggy bank that gets fat without eating) */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  // The piggy bank: feet at (0,0), about 190 wide and 150 high; thin < 1 < fat
  const pig = (d, id, x, y, s = 1, wide = 1, c = "") => d.g(id, x, y, `<g transform="scale(${s})"><g transform="scale(${wide} 1)">
    <ellipse cy="2" rx="88" ry="9" fill="#0003"/><g fill="#d9728c"><rect x="-58" y="-34" width="24" height="34" rx="9"/><rect x="34" y="-34" width="24" height="34" rx="9"/></g>
    <path d="M82 -92q26 -6 14 14q-10 14 6 16" stroke="#d9728c" stroke-width="7" fill="none" stroke-linecap="round"/>
    <ellipse cy="-82" rx="90" ry="66" fill="#f29bb0"/><ellipse cx="-24" cy="-108" rx="38" ry="24" fill="#fff" opacity=".22"/>
    <path d="M-58 -128L-64 -166L-26 -144ZM24 -145L60 -166L58 -126Z" fill="#e5849c"/>
    <circle cx="-48" cy="-98" r="7" fill="#3a1f28"/><circle cx="0" cy="-98" r="7" fill="#3a1f28"/><circle cx="-46" cy="-100" r="2.4" fill="#fff"/><circle cx="2" cy="-100" r="2.4" fill="#fff"/>
    <ellipse cx="-24" cy="-68" rx="29" ry="21" fill="#e5849c"/><ellipse cx="-34" cy="-68" rx="5" ry="8" fill="#8f3f55"/><ellipse cx="-14" cy="-68" rx="5" ry="8" fill="#8f3f55"/>
    <path d="M-42 -40q18 11 36 0" stroke="#8f3f55" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="14" y="-144" width="38" height="7" rx="3" fill="#8f3f55"/></g></g>`, { c });
  const coin = (d, id, x, y, r = 16, c = "") => d.g(id, x, y, `<circle r="${r}" fill="#f1c24a" stroke="#a87a1d" stroke-width="3"/>${d.text(0, r * 0.38, "¥", { size: r * 1.15, w: 800, fill: "#6d4c0c" })}`, { c });
  const note = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-62" y="-30" width="124" height="60" rx="8" fill="#cfe8c4" stroke="#4f7a55" stroke-width="3"/>${d.text(0, 8, "¥10,000", { size: 24, w: 800, fill: "#2f5a37" })}`, { c });
  const book = (d, id, x, y) => d.g(id, x, y, `<path d="M0 -30Q-24 -42 -52 -32V30Q-24 20 0 32Q24 20 52 30V-32Q24 -42 0 -30Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M0 -30V32M-40 -14h28M-40 2h28" stroke="#9fb3c4" stroke-width="3"/><path d="M14 -4l10 11l18 -22" stroke="#2f9e57" stroke-width="7" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const sys = (d, repair) => {
    const boxes = { top: [1, 2, "Top-up", "💴"], s1: [2, 2, "Service 1"], s2: [3, 2, "Service 2"], app: [4, 2, "App", "📱"] };
    if (repair) boxes.list = [2.5, 3, "Currency list", "", { fill: "#ffd54a", c: "h" }];
    return d.system(boxes, ["top>s1", "s1>s2", "s2>app"].concat(repair ? ["s1>list", "s2>list"] : []));
  };

  window.LabFilm.films["fin-ledger-war1"] = { title: "The piggy bank that ate too well", cast: { ...T },
    scenes: [
      { name: "The piggy bank", draw: (d) => `${d.room("#7d5566", "#5d3f4c")}<rect x="40" y="326" width="560" height="22" rx="6" fill="#a8743f"/><path d="M84 348v34l34 -34zM556 348v34l-34 -34z" fill="#7a4b2a"/>
          ${d.title("The piggy bank", "that ate too well")}${pig(d, "pig", 300, 326, 0.98)}
          ${coin(d, "c1", 470, 308, 18)}${coin(d, "c2", 508, 310, 16)}${coin(d, "c3", 492, 282, 16)}
          ${d.sign("yen", 520, 200, "10,000 yen", { size: 24 })}`,
        lines: [
          { say: "A customer saves ten thousand yen. Then the piggy bank grows, all by itself.", cap: "A customer saves 10,000 yen. Then the piggy bank grows, all by itself.", gap: 0.8, do: (s) => { s.show("yen"); s.move("pig", 0, 0, 1.13); } },
        ] },
      { name: "The stall", draw: (d) => stall(d, `${d.sign("new", 150, 98, "New: yen ¥", { size: 24, fill: "#ffd54a" })}
          ${d.g("steam", 582, 262, `<path d="M-18 6q-12 -16 0 -30t0 -30M8 6q-12 -16 0 -30t0 -30" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a payments team. They added yen, the money of Japan.", gap: 0.4, do: (s) => s.look("raghunandan", 1.15) },
          { by: "raghunandan", say: "It looked like a small job.", gap: 0.4, do: (s) => { s.cam(220, 215, 1.3); s.show("new"); } },
          { by: "phoolchand", say: "Small jobs need big tea.", gap: 0.8, do: (s) => { s.hide("new"); s.cam(480, 225, 1.3); s.show("steam"); } },
        ] },
      { name: "The strange number", draw: (d) => `${d.room("#dfe6e2", "#c4b199")}<rect x="30" y="330" width="170" height="16" rx="5" fill="#8a5a35"/><path d="M48 346v54M180 346v54" stroke="#7a4b2a" stroke-width="10"/>
          ${d.g("phone", 344, 208, `<rect x="-104" y="-150" width="208" height="300" rx="26" fill="#23282f"/><rect x="-92" y="-128" width="184" height="260" rx="8" fill="#f4f8fc"/><rect x="-24" y="-142" width="48" height="6" rx="3" fill="#4d5661"/>${d.text(0, -86, "Your balance", { size: 22, w: 700, fill: "#5a6b7c" })}`)}
          ${d.g("b1", 344, 178, d.text(0, 0, "¥100.00", { size: 36, w: 800 }), { c: "h" })}
          ${d.g("b3", 344, 178, d.text(0, 0, "¥1,000,000", { size: 31, w: 800, fill: "#2f8a4c" }), { c: "h" })}
          ${pig(d, "small", 115, 330, 0.56)}${note(d, "note", 560, 210)}
          ${d.g("wrench", 540, 130, `<g transform="rotate(40)"><rect x="-9" y="-14" width="18" height="84" rx="8" fill="#8793a0"/><path d="M-24 -42A26 26 0 1 0 24 -42L12 -44V-24H-12V-44Z" fill="#8793a0"/></g>`, { c: "h" })}`,
        lines: [
          { say: "The customer puts in ten thousand yen. The app shows one hundred.", cap: "He puts in ¥10,000. The app shows ¥100.00.", gap: 0.5, do: (s) => { s.move("note", -216, 62, 1); s.show("b1"); } },
          { say: "Somebody repairs one service, a small part of the system. Another service changes the number back.", gap: 0.5, do: (s) => { s.hide("note", "b1"); s.show("wrench"); s.move("wrench", -150, 40); } },
          { say: "Now the app shows one million. Good morning, rich customer!", cap: "Now the app shows ¥1,000,000. Good morning, rich customer!", gap: 0.8, do: (s) => { s.hide("wrench"); s.show("b3"); s.move("small", 0, 0, 1.6); } },
        ] },
      { name: "How the system works", draw: (d) => `${sys(d, false)}
          ${d.g("coins", 92, 232, `${[0, 1, 2].map((k) => `<ellipse cx="0" cy="${-k * 11}" rx="30" ry="10" fill="#f1c24a" stroke="#a87a1d" stroke-width="3"/>`).join("")}${d.text(0, 36, "small coins", { size: 18, w: 700, fill: "#fff" })}`, { c: "h" })}
          ${d.sign("x1", 244, 98, "x 100", { size: 23, fill: "#ffd54a" })}${d.sign("x2", 396, 98, "÷ 100", { size: 23, fill: "#ffd54a" })}
          ${book(d, "k1", 244, 240)}${book(d, "k2", 396, 240)}
          ${d.g("q", 548, 262, d.text(0, 0, "?", { size: 90, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "The system stores money as a number of small coins.", gap: 0.4, do: (s) => { s.show("coins"); s.go("top", "s1", { t: "coins" }); } },
          { say: "And many places multiply or divide by a hundred.", cap: "And many places multiply or divide by 100.", gap: 0.4, do: (s) => s.show("x1", "x2") },
          { say: "Each service has a ledger, the book of all money. Each book is perfect. So why is the money wrong?", gap: 1, do: (s) => s.show("k1", "k2", "q") },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${pig(d, "pt", 320, 392, 0.46, 1.15, "h")}
          ${coin(d, "one", 320, 374, 17, "h")}${d.g("qm", 320, 330, `<circle r="22" fill="#fff"/>${d.text(0, 11, "?", { size: 32, w: 800 })}`, { c: "h" })}
          ${d.crow("none", 320, 102, "None!", 0.85)}`),
        lines: [
          { by: "jyotsna", say: "One service calculates wrongly! We find it, we repair it, finished.", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "raghunandan", say: "They repaired one. You saw the piggy bank.", gap: 0.5, do: (s) => { s.cam(240, 250, 1.25); s.show("pt"); } },
          { by: "phoolchand", say: "My rupee is a hundred paise. How many small coins are in a yen?", cap: "My rupee is 100 paise. How many small coins are in a yen?", gap: 0.8, do: (s) => { s.hide("pt"); s.cam(420, 250, 1.25); s.show("one", "qm"); } },
          { by: "jyotsna", say: "None! Then a hundred is simply wrong for yen!", cap: "None! Then 100 is simply wrong for yen!", gap: 0.8, do: (s) => { s.hide("qm", "one"); s.cam(320, 215, 1.18); s.show("none"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#3b4060", "#2b2f48", { sky: "#1c2140" })}
          ${[[92, 90, -8], [236, 60, 6], [392, 84, -5], [120, 300, 7], [320, 330, -6], [520, 296, 8]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})" opacity=".75"><rect x="-38" y="-22" width="76" height="44" rx="5" fill="#d9c56a"/>${d.text(0, 8, "x 100", { size: 22, w: 800, fill: "#3b3210" })}</g>`).join("")}
          ${d.sign("s", 320, 190, "x 100 is in many places", { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The hundred is written in many places. What do you do?", cap: "Now you. The 100 is written in many places. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Correct it in every service" }, { l: "B", t: "Check every ledger more often" }, { l: "C", t: "Keep the rule with the currency" }] },
          { best: "C", say: "", gap: 0.7, do: (s) => s.cam(320, 195, 1.12), answers: {
            A: "That was the first repair. You change one place, and another place changes it back. C is better: keep the rule in one place, with the currency.",
            B: "Every check will say yes. Each book is perfect inside, and they still don't agree. C is better: keep the rule in one place, with the currency.",
            C: "Good choice! The currency knows its own small coins. Every service asks there, and gets the same answer." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e9d8bc", "#c7a376")}<rect x="30" y="306" width="580" height="20" rx="6" fill="#8a5a35"/>
          ${pig(d, "thin", 150, 306, 0.95, 0.56)}${pig(d, "fat", 488, 306, 0.95, 1.28)}
          ${d.sign("d1", 150, 358, "÷ 100", { size: 26, c: "" })}${d.sign("d2", 488, 358, "x 100", { size: 26, c: "" })}
          ${note(d, "note", 290, 190)}
          ${d.rule("The number belongs to the currency.", "Keep it in one place.")}`,
        lines: [
          { say: "Here's the cause. Each place used a hundred, but yen has no smaller coins.", cap: "Here's the cause. Each place used 100, but yen has no smaller coins.", gap: 0.5, do: (s) => { s.send([[290, 190], [160, 200], [290, 190], [470, 200]], { t: "¥10,000", fill: "#cfe8c4", ms: 800 }); s.on("thin", "shake"); s.on("fat", "shake"); } },
          { say: "The number belongs to the currency. Keep it in one place.", gap: 1.1, do: (s) => { s.off("thin", "shake"); s.off("fat", "shake"); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${sys(d, true)}
          ${d.sign("iso", 510, 246, "ISO 4217", { size: 21, fill: "#cfe0ff" })}${d.sign("yc", 320, 322, "Yen: no small coins", { size: 23 })}
          ${d.then("Before: ¥100 or ¥1,000,000", "Now: ¥10,000", 356)}`,
        lines: [
          { say: "Now both services ask one list. It comes from the world standard for currencies.", cap: "Now both services ask one list: ISO 4217, the world standard for currencies.", gap: 0.5, do: (s) => s.show("list", "iso", "yc") },
          { say: "Ten thousand goes in, and ten thousand comes out.", cap: "¥10,000 goes in, and ¥10,000 comes out.", gap: 0.8, do: (s) => { s.hide("yc"); s.show("before", "after"); s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "¥10,000", ms: 800 }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Every currency has its", "own small coins."], "Keep that rule in one place.", "Each 'x 100' in code is a future problem.", `${pig(d, "friend", 104, 318, 0.78)}${coin(d, "drop", 118, 92, 17, "h")}`)
          .replace('fill="#ffd54a"', 'fill="none"').replace(/(data-id="l2" class="h">)/, '$1<rect x="-190" y="-30" width="380" height="46" rx="10" fill="#ffd54a"/>'),
        lines: [
          { by: "raghunandan", say: "Every currency has its own small coins.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Keep that rule in one place.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "Each hundred in the code is a future problem.", cap: "Each 100 in the code is a future problem.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "And the piggy bank eats only real coins now.", gap: 0.8, do: (s) => { s.show("drop"); s.move("drop", 0, 88); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.hide("drop"); s.cam(); } },
        ] },
    ] };
})();
