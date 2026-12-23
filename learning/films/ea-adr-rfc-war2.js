/* War story film: sixty ADRs in a month, told at the tea stall */
(() => {
  const T = window.LabFilm.people({});
  const W = ["raghunandan", "jyotsna", "phoolchand"];
  const COL = ["#ffe27a", "#ffb3a7", "#b5e3ff", "#c8edb0", "#e3c8ff"];
  const note = (d, id, x, y, lines, { w = 108, h = 56, fill = "#ffe27a", size = 16, c = "h" } = {}) => d.g(id, x, y, `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="#0003" stroke-width="2"/><circle cy="${-h / 2 + 7}" r="5" fill="#d2452f"/>${lines.map((l, k) => d.text(0, (k - (lines.length - 1) / 2) * (size + 3) + size * 0.55, l, { size, w: 750 })).join("")}`, { c });
  const fridge = (x, y, w, h) => `<ellipse cx="${x + w / 2}" cy="${y + h}" rx="${w * 0.6}" ry="11" fill="#0003"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="#eef3f5" stroke="#9fb0b8" stroke-width="4"/><path d="M${x} ${y + h * 0.3}h${w}" stroke="#9fb0b8" stroke-width="4"/><rect x="${x + w - 24}" y="${y + h * 0.36}" width="10" height="${h * 0.28}" rx="5" fill="#8c9aa3"/>`;
  const sheet = (x, y, k, w = 96) => `<g transform="translate(${x} ${y}) rotate(${(k * 37) % 9 - 4})"><rect x="${-w / 2}" y="-9" width="${w}" height="18" rx="3" fill="${k % 3 ? "#fffdf6" : "#f1ead8"}" stroke="#a9997a" stroke-width="1.5"/><path d="M${-w / 2 + 10} -2h${w * 0.55}M${-w / 2 + 10} 4h${w * 0.4}" stroke="#b9b09c" stroke-width="2"/></g>`;
  const stack = (d, id, x, base, from, n, w, c = "h") => d.g(id, 0, 0, Array.from({ length: n }, (_, k) => sheet(x + ((k * 29) % 13 - 6), base - (from + k) * 14, from + k, w)).join(""), { c });
  const tower = (d, x, base, c) => [0, 1, 2, 3].map((j) => stack(d, "t" + j, x, base, j * 4, 4, 110, c)).join("");
  const office = (d, wall = "#e8e2d2", floor = "#c9b893", sky) => d.room(wall, floor, { sky, extra: `<g transform="translate(30 70)"><path d="M0 44H190M0 108H190" stroke="#8a5a35" stroke-width="8"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${8 + k * 24}" y="${8 + (k % 3) * 5}" width="18" height="${32 - (k % 3) * 5}" fill="${COL[k % 5]}"/><rect x="${14 + k * 22}" y="${76 + (k % 2) * 6}" width="17" height="${28 - (k % 2) * 6}" fill="${COL[(k + 2) % 5]}"/>`).join("")}</g>` });
  const deskLamp = `<path d="M60 340h48M84 340V286l30 -26" stroke="#4a3b30" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M104 244l36 14-12 26-34-24z" fill="#d2702f"/>`;
  const kitchen = (d) => d.room("#f6e3c3", "#d9b98a", { extra: `<path d="M500 30l-140 370h240z" fill="#fff6d0" opacity=".35"/><rect x="40" y="250" width="130" height="86" rx="6" fill="#b9764a"/><rect x="34" y="240" width="142" height="14" rx="5" fill="#8a5a35"/><path d="M70 240q-4 -34 26 -34q30 0 26 34z" fill="#c8614a"/><path d="M122 222l20 -10" stroke="#c8614a" stroke-width="8" stroke-linecap="round"/>` });
  const fridgeNotes = (d) => {
    const P = [[252, 168], [322, 160], [386, 174], [246, 228], [314, 214], [252, 288], [322, 272], [384, 250], [296, 340], [366, 322], [240, 346], [396, 372]];
    const L = ["Milk!", "Eggs", "Call Ma", "Rice", "Bills", "Soap", "Keys", "Tea", "Gas", "Dentist", "Onions", "Door"];
    return P.map(([x, y], k) => `<g transform="rotate(${(k * 41) % 15 - 7} ${x} ${y})">${note(d, "f" + k, x, y, [L[k]], { w: 76, h: 46, fill: COL[k % 5], c: "" })}</g>`).join("");
  };
  const flow = (d, extra, boxes = {}) => d.system({ dec: [1, 2, "Decision", "💡"], rec: [2.5, 2, "Record", "📄"], new: [4, 2, "New people", "👥"], small: [2.5, 4, "Small habits"], ...boxes }, ["dec>rec", "rec>new"], extra);
  const tray = (d, id, x, y, n, t, fill, c = "h") => d.g(id, x, y, `<path d="M-66 -6h132l-10 52h-112z" fill="${fill}" stroke="#0004" stroke-width="2"/><rect x="-50" y="-26" width="100" height="22" rx="3" fill="#fffdf6"/>${d.text(0, -9, n, { size: 20, w: 800 })}${d.text(0, 27, t, { size: 17, w: 800 })}`, { c });

  window.LabFilm.films["ea-adr-rfc-war2"] = { title: "Where is the fridge behind all these notes?", cast: { ...T },
    scenes: [
      { name: "The fridge", draw: (d) => `${kitchen(d)}${fridge(200, 134, 240, 258)}${fridgeNotes(d)}
          <rect x="40" y="10" width="560" height="112" rx="22" fill="#4a2f22ee"/>${d.title("Where is the fridge", "behind all these notes?", 56)}
          ${d.sign("one", 530, 250, ["One note", "matters!"], { fill: "#fff" })}`,
        lines: [{ say: "Somewhere on this fridge is one important note. Good luck!", gap: 0.8, do: (s) => { s.show("one"); s.on("f4", "hop"); } }] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), W, { extra: d.kettle() + d.g("card", 320, 358, `<rect x="-76" y="-32" width="152" height="66" rx="7" fill="#fffdf6" stroke="#3b6ea5" stroke-width="3"/>${d.text(0, -10, "Decision", { size: 18, w: 800, fill: "#3b6ea5" })}${d.text(-54, 20, "What", { size: 17, id: "c1", c: "h" })}${d.text(0, 20, "Why", { size: 17, id: "c2", c: "h" })}${d.text(52, 20, "Cost", { size: 17, id: "c3", c: "h" })}`, { c: "h" }) + d.sign("lost", 590, 352, "Paper?") }),
        lines: [
          { by: "raghunandan", say: "It was at a big company. Teams wrote down their decisions, one or two pages each.", do: (s) => { s.cam(280, 240, 1.15); s.show("card"); } },
          { by: "raghunandan", say: "What did we choose, why, and what does it cost? A good habit.", do: (s) => { s.show("c1", "c2", "c3"); } },
          { by: "phoolchand", say: "I also write everything down. Then I lose the paper.", gap: 0.8, do: (s) => { s.cam(400, 250, 1.2); s.move("kettle", 0, -52); s.show("lost"); } },
        ] },
      { name: "Sixty pages", draw: (d) => `${office(d)}
          ${d.person("member", 528, 270, { style: "side", cloth: "#46698a", s: 1.05 })}${d.table()}${deskLamp}
          ${tower(d, 340, 320, "h")}
          ${d.num("n", 126, 150, "60", "in 4 weeks")}
          ${d.g("letters", 140, 188, `<rect x="-112" y="-58" width="224" height="112" rx="8" fill="#fffdf6" stroke="#d2702f" stroke-width="4"/>${d.text(0, -20, "Small and big", { size: 22, w: 800 })}${d.text(0, 8, "letters", { size: 22, w: 800 })}${d.text(0, 40, "Aa  aA", { size: 24, w: 800, fill: "#d2702f" })}`, { c: "h" })}
          ${d.g("glass", 470, 284, `<path d="M22 22L62 52" stroke="#6b4329" stroke-width="13" stroke-linecap="round"/><circle r="32" fill="#cfeaff99" stroke="#3b2a20" stroke-width="7"/><path d="M-18 -8q6 -14 20 -15" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="62" cy="52" r="13" fill="#b97a4b"/>`, { c: "h" })}
          ${d.bubble("nf", 530, 100, "Where is it?", { fill: "#fff1cf" })}`,
        lines: [
          { say: "One team liked this habit very much. They wrote sixty records in four weeks.", cap: "One team liked this habit very much. They wrote 60 records in 4 weeks.", do: (s) => { s.show("t0", "t1", "t2", "t3", "n"); } },
          { say: "One was only about small and big letters in the code.", do: (s) => { s.hide("n"); s.show("letters"); } },
          { say: "Then someone looked for a really important one. Nobody found it, not even the team.", gap: 0.8, do: (s) => { s.hide("letters"); s.show("glass", "nf"); s.move("glass", -130, -130); } },
        ] },
      { name: "How it works", draw: (d) => flow(d, `${stack(d, "p1", 320, 122, 0, 3, 120)}${stack(d, "p2", 320, 122, 3, 3, 120)}${stack(d, "p3", 320, 122, 6, 2, 120)}${d.sign("q", 548, 76, "?", { size: 40, fill: "#ffd54a" })}`),
        lines: [
          { say: "A team decides, and writes a record. New people read it later, and understand.", do: (s) => { s.send([[92, 158], [320, 158], [548, 158]], { t: "why", ms: 1500 }); } },
          { say: "This team wrote down everything. So why did nobody find the answers?", gap: 0.8, do: (s) => { s.show("p1", "p2", "p3", "q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), W, { extra: d.kettle() + note(d, "n4", 416, 184, ["Mother", "comes today"], { w: 104, h: 62, fill: "#ffb3a7" }) + note(d, "n1", 224, 114, ["Buy milk."], { fill: COL[0] }) + note(d, "n2", 416, 114, ["Close the", "door."], { fill: COL[2] }) + note(d, "n3", 224, 180, ["Breathe."], { fill: COL[3] }) + d.bubble("wh", 320, 78, "Which notes belong there?", { fill: "#fff1cf" }) }),
        lines: [
          { by: "jyotsna", say: "They need a better search!", do: (s) => { s.look("jyotsna", 1.25); } },
          { by: "phoolchand", say: "My wife puts notes on the fridge. \"Buy milk.\" \"Close the door.\" \"Breathe.\"", do: (s) => { s.cam(); s.show("n1", "n2", "n3"); } },
          { by: "phoolchand", say: "Last week, one note said: my mother comes today. Did I see it?", gap: 0.8, do: (s) => { s.show("n4"); s.cam(420, 200, 1.25); } },
          { by: "jyotsna", say: "Oh no. So which notes belong on the fridge?", gap: 0.8, do: (s) => { s.cam(); s.show("wh"); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "#4a4668", "#6a5a6a", "#f0a868")}${d.table(326, "#7a5236")}${tower(d, 380, 320, "")}
          ${d.sign("sixty", 170, 236, "60 records", { size: 34, fill: "#ffd54a", c: "" })}`,
        lines: [
          { say: "Now you. The important records are lost between small ones. What do you do?", gap: 0.8, ask: [{ l: "A", t: "Stop all new records" }, { l: "B", t: "Sit together and sort them" }, { l: "C", t: "Let a boss approve each one" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then it's quiet. But the good habit is gone, and the pile is still there. B is better: sort them together.",
            B: "Good choice! You ban nothing. Half an hour with their lead is enough to learn how to sort.",
            C: "Then every small thing waits for the boss. And the pile stays. B is better: sort them together." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d)}${fridge(150, 30, 340, 380)}
          ${note(d, "real", 420, 120, ["A real choice"], { w: 100, h: 50, fill: "#ff8f5e", c: "h" }).replace("A real choice", "?")}
          ${[0, 1, 2].map((r) => [0, 1, 2].map((k) => note(d, `g${r}${k}`, 215 + k * 100, 94 + r * 92, [["Tabs", "Names", "Spaces", "Commas", "Aa", "Folders", "Logs", "Colours", "Braces"][r * 3 + k]], { w: 90, h: 74, fill: "#ffe27a", c: "" })).join("")).join("")}
          ${d.g("glow", 0, 0, [0, 1, 2].map((r) => [0, 1, 2].map((k) => `<rect x="${166 + k * 100}" y="${53 + r * 92}" width="98" height="82" rx="10" fill="none" stroke="#ff9f43" stroke-width="5"/>`).join("")).join(""), { c: "h" })}
          ${note(d, "front", 320, 190, ["A real choice"], { w: 280, h: 130, fill: "#ff9f6e", size: 34 })}
          ${d.rule("A habit is not a decision.", "Give it its own place.")}`,
        lines: [
          { say: "Here's the cause. Every small habit looked as important as a big decision.", do: (s) => { s.show("glow", "real"); } },
          { say: "A record is for a choice that someone may want to change back.", do: (s) => { s.hide("glow", "real", "g00", "g01", "g02", "g10", "g11", "g12", "g20", "g21", "g22"); s.show("g00", "g02", "g20", "g22", "front"); s.hide("g00", "g02", "g20", "g22"); } },
          { say: "A habit is not a decision. Give it its own place.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => flow(d, `${d.g("pile", 0, 0, stack(d, "a1", 320, 122, 0, 8, 120, ""))}${tray(d, "six", 320, 76, "6", "stay", "#a9ecc4")}${tray(d, "many", 135, 330, "51", "one page", "#ffd98a")}${tray(d, "three", 510, 330, "3", "retired", "#c3c9d1")}`),
        lines: [
          { say: "Fifty-one went to one page of habits. Three were retired. Six stayed.", cap: "51 to one page of habits, 3 retired, 6 stayed.", gap: 0.8, do: (s) => { s.hide("pile"); s.show("many", "three", "six"); s.send([[320, 100], [135, 310]], { t: "51", ms: 1500 }); s.send([[320, 100], [510, 310]], { t: "3", wait: 1200, ms: 1500, stop: true }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Write down real decisions.", "And put small habits on one page.", "In time: her mother comes today!",
          `${fridge(30, 80, 150, 250)}${d.g("six", 0, 0, [[68, 120], [128, 126], [70, 186], [128, 190], [68, 252], [126, 256]].map(([x, y], k) => `<rect x="${x - 23}" y="${y - 20}" width="46" height="40" rx="4" fill="${COL[k % 5]}" stroke="#0003" stroke-width="2"/><path d="M${x - 13} ${y - 3}h26M${x - 13} ${y + 7}h18" stroke="#0006" stroke-width="2.5"/>`).join(""))}${note(d, "mom", 100, 200, ["Mother", "comes", "today"], { w: 100, h: 90, fill: "#ffb3a7", size: 18 })}`),
        lines: [
          { by: "raghunandan", say: "Write down real decisions.", do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "And put small habits on one page.", do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "Then I see it in time: her mother comes today!", gap: 0.8, do: (s) => { s.show("l3", "mom"); s.hide("six"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
