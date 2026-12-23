/* The film of a war story: the failover that worked and lost the morning */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, wall = "", extra = "") => d.talk(d.stall(wall), WHO, { extra: d.kettle() + extra });
  const bag = (x, y, col, w = 46, h = 34) => `<g transform="translate(${x} ${y})"><path d="M${-w / 6} ${-h}v-7h${w / 3}v7" fill="none" stroke="#4a3020" stroke-width="4"/><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="7" fill="${col}"/><path d="M${-w / 4} ${-h}v${h}M${w / 4} ${-h}v${h}" stroke="#0003" stroke-width="3"/></g>`;
  // The red suitcase, with sad little eyes
  const red = `<path d="M-22 -92v-20h44v20" fill="none" stroke="#5a2a20" stroke-width="10" stroke-linejoin="round"/><rect x="-64" y="-94" width="128" height="94" rx="17" fill="#d9534a"/><path d="M-40 -94V0M40 -94V0" stroke="#a9362f" stroke-width="9"/><circle cx="-13" cy="-56" r="10" fill="#fff"/><circle cx="13" cy="-56" r="10" fill="#fff"/><circle cx="-11" cy="-54" r="5" fill="#2a1a18"/><circle cx="15" cy="-54" r="5" fill="#2a1a18"/><path d="M-24 -70l16 -5M24 -70l-16 -5" stroke="#5a2a20" stroke-width="4" stroke-linecap="round"/><path d="M-13 -26q13 -11 26 0" fill="none" stroke="#5a2a20" stroke-width="4" stroke-linecap="round"/>`;
  const wheel = (x, y) => `<circle cx="${x}" cy="${y}" r="24" fill="#26292f"/><circle cx="${x}" cy="${y}" r="9" fill="#b9bfc6"/>`;
  const bus = (d) => `<path d="M-130 -176Q-130 -196 -108 -196H112Q132 -196 134 -170L142 -90V-26H-130Z" fill="#3f79b8"/><path d="M-130 -66H142V-48H-130Z" fill="#f3e2c4"/>${[0, 1, 2].map((k) => `<rect x="${-116 + k * 58}" y="-176" width="48" height="66" rx="8" fill="#cfe6f4"/>`).join("")}<path d="M62 -176H112Q122 -174 124 -160L130 -96H62Z" fill="#cfe6f4"/>${d.person("driver", 90, -124, { style: "cap", cloth: "#e8a33d", moustache: "#2a211d", s: 0.55 })}<path d="M62 -110H132V-96H62Z" fill="#3f79b8"/>${wheel(-78, -26)}${wheel(88, -26)}`;
  const sky = `<rect width="640" height="400" fill="#f6c99a"/><rect width="640" height="170" fill="#b9d6e8"/><circle cx="96" cy="178" r="44" fill="#ffe08a"/><path d="M0 250H640V400H0Z" fill="#a9a6a2"/><path d="M0 340H640" stroke="#f3eee2" stroke-width="7" stroke-dasharray="44 30"/><path d="M262 140V330" stroke="#6b4329" stroke-width="8"/><circle cx="262" cy="164" r="30" fill="#fffaf0" stroke="#7a4b2a" stroke-width="6"/><path d="M262 164V142M262 164H276" stroke="#333" stroke-width="4" stroke-linecap="round"/>`;
  const trolley = (d) => `<path d="M46 344H244M62 344V250" stroke="#5b626c" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="80" cy="362" r="14" fill="#26292f"/><circle cx="220" cy="362" r="14" fill="#26292f"/>${bag(108, 340, "#8a5b3f", 80, 46)}${bag(196, 340, "#4f7a55", 78, 46)}${d.g("case", 152, 296, red)}`;
  const house = (d, x, y, label, fill = "#f4e2c0") => `<g transform="translate(${x} ${y})"><path d="M-58 -16L0 -48L58 -16Z" fill="#c8614a"/><rect x="-52" y="-16" width="104" height="54" rx="4" fill="${fill}"/>${d.text(0, 18, label, { size: 18, w: 800 })}</g>`;
  const cloud = `<g fill="#8b93a6"><circle cx="-24" cy="4" r="15"/><circle cx="-4" cy="-6" r="20"/><circle cx="20" cy="2" r="17"/><rect x="-36" y="2" width="68" height="17" rx="8"/></g><path d="M-8 20l-8 14h9l-5 14" stroke="#ffd54a" stroke-width="4" fill="none"/>`;
  const pour = (d) => d.g("pour", 462, 292, `<g transform="rotate(-38)"><path d="M-22 0Q-28 -30 0 -32Q28 -30 22 0Z" fill="#cfd4da"/><path d="M-21 -12L-40 -26l6 -4L-18 -21Z" fill="#a5acb4"/><path d="M-14 -31Q0 -52 14 -31" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-36 -2Q-44 12 -42 46" stroke="#b9773a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-54 46h24l-3 26h-18z" fill="#ffffffcc"/><path d="M-51 56h18l-2 14h-14z" fill="#a85f2c"/>`, { c: "h" });
  const office = (d, inner, wall = "#e9e2d4", floor = "#cbb796") => d.room(wall, floor, { sky: "", extra: `<rect x="30" y="34" width="116" height="100" rx="6" fill="#ffe3a8" stroke="#7a4b2a" stroke-width="7"/><circle cx="66" cy="106" r="20" fill="#ffb13d"/><path d="M88 34v100M30 84h116" stroke="#7a4b2a" stroke-width="4"/>${inner}` });
  const files = (d) => [0, 1, 2].map((k) => `<rect x="-88" y="${-52 + k * 24}" width="176" height="20" rx="4" fill="#eef4fa"/>${d.text(-78, -37 + k * 24, ["Orders", "Invoices", "Photos"][k], { size: 16, a: "start" })}`).join("") + d.g("gap", 0, 33, `<rect x="-88" y="-13" width="176" height="26" rx="4" fill="none" stroke="#ffd54a" stroke-width="3" stroke-dasharray="7 5"/>${d.text(0, 6, "This morning?", { size: 17, w: 800, fill: "#ffd54a" })}`, { c: "h" });
  const clockSign = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-106" y="-26" width="212" height="52" rx="14" fill="#fffdf6" stroke="#0003" stroke-width="2"/><circle cx="-78" r="18" fill="#fff" stroke="#7a4b2a" stroke-width="4"/><path d="M-78 0V-11M-78 0h9" stroke="#333" stroke-width="3" stroke-linecap="round"/>${d.text(20, 7, "Last Sync Time", { size: 19, w: 800 })}`, { c });
  const paper = (empty) => `<rect x="-26" y="-32" width="52" height="64" rx="4" fill="${empty ? "none" : "#fffdf6"}" stroke="${empty ? "#ffc4b8" : "#0003"}" stroke-width="3"${empty ? ' stroke-dasharray="7 5"' : ""}/>${empty ? "" : '<path d="M-15 -16h30M-15 -3h30M-15 10h20" stroke="#8fa3b8" stroke-width="4"/>'}`;

  window.LabFilm.films["az-bcdr-war1"] = { title: "The bus left on time, the bags did not", cast: { ...T },
    scenes: [
      { name: "The bus stop", draw: (d) => `${sky}${d.g("bus", 440, 366, bus(d), { c: "slow" })}${trolley(d)}
          <rect x="96" y="8" width="448" height="112" rx="16" fill="#2a2350ee"/>${d.title("The bus left on time,", "the bags did not", 56)}`,
        lines: [
          { say: "The bus leaves exactly on time. Everybody's happy. Only the red suitcase isn't.", gap: 0.9, do: (s) => { s.move("bus", 130, 0); } },
        ] },
      { name: "The tea stall", draw: (d) => stall(d, `${d.g("h1", 144, 112, house(d, 0, 0, "Region 1"), { c: "h" })}${d.g("h2", 496, 112, house(d, 0, 0, "Region 2"), { c: "h" })}${d.g("cloud", 208, 74, cloud, { c: "h" })}`, pour(d)),
        lines: [
          { by: "raghunandan", say: "A team kept its files in a cloud region, a group of big computer buildings.", do: (s) => { s.cam(200, 210, 1.3); } },
          { by: "raghunandan", say: "A second region, far away, had a copy. One morning, the first region had real trouble.", gap: 0.8, do: (s) => { s.cam(); s.show("h1", "h2", "cloud", "pour"); } },
        ] },
      { name: "The quick switch", draw: (d) => `${office(d, `<g data-id="board"><rect x="404" y="40" width="208" height="150" rx="12" fill="#fffdf6" stroke="#8a5a35" stroke-width="6"/>${d.text(508, 74, "Region 1", { size: 20, w: 800, id: "reg" })}<rect x="458" y="92" width="100" height="44" rx="22" fill="#9aa6b3"/>${d.g("knob", 480, 114, `<circle r="19" fill="#fff" stroke="#46586a" stroke-width="4"/>`)}${d.g("lamp", 508, 164, `<circle r="12" fill="#35c46a"/>`, { c: "h" })}</g>`)}
          ${d.person("worker", 120, 256, { style: "short", cloth: "#4d8a6e", skin: "#b97a4b", s: 1 })}${d.table(312)}${d.laptop("lap", 296, 256, files(d))}`,
        lines: [
          { say: "So they switched to the second region. That's a failover. It was quick, and it worked!", gap: 0.8, do: (s) => { s.move("knob", 56, 0); s.set("reg", "Region 2"); s.show("lamp"); s.cam(320, 200, 1.04); } },
          { say: "Then somebody looked for the files of that morning. A whole block was missing.", gap: 0.8, do: (s) => { s.hide("board"); s.cam(270, 250, 1.5); s.show("gap"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ app: [1, 2, "App", "📱"], r1: [2.5, 2, "Region 1"], r2: [4, 2, "Region 2"] }, ["app>r1", "r1>r2"],
          `${d.g("f1", 320, 246, paper(false), { c: "h" })}${d.g("f2", 548, 246, paper(false), { c: "h" })}${d.g("none", 548, 246, paper(true), { c: "h" })}${d.sign("ok", 320, 68, "Switch: OK", { fill: "#a9ecc4" })}${d.sign("why", 320, 334, "Where is the morning?", { fill: "#ffd54a" })}`),
        lines: [
          { say: "The app writes a file to region one. A little later, the copy travels to region two.", cap: "The app writes a file to Region 1. A little later, the copy travels to Region 2.", do: (s) => { s.go("app", "r1", { t: "file" }); s.go("r1", "r2", { t: "file", wait: 2600 }); s.show("f1", "f2"); } },
          { say: "The switch was perfect. So why was the morning gone?", gap: 0.8, do: (s) => { s.hide("f2"); s.show("ok", "none", "why"); } },
        ] },
      { name: "The bags", draw: (d) => stall(d, "", `${d.g("bub", 486, 100, `<path d="M-60 -34Q-70 -44 -50 -46H50Q70 -44 62 -28V20Q64 38 44 36H4L16 54L-18 36H-46Q-66 36 -60 18Z" fill="#fffdf6" stroke="#0002"/><g transform="translate(0 30) scale(.55)">${red}</g>`, { c: "h" })}${clockSign(d, "sync", 162, 92)}`),
        lines: [
          { by: "jyotsna", say: "The switch was too slow! We need a faster one.", gap: 0.8, do: (s) => { s.look("jyotsna", 1.35); } },
          { by: "phoolchand", say: "When the bus leaves, does the driver ask if all the bags are in?", gap: 0.8, do: (s) => { s.show("bub"); s.cam(470, 180, 1.3); } },
          { by: "raghunandan", say: "He should. And the cloud has a clock for that.", gap: 0.8, do: (s) => { s.hide("bub"); s.show("sync"); s.cam(200, 180, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "", "#b9bcc4", "#97999f")}${d.table(312)}${d.laptop("lap", 320, 270, `${d.text(0, 8, "Switch: ready", { size: 22, w: 800, fill: "#a9ecc4" })}`)}<rect width="640" height="400" fill="#1d243855"/>${d.sign("trouble", 320, 120, "Region 1 has trouble", { size: 34, fill: "#fff1cf", c: "" })}`,
        lines: [
          { say: "Now you. The first region has trouble, and the switch is ready. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Switch at once" }, { l: "B", t: "Read the Last Sync Time" }, { l: "C", t: "Always wait for region 1" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The team did that, and it was quick. But files that hadn't arrived stayed behind. B is better: first read the clock.",
            B: "Yes! It tells you: up to this time, everything has arrived. Now you know what you'd lose, and you can decide.",
            C: "Sometimes that's right. But nobody knows how long it takes, and the users wait too. B is better: read the clock, and then decide." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#cfe3ee"/><path d="M0 270H640V400H0Z" fill="#b7b0a4"/>${house(d, 84, 112, "Region 1")}${house(d, 556, 112, "Region 2")}
          <g transform="translate(505 264) scale(.55)">${bus(d)}</g>
          <rect x="190" y="318" width="240" height="26" rx="13" fill="#46505c"/>${[0, 1, 2, 3, 4, 5].map((k) => `<circle cx="${205 + k * 42}" cy="331" r="9" fill="#b9bfc6"/>`).join("")}
          ${d.g("belt", 0, 0, [0, 1, 2].map((k) => bag(220 + k * 56, 318, ["#4f7a55", "#8a5b3f", "#5c6f9e"][k], 40, 30)).join(""), { c: "slow" })}
          ${d.g("heap", 0, 0, [[52, 380], [106, 380], [160, 380], [78, 344], [134, 344], [106, 308]].map(([x, y], k) => bag(x, y, ["#8a5b3f", "#5c6f9e", "#7c7a3e"][k % 3], 52, 34)).join(""), { c: "h" })}
          ${d.sign("import", 110, 236, "Big import", { fill: "#ffd54a", size: 24 })}
          ${d.g("left", 0, 0, `<rect x="18" y="264" width="178" height="124" rx="22" fill="none" stroke="#c0392b" stroke-width="5" stroke-dasharray="11 8"/><g transform="translate(160 308) scale(.36)">${red}</g>`, { c: "h" })}
          ${d.g("stop", 312, 372, `<circle r="12" fill="#e5484d"/>`, { c: "h" })}
          ${d.rule("A quick switch isn't a full switch.", "First ask what has arrived.")}`,
        lines: [
          { say: "Here's the cause. That morning, a very big import was running.", do: (s) => { s.show("heap", "import"); s.move("belt", 30, 0); } },
          { say: "The copies were late. The switch didn't wait for them.", gap: 0.7, do: (s) => { s.show("stop", "left"); } },
          { say: "A quick switch isn't a full switch. First ask what has arrived.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ app: [1, 2, "App", "📱"], r1: [2.5, 2, "Region 1", "", { fill: "#aab2bd" }], r2: [4, 2, "Region 2"] }, ["app>r1", "r1>r2"],
          `${clockSign(d, "sync", 320, 68, "")}
          ${d.sign("s1", 140, 276, "1 Read", { size: 24, fill: "#a9ecc4" })}${d.sign("s2", 320, 276, "2 Decide", { size: 24, fill: "#a9ecc4" })}${d.sign("s3", 500, 276, "3 Switch", { size: 24, fill: "#a9ecc4" })}
          ${d.sign("one", 500, 236, "Only one region now", { size: 19, fill: "#ffd54a" })}
          ${d.g("copy", 190, 158, `<rect x="-78" y="-50" width="156" height="100" rx="14" fill="#ffffff14" stroke="#f3f5fb" stroke-width="3" stroke-dasharray="9 7"/>${d.text(0, -20, "New copy", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("blocks", 0, 0, [0, 1, 2].map((k) => d.g("b" + k, 148 + k * 42, 182, `<rect x="-17" y="-16" width="34" height="32" rx="6" fill="#8fc1ff"/>`, { c: "h" })).join(""))}
          ${d.sign("day", 320, 300, "Most of a day", { size: 24, fill: "#ffe1c4" })}`),
        lines: [
          { say: "So next time: read the clock, decide, and only then switch.", gap: 0.7, do: (s) => { s.show("s1", "s2", "s3"); } },
          { say: "And plan the way back. After the switch, there's only one region with copies.", gap: 0.7, do: (s) => { s.hide("s1", "s2", "s3", "sync", "app", "r1"); s.show("one"); s.cam(470, 180, 1.35); } },
          { say: "To switch the far copy on again took most of a day.", gap: 0.8, do: (s) => { s.cam(); s.show("copy", "b0", "b1", "b2", "day"); } },
        ] },
      { name: "Told at the tea stall", draw: (d) => d.lesson("Told at the tea stall", "The copy is always a little late.", "Know how late, before you switch.", "And please, count the bags before the bus goes.", d.g("case", 106, 316, `<g transform="scale(1.15)">${red}</g><g transform="translate(44 -96)"><circle r="23" fill="#fffaf0" stroke="#7a4b2a" stroke-width="5"/><path d="M0 0V-14M0 0h10" stroke="#333" stroke-width="4" stroke-linecap="round"/></g>`)),
        lines: [
          { by: "raghunandan", say: "The copy is always a little late.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "Know how late, before you switch.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And please, count the bags before the bus goes.", gap: 0.8, do: (s) => { s.show("l3"); s.on("case", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.off("case", "hop"); s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
