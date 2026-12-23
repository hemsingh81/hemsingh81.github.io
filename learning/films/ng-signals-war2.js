/* War story film: the counter that stopped at 37 (ng-signals) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra) => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const samosa = (x, y, s = 1, bitten = false) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${bitten ? "M-20 14L-8 -7Q0 -6 -2 -13Q8 -10 8 -18L20 14Z" : "M-20 14L0 -20L20 14Z"}" fill="#e0a13a" stroke="#8a5a1f" stroke-width="3" stroke-linejoin="round"/><path d="M-12 8h3M2 2h3M8 9h3" stroke="#8a5a1f" stroke-width="3" stroke-linecap="round"/></g>`;
  // The scoreboard boy: white cap, red shirt. y = shoulders
  const boy = (d, id, x, y, s, hand = samosa(34, 24)) => d.g(id, x, y, `<g transform="scale(${s})">${d.person(id + "p", 0, 0, { style: "short", hair: "#1f1b1a", cloth: "#c8433a", skin: "#a96b3d" })}<path d="M-35 -88C-36 -128 36 -128 35 -88C16 -95 -16 -95 -35 -88Z" fill="#fff"/><path d="M12 -94Q44 -98 54 -86Q34 -88 12 -88Z" fill="#dfe4e8"/>${hand}<circle cx="34" cy="40" r="9" fill="#a96b3d"/></g>`);
  const bell = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-26 20C-18 12 -20 -26 0 -28C20 -26 18 12 26 20Z" fill="#d9ae4e" stroke="#8a6a2f" stroke-width="3"/><circle cy="27" r="7" fill="#8a6a2f"/><circle cy="-32" r="6" fill="#8a6a2f"/>`, { s });
  const plates = (d, a, b) => `<rect x="-95" y="-78" width="190" height="142" rx="9" fill="#8a5a35" stroke="#5f3820" stroke-width="6"/><path d="M-46 -68V-52M46 -68V-52" stroke="#333" stroke-width="4"/><rect x="-78" y="-52" width="66" height="96" rx="6" fill="#22303c"/><rect x="12" y="-52" width="66" height="96" rx="6" fill="#22303c"/>${d.text(-45, 23, a, { size: 70, w: 800, fill: "#fff" })}${d.text(45, 23, b, { size: 70, w: 800, fill: "#fff" })}`;
  const player = (d, id, x, y, k) => d.g(id, x, y, `<g stroke="#f7f4ec" stroke-width="10" stroke-linecap="round" fill="none"><path d="M0 0L${-16 * k} 30M0 0L${18 * k} 26M0 0V-30M0 -24L${20 * k} -8M0 -24L${-18 * k} -12"/></g><circle cy="-46" r="13" fill="#b97a4b"/><path d="M-13 -48A13 13 0 0 1 13 -48Z" fill="#2f66b0"/><path d="M${20 * k} -8L${40 * k} 16" stroke="#d8a566" stroke-width="8" stroke-linecap="round"/>`, { c: "hop" });
  const hall = (d, wall, floor, sky) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/><rect x="24" y="34" width="120" height="66" rx="6" fill="${sky}" stroke="#5f6b78" stroke-width="7"/><path d="M84 34v66" stroke="#5f6b78" stroke-width="4"/><rect x="0" y="312" width="440" height="20" fill="#46586a"/><g fill="#2c3947">${[30, 110, 190, 270, 350, 420].map((x) => `<circle cx="${x}" cy="336" r="10"/>`).join("")}</g>`;
  const screen = (d, x, y, t) => `<g transform="translate(${x} ${y})"><rect x="-130" y="-52" width="260" height="104" rx="12" fill="#22303c" stroke="#8a97a5" stroke-width="6"/>${d.text(0, 16, t, { size: 46, w: 800, fill: "#ffd54a" })}</g>`;
  const parcels = (d) => [0, 1, 2, 3, 4, 5, 6].map((k) => d.parcel("pc" + k, 40 + k * 60, 312, { s: 0.48, label: "" }).replace('<rect width="66" height="27" rx="3" fill="#ffd54a"/>', "").replace('class=""', 'class="slow"')).join("");
  const worker = (d, id, x, style, skin) => d.g(id, x, 280, d.person(id + "p", 0, 0, { style, hair: "#1f1b1a", cloth: "#4a5a6e", skin, s: 0.95 }) + `<path d="M-44 -4L-16 -15L-8 66H-50ZM44 -4L16 -15L8 66H50Z" fill="#f29c38"/><path d="M-48 36H-10M10 36H48" stroke="#fff6b8" stroke-width="7"/>`);
  const sys = (d, extra) => d.system({ list: [1, 2, "List"], sig: [2, 2, "Signal"], count: [3, 2, "Counter"], scr: [4, 2, "Screen"] }, ["list>sig", "sig>count", "count>scr"], extra);
  const sheet = (d, id, x, y, t, c = "h") => d.g(id, x, y, `<rect x="-32" y="-38" width="64" height="76" rx="6" fill="#fffdf6" stroke="#0004" stroke-width="2"/>${d.text(0, -12, t, { size: 19, w: 800 })}<path d="M-18 4h36M-18 16h36M-18 28h24" stroke="#9fb3c4" stroke-width="4"/>`, { c });
  const pencil = `<path d="M-6 -52H8V8L1 24L-6 8Z" fill="#ffcf3f" stroke="#8a6a1f" stroke-width="2"/><path d="M-3 15L1 24L5 15Z" fill="#333"/><rect x="-6" y="-62" width="14" height="12" rx="3" fill="#e58a9a"/>`;

  window.LabFilm.films["ng-signals-war2"] = { title: "The scoreboard that stopped at 37", cast: { ...T },
    scenes: [
      { name: "The cricket ground", draw: (d) => `<rect width="640" height="400" fill="#4a78a8"/><circle cx="60" cy="170" r="90" fill="#ffd98a" opacity=".3"/><path d="M0 224Q320 190 640 224V400H0Z" fill="#5f9a52"/><ellipse cx="160" cy="340" rx="150" ry="26" fill="#c9a86a"/>
          ${d.title("The scoreboard", "that stopped at 37")}
          <path d="M350 300V386M510 300V386" stroke="#5f3820" stroke-width="12"/><g transform="translate(430 236)">${plates(d, "3", "7")}</g>
          <path d="M160 324V196H184" stroke="#6b4329" stroke-width="8" fill="none"/>${bell(d, "bell", 184, 232, 0.9)}
          ${player(d, "r1", 90, 320, 1)}${player(d, "r2", 244, 320, -1)}
          <path d="M562 334L554 388M598 334L606 388" stroke="#6b4329" stroke-width="8"/><rect x="548" y="326" width="64" height="12" rx="4" fill="#8a5a35"/>${boy(d, "boy", 580, 282, 0.72)}`,
        lines: [{ say: "The players run and run. But the scoreboard still says thirty-seven.", cap: "The players run and run. But the scoreboard still says 37.", gap: 0.8 }] },
      { name: "The tea stall", draw: (d) => stall(d, d.sign("lane", 320, 84, "Lane 4: 37 late", { size: 24, fill: "#ffd54a" })),
        lines: [
          { by: "raghunandan", say: "It was in a big warehouse. Parcels wait there in lanes, and vans take them away.", do: (s) => s.look("raghunandan") },
          { by: "raghunandan", say: "A screen counted the late parcels in lane four. One morning, it said thirty-seven.", cap: "A screen counted the late parcels in lane 4. One morning, it said 37.", do: (s) => { s.cam(); s.show("lane"); } },
          { by: "phoolchand", say: "Thirty-seven people without their parcels. They need tea!", cap: "37 people without their parcels. They need tea!", gap: 0.8, do: (s) => { s.hide("lane"); s.cam(510, 260, 1.35); } },
        ] },
      { name: "Lane four", draw: (d) => `${hall(d, "#cfd8df", "#aeb9c2", "#bfe0f2")}${screen(d, 290, 130, "Late: 37")}
          ${d.g("c9", 468, 128, d.wallClock(0, 0, 9, 0, 1.1))}${d.g("c10", 468, 128, d.wallClock(0, 0, 10, 0, 1.1), { c: "h" })}
          ${parcels(d)}${worker(d, "w1", 470, "short", "#b97a4b")}${worker(d, "w2", 556, "bun", "#a96b3d")}`,
        lines: [
          { say: "The workers look at the lane. It's getting empty.", gap: 0.8, do: (s) => { [0, 1, 2, 3, 4].forEach((k) => { s.move("pc" + k, -470, 0); }); } },
          { say: "But the screen says thirty-seven, for a whole hour.", cap: "But the screen says 37, for a whole hour.", gap: 0.8, do: (s) => { s.hide("c9"); s.show("c10"); s.cam(340, 160, 1.15); } },
        ] },
      { name: "The box that calls", draw: (d) => sys(d, d.bubble("new", 244, 100, "I'm new!", { fill: "#fff1cf" }) + d.num("n37", 548, 262, "37", "late")),
        lines: [
          { say: "The list of parcels lives in a signal. That's a box that calls: I'm new!", do: (s) => { s.cam(320, 180, 1.08); s.show("new"); } },
          { say: "The counter remembers its number. It counts again only after a call.", do: (s) => { s.hide("new"); s.cam(); s.go("sig", "count", { t: "call" }); s.go("count", "scr", { t: "37", wait: 1100 }); s.show("n37"); } },
          { say: "No part was broken. So why did the number stand still?", gap: 0.8, do: (s) => s.cam(500, 210, 1.9) },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, d.g("bub", 500, 84, `<rect x="-84" y="-30" width="168" height="66" rx="16" fill="#fff"/><path d="M-14 34L-2 52L10 34Z" fill="#fff"/>${bell(d, "b", -38, 0, 0.75)}
          ${d.g("whole", 0, 0, boy(d, "k1", 30, 8, 0.34))}${d.g("bite", 0, 0, boy(d, "k2", 30, 8, 0.34, samosa(10, -46, 1.3, true)), { c: "h" })}`, { c: "h" })),
        lines: [
          { by: "jyotsna", say: "The counter sleeps! Let it count again every second.", do: (s) => s.look("jyotsna") },
          { by: "phoolchand", say: "At our cricket ground, a boy changes the numbers. He waits for the bell.", do: (s) => { s.cam(460, 180, 1.4); s.show("bub"); } },
          { by: "raghunandan", say: "And when nobody rings the bell?", gap: 0.8, do: (s) => { s.hide("bub"); s.look("raghunandan"); } },
          { by: "phoolchand", say: "Then he eats his samosa. The score can wait.", gap: 0.8, do: (s) => { s.show("bub"); s.cam(500, 150, 1.8); s.hide("whole"); s.show("bite"); } },
        ] },
      { name: "You decide", draw: (d) => `${hall(d, "#545b76", "#3d4258", "#27345c")}${[0, 1, 2].map((k) => d.parcel("q" + k, 90 + k * 140, 312, { s: 0.55, label: "" }).replace('<rect width="66" height="27" rx="3" fill="#ffd54a"/>', "")).join("")}${d.sign("q", 320, 160, "Late: 37, for one hour", { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The list changes, but the box doesn't call. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Count again every second" }, { l: "B", t: "Restart the screen every hour" }, { l: "C", t: "Put in a new list" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The number is right again. But the counter works all day, also when nothing is new. C is better: put a new list into the box, and it calls by itself.",
            B: "It's right for a moment. After the next quiet change, it stands still again. C is better: put a new list into the box, and it calls by itself.",
            C: "Good choice! The box sees a new list, and calls. Then the counter counts again." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#efe2cc"/><path d="M0 340H640V400H0Z" fill="#c9a97e"/>
          <path d="M196 190L160 150L230 162ZM404 190L440 150L370 162Z" fill="#c48d4c"/><rect x="196" y="164" width="208" height="30" fill="#7a5a35"/>
          <rect x="250" y="138" width="100" height="120" rx="6" fill="#fffdf6" stroke="#0004" stroke-width="2"/><path d="M266 160h68M266 178h52" stroke="#9fb3c4" stroke-width="5"/>
          ${d.g("line", 300, 196, `<path d="M-34 0h60" stroke="#3b6ea5" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
          <rect x="190" y="212" width="220" height="128" rx="10" fill="#d8a566" stroke="#8a5a35" stroke-width="4"/>${d.text(300, 288, "Signal", { size: 36, w: 800, fill: "#3b2210" })}
          ${d.g("hand", 142, 190, `<g transform="rotate(-50)">${pencil}</g><path d="M-112 -6L-30 -22C-6 -30 8 -8 -8 4C-4 24 -30 28 -46 18L-112 34Z" fill="#c58a5a" stroke="#7a4b2a" stroke-width="3"/>`)}
          <path d="M470 236V92H510" stroke="#6b4329" stroke-width="8" fill="none"/>${bell(d, "bell", 510, 128)}
          ${boy(d, "boy", 548, 260, 0.95)}
          ${d.bubble("same", 300, 100, "Same paper.", { fill: "#fff" })}
          ${d.rule("Don't change the old list.", "Bring a new one.")}`,
        lines: [
          { say: "Here's the cause. A helper, a small piece of program, wrote into the old list.", do: (s) => { s.cam(320, 210, 1.03); s.move("hand", 66, 0); s.show("line"); } },
          { say: "The box only asks: is it another list? No, it's the same paper. So, no call.", gap: 0.8, do: (s) => { s.cam(); s.show("same"); } },
          { say: "Don't change the old list. Bring a new one.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${sheet(d, "old", 54, 262, "Old", "")}${sheet(d, "nw", 132, 262, "New")}
          ${d.g("flip", 548, 262, `<rect x="-42" y="-34" width="38" height="56" rx="5" fill="#22303c" stroke="#8a97a5" stroke-width="3"/><rect x="4" y="-34" width="38" height="56" rx="5" fill="#22303c" stroke="#8a97a5" stroke-width="3"/><path d="M-42 -6H-4M4 -6H42" stroke="#8a97a5" stroke-width="3"/>`, { c: "h" })}
          ${d.g("lock", 132, 288, `<path d="M-10 -6V-16C-10 -32 10 -32 10 -16V-6" stroke="#8a6a2f" stroke-width="6" fill="none"/><rect x="-17" y="-8" width="34" height="28" rx="5" fill="#f1cf6a" stroke="#8a6a2f" stroke-width="3"/><circle cy="4" r="4" fill="#6b4a17"/>`, { c: "h" })}
          ${d.g("pen", 208, 290, `<g transform="rotate(30)">${pencil}</g>`, { c: "h" })}`),
        lines: [
          { say: "The quick repair: copy the list, change the copy, and put it into the box.", do: (s) => { s.show("nw"); s.send([[132, 250], [244, 158]], { t: "New", fill: "#fffdf6" }); s.go("sig", "count", { t: "call", wait: 1100 }); s.show("flip"); s.on("flip", "shake"); } },
          { say: "The lasting repair: the list is read-only. If somebody tries to write into it, the program isn't even built.", cap: "The lasting repair: the list is “readonly”. If somebody tries to write into it, the program isn't even built.", do: (s) => { s.off("flip", "shake"); s.show("lock", "pen"); s.move("pen", 90, 46); s.cam(200, 260, 1.3); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Nobody hears a quiet change.", "A new list rings the bell.", "Read-only keeps it that way.", `
          <path d="M42 236V322M138 236V322" stroke="#5f3820" stroke-width="10"/><g transform="translate(90 196) scale(.8)">${plates(d, "3", "7")}</g>
          ${bell(d, "bell", 64, 106)}<path d="M64 66V76" stroke="#6b4329" stroke-width="6"/>
          <rect x="30" y="344" width="72" height="12" rx="4" fill="#8a5a35"/><path d="M40 356v34M92 356v34" stroke="#6b4329" stroke-width="7"/>${d.g("snack", 66, 330, samosa(0, 0), { c: "h" })}
          ${d.g("lboy", 156, 300, boy(d, "lb", 0, 0, 0.72, ""), { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "Nobody hears a quiet change.", do: (s) => s.show("l1") },
          { say: "A new list rings the bell.", do: (s) => { s.show("l2"); s.on("bell", "shake"); } },
          { by: "phoolchand", say: "And the boy? He finishes his samosa after the match.", gap: 0.8, do: (s) => { s.off("bell", "shake"); s.show("l3", "lboy", "snack"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
