/* The film of one interview question: the clerk and the paper mountain */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const room = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: `<path d="M556 120V92" stroke="#7a5230" stroke-width="7"/><circle cx="556" cy="74" r="23" fill="#6fa56b"/><circle cx="538" cy="88" r="14" fill="#82b77c"/><circle cx="575" cy="87" r="13" fill="#5c9460"/><path d="M556 24v96M500 72h112" stroke="#7a4b2a" stroke-width="4"/><g transform="translate(50 326)"><path d="M0 -62C-44 -82 -46 -122 -24 -130C-4 -112 2 -88 0 -62ZM0 -62C40 -80 46 -114 28 -124C8 -110 -2 -90 0 -62ZM0 -62C-14 -100 -8 -140 4 -150C20 -126 14 -94 0 -62Z" fill="#5c9460"/><path d="M-24 -62H24L17 0H-17Z" fill="#c4764a"/></g>` })}${d.who("madhavi", 170, 262, 1.25)}${d.who("tanay", 470, 262, 1.25)}${d.table()}${d.cups(232, 386)}${extra}`;
  const hand = (x, y) => `<circle cx="${x}" cy="${y}" r="10" fill="${T.tanay.face.skin}" stroke="#0003" stroke-width="2"/>`;
  const paper = (d, id, l1, l2, c = "h", y = 130) => d.g(id, 320, y, `<rect x="-98" y="-40" width="196" height="80" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, -8, l1, { size: 18, w: 800 })}${d.text(0, 22, l2, { size: 18, w: 800, fill: "#b8442f" })}`, { c });
  const last = "That's the story in three minutes. The full answer is on the page.";

  const clerk = (d, x, y, s) => d.person("clerk", x, y, { style: "cap", cloth: "#4a6fa5", skin: "#a86b40", moustache: "#2a211d", s });
  const FACE = [{ style: "bun", cloth: "#a8466b", bindi: true }, { style: "short", cloth: "#4d8a6e" }, { style: "old", cloth: "#d08a3c", hair: "#dddddd", glasses: true }, { style: "bob", cloth: "#7d5a94" }, { style: "side", cloth: "#5c6f9e", moustache: "#2a211d" }];
  const slips = (n, y0 = 0) => [...Array(n)].map((_, k) => `<rect x="${-40 + ((k * 7) % 11) - 5}" y="${y0 - k * 7}" width="76" height="6" rx="1" fill="${k % 3 ? "#fffdf6" : "#f1e3bd"}" stroke="#0002"/>`).join("");
  const office = (d, board = true) => `${d.room("#efe6da", "#cdb89d", { extra: `${d.wallClock(70, 70, 9, 10)}${board ? `<rect x="160" y="40" width="190" height="42" rx="8" fill="#7a4b2a"/>${d.text(255, 68, "Parcels", { size: 22, w: 800, fill: "#fff" })}` : ""}` })}${clerk(d, 320, 236, 1)}${d.table(296)}`;
  const queue = (d, id, n, c = "h") => d.g(id, 0, 0, [...Array(n)].map((_, k) => d.person(id + k, 50 + k * 60, 372, { ...FACE[k], skin: "#b97a4b", s: 0.55 })).join(""), { c });
  const pile = (d) => [0, 1, 2, 3].map((k) => d.g("p" + k, 452, 292 - k * 40, slips(6), { c: "h" })).join("");
  const shoe = `<path d="M-30 8C-30 -10 -12 -14 -2 -4L30 2Q36 10 28 14H-28Z" fill="#8a4a35"/>`;
  const clockBox = (d, t) => `<rect x="262" y="24" width="116" height="52" rx="10" fill="#0f1d30"/>${d.text(320, 60, t, { size: 30, w: 800, fill: "#7df0a8", id: "time" })}`;

  window.LabFilm.films["perf-m10-q464"] = { title: "The clerk and the paper mountain", cast: { ...T },
    scenes: [
      { name: "The clerk and the paper mountain", draw: (d) => `${office(d, false)}${pile(d)}${d.g("title", 0, 0, `<rect x="120" y="8" width="400" height="110" rx="16" fill="#2a2350ee"/>${d.title("The clerk and", "the paper mountain", 56)}`)}${queue(d, "q", 5)}`,
        lines: [
          { say: "The computer in the parcel office was down. So the clerk wrote everything on paper.", do: (s) => { s.show("p0", "p1"); } },
          { say: "Now it works again. And the queue at the counter doesn't move at all!", gap: 0.8, do: (s) => { s.show("p2", "p3", "q"); } },
        ] },
      { name: "The interview", draw: (d) => `${room(d)}
          ${d.g("mine", 408, 322, `<g transform="scale(.62)">${d.parcel("pc", 0, 0, { label: "" })}</g><path d="M-30 -22H30M0 -54V0" stroke="#7a5230" stroke-width="3"/>${hand(36, -14)}`)}
          ${paper(d, "p1", "Line is back.", "Payments: slow")}`,
        lines: [
          { by: "madhavi", say: "A card company was cut off for twelve minutes. The line is back, and now payments get slow. Why?", cap: "A card company was cut off for 12 minutes. The line is back, and now payments get slow. Why?", gap: 0.8, do: (s) => { s.show("p1"); } },
          { by: "tanay", say: "After the trouble? I know that. My parcel is still waiting.", gap: 0.8, do: (s) => { s.move("mine", -10, -30); s.cam(420, 240, 1.35); } },
        ] },
      { name: "The second trouble", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: false, extra: `${[96, 160].map((y) => `<path d="M24 ${y + 16}H170" stroke="#8a5a35" stroke-width="7"/>${[56, 134].map((x) => `<g transform="translate(${x} ${y})">${shoe}</g>`).join("")}`).join("")}` })}
          ${clockBox(d, "11:00")}
          ${d.person("cust", 176, 262, { style: "bob", cloth: "#4d8a6e", skin: "#c58a5a", s: 1.1 })}${d.who("chitralekha", 530, 262, 1.15)}${d.table()}
          ${d.g("box", 176, 322, `<rect x="-52" y="-30" width="104" height="34" rx="4" fill="#c9834f"/><rect x="-56" y="-38" width="112" height="12" rx="3" fill="#a5642f"/><g transform="translate(0 -12) scale(.6)">${shoe}</g>`)}
          ${d.g("machine", 326, 290, `<rect x="-52" y="-56" width="104" height="112" rx="14" fill="#39434f"/><rect x="-42" y="-46" width="84" height="46" rx="6" fill="#eef4fa"/>${d.text(0, -16, "...", { size: 22, w: 800, id: "term" })}${[-24, 0, 24].map((x) => `<circle cx="${x}" cy="18" r="7" fill="#aab4bf"/><circle cx="${x}" cy="38" r="7" fill="#aab4bf"/>`).join("")}`)}
          ${d.phone("ph", 440, 318, "", { s: 0.45 })}
          ${d.g("green", 320, 140, `<circle r="44" fill="#7df0a8" opacity=".35"/><circle r="20" fill="#35c46a"/>`, { c: "h" })}`,
        lines: [
          { say: "Now we're inside his answer. At eleven, the line breaks. A helper system approves small payments alone.", cap: "Now we're inside his answer. At 11:00, the line breaks. A helper system approves small payments alone.", do: (s) => { s.set("term", "OK"); } },
          { say: "At twelve minutes past eleven, the line is back. Everybody breathes out.", cap: "At 11:12, the line is back. Everybody breathes out.", gap: 0.6, do: (s) => { s.cam(); s.set("time", "11:12"); s.show("green"); } },
          { by: "chitralekha", say: "And two minutes later, some good cards are refused. The trouble was over!", cap: "And at 11:14, some good cards are refused. The trouble was over!", gap: 0.8, do: (s) => { s.hide("green"); s.set("time", "11:14"); s.set("term", "Sorry"); s.cam(320, 190, 1.04); } },
        ] },
      { name: "How it works", draw: (d) => `${d.system({ shop: [1, 1, "Shop", "🛍️"], live: [2, 1, "Live payments"], led: [3, 1, "Ledger", "", { drum: true }], help: [3, 2, "Helper store"] }, ["shop>live", "live>led", "help>led"])}
          ${d.g("fill", 396, 214, [...Array(12)].map((_, k) => `<rect x="${-72 + (k % 6) * 25}" y="${Math.floor(k / 6) * 16}" width="19" height="11" rx="2" fill="#fffdf6"/>`).join(""), { c: "h" })}
          ${d.sign("many", 552, 158, "1.1 million", { size: 20, fill: "#ffd54a" })}
          ${d.g("bars", 0, 0, d.bars("b", 60, 280, 420, [["Before", 90, "90 ms", "#7df0a8"], ["Now", 1600, "1.6 s", "#ffab91"]], { c: "" }), { c: "h" })}`,
        lines: [
          { say: "A new payment goes into the ledger, the big account book.", do: (s) => { s.go("shop", "live", { t: "pay" }); s.go("live", "led", { t: "pay", wait: 1600 }); } },
          { say: "The helper kept its payments in a store. Now they go into the same book.", gap: 0.4, do: (s) => { s.show("fill", "many"); s.go("help", "led", { t: "old", wait: 800, fill: "#f1e3bd" }); } },
          { say: "One payment needed ninety milliseconds. Now it needs one point six seconds. So what's in the way?", cap: "One payment needed 90 ms. Now it needs 1.6 s. So what's in the way?", gap: 0.9, do: (s) => { s.show("bars"); } },
        ] },
      { name: "Rohan thinks aloud", draw: (d) => `${room(d)}
          ${d.g("mine", 408, 322, `<g transform="scale(.62)">${d.parcel("pc", 0, 0, { label: "" })}</g><path d="M-30 -22H30M0 -54V0" stroke="#7a5230" stroke-width="3"/>`)}
          ${d.g("bal", 320, 140, `<rect x="-90" y="-46" width="180" height="92" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, -14, "Your balance", { size: 18, w: 800 })}${d.text(0, 26, "₹ 5,000", { size: 30, w: 800, id: "amount", fill: "#2f7d57" })}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I'd stop the old payments. They can come at night!", gap: 0.7, do: (s) => { s.cam(430, 250, 1.3); } },
          { by: "madhavi", say: "And what do the customers see in their accounts until then?", gap: 0.8, do: (s) => { s.cam(280, 200, 1.2); s.show("bal"); } },
          { by: "tanay", say: "Too much money! They could spend it twice. Oh dear.", gap: 0.8, do: (s) => { s.set("amount", "₹ 8,000"); s.cam(380, 190, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 14, "11:14, and good cards are refused"),
        lines: [
          { say: "Now you. The old payments run at full speed, and shops wait. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Slow the old payments down, and first block their amounts on the accounts" },
            { l: "B", t: "Let them run at full speed, so it's over soon" },
            { l: "C", t: "Stop all old payments until tonight" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! New payments are quick again, and every balance is right.",
            B: "Until then, shops send customers away. And nobody needs that speed. A is better: slow down, and block the amounts.",
            C: "Shops are happy. But balances look too high, and people spend money they don't have. A is better: slow down, and block the amounts." } },
        ] },
      { name: "The cause", draw: (d) => `${office(d)}
          ${d.g("mountain", 0, 0, [430, 500, 565].map((x, k) => d.g("m" + k, x, 290, slips([22, 18, 14][k]))).join(""))}
          ${d.g("typing", 320, 272, `<rect x="-52" y="4" width="104" height="22" rx="5" fill="#39434f"/><path d="M-40 11h80M-40 19h80" stroke="#aab4bf" stroke-width="4" stroke-dasharray="7 5"/>`)}
          ${d.g("slip", 370, 262, `<rect x="-22" y="-28" width="44" height="34" rx="3" fill="#fffdf6" stroke="#0003"/><path d="M-13 -18h26M-13 -9h20" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })}
          ${d.sign("count", 138, 160, "Slip 1 of 1.1 million", { size: 20, fill: "#ffd54a" })}
          ${queue(d, "q", 4, "")}
          ${d.g("doors", 0, 0, `<rect width="640" height="400" fill="#2b3552"/><rect x="480" y="120" width="92" height="160" rx="8" fill="#0f1d30" stroke="#ffd54a" stroke-width="6"/>${d.text(526, 104, "Ledger", { size: 24, w: 800, fill: "#fff" })}${d.text(50, 116, "New payments", { size: 20, w: 800, fill: "#a9ecc4", a: "start" })}${d.text(50, 326, "Old payments", { size: 20, w: 800, fill: "#f1e3bd", a: "start" })}`, { c: "h" })}
          ${[0, 1, 2, 3].map((k) => d.g("new" + k, 70 + k * 62, 150, `<rect x="-24" y="-16" width="48" height="32" rx="6" fill="#7df0a8"/>`, { c: "h slow" })).join("")}
          ${[0, 1, 2, 3].map((k) => d.g("old" + k, 70 + k * 62, 280, `<rect x="-24" y="-16" width="48" height="32" rx="6" fill="#f1e3bd"/>`, { c: "h slow" })).join("")}
          ${d.rule("Serve the counter first.", "Type the old slips in the back room.")}`,
        lines: [
          { say: "Here's the cause. One clerk types all the old slips first.", gap: 0.4, do: (s) => { s.show("slip", "count"); s.cam(330, 210, 1.08); } },
          { say: "The old payments took the same way as the new ones, with the same right.", gap: 0.8, do: (s) => { s.cam(); s.hide("q"); s.show("doors", "new0", "new1", "new2", "new3", "old0", "old1", "old2", "old3"); [0, 1, 2, 3].forEach((k) => { s.move("new" + k, 190, 36 + (k % 2) * 4, 1); s.move("old" + k, 190, -52 + (k % 2) * 4, 1); }); } },
          { say: "Serve the counter first. Type the old slips in the back room.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ shop: [1, 1, "Shop", "🛍️"], live: [2, 1, "Live payments"], led: [4, 2, "Ledger", "", { drum: true }], help: [1, 3, "Helper store"] }, ["shop>live"])}
          ${d.g("wide", 0, 0, `<path d="M318 72L482 140" stroke="#7df0a8" stroke-width="22" stroke-linecap="round" opacity=".8"/>${d.text(450, 82, "Live first", { size: 20, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.g("thin", 0, 0, `<path d="M170 246H430L494 188" stroke="#f1e3bd" stroke-width="4" stroke-dasharray="10 8" fill="none"/>${d.text(230, 286, "Back room", { size: 20, w: 800, fill: "#f1e3bd" })}`, { c: "h" })}
          ${d.node("ctl", 356, 246, "Controller", { fill: "#ffd54a", c: "h", w: 130 })}${d.sign("half", 356, 196, "Speed: half", { size: 18 })}
          ${d.g("done", 0, 0, `${d.text(60, 328, "1.1 million old payments", { size: 19, w: 800, fill: "#fff", a: "start" })}<rect x="60" y="340" width="420" height="30" rx="9" fill="#ffffff22"/>`, { c: "h" })}
          ${d.g("bar", 60, 340, `<rect width="420" height="30" rx="9" fill="#f1e3bd"/>`, { c: "h" })}
          ${d.g("mins", 562, 355, d.text(0, 0, "37 minutes", { size: 20, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.sign("price", 320, 350, "The price: 2 lanes, later statements", { size: 20, fill: "#ffe1c4" })}`,
        lines: [
          { by: "chitralekha", say: "New payments get their own wide lane. The old ones use what's free.", gap: 0.5, do: (s) => { s.show("wide", "thin"); s.send([[244, 70], [318, 72], [500, 150]], { t: "pay", fill: "#c9f2d6", ms: 600 }); s.send([[92, 246], [430, 246], [500, 190]], { t: "old", fill: "#f1e3bd", ms: 2200, wait: 500 }); } },
          { by: "chitralekha", say: "And a controller watches. If shops get slow, it halves the old speed.", gap: 0.5, do: (s) => { s.show("ctl", "half"); s.on("ctl", "hot"); } },
          { say: "At five hundred a second, all old payments are written in thirty-seven minutes. That's soon enough.", cap: "At 500 a second, all old payments are written in 37 minutes. That's soon enough.", gap: 0.7, do: (s) => { s.cam(); s.hide("half"); s.show("done", "bar", "mins"); } },
          { say: "The price: two lanes to look after, and statements that come some minutes later.", gap: 0.6, do: (s) => { s.hide("done", "bar", "mins"); s.show("price"); } },
        ] },
      { name: "Say it in one minute", draw: (d) => d.lesson("Say it in one minute", ["The clean-up must not hurt", "the people at the counter."], "I block the amounts first,", "and then I write slowly.", `
          <rect x="24" y="130" width="160" height="190" rx="8" fill="#efe6da" stroke="#8a5a35" stroke-width="5"/><rect x="108" y="142" width="66" height="96" rx="4" fill="#57486a"/><g transform="translate(141 230) scale(.7)">${slips(9)}</g>
          ${clerk(d, 72, 222, 0.75)}<rect x="24" y="256" width="160" height="64" fill="#a8743f"/>${d.g("tan", 0, 0, d.who("tanay", 130, 326, 0.8), { c: "h" })}
          ${d.g("give", 80, 258, `<g transform="scale(.6)">${d.parcel("pc", 0, 0, { label: "" })}</g>`, { c: "slow" })}`),
        lines: [
          { by: "tanay", say: "The clean-up must not hurt the people at the counter.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So I block the amounts first, and then I write slowly.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And Rohan's parcel? The clerk hands it over, with a smile.", gap: 0.8, do: (s) => { s.show("tan"); s.move("give", 50, 114); } },
          { say: last, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
