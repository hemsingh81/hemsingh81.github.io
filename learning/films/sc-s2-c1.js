/* The Scale Chronicles, season 2, case 1: the fish curry that filled the disk */
(() => {
  const T = window.LabFilm.team;
  const wall = (d) => d.room("#efe6da", "#cdb89d");
  const jar = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-46 -84H46V-8Q46 4 32 4H-32Q-46 4 -46 -8Z" fill="#b9c2c9"/><path d="M-30 -80V0" stroke="#fff9" stroke-width="7"/><ellipse cy="-84" rx="48" ry="10" fill="#dfe4e8" stroke="#8d98a1" stroke-width="3"/><rect x="-42" y="-52" width="84" height="28" rx="6" fill="#fffdf6"/>${d.text(0, -32, "Debt jar", { size: 18, w: 800 })}`, { s });
  const can = (d, id, x, y, c = "", s = 1) => d.g(id, x, y, `<circle r="36" fill="#6b7b8c" stroke="#44515f" stroke-width="5"/><g fill="#44515f"><circle cy="-20" r="7"/><circle cy="20" r="7"/></g><rect x="-28" y="-13" width="56" height="26" rx="6" fill="#ffe08a"/>${d.text(0, 6, "4 GB", { size: 19, w: 800 })}`, { c, s });
  const pot = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-30 -76q-12 -18 0 -34M4 -80q-12 -18 0 -34M36 -76q-12 -18 0 -34" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".75"/><path d="M-78 -46C-90 46 90 46 78 -46Z" fill="#a85a36"/><ellipse cy="-46" rx="82" ry="19" fill="#8c4527"/><ellipse cy="-46" rx="66" ry="12" fill="#d9582f"/><path d="M-36 -48q14 -9 28 0q-14 9 -28 0M14 -44q12 -8 24 0q-12 8 -24 0" fill="#f0a35c"/>`, { s, c });
  const camera = (d, x, y) => d.g("cam", x, y, `<path d="M0 0L-28 92M0 0L28 92M0 0V92" stroke="#4a4038" stroke-width="7" stroke-linecap="round"/><rect x="-42" y="-48" width="84" height="54" rx="9" fill="#39434f"/><circle cx="-14" cy="-21" r="17" fill="#8fb6d8" stroke="#22303c" stroke-width="5"/><circle cx="24" cy="-32" r="5" fill="#e06a5a"/>`);
  const kitchen = (d) => `<rect width="640" height="400" fill="#f1dcc0"/><path d="M0 300H640V400H0Z" fill="#b98a5c"/><rect x="36" y="100" width="118" height="100" rx="8" fill="#f6b56b" stroke="#7a4b2a" stroke-width="7"/><path d="M95 100v100M36 150h118" stroke="#7a4b2a" stroke-width="4"/><path d="M420 120H610" stroke="#7a4b2a" stroke-width="8"/><g fill="#c98a4a"><rect x="440" y="88" width="30" height="28" rx="6"/><rect x="486" y="82" width="30" height="34" rx="6"/><rect x="532" y="92" width="34" height="24" rx="6"/></g>`;
  const phoneErr = (d, id, x, y, c = "") => d.phone(id, x, y, `<circle cy="-24" r="22" fill="#d9664f"/>${d.text(0, -15, "!", { size: 28, w: 800, fill: "#fff" })}${d.text(0, 28, "Error 500", { size: 18, w: 800 })}`, { c, s: 1.1 });

  window.LabFilm.films["sc-s2-c1"] = { title: "The fish curry that filled the disk", cast: { ...T },
    scenes: [
      { name: "The curry", draw: (d) => `${kitchen(d)}${pot(d, "pot", 320, 320, 1.3)}${camera(d, 540, 250)}${d.text(250, 46, "The fish curry", { size: 38, w: 800, fill: "#5a2c14" })}${d.text(250, 88, "that filled the disk", { size: 38, w: 800, fill: "#a8431f" })}`,
        lines: [ { say: "This is a very good fish curry. Tonight, it stops a whole website.", gap: 0.8 } ] },
      { name: "Publish", draw: (d) => `${kitchen(d)}
          ${d.g("kitchen", 0, 0, `${d.who("vasanth", 300, 240, 1.25)}${pot(d, "pot", 300, 350, 1)}${camera(d, 500, 250)}`)}
          ${d.phone("ph", 405, 285, `<rect x="-40" y="-22" width="80" height="34" rx="9" fill="#2f8f6b"/>${d.text(0, 1, "Publish", { size: 18, w: 800, fill: "#fff" })}`, { c: "h", s: 0.85 })}
          ${d.g("chitra", 510, 270, `<rect x="-100" y="-60" width="200" height="130" rx="12" fill="#fffdf6" stroke="#7a4b2a" stroke-width="5"/>${d.text(0, -22, "Chitra", { size: 30, w: 800 })}${d.text(0, 10, "a video company", { size: 18 })}${d.text(0, 42, "5 people", { size: 22, w: 800, fill: "#a8431f" })}`, { c: "h" })}
          ${d.g("film", 0, 0, can(d, "reel", 250, 90, "", 1.2), { c: "h slow" })}`,
        lines: [
          { by: "vasanth", say: "Taste first, talk later! Twelve minutes, in the best quality. I press Publish.", cap: "Taste first, talk later! 12 minutes, in 4K. I press Publish.", gap: 0.5, do: (s) => { s.show("ph"); s.cam(270, 220, 1.2); } },
          { say: "His film is four gigabytes. It travels to Chitra, a video company with five people.", cap: "His film is 4 GB. It travels to Chitra, a video company with 5 people.", gap: 0.4, do: (s) => { s.cam(); s.hide("ph"); s.move("kitchen", -170, 40, 0.55); s.show("chitra", "film"); s.move("film", 260, 75); } },
        ] },
      { name: "The flat", draw: (d) => `${wall(d)}
          <rect x="40" y="140" width="130" height="90" rx="20" fill="#9a6f8c"/><g transform="translate(456 232)"><path d="M0 0V-90" stroke="#5a4636" stroke-width="7"/><path d="M-30 -80L-18 -124H18L30 -80Z" fill="#f4c96a"/></g>
          ${d.who("gokul", 250, 262, 1.3)}${d.table()}${d.laptop("lap", 120, 318, d.text(0, 6, "Chitra office", { size: 20, fill: "#fff" }), { s: 0.8 })}
          ${d.sign("inv", 250, 60, "Investors: tomorrow 10:00", { c: "" })}
          ${phoneErr(d, "err", 520, 270, "h")}`,
        lines: [
          { by: "gokul", say: "Investors come tomorrow at ten. And my mother's phone shows an error!", cap: "Investors come tomorrow at 10:00. And my mother's phone shows an error!", gap: 0.6, do: (s) => { s.show("err"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          <g data-id="vis"><rect x="34" y="150" width="270" height="150" rx="12" fill="#fffdf6"/><path d="M54 240H284" stroke="#3d7f6e" stroke-width="6" stroke-linecap="round"/>${d.text(169, 184, "Visitors", { size: 24, w: 800 })}</g>
          <g transform="translate(490 300)"><rect x="-62" y="-160" width="124" height="160" rx="10" fill="#46586a"/><path d="M-44 -100H44M-44 -70H44M-44 -40H44" stroke="#2c3947" stroke-width="7"/></g>${d.text(490, 328, "Server", { size: 22, w: 800 })}
          ${d.lamp("on", 490, 164)}${d.g("off", 490, 164, `<circle r="11" fill="#6d7680"/>`, { c: "h" })}
          ${d.num("n", 320, 90, "16", "requests a second")}
          ${d.g("bars", 110, 80, d.bars("b", 0, 0, 260, [["Tonight", 16, "16", "#ffd166"], ["Normal limit", 100, "100", "#8fc1ff"]], { c: "", ink: "#22303c" }), { c: "h" })}`,
        lines: [
          { by: "sharada", say: "There are no more visitors than yesterday. Only sixteen page requests a second.", cap: "There are no more visitors than yesterday. Only 16 page requests a second.", gap: 0.6, do: (s) => { s.cam(270, 190, 1.15); s.show("n"); } },
          { say: "The server can do a hundred. So why is it down?", cap: "The server can do 100. So why is it down?", gap: 1, do: (s) => { s.cam(); s.hide("n", "on", "vis"); s.show("bars", "off"); } },
        ] },
      { name: "How Chitra works", draw: (d) => d.system({ ph: [1, 2, "Phone", "📱", { c: "h" }], web: [2, 2, "Web server", "", { c: "h" }], disk: [3, 2, "Disk", "💾", { c: "h" }], conv: [3, 3, "Converter", "", { c: "h" }], db: [4, 2, "Database", "", { c: "h", drum: true }] }, ["ph>web", "web>disk", "disk>conv", "db>disk"],
            `${d.g("spin", 92, 104, `<circle r="17" fill="none" stroke="#ffffff33" stroke-width="6"/><path d="M0 -17A17 17 0 0 1 17 0" fill="none" stroke="#ffd54a" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
             ${d.g("one", 0, 0, `<rect x="166" y="96" width="460" height="200" rx="18" fill="none" stroke="#ffd54a" stroke-width="4" stroke-dasharray="10 9"/>${d.text(396, 328, "One machine", { size: 24, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`),
        lines: [
          { say: "The film goes to the web server, and onto the disk.", gap: 0.4, do: (s) => { s.show("ph", "web", "disk"); s.go("ph", "web", { t: "film", wait: 700 }); s.go("web", "disk", { t: "film", wait: 2200 }); } },
          { say: "Then a converter makes smaller versions, while the phone waits.", gap: 0.4, do: (s) => { s.show("conv", "spin"); s.go("disk", "conv", { t: "film", wait: 600 }); } },
          { say: "The database writes on that disk too. Everything lives on one machine.", gap: 0.6, do: (s) => { s.show("db"); s.show("one"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(wall(d), ["gokul", "sharada", "pavitra", "raghunath"], { tea: false, extra: `
            ${d.sign("conv", 244, 82, ["Converters:", "775 of 800%"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}
            ${d.sign("why", 396, 80, "Why, though?", { size: 22 })}
            ${can(d, "c1", 190, 346, "h", 0.8)}${can(d, "c2", 450, 346, "h", 0.8)}
            ${jar(d, "jar", 320, 350, 0.85)}
            ${d.g("coin", 320, 254, `<circle r="20" fill="#e8bd4a" stroke="#a87d1c" stroke-width="3"/>${d.text(0, 6, "₹10", { size: 17, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "gokul", say: "Maybe Vasanth's fans found us? All of them?", gap: 0.6, do: (s) => s.cam(160, 220, 1.3) },
          { by: "sharada", say: "No. But two converters eat nearly the whole machine.", gap: 0.5, do: (s) => { s.cam(250, 200, 1.25); s.show("conv"); } },
          { by: "pavitra", say: "Why are there two big files? He sent only one film.", gap: 0.8, do: (s) => { s.hide("conv"); s.cam(330, 220, 1.1); s.show("why", "c1", "c2"); } },
          { by: "raghunath", say: "And who warned us about the disk?", gap: 0.7, do: (s) => { s.hide("why", "c1", "c2"); s.cam(480, 220, 1.3); } },
          { by: "sharada", say: "The alarm did. I muted it. Ten rupees for the jar.", cap: "The alarm did. I muted it. ₹10 for the jar.", gap: 0.8, do: (s) => { s.cam(300, 270, 1.3); s.show("coin"); s.move("coin", 0, 24); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(22, 20, "22:20, and the investors come at 10:00"),
        lines: [
          { say: "Now you. The site is up again. What do you change tonight?", gap: 0.2, ask: [
            { l: "A", t: "Rent a machine that's four times bigger" },
            { l: "B", t: "Say \"we're working on it\", and convert the films later, at night" },
            { l: "C", t: "Let the app wait longer before it sends a film again" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The converter takes every core it finds. The pages would starve again, on a more expensive machine. B is better.",
            B: "Good choice! A film may need a day. But the pages stay fast, and nobody waits in the front hall.",
            C: "That stops the second copy. But one film still takes the whole machine. B is better." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f0ddc4"/><path d="M0 300H640V400H0Z" fill="#c49b72"/><path d="M0 0H640V26Q600 56 560 26Q520 56 480 26Q440 56 400 26Q360 56 320 26Q280 56 240 26Q200 56 160 26Q120 56 80 26Q40 56 0 26Z" fill="#c4694f"/>
          ${d.person("cook", 66, 214, { style: "short", cloth: "#5c7f8a", s: 0.85, moustache: "#2a211d" })}
          <rect x="20" y="250" width="220" height="90" rx="8" fill="#8a5a35"/>${d.text(130, 302, "Front desk", { size: 22, w: 800, fill: "#fff" })}<rect x="128" y="236" width="76" height="14" rx="5" fill="#39434f"/>
          ${pot(d, "small", 166, 236, 0.42)}${pot(d, "big", 166, 234, 0.85, "h")}${pot(d, "big2", 318, 234, 0.85, "h")}
          <rect x="556" y="150" width="70" height="150" rx="6" fill="#7a4b2a"/>
          ${[0, 1].map((k) => d.person("q" + k, 590 - k * 56, 232, { style: k ? "bun" : "side", cloth: k ? "#7d5a94" : "#4f7a55", s: 0.62 })).join("")}
          ${[2, 3].map((k) => d.person("q" + k, 590 - k * 56, 232, { style: k % 2 ? "long" : "short", cloth: k % 2 ? "#b0812f" : "#46698a", s: 0.62, c: "h" })).join("")}
          ${d.g("sack", 480, 384, `<path d="M-50 0C-66 -50 -38 -66 -20 -78L-28 -96H28L20 -78C38 -66 66 -50 50 0Z" fill="#e7d3a8" stroke="#a98d5c" stroke-width="3"/>${d.text(0, -28, "Database", { size: 18, w: 800 })}`)}
          ${d.g("grey", 480, 384, `<path d="M-50 0C-66 -50 -38 -66 -20 -78L-28 -96H28L20 -78C38 -66 66 -50 50 0Z" fill="#a7a7a7"/>${d.text(0, -28, "Database", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.sign("second", 318, 132, "Second try", { size: 22 })}
          ${d.sign("full", 320, 90, "Disk: 100% full", { fill: "#a8431f", ink: "#fff", size: 26 })}
          ${[0, 1, 2, 3, 4, 5].map((k) => can(d, "f" + k, 60 + k * 68, 368, "h", 0.8)).join("")}
          ${d.rule("Don't do heavy work while somebody waits.", "Take it. Do it later.").replace(/font-size="30"/g, 'font-size="27"')}`,
        lines: [
          { say: "Chitra cooked at the front desk. One guest ordered for two hundred.", cap: "Chitra cooked at the front desk. One guest ordered for 200.", gap: 0.4, do: (s) => { s.hide("small"); s.show("big", "q2", "q3"); } },
          { say: "After ten minutes, the phone thought nobody was there. It sent everything again.", cap: "After 10 minutes, the phone thought nobody was there. It sent everything again.", gap: 0.5, do: (s) => { s.show("big2", "second"); } },
          { say: "Every try made up to three copies. Then the disk was full, and the database stopped.", gap: 0.8, do: (s) => { s.hide("second", "sack"); s.show("f0", "f1", "f2", "f3", "f4", "f5", "grey", "full"); } },
          { say: "Never do heavy work while somebody waits. Take it, say thank you, do it later.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ ph: [1, 3, "Phone", "📱"], web: [2, 1, "Web server"], db: [4, 1, "Database", "", { drum: true }], conv: [3, 2, "Converter"], store: [3, 3, "Store", "🗄️", { fill: "#ffd54a", c: "h" }] }, ["web>db", "web>conv", "ph>store", "store>conv"],
            `${d.wire("w1", 298, 97, 350, 140, "h")}${d.wire("w2", 396, 219, 396, 185, "h")}
             ${d.node("worker", 396, 158, "Worker", { fill: "#ffd54a", c: "h" })}
             ${d.g("door", 396, 336, `<rect x="-62" y="-32" width="124" height="62" rx="8" fill="#65717d"/><circle cx="46" cy="2" r="5" fill="#cfd6dd"/>${d.text(-6, 7, "Downloads", { size: 17, fill: "#fff" })}`, { c: "h" })}
             ${d.g("row", 164, 282, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<rect x="${k * 17}" y="-8" width="14" height="16" rx="3" fill="#ffffff26"/>`).join(""), { c: "h" })}
             ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => d.g("p" + k, 171 + k * 17, 282, `<rect x="-7" y="-8" width="14" height="16" rx="3" fill="#7df0a8"/>`, { c: "h" })).join("")}
             ${d.sign("price", 170, 356, ["The price: 800 more a month", "Films need 21 minutes"], { size: 18 })}`),
        lines: [
          { say: "Now the film goes straight to a big store.", gap: 0.4, do: (s) => { s.show("store", "door"); s.go("ph", "store", { t: "film", wait: 800 }); } },
          { say: "A separate worker converts one film after the other.", gap: 0.4, do: (s) => { s.hide("conv"); s.show("worker", "w1", "w2"); s.send([[244, 70], [396, 158]], { t: "job", wait: 500, ms: 1100 }); s.send([[396, 246], [396, 158]], { t: "film", wait: 2000, ms: 1100 }); } },
          { say: "And if the line breaks, the upload continues where it stopped.", gap: 0.5, do: (s) => { s.show("row", "p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9"); } },
          { say: "The price: about eight hundred more a month, and films need twenty-one minutes.", cap: "The price: about 800 more a month, and films need 21 minutes.", gap: 0.6, do: (s) => { s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["A shortcut is fine.", "Without an alarm, it isn't."], "In broadcast, there is no retry.", "₹10 for every shortcut", `${pot(d, "pot", 134, 250, 0.6)}${jar(d, "jar", 84, 326, 1.15)}${d.g("coin", 84, 150, `<circle r="18" fill="#e8bd4a" stroke="#a87d1c" stroke-width="3"/>${d.text(0, 6, "₹10", { size: 17, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "sharada", say: "A shortcut is fine. A shortcut without an alarm isn't.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "raghunath", say: "In broadcast, there is no retry. Tonight we had two.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "And the jar is a little fuller.", gap: 0.8, do: (s) => { s.show("l3", "coin"); s.move("coin", 0, 60); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 190, 1.05) },
        ] },
    ] };
})();
