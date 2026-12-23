/* The film of Chapter 9 of The Architecture Atlas: the kite festival with a million strings */
(() => {
  const T = window.LabFilm.team;
  const COL = [["#ff6b5e", "#ffd54a"], ["#4cc3b0", "#fff3c9"], ["#ffb13d", "#d2452f"], ["#7c8cff", "#ffd1e6"], ["#ff8fc4", "#7b2d8c"], ["#8fd14f", "#2f7d57"]];
  const kite = (d, id, x, y, s, k, c = "", mood = "smile") => d.g(id, x, y, `
    <path d="M0 46C-16 66 18 78 0 98C-12 112 8 120 2 130" stroke="#fff" stroke-width="3" fill="none"/><path d="M-9 64l18 10v-12l-18 12zM-8 96l18 10v-12l-18 12z" fill="${COL[k][1]}"/>
    <path d="M0 -50L38 -4L0 48L-38 -4Z" fill="${COL[k][0]}"/><path d="M0 -50L38 -4H0ZM0 48L-38 -4H0Z" fill="${COL[k][1]}" opacity=".55"/><path d="M0 -50V48M-38 -4H38" stroke="#0003" stroke-width="2.5"/>
    <circle cx="-11" cy="-10" r="5.5" fill="#fff"/><circle cx="11" cy="-10" r="5.5" fill="#fff"/><circle cx="-10" cy="-9" r="2.8" fill="#1d1a19"/><circle cx="12" cy="-9" r="2.8" fill="#1d1a19"/>
    <path d="${mood === "smile" ? "M-9 6q9 9 18 0" : "M-8 10h16"}" stroke="#1d1a19" stroke-width="3" fill="none" stroke-linecap="round"/>`, { s, c });
  const roofs = (col = "#1a1238") => `<path d="M0 400V322H70V296H150V330H214V306H296V338H360V300H452V326H520V290H596V318H640V400Z" fill="${col}"/><g fill="#ffd98a">${[[26, 344], [96, 322], [122, 322], [240, 332], [268, 332], [386, 326], [420, 326], [544, 316], [570, 316], [484, 350], [176, 356], [322, 362]].map(([x, y]) => `<rect x="${x}" y="${y}" width="13" height="16" rx="2"/>`).join("")}</g>`;
  const dusk = () => `<rect width="640" height="400" fill="#33276b"/><path d="M0 170H640V400H0Z" fill="#5b3a86"/><path d="M0 236H640V400H0Z" fill="#a34d7f"/><path d="M0 286H640V400H0Z" fill="#e8825a"/>${roofs()}`;
  // Falguni has pink chalk on her nose
  const falguni = (d, x, y, s) => d.who("falguni", x, y, s).replace('<g class="smile">', '<ellipse cx="1" cy="-59" rx="7.5" ry="6" fill="#ff7fb0"/><circle cx="9" cy="-52" r="2" fill="#ff9fc4"/><g class="smile">');
  const chalk = (y = 0) => `<rect x="-11" y="${y}" width="22" height="64" rx="6" fill="#ff8fbb"/><rect x="-11" y="${y}" width="8" height="64" rx="4" fill="#ffb7d2"/><path d="M-12 ${y + 12}h24" stroke="#f4e6c8" stroke-width="6"/>`;
  const machine = (d, id, x, y, w, h, inner, c = "") => d.g(id, x, y, `<rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="9" fill="#46586a"/><g stroke="#2c3947" stroke-width="4">${Array.from({ length: Math.floor(h / 26) }, (_, k) => `<path d="M${-w / 2 + 9} ${-h + 18 + k * 26}h${w - 18}"/>`).join("")}</g>${inner}`, { c });
  // The same drawing twice: how the game works, and later the repair
  const db = (d, x, y) => d.g("db", x, y, `<path d="M-76 -70V70C-76 98 76 98 76 70V-70Z" fill="#dfe8f5"/><ellipse cy="-70" rx="76" ry="24" fill="#f7faff" stroke="#b9c8dd" stroke-width="3"/>${d.text(0, -20, "Database", { size: 22, w: 800 })}`);
  const phones = (d, x, y) => d.node("phones", x, y, "Players", { icon: "📱", w: 134 });

  window.LabFilm.films["atl-c09"] = { title: "The kite festival with a million strings", cast: { ...T },
    scenes: [
      { name: "The festival", draw: (d) => `${dusk()}
          ${kite(d, "k1", 92, 210, 0.95, 0, "hop")}${kite(d, "k2", 214, 190, 0.7, 1, "shake")}${kite(d, "k3", 322, 206, 1.05, 2, "hop")}${kite(d, "k4", 442, 188, 0.75, 3, "shake")}${kite(d, "k5", 552, 200, 0.95, 4, "hop")}
          ${d.title("The kite festival", "with a million strings", 58)}${d.bubble("peace", 402, 348, "It's very peaceful!", { fill: "#fff1cf" })}
          ${d.person("granny", 252, 352, { style: "knot", hair: "#eeeeee", glasses: true, bindi: true, cloth: "#7d3c98", shawl: "#f0c75e", skin: "#b57748", s: 0.72, c: "h" })}`,
        lines: [
          { say: "It's festival evening. Three hundred thousand people want to fly kites on their phones.", cap: "It's festival evening. 300,000 people want to fly kites on their phones.", gap: 0.4 },
          { say: "Then every kite stops in the air. One grandmother writes: it's very peaceful!", gap: 0.8, do: (s) => { ["k1", "k3", "k5"].forEach((k) => s.off(k, "hop")); ["k2", "k4"].forEach((k) => s.off(k, "shake")); s.hide("t1", "t2"); s.show("granny", "peace"); s.cam(350, 270, 1.35); } },
        ] },
      { name: "The pink nose", draw: (d) => `${d.naksha()}
          ${falguni(d, 176, 262, 1.32)}${d.who("gargi", 500, 262, 1.25)}${d.table()}${d.cups(300, 380)}
          ${d.sign("stop", 340, 178, ["Stopped at", "27,000 players"], { fill: "#e5484d", ink: "#fff", size: 23 })}
          ${machine(d, "m1", 296, 326, 42, 50, "", "h")}${machine(d, "m2", 372, 326, 84, 200, `<rect x="-34" y="-128" width="68" height="40" rx="6" fill="#ffd54a"/>${d.text(0, -99, "x 4", { size: 30, w: 800 })}`, "h")}
          ${d.g("string", 338, 0, `<path d="M0 0V126" stroke="#f7f1e2" stroke-width="6"/><path d="M0 0V126" stroke="#b69a6b" stroke-width="2" stroke-dasharray="7 5"/><g transform="translate(0 120) scale(1.7)">${chalk()}</g>`, { c: "h" })}`,
        lines: [
          { say: "The next morning, Falguni comes to the architects. The game is hers. And her nose is pink.", gap: 0.4, do: (s) => s.cam(240, 210, 1.3) },
          { by: "falguni", say: "At twenty-seven thousand players, everything stopped!", cap: "At 27,000 players, everything stopped!", gap: 0.3, do: (s) => { s.cam(); s.show("stop"); } },
          { by: "falguni", say: "So our database got a machine that's four times bigger. Tonight we're ready.", gap: 0.4, do: (s) => { s.hide("stop"); s.show("m1", "m2"); } },
          { by: "gargi", say: "And why is there chalk on your nose?", gap: 0.5, do: (s) => { s.hide("m1", "m2"); s.cam(400, 200, 1.25); } },
          { by: "falguni", say: "We have one chalk for our top scores. Everybody pulled, and the string broke!", gap: 0.7, do: (s) => { s.cam(280, 190, 1.12); s.show("string"); s.on("string", "shake"); } },
        ] },
      { name: "The second evening", draw: (d) => `${dusk()}
          ${d.g("bar1", 0, 0, `<rect x="70" y="150" width="216" height="46" rx="10" fill="#ffd54a"/>${d.text(178, 181, "27,000 players", { size: 24, w: 800 })}`)}
          ${d.text(70, 130, "Yesterday", { size: 24, w: 700, fill: "#fff", a: "start", id: "y1" })}
          ${d.g("bar2", 0, 0, `<rect x="70" y="256" width="240" height="46" rx="10" fill="#ff8f8f"/>${d.text(190, 287, "30,000 players", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.text(70, 236, "Today, 4 times bigger", { size: 24, w: 700, fill: "#fff", a: "start", id: "y2" })}
          ${kite(d, "a", 420, 170, 0.8, 0, "hop")}${kite(d, "b", 540, 150, 1, 1, "hop")}
          ${d.g("sleep", 460, 390, `<rect x="-96" y="-286" width="192" height="286" rx="16" fill="#46586a"/><rect x="-78" y="-268" width="156" height="122" rx="10" fill="#20303f"/><path d="M-50 -216q14 12 28 0M22 -216q14 12 28 0" stroke="#7df0a8" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cy="-180" rx="13" ry="10" fill="#7df0a8"/><rect x="-78" y="-130" width="156" height="34" rx="8" fill="#20303f"/><rect x="-74" y="-126" width="18" height="26" rx="5" fill="#7df0a8"/>${d.text(12, -106, "11% busy", { size: 20, w: 800, fill: "#fff" })}<g stroke="#2c3947" stroke-width="5"><path d="M-74 -74H74M-74 -50H74M-74 -26H74"/></g>`, { c: "h" })}
          ${d.g("zzz", 584, 84, d.text(0, 0, "Z z z", { size: 34, w: 800, fill: "#fff" }), { c: "h" })}`,
        lines: [
          { say: "Evening comes. This time, the game passes yesterday's number.", gap: 0.4, do: (s) => s.cam(350, 190, 1.08) },
          { say: "But at thirty thousand, every kite hangs still again.", cap: "But at 30,000, every kite hangs still again.", gap: 0.6, do: (s) => { s.cam(); s.show("bar2"); s.off("a", "hop"); s.off("b", "hop"); } },
          { say: "And the big machine? It's nearly asleep. So why is everybody waiting?", gap: 1, do: (s) => { s.hide("a", "b"); s.show("sleep", "zzz"); s.on("sleep", "hop"); } },
        ] },
      { name: "How the game works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 168, 110, 238, 110)}${d.wire("w2", 382, 110, 454, 122)}
          ${phones(d, 98, 110)}${d.node("srv", 310, 110, "24 servers", { icon: "🖥️", w: 146 })}${db(d, 534, 134)}
          ${d.g("list", 534, 162, `<rect x="-66" y="-19" width="132" height="38" rx="7" fill="#ffd54a"/>${d.text(0, 7, "Top scores", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("sky", 220, 294, `<rect x="-190" y="-86" width="380" height="172" rx="16" fill="#8fd0ee"/><path d="M-190 60H190V70Q190 86 174 86H-174Q-190 86 -190 70Z" fill="#c98a5a"/>${d.text(0, 79, "One sky: 6 players, 90 seconds", { size: 18, w: 800, fill: "#3b2210" })}`, { c: "h" })}
          ${[0, 1, 2, 3, 4, 5].map((k) => kite(d, "s" + k, 66 + k * 62, 262 + (k % 2) * 22, 0.44, k, "h")).join("")}
          ${d.sign("cut", 190, 234, "Cut!", { fill: "#e5484d", ink: "#fff", size: 19 })}`,
        lines: [
          { say: "This is the game. Six players share one sky. They cut each other's strings.", gap: 0.3, do: (s) => { s.show("sky", "s0", "s1", "s2", "s3", "s4", "s5"); s.on("s1", "shake"); s.on("s4", "shake"); } },
          { say: "Every pull goes to a server, and then into the database.", gap: 0.4, do: (s) => { s.off("s1", "shake"); s.off("s4", "shake"); [0, 700, 1400].forEach((w) => s.send([[98, 110], [310, 110], [500, 120]], { t: "Pull", fill: "#c9f2d6", wait: w })); } },
          { say: "When a kite is cut, the list of top scores changes. For all of India.", gap: 0.6, do: (s) => { s.show("list"); s.move("s2", 0, 34, 0.7); s.show("cut"); s.send([[98, 110], [310, 110], [534, 160]], { t: "Cut!", fill: "#ffc1b8", wait: 300 }); } },
        ] },
      { name: "The war room", draw: (d) => `${d.naksha("#4a4482")}
          ${d.who("nachiket", 74, 262, 0.98)}${d.who("dhananjay", 197, 262, 0.98)}${d.who("lopamudra", 320, 262, 0.98)}${d.who("gargi", 443, 262, 0.98)}${falguni(d, 566, 262, 0.98)}${d.table()}${d.cups(125, 250, 372, 500)}
          ${d.sign("wait", 320, 88, ["616 of 640 connections:", "waiting"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}
          ${d.crow("oh", 520, 98, "OH!", 0.8)}`,
        lines: [
          { by: "nachiket", say: "We need a machine that's ten times bigger!", gap: 0.3, do: (s) => s.cam(150, 245, 1.5) },
          { by: "dhananjay", say: "I looked at the price. Please sit down first.", gap: 0.6, do: (s) => s.cam(200, 240, 1.6) },
          { by: "nachiket", say: "Or is it robots? Some phones ask three hundred times a minute!", cap: "Or is it robots? Some phones ask 300 times a minute!", gap: 0.3, do: (s) => { s.cam(140, 245, 1.45); s.on("nachiket", "hop"); } },
          { by: "lopamudra", say: "That started after the freeze. Look: nearly all connections only wait.", gap: 0.5, do: (s) => { s.off("nachiket", "hop"); s.cam(320, 190, 1.2); s.show("wait"); } },
          { by: "gargi", say: "Falguni, how many people can hold your chalk?", gap: 0.6, do: (s) => { s.hide("wait"); s.cam(500, 230, 1.45); } },
          { by: "falguni", say: "One. Why? ... Oh!", cap: "One. Why? … Oh!", gap: 1, do: (s) => { s.show("oh"); s.cam(500, 190, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 50, "18:50, and the festival ends at 22:00"),
        lines: [
          { say: "Now you. Thirty thousand kites hang still, and the evening ends at ten. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Each server counts cuts in its own memory, and updates the list every 10 seconds" },
            { l: "B", t: "Move the database to a machine that's 10 times bigger than yesterday's" },
            { l: "C", t: "Let only 25,000 players in, and show all others a friendly waiting page" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Thousands of cuts become a few small updates. The list is ten seconds old, and nobody will notice.",
            B: "It feels safe. But the machine is nearly asleep. You'd pay for a very big machine that waits too. A is better: count in memory, and update the list every ten seconds.",
            C: "That's honest and quick. But most people get no festival at all. You'd protect the limit, and not remove it. A is better: count in memory, and update the list every ten seconds." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d3b0"/><path d="M0 326H640V400H0Z" fill="#b98a5c"/>
          <rect x="376" y="40" width="240" height="190" rx="8" fill="#7a4b2a"/><rect x="388" y="52" width="216" height="166" rx="4" fill="#23463a"/>${d.text(474, 88, "Top scores", { size: 26, w: 800, fill: "#fff" })}<path d="M410 112h110M410 134h80M410 156h96" stroke="#ffffff80" stroke-width="5" stroke-linecap="round"/>
          <path d="M590 40Q600 160 470 236" stroke="#f7f1e2" stroke-width="5" fill="none"/>
          ${d.g("chalk", 450, 236, `<g transform="rotate(38) scale(1.15)">${chalk(-20)}</g>`)}
          ${[0, 1, 2, 3, 4, 5].map((k) => kite(d, "q" + k, 392 - k * 72, 268 + (k % 2) * 8, 0.62, k, "", "wait")).join("")}
          ${d.sign("ms", 190, 90, ["One cut: 3.6 milliseconds", "At most 278 cuts a second"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}
          <g data-id="shirt" class="h"><rect width="640" height="400" fill="#ffd98a"/>${d.who("dhananjay", 320, 236, 2.35).replace("</g></g>", "</g></g>")}<rect x="222" y="268" width="196" height="112" rx="10" fill="#fff"/>${d.text(320, 312, "4 x the machine", { size: 23, w: 800 })}${d.text(320, 354, "+11% players", { size: 27, w: 800, fill: "#d2452f" })}</g>
          ${d.rule("The machine wasn't too weak.", "Everybody waited for one row.")}`,
        lines: [
          { say: "Here's the cause. The top list is one single row. It's like one chalk.", gap: 0.4, do: (s) => { s.cam(440, 190, 1.2); s.on("chalk", "shake"); } },
          { say: "Only one cut at a time can change it. All of India stands in the queue.", gap: 0.5, do: (s) => { s.cam(); s.show("ms"); s.off("chalk", "shake"); s.on("q0", "hop"); } },
          { by: "dhananjay", say: "Four times the machine, eleven percent more players. I'd like that on a T-shirt.", gap: 0.8, do: (s) => { s.hide("ms"); s.show("shirt"); } },
          { say: "The machine wasn't too weak. Everybody waited for one row.", gap: 1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 168, 110, 238, 110)}${d.wire("w2", 382, 110, 454, 122)}${d.wire("w3", 310, 142, 310, 196, "h")}
          ${phones(d, 98, 110)}${d.node("srv", 310, 110, "24 servers", { icon: "🖥️", w: 146 })}${d.node("actor", 310, 110, "Sky owners", { icon: "🪁", w: 156, fill: "#ffd54a", c: "h" })}${db(d, 534, 134)}
          ${d.g("list", 534, 162, `<rect x="-66" y="-19" width="132" height="38" rx="7" fill="#ffd54a"/>${d.text(0, 7, "Top scores", { size: 20, w: 800 })}`)}
          ${d.g("note", 310, 190, `<rect x="-94" y="-40" width="188" height="84" rx="8" fill="#fffdf6"/>${d.text(0, -12, "My own count", { size: 19, w: 800 })}<g stroke="#ff5f98" stroke-width="6" stroke-linecap="round"><path d="M-46 6v26M-32 6v26M-18 6v26M-4 6v26M-54 28L4 10M26 6v26M42 6v26"/></g>`, { c: "h" })}
          ${d.g("tally", 310, 232, `<rect x="-104" y="-36" width="208" height="92" rx="10" fill="#0f1d30"/>${Array.from({ length: 64 }, (_, k) => `<rect x="${-95 + (k % 16) * 12}" y="${-28 + Math.floor(k / 16) * 12}" width="9" height="9" rx="2" fill="${["#ff8fbb", "#ffd54a", "#7df0a8", "#8fc1ff"][(k * 7) % 4]}"/>`).join("")}${d.text(0, 45, "64 small counts", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("o" + k, 100 + k * 170, 304, `<rect x="-74" y="-64" width="148" height="128" rx="14" fill="#8fd0ee"/><rect x="-74" y="26" width="148" height="38" rx="12" fill="#ffd54a"/>${d.text(0, 51, "My sky!", { size: 20, w: 800 })}${kite(d, "ok" + k, 0, -28, 0.5, k * 2)}`, { c: "h" })).join("")}
          ${d.g("late", 310, 336, `<rect x="-250" y="-26" width="500" height="52" rx="12" fill="#ffffff1c"/>${d.text(0, 8, "The price: up to 5 seconds of moves lost", { size: 22, w: 700, fill: "#ffd1a8" })}`, { c: "h" })}
          ${d.g("before", 30, 326, `<rect x="0" y="-17" width="44" height="34" rx="7" fill="#ff8f8f"/>${d.text(56, 8, "Before: 30,000 players", { size: 21, w: 800, fill: "#fff", a: "start" })}`, { c: "h" })}
          ${d.g("after", 30, 368, `<rect x="0" y="-17" width="440" height="34" rx="7" fill="#7df0a8"/>${d.text(220, 8, "Test: 300,000 players", { size: 21, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "The quick repair: each server counts alone, and writes every ten seconds. The kites fly again!", gap: 0.4, do: (s) => { s.show("note"); s.send([[350, 110], [534, 160]], { t: "+ cuts", fill: "#ffb7d2", wait: 1500, ms: 1500 }); } },
          { say: "Then the real repair. Every sky gets its own owner in memory, an actor.", gap: 0.4, do: (s) => { s.hide("srv", "note"); s.show("actor", "o0", "o1", "o2"); s.on("actor", "hot"); } },
          { say: "Sixty-four small counts make the top list. The database gets the results later.", cap: "64 small counts make the top list. The database gets the results later.", gap: 0.4, do: (s) => { s.off("actor", "hot"); s.hide("o0", "o1", "o2"); s.show("w3", "tally"); s.send([[310, 110], [310, 220]], { t: "Cut!", fill: "#ffc1b8" }); s.send([[330, 110], [520, 126]], { t: "Results", fill: "#c9f2d6", wait: 1800, ms: 1600 }); } },
          { say: "The price: if a machine dies, up to five seconds of moves are lost.", gap: 0.5, do: (s) => { s.show("late"); s.on("actor", "shake"); } },
          { say: "But now the test holds three hundred thousand players, and not thirty thousand.", cap: "But now the test holds 300,000 players, and not 30,000.", gap: 0.8, do: (s) => { s.off("actor", "shake"); s.hide("late"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["A row in a database is", "one piece of chalk."], "Give each thing one owner.", "Write down what you may lose.", `
          <rect x="22" y="196" width="166" height="124" rx="7" fill="#7a4b2a"/><rect x="32" y="206" width="146" height="104" rx="3" fill="#23463a"/><path d="M50 232h76M50 252h56M50 272h66" stroke="#ffffff80" stroke-width="5" stroke-linecap="round"/><g transform="translate(150 236) rotate(16)">${chalk()}</g>
          ${kite(d, "k", 104, 88, 0.95, 0)}`),
        lines: [
          { by: "gargi", say: "A row in a database is one piece of chalk.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So give each thing one owner. And write down what you may lose.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And sorry, grandmother. The sky isn't peaceful any more.", gap: 0.7, do: (s) => { s.on("k", "hop"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
