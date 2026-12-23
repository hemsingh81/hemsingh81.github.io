/* The Scale Chronicles, season 2, case 3: the same film, again and again */
(() => {
  const T = window.LabFilm.team;
  const wall = (d) => d.room("#efe6da", "#cdb89d");
  const can = (d, id, x, y, s = 1, { c = "", tag = "", hurt = false } = {}) => d.g(id, x, y, `<circle r="36" fill="#6b7b8c" stroke="#44515f" stroke-width="5"/><g fill="#44515f"><circle cy="-19" r="8"/><circle cy="19" r="8"/><circle cx="-19" r="8"/><circle cx="19" r="8"/></g>${hurt ? `<g transform="rotate(-35)"><rect x="-30" y="-9" width="60" height="18" rx="9" fill="#f0c9a0"/><rect x="-9" y="-9" width="18" height="18" fill="#dcae80"/></g>` : ""}${tag ? `<rect x="14" y="20" width="44" height="28" rx="6" fill="#ffe08a"/>${d.text(36, 40, tag, { size: 18, w: 800 })}` : ""}`, { s, c });
  const cup = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-22 -34H22C22 -6 10 4 4 6V20H18V30H-18V20H-4V6C-10 4 -22 -6 -22 -34Z" fill="#e8bd4a" stroke="#a87d1c" stroke-width="3"/><path d="M-22 -28q-18 2 2 22M22 -28q18 2 -2 22" fill="none" stroke="#a87d1c" stroke-width="4"/>`, { c });
  const pot = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-42 -30C-48 26 48 26 42 -30Z" fill="#8a5a35"/><ellipse cy="-30" rx="44" ry="11" fill="#e0a93a"/><path d="M10 -34L40 -76" stroke="#6b4a2a" stroke-width="7" stroke-linecap="round"/></g>`;
  const ticket = (d, id, x, y, t, c = "") => d.g(id, x, y, `<rect x="-36" y="-19" width="72" height="38" rx="5" fill="#fffdf6" stroke="#c9b894" stroke-width="2"/>${d.text(0, 7, t, { size: 18, w: 800 })}`, { c });
  const cinema = (screen) => `<rect width="640" height="400" fill="#4a2f2c"/><path d="M0 0H86Q60 160 90 300H0ZM640 0H554Q580 160 550 300H640Z" fill="#8a4436"/><rect x="120" y="40" width="400" height="200" rx="8" fill="${screen}"/>`;
  const seats = `${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${14 + k * 90}" y="330" width="72" height="80" rx="22" fill="#2f1d1d"/>`).join("")}`;
  const office = (d) => d.room("#efe6da", "#cdb89d", { sky: "#8fa4d0" });
  const cook = (d, id, x, c = "") => d.g(id, x, 262, `${d.person(id + "p", 0, 0, { style: id === "k2" ? "bun" : "short", cloth: id === "k1" ? "#5c7f8a" : id === "k2" ? "#94485f" : "#7c7a3e", moustache: id === "k2" ? "" : "#2a211d", s: 0.85 })}${pot(0, 74)}`, { c });

  window.LabFilm.films["sc-s2-c3"] = { title: "The same film, again and again", cast: { ...T },
    scenes: [
      { name: "The festival", draw: (d) => `${cinema("#f6ead2")}${d.text(320, 90, "Chitra Utsav", { size: 30, w: 800, fill: "#8a4436" })}${d.text(320, 156, "The same film,", { size: 36, w: 800, fill: "#4a2f2c" })}${d.text(320, 202, "again and again", { size: 36, w: 800, fill: "#a8431f" })}${Array.from({ length: 11 }, (_, k) => `<circle cx="${120 + k * 40}" cy="32" r="7" fill="#ffd98a" class="fl-lamp" style="--d:${k * 0.25}s"/>`).join("")}${seats}`,
        lines: [ { say: "One film had sixty-one viewings before the jury saw it. And it never reached the end.", cap: "One film had 61 viewings before the jury saw it. And it never reached the end.", gap: 0.8 } ] },
      { name: "Day one", draw: (d) => `${office(d)}
          <rect x="260" y="30" width="220" height="88" rx="8" fill="#fffdf6" stroke="#7a6a5c" stroke-width="5"/>${d.text(370, 66, "Premiere:", { size: 24, w: 800 })}${d.text(370, 101, "1 hour 20 minutes", { size: 22, w: 700, fill: "#a8431f" })}
          ${d.g("pav", 370, 262, d.who("pavitra", 0, 0, 1.2), { c: "h" })}${d.table()}
          ${d.g("pile", 110, 326, [[-44, -26], [30, -26], [-8, -82], [-40, -138], [26, -136], [-6, -192]].map(([x, y], k) => can(d, "p" + k, x, y, 0.85)).join(""), { c: "h" })}
          ${d.sign("n", 120, 60, "2,600 films", { size: 24 })}
          ${d.laptop("lap", 526, 290, `${d.text(0, -8, "Oldest:", { size: 24, w: 800, fill: "#fff" })}${d.text(0, 28, "9 hours", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h", s: 0.85 })}
          ${d.sign("jobs", 370, 362, "3,140 jobs waiting", { size: 22 })}`,
        lines: [
          { say: "Chitra runs its first film festival. Creators sent two thousand six hundred films.", cap: "Chitra runs its first film festival. Creators sent 2,600 films.", gap: 0.5, do: (s) => { s.show("pile", "n"); } },
          { by: "pavitra", say: "The jury needs them. But three thousand jobs are waiting, some for nine hours!", cap: "The jury needs them. But 3,140 jobs are waiting, some for 9 hours!", gap: 0.6, do: (s) => { s.show("pav", "lap", "jobs"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${wall(d)}
          ${Array.from({ length: 12 }, (_, k) => `<g transform="translate(${50 + (k % 6) * 62} ${170 + Math.floor(k / 6) * 92})"><rect x="-26" y="-36" width="52" height="72" rx="8" fill="#46586a"/><path d="M-15 -4H15M-15 12H15" stroke="#2c3947" stroke-width="5"/><circle cy="-20" r="7" fill="#35c46a" class="fl-lamp" style="--d:${k * 0.21}s"/></g>`).join("")}
          ${d.sign("busy", 205, 76, "120 machines, 99% busy", { size: 22 })}
          <path d="M430 250H616M430 320H616M434 180V330M612 180V330" stroke="#8a5a35" stroke-width="9" stroke-linecap="round"/>${d.text(523, 166, "Ready films", { size: 24, w: 800 })}
          ${can(d, "one", 523, 212, 0.9, { c: "h" })}`,
        lines: [
          { by: "murali", say: "All hundred and twenty machines are working as hard as they can.", cap: "All 120 machines are working as hard as they can.", gap: 0.5, do: (s) => { s.cam(230, 190, 1.06); s.show("busy"); } },
          { say: "So where are the finished films?", gap: 1, do: (s) => { s.cam(440, 230, 1.25); s.hide("busy"); s.show("one"); } },
        ] },
      { name: "How the queue works", draw: (d) => d.system({ up: [1, 2, "Upload", "📤", { c: "h" }], list: [2, 2, "Job list", "📋", { c: "h" }], work: [3, 2, "Workers", "⚙️", { c: "h" }], ready: [4, 2, "Ready films", "", { c: "h" }] }, ["up>list", "list>work", "work>ready"],
            `${d.g("clock", 244, 268, `${d.wallClock(0, 0, 12, 20, 1.2)}${d.text(0, 66, "20 minutes", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}${d.sign("dead", 396, 74, "Worker is dead?", { size: 20 })}`),
        lines: [
          { say: "Each film becomes a job on a list.", gap: 0.4, do: (s) => { s.show("up", "list"); s.go("up", "list", { t: "job", wait: 700 }); } },
          { say: "A worker takes it. The list hides the job for twenty minutes.", cap: "A worker takes it. The list hides the job for 20 minutes.", gap: 0.5, do: (s) => { s.show("work", "ready", "clock"); s.go("list", "work", { t: "job", wait: 500 }); } },
          { say: "Not finished by then? The list thinks the worker is dead. Someone else gets it.", gap: 0.8, do: (s) => { s.hide("clock"); s.show("dead"); s.go("list", "work", { t: "job", wait: 1400 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(office(d), ["murali", "raghunath", "pavitra"], { tea: false, y: 352, extra: `
            <rect x="190" y="328" width="70" height="34" rx="5" fill="#c4556a"/><g fill="#f0c75e"><circle cx="206" cy="342" r="8"/><circle cx="226" cy="342" r="8"/><circle cx="246" cy="342" r="8"/></g>
            <g transform="translate(424 364)"><path d="M-40 -52H40V-5Q40 2 30 2H-30Q-40 2 -40 -5Z" fill="#b9c2c9"/><ellipse cy="-52" rx="42" ry="7" fill="#dfe4e8" stroke="#8d98a1" stroke-width="3"/><rect x="-36" y="-36" width="72" height="24" rx="5" fill="#fffdf6"/>${d.text(0, -18, "Debt jar", { size: 16, w: 800 })}</g>
            ${can(d, "tired", 230, 102, 1.1, { c: "h", tag: "61", hurt: true })}${cup(d, "gold", 320, 106, "h")}
            ${d.g("bars", 180, 34, d.bars("b", 0, 0, 260, [["Allowed: 20 minutes", 20, "20", "#8fc1ff"], ["Needed: 55 minutes", 55, "55", "#ffd166"]], { c: "", ink: "#22303c" }), { c: "h" })}` }),
        lines: [
          { by: "murali", say: "One film has come back sixty-one times. It breaks at the end, every time.", cap: "One film has come back 61 times. It breaks at the end, every time.", gap: 0.5, do: (s) => { s.cam(230, 215, 1.2); s.show("tired"); } },
          { by: "murali", say: "The jury should give it an award.", gap: 0.8, do: (s) => { s.show("gold"); } },
          { by: "raghunath", say: "Pavitra, how long does a big film take?", gap: 0.6, do: (s) => { s.hide("tired", "gold"); s.cam(330, 220, 1.25); } },
          { by: "pavitra", say: "Fifty-five minutes. But I set twenty. Oh!", cap: "55 minutes. But I set 20. Oh!", gap: 1, do: (s) => { s.cam(400, 200, 1.05); s.show("bars"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 40, "18:40, and the jury has been waiting since 18:30"),
        lines: [
          { say: "Now you. The machines do the same films again and again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "A worker first writes its name on the job; whoever comes second goes away" },
            { l: "B", t: "Hide each job for twelve hours" },
            { l: "C", t: "Add even more machines" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Every film is converted once. If a worker dies, somebody must clean up its name later.",
            B: "Then nobody gets it twice. But if a worker dies early, its film stays hidden for nearly twelve hours. A is better.",
            C: "They'd take the same films a fourth time. A is better." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f2d8b0"/><path d="M0 250H640V400H0Z" fill="#c99a6c"/>
          <rect x="40" y="30" width="420" height="100" rx="8" fill="#8a5a35"/>${d.text(120, 58, "Orders", { size: 20, w: 800, fill: "#fff" })}${d.wallClock(560, 80, 6, 40, 1.2)}
          ${ticket(d, "t2", 250, 92, "Rice")}${ticket(d, "t3", 340, 92, "Dal")}${d.g("feast", 130, 92, ticket(d, "tf", 0, 0, "Feast"))}
          ${cook(d, "k1", 130)}${cook(d, "k2", 320, "h")}${cook(d, "k3", 510, "h")}${d.table(352)}
          ${d.g("m0", 130, 149, d.text(0, 0, "0 min", { size: 17, w: 800 }), { c: "h" })}${d.g("m1", 320, 149, d.text(0, 0, "20 min", { size: 17, w: 800 }), { c: "h" })}${d.g("m2", 510, 149, d.text(0, 0, "40 min", { size: 17, w: 800 }), { c: "h" })}
          ${d.g("work", 0, 0, `<rect x="90" y="140" width="460" height="170" rx="14" fill="#fffdf6"/>${d.bars("b", 120, 172, 360, [["Real work", 35, "35%", "#8fd1a8"], ["Copies", 61, "61%", "#ffb08f"]], { c: "", ink: "#22303c" })}`, { c: "h" })}`,
        lines: [
          { say: "Think of a kitchen. After twenty minutes, every ticket goes back on the board.", cap: "Think of a kitchen. After 20 minutes, every ticket goes back on the board.", gap: 0.5, do: (s) => { s.move("feast", 0, 0, 1.2); } },
          { say: "So a second cook starts the same feast. Then a third.", gap: 0.5, do: (s) => { s.show("k2", "k3", "m0", "m1", "m2"); } },
          { say: "Nearly two thirds of the work was cooking things twice.", gap: 0.8, do: (s) => { s.hide("m0", "m1", "m2", "k1", "k2", "k3"); s.show("work"); } },
        ] },
      { name: "Seven o'clock", draw: (d) => `${cinema("#141418")}
          ${d.g("counter", 450, 150, `<rect x="-64" y="-64" width="128" height="100" rx="12" fill="#f6ead2"/>${d.text(0, -30, "Views", { size: 24, w: 800 })}${d.text(0, 14, "00812", { size: 30, w: 800, fill: "#a8431f" })}<path d="M-26 80C-20 40 20 40 26 80Z" fill="#d9a63a" stroke="#8a6416" stroke-width="3"/><circle cy="84" r="7" fill="#8a6416"/>`, { c: "h" })}
          ${seats}
          ${d.phone("amma", 140, 270, `<rect x="-46" y="-80" width="92" height="160" rx="6" fill="#141418"/><circle r="18" fill="none" stroke="#fff4" stroke-width="6"/><path d="M0 -18A18 18 0 0 1 18 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("sha", 580, 276, d.who("sharada", 0, 0, 0.8), { c: "h" })}
          ${[0, 1, 2, 3].map((k) => ticket(d, "v" + k, 332 - k * 80, 234, "+1", "h")).join("")}${[0, 1, 2, 3].map((k) => ticket(d, "u" + k, 332 - k * 80, 192, "+1", "h")).join("")}
          ${["Home", "Search", "Video"].map((t, k) => d.g("door" + k, 140 + k * 96, 114, `<rect x="-42" y="-50" width="84" height="100" rx="8" fill="#a8743f"/><circle cx="28" cy="10" r="5" fill="#f1cf6a"/>${d.text(-4, -10, t, { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })).join("")}${d.rule("Make every job safe to do twice.", "Don't count one by one.")}`,
        lines: [
          { say: "At seven, the premiere starts. And the screen stays black!", gap: 0.6, do: (s) => { s.show("amma"); } },
          { by: "sharada", say: "It's the view counter. One row, and eighteen hundred people want to change it.", cap: "It's the view counter. One row, and 1,800 a second want to change it.", gap: 0.5, do: (s) => { s.hide("amma"); s.show("counter", "sha", "v0", "v1", "v2", "v3"); } },
          { say: "It manages thirteen hundred. The queue blocks every other page.", cap: "It manages 1,300 a second. The queue blocks every other page.", gap: 0.8, do: (s) => { s.show("door0", "door1", "door2"); s.show("u0", "u1", "u2", "u3"); } },
          { say: "Make every job safe to do twice. And never count one by one.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ up: [1, 2, "Upload", "📤"], list: [2, 2, "Job list", "📋"], work: [3, 2, "Workers", "⚙️", { fill: "#ffd54a" }], ready: [4, 2, "Ready films"] }, ["up>list", "list>work", "work>ready"],
            `${d.sign("tag", 396, 90, "Worker 7", { size: 20 })}
             ${d.node("people", 244, 300, "For people", { w: 134, fill: "#ffd54a", c: "h" })}${can(d, "hurt", 244, 158, 0.7, { c: "h", hurt: true })}
             ${d.node("count", 500, 270, "Counter", { w: 116, fill: "#ffd54a", c: "h" })}
             ${d.sign("late", 320, 370, "The price: a few seconds late", { size: 20 })}`),
        lines: [
          { say: "Now the worker says \"I'm alive\" every minute, and keeps its job.", gap: 0.5, do: (s) => { s.show("tag"); [600, 2200].forEach((w) => s.send([[396, 158], [244, 158]], { t: "alive", fill: "#c9f2d6", wait: w, ms: 1100 })); } },
          { say: "After a few tries, a broken film goes to a table for people.", gap: 0.5, do: (s) => { s.hide("tag"); s.show("people", "hurt"); s.move("hurt", 0, 120); } },
          { say: "Views are counted in memory, and written together.", gap: 0.5, do: (s) => { s.show("count"); [0, 350, 700].forEach((w) => s.send([[350, 370], [500, 270]], { t: "+1", wait: w, ms: 900 })); s.send([[500, 270], [548, 158]], { t: "+9,000", wait: 2200, ms: 1300 }); } },
          { say: "The price: the number is a few seconds late.", gap: 0.6, do: (s) => { s.show("late"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Ask how long the longest", "job takes. Not the normal one."], "And give every retry an end.", "61 tries, third place", `${can(d, "c", 104, 276, 1.3, { tag: "61", hurt: true })}${cup(d, "gold", 104, 198)}`),
        lines: [
          { by: "pavitra", say: "Ask how long the longest job takes. Not the normal one.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "raghunath", say: "And give every retry an end.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "murali", say: "The student saved the film again. It came third!", cap: "The student saved the film again. It came 3rd!", gap: 0.8, do: (s) => { s.show("l3"); s.on("gold", "hop"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 190, 1.05) },
        ] },
    ] };
})();
