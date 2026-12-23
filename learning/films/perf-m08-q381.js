/* The film of question 381 of perf-m08: the runner who finished before the start */
(() => {
  const T = window.LabFilm.team;
  const plant = `<path d="M26 326L34 284H74L82 326Z" fill="#a6583c"/><g fill="#4f7a55"><ellipse cx="38" cy="258" rx="12" ry="30" transform="rotate(-24 38 258)"/><ellipse cx="55" cy="244" rx="13" ry="40"/><ellipse cx="72" cy="260" rx="12" ry="30" transform="rotate(26 72 260)"/></g>`;
  // the interview room, the same in every film
  const interview = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 386)}`;
  const hand = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="10" fill="#b67a4c"/>`;
  const dial = (r, h, m, ink = "#2a2350") => `<circle r="${r}" fill="#fffaf0"/>${[0, 90, 180, 270].map((a) => `<path d="M0 ${-r + 5}v${r / 7}" transform="rotate(${a})" stroke="${ink}" stroke-width="3"/>`).join("")}<path d="M0 0V${-r * 0.5}" transform="rotate(${h * 30 + m / 2})" stroke="${ink}" stroke-width="${r / 8}" stroke-linecap="round"/><path d="M0 0V${-r * 0.75}" transform="rotate(${m * 6})" stroke="${ink}" stroke-width="${r / 12}" stroke-linecap="round"/><circle r="4" fill="#c8243b"/>`;
  // grandfather's pocket watch: brass, with a crown and a chain
  const watch = (r, h, m) => `<circle cy="${-r - 9}" r="7" fill="none" stroke="#c99a3a" stroke-width="4"/><circle r="${r + 7}" fill="#c99a3a"/>${dial(r, h, m, "#5a3d16")}`;
  const official = (d, id, x, y, cloth, style) => d.person(id, x, y, { cloth, style, skin: "#a96b3d", s: 0.95 }) + `<g transform="translate(${x + (x < 320 ? 50 : -50)} ${y + 12})">${watch(19, 1, 10)}</g>`;
  const runner = `<g stroke="#2a2350" stroke-width="13" stroke-linecap="round" fill="none"><path d="M-6 26L-34 56L-58 48M6 26L30 48L26 78"/></g><path d="M-4 -26L6 28" stroke="#d2452f" stroke-width="30" stroke-linecap="round"/><g stroke="#a96b3d" stroke-width="10" stroke-linecap="round" fill="none"><path d="M-6 -20L-34 -4L-42 -28M4 -18L28 0L52 -14"/></g><circle cx="0" cy="-52" r="19" fill="#a96b3d"/><path d="M-19 -54C-18 -80 20 -80 19 -56C8 -66 -8 -66 -19 -54Z" fill="#1f1b1a"/><circle cx="7" cy="-54" r="2.5" fill="#1d1a19"/><path d="M2 -44q6 5 12 0" stroke="#5a2a1a" stroke-width="2.5" fill="none"/><path d="M44 -22L68 -6" stroke="#ffd54a" stroke-width="8" stroke-linecap="round"/>`;
  const field = () => `<rect width="640" height="400" fill="#bfe0ee"/><circle cx="66" cy="62" r="28" fill="#ffe9b0"/><path d="M0 250Q160 214 320 240T640 232V400H0Z" fill="#9cbf7a"/><path d="M0 300H640V400H0Z" fill="#c98a5a"/><path d="M0 334H640M0 368H640" stroke="#fff8" stroke-width="3"/>`;
  const step = (x, y, w, t) => `<rect x="${x}" y="${y}" width="${w}" height="44" rx="10" fill="#fffdf6"/><text x="${x + w / 2}" y="${y + 29}" font-size="18" font-weight="700" fill="#22303c" text-anchor="middle">${t}</text>`;
  const snail = `<path d="M-30 14H24Q34 14 34 -2" stroke="#8a7a4a" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="-8" cy="-2" r="18" fill="#c98a5a"/><path d="M-8 -2a8 8 0 1 1 8 8" stroke="#7a4b2a" stroke-width="3" fill="none"/><path d="M32 -2l-4 -14M36 -2l6 -12" stroke="#8a7a4a" stroke-width="3"/>`;
  const train = `<rect x="-34" y="-18" width="68" height="28" rx="7" fill="#3d6f8e"/><g fill="#cfe8ef"><rect x="-26" y="-12" width="14" height="11"/><rect x="-6" y="-12" width="14" height="11"/><rect x="14" y="-12" width="14" height="11"/></g><g fill="#22303c"><circle cx="-18" cy="12" r="7"/><circle cx="18" cy="12" r="7"/></g>`;
  const think = (d, id, inner) => d.g(id, 320, 72, `<rect x="-110" y="-46" width="220" height="92" rx="40" fill="#fff" stroke="#0002" stroke-width="2"/><circle cx="72" cy="56" r="8" fill="#fff"/><circle cx="90" cy="70" r="5" fill="#fff"/>${inner}`, { c: "h" });
  const links = (d, extra) => d.system({ off: [1, 2, "Office gateway", "", { w: 164 }], line: [2.5, 2, "Private line"], cloud: [4, 2, "Cloud service", "", { w: 164 }] }, ["off>line", "line>cloud"], extra);
  const bigClock = (d, x, name, h, m) => d.g("c" + name, x, 0, `<g transform="translate(0 150)">${watch(62, h, m)}</g>${d.text(0, 250, "Clock " + name, { size: 26, w: 800 })}`);
  const glide = (d, id, x) => d.g(id, x, 150, `<path d="M-84 0A84 84 0 0 1 -42 -73" stroke="#d2452f" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-52 -82L-34 -77L-45 -62Z" fill="#d2452f"/><g class="hands" style="--d:0s"><path d="M0 0V-46" stroke="#d2452f" stroke-width="4" stroke-linecap="round"/></g>`, { c: "h" });

  window.LabFilm.films["perf-m08-q381"] = { title: "The runner who finished before the start", cast: { ...T },
    scenes: [
      { name: "The relay race", draw: (d) => `${field()}
          ${official(d, "o1", 92, 290, "#3d6f8e", "short")}${official(d, "o2", 548, 290, "#7d5a94", "side")}
          <path d="M392 236V360" stroke="#fff" stroke-width="7"/>
          ${d.g("run", 310, 290, runner, { s: 1.3 })}
          ${d.g("claps", 320, 205, [-132, 132].map((x) => `<g transform="translate(${x} 0)"><ellipse cx="-8" rx="9" ry="17" fill="#b97a4b" transform="rotate(-20)"/><ellipse cx="9" rx="9" ry="17" fill="#c58a5a" transform="rotate(20)"/><path d="M-4 -30l-4 -12M6 -30l5 -12M0 -32v-14" stroke="#7a4b2a" stroke-width="3"/></g>`).join(""), { c: "h" })}
          ${d.g("head", 320, 64, `<rect x="-240" y="-44" width="480" height="98" rx="16" fill="#2a2350e0"/>${d.text(0, -5, "The runner who finished", { size: 34, w: 800, fill: "#fff" })}${d.text(0, 37, "before the start", { size: 34, w: 800, fill: "#ffd54a" })}`)}`,
        lines: [
          { say: "A new record! This runner finished a little before he started. Everybody claps, but slowly.", gap: 0.8, do: (s) => { s.show("claps"); s.move("run", 34, 0, 1); } },
        ] },
      { name: "The interview room", draw: (d) => `${interview(d)}
          ${d.sign("q", 250, 80, "Less than nothing?", { size: 28 })}
          <path d="M474 282Q440 320 402 278" stroke="#c99a3a" stroke-width="4" fill="none" stroke-dasharray="6 4"/>
          ${d.g("shut", 394, 268, `<circle cy="-28" r="7" fill="none" stroke="#c99a3a" stroke-width="4"/><circle r="24" fill="#c99a3a"/><circle r="15" fill="none" stroke="#f1cf6a" stroke-width="3"/>${hand(16, 18)}`)}
          ${d.g("open", 368, 236, `<ellipse cx="0" cy="-70" rx="36" ry="30" fill="#c99a3a"/><ellipse cy="-70" rx="27" ry="21" fill="#f1cf6a"/>${watch(34, 8, 50)}${hand(34, 34)}`, { s: 1.1, c: "h" })}`,
        lines: [
          { by: "madhavi", say: "We measure how long each step of an order takes. Some steps take less than nothing. Why?", gap: 0.8, do: (s) => { s.show("q"); s.look("madhavi", 1.12); } },
          { by: "tanay", say: "I know that! By grandfather's watch, I arrived here before I left home.", gap: 0.8, do: (s) => { s.hide("q", "shut"); s.cam(330, 210, 1.08); s.show("open"); } },
        ] },
      { name: "The broker's office", draw: (d) => `${d.room("#dfe6ea", "#b7c3c9", { sky: "", extra: `<rect x="22" y="30" width="130" height="110" rx="6" fill="#bfe0f2" stroke="#46586a" stroke-width="6"/><g fill="#7d90a6"><path d="M34 137V84h26v53zM66 137V62h30v75zM102 137V96h40v41z"/></g>${plant}` })}
          ${d.who("chitralekha", 196, 262, 1.2)}${d.table(326, "#7d6a58")}
          <rect x="306" y="62" width="314" height="190" rx="12" fill="#22303c"/><path d="M448 252h30v74h-30z" fill="#46586a"/>
          ${d.g("steps", 463, 112, `<path d="M-130 0H130" stroke="#8fabcf" stroke-width="4"/>${[-117, -39, 39, 117].map((x) => `<rect x="${x - 27}" y="-20" width="54" height="40" rx="8" fill="#f4f7fb"/><g transform="translate(${x} 48)">${watch(13, 2, 20)}</g>`).join("")}`, { c: "h" })}
          ${d.g("neg", 463, 204, d.text(0, 14, "-0.7 ms", { size: 42, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.g("next", 463, 204, d.text(0, 10, "Next day: 1.3 ms", { size: 30, w: 800, fill: "#a9ecc4" }), { c: "h" })}`,
        lines: [
          { say: "Chitralekha looks after a system that carries orders to buy and sell. Every step is timed.", do: (s) => { s.show("steps"); s.cam(340, 200, 1.05); } },
          { by: "chitralekha", say: "This step took minus zero point seven milliseconds. Please thank the team.", cap: "This step took -0.7 ms. Please thank the team.", gap: 0.8, do: (s) => { s.cam(380, 190, 1.2); s.show("neg"); } },
          { say: "The next day, the same step takes one point three. And nobody changed anything.", cap: "The next day, the same step takes 1.3 ms. And nobody changed anything.", gap: 0.8, do: (s) => { s.cam(); s.hide("neg"); s.show("next"); } },
        ] },
      { name: "The puzzle", draw: (d) => links(d, `
          <g transform="translate(92 70)">${watch(30, 9, 0)}</g><g transform="translate(548 70)">${watch(30, 9, 2)}</g>
          ${d.sign("sent", 92, 232, "Sent", { size: 22, fill: "#fff3c9" })}${d.sign("got", 548, 232, "Received", { size: 22, fill: "#fff3c9" })}
          ${d.sign("sum", 320, 316, "Received - Sent = ?", { size: 30, fill: "#ffd54a" })}`),
        lines: [
          { say: "An order leaves the office gateway. That machine writes down the time.", do: (s) => { s.show("sent"); s.go("off", "line", { t: "order" }); } },
          { say: "It travels to the cloud, and a second machine writes down the time.", do: (s) => { s.send([[92, 158], [320, 158], [548, 158]], { t: "order", ms: 1800 }); s.show("got"); } },
          { say: "Then we subtract the two times. It's simple school maths. So what's wrong?", gap: 0.8, do: (s) => s.show("sum") },
        ] },
      { name: "Back in the room", draw: (d) => `${interview(d)}
          ${think(d, "slow", `<g transform="translate(-48 4)">${snail}</g><g transform="translate(52 2)">${train}</g>`)}
          ${think(d, "two", `<g transform="translate(-48 6)">${watch(28, 9, 0)}</g><g transform="translate(48 6)">${watch(28, 9, 20)}</g>`)}
          ${d.g("wall", 270, 92, watch(42, 3, 0), { c: "h" })}
          ${d.g("mine", 372, 140, `${watch(34, 2, 40)}${hand(32, 34)}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "Maybe the network is fast on one day, and slow on the next?", gap: 0.8, do: (s) => s.show("slow") },
          { by: "madhavi", say: "Faster than nothing? Who set the two clocks?", gap: 0.8, do: (s) => { s.hide("slow"); s.show("two"); } },
          { by: "tanay", say: "Two people, and not together! Like the two officials at the race.", gap: 0.8, do: (s) => { s.hide("two"); s.show("wall", "mine"); s.cam(340, 170, 1.25); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 10, "14:10, or nearly 14:10"),
        lines: [
          { say: "Now you. The clocks differ by up to two milliseconds. What do you do?", cap: "Now you. The clocks differ by up to 2 ms. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Set a standard for all clocks, and show the possible error with each time" },
            { l: "B", t: "Show zero when a time is less than nothing" },
            { l: "C", t: "Buy the most exact clocks for every machine in the firm" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Now everybody sees which numbers they can trust. And which steps are too short to measure.",
            B: { say: "The screen looks tidy again. But the one point three was wrong too, and nobody sees it. A is better: show the possible error.", cap: "The screen looks tidy again. But the 1.3 ms was wrong too, and nobody sees it. A is better: show the possible error." },
            C: "They need special machines and skills. The back office doesn't need them. A is better: a standard with levels, and visible errors." } },
        ] },
      { name: "The cause", draw: (d) => `${field()}
          ${bigClock(d, 122, "A", 9, 0)}${bigClock(d, 518, "B", 9, 12)}
          ${d.g("run", 320, 304, runner, { s: 0.8 })}
          ${glide(d, "gA", 122)}${glide(d, "gB", 518)}
          ${d.sign("eq", 320, 120, "0.8 - 1.5 = -0.7", { size: 27, fill: "#ffd54a" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -52, "Two clocks never agree exactly.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 8, "Don't trust a time that's smaller", { size: 30, w: 800, fill: "#ffd54a" })}${d.text(0, 50, "than their error.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "The real time was zero point eight. But the second clock was one point five behind.", cap: "The real time was 0.8 ms. But the second clock was 1.5 ms behind.", gap: 0.5, do: (s) => s.show("eq") },
          { say: "So the step didn't move. Only the clocks moved.", gap: 0.8, do: (s) => { s.hide("eq"); s.show("gA", "gB"); s.cam(320, 200, 1.04); } },
          { say: "Two clocks never agree exactly. Don't trust a time that's smaller than their error.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => links(d, `
          ${d.g("w1", 0, 0, `<path d="M284 62L130 70M356 62L510 70" stroke="#ffd54a" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          <g transform="translate(92 74)">${watch(28, 9, 0)}</g>${d.g("late", 548, 74, watch(28, 9, 12))}${d.g("same", 548, 74, watch(28, 9, 0), { c: "h" })}
          <g transform="translate(320 66)">${watch(38, 9, 0)}</g>${d.text(320, 126, "World time", { size: 20, w: 800, fill: "#fff" })}
          ${d.who("chitralekha", 82, 326, 0.82)}
          ${d.g("levels", 0, 0, step(190, 326, 320, "Fast trading: 100 microseconds") + step(232, 272, 320, "Automatic orders: 1 millisecond") + step(274, 218, 320, "By voice: 1 second"), { c: "h" })}
          ${d.g("cmp", 0, 0, d.sign("was", 390, 256, "Before: -0.7 ms", { size: 25, fill: "#ffc4b8", c: "" }) + d.sign("now", 390, 326, "Now: too short to measure", { size: 25, fill: "#a9ecc4", c: "" }), { c: "h" })}
          ${d.g("guard", 540, 318, `${d.person("watcher", 0, 0, { cloth: "#5c6f9e", style: "short", s: 0.8 })}<path d="M-56 4h24l-4 28h-16z" fill="#fff"/>`, { c: "h" })}
          ${d.sign("price", 320, 222, "The price: watch the clocks", { size: 23, fill: "#ffd1a8" })}`),
        lines: [
          { by: "chitralekha", say: "All clocks now follow world time. The fastest trading machines get the most exact clocks.", do: (s) => { s.show("w1", "same"); s.hide("late"); } },
          { say: "For those, a European rule allows an error of only zero point one milliseconds.", cap: "For those, a European rule allows an error of only 0.1 ms = 100 microseconds.", do: (s) => s.show("levels") },
          { by: "chitralekha", say: "And every time shows its possible error. If the error is bigger, we say so.", do: (s) => { s.hide("levels"); s.show("cmp"); } },
          { say: "The price: the screen looks less tidy, and somebody must watch the clocks.", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("guard", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Two machines,", "two clocks."], "So every difference has an error.", "Set a standard. Show the error.", `
          ${d.who("madhavi", 58, 262, 0.78)}${d.who("tanay", 150, 262, 0.82)}
          <path d="M150 292Q130 330 108 300" stroke="#c99a3a" stroke-width="3" fill="none" stroke-dasharray="5 4"/>
          ${d.g("shut", 108, 298, `<circle cy="-24" r="6" fill="none" stroke="#c99a3a" stroke-width="4"/><circle r="20" fill="#c99a3a"/><circle r="12" fill="none" stroke="#f1cf6a" stroke-width="3"/>`)}
          ${d.g("point", 0, 0, `<path d="M62 310L86 306" stroke="#5a6fa8" stroke-width="15" stroke-linecap="round"/><path d="M86 306L96 303" stroke="#c08a5a" stroke-width="8" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("big", 108, 108, watch(52, 3, 0), { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Two machines have two clocks. So every difference has an error.", gap: 0.4, do: (s) => s.show("l1", "l2") },
          { by: "tanay", say: "Set a standard, and show the error with the time.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "madhavi", say: "Wonderful. And what time is it now, Tanay?", gap: 0.8, do: (s) => { s.show("point"); s.look("madhavi", 1); } },
          { by: "tanay", say: "Three o'clock. Plus or minus one grandfather.", gap: 0.8, do: (s) => { s.hide("shut", "point"); s.show("big"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
