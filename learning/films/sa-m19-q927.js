/* The interview film sa-m19-q927: the gardener who puts everything back */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${more}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  // Tanay's flower pot (bottom at 0 0)
  const pot = `<path d="M0 -34V-62M0 -46Q-22 -48 -24 -68Q-4 -66 0 -46M0 -52Q20 -54 24 -76Q4 -74 0 -52" stroke="#3f7a4a" stroke-width="4" fill="#5fa36a"/><circle cy="-70" r="10" fill="#e8708a"/><circle cy="-70" r="4" fill="#ffd54a"/><path d="M-22 -34H22L16 0H-16Z" fill="#c2673f"/><rect x="-25" y="-40" width="50" height="10" rx="3" fill="#d97c4f"/>`;
  const lantern = `<circle cy="10" r="30" fill="#ffe9a855"/><path d="M-8 -4Q0 -18 8 -4" stroke="#4a3a20" stroke-width="3" fill="none"/><rect x="-11" y="-4" width="22" height="30" rx="5" fill="#ffd54a" stroke="#4a3a20" stroke-width="4"/>`;
  const plan = (d, side = -1) => `<rect x="-26" y="-32" width="52" height="64" rx="3" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/><path d="M-18 -20h36M-18 20h36" stroke="#9fb3c4" stroke-width="3"/><g transform="translate(${side * 11} 10) scale(.35)">${pot}</g>`;
  // The gardener: straw hat, green apron (feet at 0 0)
  const gardener = (held = "") => `<path d="M-18 -50L-22 0M18 -50L22 0" stroke="#5a4636" stroke-width="15" stroke-linecap="round"/><path d="M-36 -46C-38 -124 38 -124 36 -46Z" fill="#c9a06a"/><path d="M-22 -96H22L28 -42H-28Z" fill="#3f8a55"/><path d="M-22 -96L-12 -116M22 -96L12 -116" stroke="#3f8a55" stroke-width="5"/><circle cy="-132" r="23" fill="#b97a4b"/><circle cx="-8" cy="-132" r="2.6" fill="#2a1a10"/><circle cx="8" cy="-132" r="2.6" fill="#2a1a10"/><path d="M-8 -121Q0 -115 8 -121" stroke="#6b2a22" stroke-width="2.5" fill="none"/><ellipse cy="-148" rx="44" ry="9" fill="#e8c35a"/><path d="M-24 -149Q-22 -176 0 -176Q22 -176 24 -149Z" fill="#f0cf6e"/><path d="M-23 -153H23" stroke="#a8603a" stroke-width="5"/>${held}`;
  const hands = (d) => gardener(`<path d="M-28 -92L-56 -72M28 -92L58 -78" stroke="#c9a06a" stroke-width="13" stroke-linecap="round"/><g transform="translate(62 -74)">${lantern}</g><g transform="translate(-62 -72)">${plan(d)}</g>`);
  const garden = (d, inner) => `${d.night()}<path d="M0 330Q200 310 640 326V400H0Z" fill="#2f4a3a"/><path d="M20 400Q70 340 190 322L230 322Q130 350 130 400Z" fill="#8a7a68"/>${[40, 250, 590].map((x) => `<path d="M${x} 330q-18 -30 0 -44q4 24 0 44q4 -34 22 -36q0 28 -22 36" fill="#4f7a55"/>`).join("")}${inner}`;
  const check = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="15" fill="#2f9a5f"/><path d="M-7 0l5 6l10 -11" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c });
  const moonWindow = `<g transform="translate(486 48)"><rect width="118" height="100" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><circle cx="76" cy="36" r="18" fill="#ffe9b0"/><circle cx="68" cy="31" r="15" fill="#1c2140"/><path d="M59 0v100M0 50h118" stroke="#7a4b2a" stroke-width="3"/></g>`;
  const deskLamp = `<g transform="translate(90 326)"><circle cy="-86" r="54" fill="#ffe9a833"/><path d="M0 0L-18 -46L10 -86" stroke="#c9a06a" stroke-width="7" fill="none"/><path d="M-2 -100L32 -92L22 -66L-6 -78Z" fill="#d08a3e"/><ellipse cy="0" rx="28" ry="7" fill="#c9a06a"/></g>`;

  window.LabFilm.films["sa-m19-q927"] = { title: "The gardener who puts everything back", cast: { ...T },
    scenes: [
      { name: "The garden at night", draw: (d) => garden(d, `${d.g("gd", 300, 350, hands(d))}${d.g("pot", 500, 348, pot, { s: 1.3, c: "slow" })}${d.sign("two", 150, 196, "02:00", { c: "", size: 24, fill: "#ffd54a" })}${d.title("The gardener who", "puts everything back", 56).replace(/x="320"/g, 'x="282"')}`),
        lines: [
          { say: "Somebody moved a pot to a better place. At two at night, the gardener puts it back.", cap: "Somebody moved a pot to a better place. At 02:00, the gardener puts it back.", gap: 0.8, do: (s) => { s.move("pot", -62, 0); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${d.g("pot", 462, 330, pot)}${d.g("sun", 320, 90, `<circle r="26" fill="#ffd54a"/>${Array.from({ length: 8 }, (_, k) => `<path d="M0 -34v-13" transform="rotate(${k * 45})" stroke="#f0a92e" stroke-width="5" stroke-linecap="round"/>`).join("")}`)}${d.sign("hand", 140, 56, "Repaired by hand", { fill: "#ffd54a", size: 22 })}${d.sign("week", 424, 56, "1 week later: back again", { size: 21 })}`),
        lines: [
          { say: "Tanay has a plant for his aunt. It needs a place with more light.", gap: 0.4 },
          { by: "madhavi", say: "An engineer repairs a network rule by hand, and the trouble ends.", gap: 0.4, do: (s) => { s.hide("sun"); s.show("hand"); s.cam(260, 190, 1.07); } },
          { by: "madhavi", say: "A week later, the same trouble is back. Who did that?", cap: "1 week later, the same trouble is back. Who did that?", gap: 0.8, do: (s) => { s.cam(); s.show("week"); } },
        ] },
      { name: "The payments company", draw: (d) => `${d.room("#3f4666", "#5d5a6e", { sky: "", extra: moonWindow })}${d.who("chitralekha", 250, 262, 1.3)}${d.table()}${deskLamp}${d.laptop("lap", 430, 268, `${d.g("s0", 0, 0, d.text(0, 6, "Payments", { size: 24, w: 800, fill: "#fff" }))}${d.g("s1", 0, 0, `${d.text(0, -10, "Network rule:", { size: 22, w: 800, fill: "#fff" })}${d.text(0, 26, "old", { size: 30, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}`)}${d.sign("tt", 320, 66, ["Timetable", "Every week, 02:00"], { size: 21, fill: "#fff6dc" })}`,
        lines: [
          { say: "It's two at night at a payments company. Chitralekha knows this trouble.", cap: "It's 02:00 at a payments company. Chitralekha knows this trouble.", gap: 0.4 },
          { by: "chitralekha", say: "We repaired exactly this last week! And I see the old rule again.", gap: 0.4, do: (s) => { s.hide("s0"); s.show("s1"); s.cam(380, 240, 1.2); } },
          { by: "chitralekha", say: "Nobody was here. Only our program that runs by its timetable.", gap: 0.8, do: (s) => { s.cam(); s.show("tt"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ co: [1, 2.5, "Code", "📄"], run: [2, 2.5, "Scheduled run"], net: [3, 2.5, "Network rule"], pay: [4, 2.5, "Payments", "💳"], cp: [3, 1, "Control page"] }, ["co>run", "run>net", "net>pay", "cp>net"], `${check(d, "ok", 432, 140)}${d.sign("light", 548, 272, "💡 light", { fill: "#ffd54a" })}${d.sign("qm", 320, 258, "?", { size: 34, fill: "#ffd54a" })}`),
        lines: [
          { say: "The network rules are written in code. A scheduled run brings them to the real system.", gap: 0.4, do: (s) => { s.go("co", "run", { t: "rule" }); s.go("run", "net", { t: "rule", wait: 1700 }); } },
          { say: "Last week, the engineer used the control page. That was quick and right.", gap: 0.4, do: (s) => { s.go("cp", "net", { t: "✓" }); s.go("net", "pay", { t: "✓", wait: 1600 }); s.show("ok", "light"); } },
          { say: "The run had no error, and the repair was good. So what went wrong?", gap: 0.8, do: (s) => { s.hide("light"); s.show("qm"); s.on("qm", "hop"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${d.g("pot", 462, 330, pot)}${d.g("hnd", 462, 250, `<path d="M70 56Q64 2 18 -4" stroke="#2c6a5c" stroke-width="20" fill="none" stroke-linecap="round"/><path d="M22 -14Q-6 -20 -26 -6Q-32 2 -24 4L-16 0Q-18 12 -10 12L-6 2Q-6 14 2 13L6 2Q18 10 24 4Z" fill="#c98d5b" stroke="#5a3420" stroke-width="2.5" stroke-linejoin="round"/>`, { c: "h" })}${d.g("paper", 180, 354, `<rect x="-80" y="-18" width="160" height="34" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/>${d.text(0, 5, "Repaired by hand", { size: 17, w: 800 })}`, { c: "h" })}`, d.g("gd", 320, 300, hands(d), { s: 0.95, c: "h" })),
        lines: [
          { by: "tanay", say: "I'd forbid all repairs by hand!", gap: 0.8, do: (s) => { s.show("hnd"); s.look("tanay", 1.2); } },
          { by: "madhavi", say: "At night, in the middle of the trouble?", gap: 0.8, do: (s) => { s.show("paper"); s.look("madhavi", 1.2); } },
          { by: "tanay", say: "Hmm. No, the repair was right. But nobody told the gardener about the new place!", gap: 0.4, do: (s) => { s.cam(); s.hide("hnd", "paper"); s.show("gd"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(2, 0, "02:00, and the old rule is back"),
        lines: [
          { say: "Now you. You've repaired the rule again. How does it stay repaired?", gap: 0.8, ask: [
            { l: "A", t: "Tell the program to ignore all these rules" },
            { l: "B", t: "Put the repair into the code, and let the night run only look" },
            { l: "C", t: "Let the program only write down the new state" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The repair stays. But real changes in the code are ignored too. B is better: the code learns the repair.",
            B: "Good choice! Now plan and garden are the same. And the next difference makes a ticket.",
            C: "That's only the program's notebook, and not the code. The next run takes the repair away again. B is better." } },
        ] },
      { name: "The cause", draw: (d) => garden(d, `${d.g("pl", 120, 222, `<rect x="-90" y="-104" width="180" height="208" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/>${d.text(0, -74, "The plan", { size: 22, w: 800 })}<path d="M-70 70H70M0 -55V70" stroke="#9fb3c4" stroke-width="3" stroke-dasharray="6 6"/><g transform="translate(-42 66)">${pot}</g>`)}${d.g("gd", 358, 350, gardener(`<path d="M-28 -92L-62 -82M28 -92L60 -74" stroke="#c9a06a" stroke-width="13" stroke-linecap="round"/><g transform="translate(66 -68)">${lantern}</g>`))}${d.g("dots", 0, 0, `<path d="M84 270Q300 392 540 352" stroke="#ffe9a8" stroke-width="4" stroke-dasharray="3 11" stroke-linecap="round" fill="none"/>`, { c: "h" })}${d.g("pot", 550, 346, pot, { s: 1.4, c: "slow" })}${d.rule("A repair by hand is half a repair.", "It's finished when it's in the code.")}`),
        lines: [
          { say: "The gardener did his job. On his plan, the pot stands in the old place.", gap: 0.4, do: (s) => { s.show("dots"); } },
          { say: "For him, every difference is a mistake. And for a week, nobody saw this one.", gap: 0.8, do: (s) => { s.hide("dots"); s.move("pot", -214, 0); } },
          { say: "A repair by hand is half a repair. It's finished when it's in the code.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ co: [1, 2, "Code", "📄"], run: [2, 2, "Night check"], net: [3, 2, "Network rule"], pay: [4, 2, "Payments", "💳"], cp: [3, 1, "Control page"], tk: [2, 3.3, "Ticket", "🎫", { c: "h" }] }, ["co>run", "run>net", "net>pay", "cp>net", "run>tk"], `${d.sign("pause", 244, 92, "⏸ paused", { fill: "#ffd54a" })}${check(d, "ok", 92, 112)}${d.g("lan", 244, 104, lantern, { s: 0.9, c: "h" })}${d.g("ch", 0, 0, `${d.node("keep", 420, 274, "Keep", { w: 100 })}${d.node("back", 545, 274, "Take back", { w: 130 })}`, { c: "h" })}${d.sign("price", 320, 362, "The price: tickets need a deadline", { fill: "#ffd54a" })}${d.then("Before: 1 week, nobody saw it", "After: seen the next night", 362)}`),
        lines: [
          { by: "chitralekha", say: "First, I stop the timetable. Then the repair goes into the code.", gap: 0.4, do: (s) => { s.show("pause"); s.send([[396, 70], [92, 70], [92, 158]], { t: "✓", wait: 1400 }); s.show("ok"); } },
          { by: "chitralekha", say: "Every night, the check only looks. If something is different, it opens a ticket.", gap: 0.4, do: (s) => { s.hide("pause"); s.show("lan", "tk"); s.go("run", "tk", { t: "different!", wait: 900 }); } },
          { by: "chitralekha", say: "A person decides within one working day: keep it, or take it back.", cap: "A person decides within 1 working day: keep it, or take it back.", gap: 0.4, do: (s) => { s.show("ch"); } },
          { say: "And changes come only from checked code.", gap: 0.4, do: (s) => { s.show("before", "after"); s.go("co", "run", { t: "code" }); } },
          { say: "The price: a difference stays until somebody decides.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["A program with a plan removes", "every repair not in the plan."], "Look every night. Change only from checked code.", "Emergency repair: quickly into the code", `<rect x="20" y="86" width="170" height="232" rx="12" fill="#cdeaf7"/><circle cx="52" cy="118" r="18" fill="#ffd54a"/><path d="M20 262Q105 246 190 262V318H20Z" fill="#8fbf7a"/><g transform="translate(76 312)">${gardener(`<path d="M28 -92L52 -76" stroke="#c9a06a" stroke-width="13" stroke-linecap="round"/><g transform="translate(54 -68) scale(.9)">${plan(d, 1)}</g>`)}</g><g transform="translate(164 316) scale(.75)">${pot}</g>`))}${d.g("back", 0, 0, interview(d, d.g("pot", 344, 334, pot), `<rect x="274" y="62" width="92" height="264" fill="#6f5a4a"/><rect x="282" y="70" width="76" height="256" fill="#3f4666"/>${d.g("apron", 320, 308, gardener(), { s: 0.9, c: "slow" })}`), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A program with a plan takes away every repair that isn't in the plan.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So look every night, but change things only from checked code.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And bring each emergency repair into the code quickly. Where's your pot?", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "It was at the window! Is there a gardener here?", gap: 0.8, do: (s) => { s.hide("les"); s.show("back"); s.cam(390, 240, 1.2); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); s.hide("apron"); } },
        ] },
    ] };
})();
