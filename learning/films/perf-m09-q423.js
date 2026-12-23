/* The film of one interview question: the fastest sorry in town */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const room = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: `<path d="M556 120V92" stroke="#7a5230" stroke-width="7"/><circle cx="556" cy="74" r="23" fill="#6fa56b"/><circle cx="538" cy="88" r="14" fill="#82b77c"/><circle cx="575" cy="87" r="13" fill="#5c9460"/><path d="M556 24v96M500 72h112" stroke="#7a4b2a" stroke-width="4"/><g transform="translate(50 326)"><path d="M0 -62C-44 -82 -46 -122 -24 -130C-4 -112 2 -88 0 -62ZM0 -62C40 -80 46 -114 28 -124C8 -110 -2 -90 0 -62ZM0 -62C-14 -100 -8 -140 4 -150C20 -126 14 -94 0 -62Z" fill="#5c9460"/><path d="M-24 -62H24L17 0H-17Z" fill="#c4764a"/></g>` })}${d.who("madhavi", 170, 262, 1.25)}${d.who("tanay", 470, 262, 1.25)}${d.table()}${d.cups(232, 386)}${extra}`;
  const hand = (x, y) => `<circle cx="${x}" cy="${y}" r="10" fill="${T.tanay.face.skin}" stroke="#0003" stroke-width="2"/>`;
  const paper = (d, id, l1, l2, c = "h", y = 130) => d.g(id, 320, y, `<rect x="-98" y="-40" width="196" height="80" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(0, -8, l1, { size: 18, w: 800 })}${d.text(0, 22, l2, { size: 18, w: 800, fill: "#b8442f" })}`, { c });
  const last = "That's the story in three minutes. The full answer is on the page.";

  const set = (d, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34 0L-26 -30H26L34 0Z" fill="#3d4652"/><circle cy="-15" r="11" fill="#e8e4d8"/><circle cy="-15" r="4" fill="#3d4652"/></g>`;
  const receiver = (col = "#2c333d") => `<path d="M-38 6C-34 -18 34 -18 38 6L24 10C20 -2 -20 -2 -24 10Z" fill="${col}"/>`;
  const toy = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-26 0L-20 -26H20L26 0Z" fill="#e2503f"/><circle cy="-13" r="9" fill="#ffd54a"/><circle cy="-13" r="3" fill="#e2503f"/><path d="M-30 -28C-26 -46 26 -46 30 -28L18 -25C15 -34 -15 -34 -18 -25Z" fill="#c43d2e"/><circle cx="-16" cy="2" r="5" fill="#2c333d"/><circle cx="16" cy="2" r="5" fill="#2c333d"/>`, { s, c });
  const centre = (d, extra = "") => `${d.room("#6d6a8f", "#57486a", { sky: "#f4b183", extra: `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -34 -96 -16 -102C0 -84 4 -66 0 -40ZM0 -40C30 -58 36 -88 20 -98C4 -86 -2 -66 0 -40Z" fill="#5c9460"/></g>` })}<g transform="translate(596 306)"><path d="M0 -20C-34 -42 -34 -84 -16 -92C2 -74 4 -50 0 -20ZM0 -20C30 -40 34 -74 18 -84C2 -68 -2 -48 0 -20Z" fill="#5c9460"/><path d="M-18 -20H18L13 26H-13Z" fill="#c4764a"/></g>${d.table(312, "#8a6446")}${[130, 320, 500].map((x) => set(d, x, 318, 1.3)).join("")}${extra}`;
  const office = (d, extra = "") => `${d.room("#efe6da", "#cdb89d", { sky: false, extra: `<rect x="26" y="26" width="112" height="86" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M82 26v86M26 69h112" stroke="#7a4b2a" stroke-width="4"/>` })}${extra}`;
  const server = (x, y, d, id) => d.g(id, x, y, `<rect x="-30" y="-20" width="60" height="40" rx="7" fill="#46586a"/><path d="M-18 -6h24M-18 7h24" stroke="#2c3947" stroke-width="5"/><circle cx="18" cy="0" r="5" fill="#7df0a8"/>`);
  const boxes = (d, later) => d.system({ shop: [1, 2, "Shopper", "🛍️"], co: [2, 2, "Checkout", "🛒"], addr: [3, 1, "Address check"], ord: [3, 3, "Orders", "📦"], ...(later ? { later: [4, 3, "Look later", "", { c: "h", fill: "#ffd54a" }] } : {}) }, ["shop>co", "co>addr", "co>ord", ...(later ? ["ord>later"] : [])]);
  const dash = (d, inner) => d.g("dash", 250, 350, `<rect x="-230" y="-40" width="460" height="78" rx="12" fill="#0f1d30" stroke="#ffffff30" stroke-width="2"/>${d.text(-214, -14, "Dashboard", { size: 18, w: 800, fill: "#fff", a: "start" })}${inner}`);

  window.LabFilm.films["perf-m09-q423"] = { title: "Fast, faster, sorry!", cast: { ...T },
    scenes: [
      { name: "Fast, faster, sorry!", draw: (d) => `${centre(d)}${d.title("Fast, faster,", "sorry!", 50)}
          ${d.sign("half", 320, 176, "Calls: half as long!", { size: 25, fill: "#fffdf6" })}
          ${d.g("rec", 500, 238, receiver() + `<circle cx="-36" cy="6" r="11" fill="#b97a4b"/><path d="M-44 12L-104 96" stroke="#4a6fa5" stroke-width="18" stroke-linecap="round"/>`)}${d.bubble("click", 420, 214, "Click!", { fill: "#fff1cf" })}`,
        lines: [
          { say: "This call centre is proud. Its calls are only half as long as before.", do: (s) => { s.show("half"); } },
          { say: "The secret? After five minutes, somebody cuts the call. Click!", gap: 0.8, do: (s) => { s.move("rec", 0, 38); s.show("click"); } },
        ] },
      { name: "The interview", draw: (d) => `${room(d)}
          ${d.g("toy", 408, 318, `<g>${hand(22, -2)}</g>`)}${toy(d, "phone", 408, 312, 1, "")}
          ${paper(d, "p1", "Checkout:", "3 x faster", "h", 66)}${paper(d, "p2", "Orders:", "-6%", "h", 160)}`,
        lines: [
          { say: "Tanay has an interview today. He brought his lucky toy phone.", do: (s) => { s.cam(430, 270, 1.5); } },
          { by: "madhavi", say: "After a release, a shop's checkout looks three times faster. But orders fall by six percent. What happened?", cap: "After a release, a shop's checkout looks 3 times faster. But orders fall by 6%. What happened?", gap: 0.8, do: (s) => { s.cam(); s.show("p1", "p2"); } },
        ] },
      { name: "The beautiful line", draw: (d) => `${office(d, `
          <rect x="166" y="26" width="290" height="206" rx="10" fill="#fffdf6" stroke="#7a4b2a" stroke-width="7"/>${d.text(311, 56, "Slowest checkouts", { size: 19, w: 800 })}
          <path d="M194 72V212H430" stroke="#9fb3c4" stroke-width="4" fill="none"/>
          ${d.g("line", 0, 0, `<path d="M198 94H240C290 96 300 168 340 170H424" stroke="#3b7bd0" stroke-width="7" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("high", 244, 84, d.text(0, 0, "900 ms", { size: 18, w: 800, a: "start" }))}
          ${d.g("low", 368, 158, d.text(0, 0, "310 ms", { size: 18, w: 800, fill: "#2a63b0" }), { c: "h" })}
          ${d.g("orders", 0, 0, `<path d="M198 186L290 188L424 206" stroke="#e8852c" stroke-width="6" fill="none" stroke-linecap="round"/>${d.text(282, 176, "Orders -6%", { size: 18, w: 800, fill: "#b35a10" })}`, { c: "h" })}
          ${d.g("dot", 214, 94, `<circle r="10" fill="#3b7bd0" stroke="#fff" stroke-width="3"/>`, { c: "slow" })}
          ${[0, 1, 2, 3, 4, 5].map((k) => server(50 + (k % 2) * 70, 150 + Math.floor(k / 2) * 48, d, "sv" + k)).join("")}
          ${d.g("off", 85, 246, `<rect x="-69" y="-22" width="138" height="44" rx="8" fill="none" stroke="#e8852c" stroke-width="5" stroke-dasharray="9 6"/>`, { c: "h" })}
          ${d.who("chitralekha", 548, 262, 1.15)}${d.table()}
          ${d.g("cake", 320, 344, `<ellipse cy="14" rx="58" ry="10" fill="#fff"/><path d="M-44 -20H44V12H-44Z" fill="#c9834f"/><path d="M-44 -20H44V-8Q33 4 22 -8Q11 4 0 -8Q-11 4 -22 -8Q-33 4 -44 -8Z" fill="#ffd1e0"/><path d="M0 -20V-40" stroke="#3b7bd0" stroke-width="5"/><ellipse cy="-46" rx="5" ry="8" fill="#ffb13d"/>`)}
          ${d.sign("notneed", 85, 300, "Not needed?", { size: 18, fill: "#ffd54a" })}`)}`,
        lines: [
          { say: "Now we're inside his answer. The slowest checkouts needed nine hundred milliseconds. Today, it's three hundred and ten.", cap: "Now we're inside his answer. The slowest checkouts needed 900 ms. Today, it's 310 ms.", gap: 0.4, do: (s) => { s.cam(311, 160, 1.06); s.show("line", "low"); s.move("dot", 190, 76); } },
          { say: "The team is happy, and wants to switch off some servers.", gap: 0.4, do: (s) => { s.cam(); s.show("off", "notneed"); } },
          { by: "chitralekha", say: "Nice cake. But where are our orders?", gap: 0.8, do: (s) => { s.hide("off", "notneed"); s.show("orders"); s.cam(400, 190, 1.1); } },
        ] },
      { name: "How the checkout works", draw: (d) => `${boxes(d)}
          ${dash(d, d.g("ticks", 0, 14, [...Array(14)].map((_, k) => `<rect x="${-196 + k * 29}" y="-14" width="14" height="26" rx="3" fill="#8fc1ff"/>`).join(""), { c: "h" }))}
          ${d.g("wait", 320, 110, `<rect x="-74" y="-17" width="148" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 7, "Wait: 300 ms", { size: 18, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "A shopper presses \"Pay\". The checkout asks a helper: is this address right?", do: (s) => { s.go("shop", "co", { t: "Pay" }); s.go("co", "addr", { t: "address?", wait: 1700, fill: "#c9f2d6" }); } },
          { say: "The new release waits only three hundred milliseconds for the answer.", cap: "The new release waits only 300 milliseconds for the answer.", gap: 0.4, do: (s) => { s.show("wait"); s.cam(320, 130, 1.08); } },
          { say: "And the dashboard notes the time of every reply. Everything looks fine. So why do orders disappear?", gap: 0.9, do: (s) => { s.cam(); s.show("ticks"); s.on("ord", "dead"); } },
        ] },
      { name: "Tanay thinks aloud", draw: (d) => `${room(d)}${d.g("toy", 408, 318, hand(22, -2))}${toy(d, "phone", 408, 312)}
          ${d.g("moon", 420, 70, `<ellipse rx="54" ry="40" fill="#fffdf6"/><circle cx="-16" cy="34" r="8" fill="#fffdf6"/><circle r="22" fill="#f1c84b"/><circle cx="11" cy="-7" r="18" fill="#fffdf6"/>`, { c: "h" })}
          ${d.g("pot", 262, 302, `<path d="M-22 -16H18C24 14 -26 14 -22 -16Z" fill="#8a6fb0"/><path d="M16 -10L40 -18L20 4ZM-24 -10q-16 4 -2 16" fill="none" stroke="#8a6fb0" stroke-width="6"/><path d="M40 -16Q54 -4 62 26" stroke="#a85f2c" stroke-width="4" fill="none" stroke-dasharray="6 6"/>`, { c: "h" })}
          ${d.bubble("sorry", 340, 120, "Sorry!", { fill: "#ffd8cf" })}`,
        lines: [
          { by: "tanay", say: "Maybe the shoppers just went to bed?", gap: 0.8, do: (s) => { s.show("moon"); s.cam(440, 180, 1.3); } },
          { by: "madhavi", say: "Maybe. But what does the dashboard call a reply?", gap: 0.8, do: (s) => { s.hide("moon"); s.show("pot"); s.cam(220, 240, 1.4); } },
          { by: "tanay", say: "Every reply. Also a quick \"sorry\"? Oh! Click!", gap: 0.8, do: (s) => { s.hide("pot"); s.show("sorry"); s.cam(420, 220, 1.3); s.on("phone", "shake"); } },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#2a2350"/><circle cx="320" cy="200" r="190" fill="#352c66"/>
          ${d.sign("s1", 320, 140, "Orders -6%", { c: "", size: 40, fill: "#fffdf6", ink: "#b8442f" })}${d.sign("s2", 320, 250, ["The server cut", "waits for your yes"], { c: "", size: 24, fill: "#ffd54a" })}`,
        lines: [
          { say: "Now you. The chart is beautiful, and orders are missing. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Cut the servers now, because the checkout is faster" },
            { l: "B", t: "Keep it: a quick error is better than a long wait" },
            { l: "C", t: "If the check is too slow, accept the address and look at it later" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "Then you'd have less room, while eight percent of checkouts fail. C is better: let the shopper pass.", cap: "Then you'd have less room, while 8% of checkouts fail. C is better: let the shopper pass." },
            B: "Sometimes, yes. But this check only gives advice, and you'd lose the order. C is better: let the shopper pass.",
            C: "Good choice! The order is saved. A strange address can wait for a second look." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: false })}
          <rect x="24" y="22" width="460" height="260" rx="12" fill="#23384f" stroke="#7a4b2a" stroke-width="7"/>${d.text(46, 54, "Checkouts", { size: 20, w: 800, fill: "#fff", a: "start" })}
          ${[[86, 150], [132, 200], [178, 130], [224, 210]].map(([y, w]) => `<rect x="46" y="${y}" width="${y === 86 || y === 178 ? 252 : w}" height="28" rx="7" fill="#8fc1ff"/>`).join("")}
          ${[[86, 150], [178, 130]].map(([y], k) => d.g("long" + k, 0, 0, `<rect x="302" y="${y}" width="${k ? 100 : 140}" height="28" rx="7" fill="#ffab91" data-id="cut${k}" class="slow"/>`)).join("")}
          ${d.g("limit", 300, 0, `<path d="M0 74V262" stroke="#ffd54a" stroke-width="5" stroke-dasharray="10 7"/>${d.text(8, 70, "300 ms", { size: 18, w: 800, fill: "#ffd54a", a: "start" })}`, { c: "h" })}
          <g transform="translate(556 320)"><path d="M-62 -40H62L48 40H-48Z" fill="#c9834f"/><path d="M-56 -14H56M-52 12H52" stroke="#a5642f" stroke-width="5"/>${d.text(0, 70, "Fast!", { size: 26, w: 800, fill: "#3b2210" })}</g>
          ${[0, 1].map((k) => d.g("tag" + k, 348, k ? 192 : 100, `<rect x="-42" y="-16" width="84" height="32" rx="8" fill="#ffb59f"/>${d.text(0, 6, "Sorry!", { size: 18, w: 800 })}`, { c: "h slow" })).join("")}
          ${set(d, 90, 362, 1.2)}${set(d, 200, 362, 1.2)}
          ${d.rule("A quick error is still an error.", "Count good checkouts, not quick replies.")}`,
        lines: [
          { say: "Here's the cause. The new limit cuts off exactly the slowest checkouts. Click!", gap: 0.5, do: (s) => { s.show("limit"); ["cut0", "cut1"].forEach((id) => { s.move(id, 26, 0); }); } },
          { say: "They get a quick error, and the chart counts it as a fast checkout.", gap: 0.8, do: (s) => { s.hide("long0", "long1"); s.show("tag0", "tag1"); s.move("tag0", 208, 172); s.move("tag1", 208, 128); } },
          { say: "A quick error is still an error. Count good checkouts, not quick replies.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${boxes(d, true)}
          ${d.who("chitralekha", 72, 344, 0.0001)}
          ${dash(d, `${d.g("green", 0, 0, `<path d="M-200 14L-100 4L0 8L100 -2" stroke="#4fd58a" stroke-width="6" fill="none"/>${d.text(166, 4, "Success", { size: 18, w: 800, fill: "#7df0a8" })}`, { c: "h" })}${d.g("orange", 0, 0, `<path d="M-200 28L-100 24L0 30L100 18" stroke="#ffab52" stroke-width="6" fill="none"/>${d.text(166, 28, "Errors", { size: 18, w: 800, fill: "#ffc078" })}`, { c: "h" })}`)}
          ${d.then("Before: every reply counts", "After: only good checkouts count", 356)}
          ${d.sign("price", 116, 58, ["The price:", "some bad addresses"], { size: 18, fill: "#ffe1c4" })}`,
        lines: [
          { by: "chitralekha", say: "The address check is slow? The order goes on, and we look later.", gap: 0.5, do: (s) => { s.go("co", "ord", { t: "order" }); s.show("later"); s.go("ord", "later", { t: "copy", wait: 1800, fill: "#c9f2d6" }); } },
          { by: "chitralekha", say: "And the chart gets two lines: one for success, one for errors.", gap: 0.5, do: (s) => { s.show("green", "orange"); s.on("dash", "hop"); } },
          { say: "Before, a quick sorry was good news. Now only a finished order in good time counts.", gap: 0.7, do: (s) => { s.cam(); s.off("dash", "hop"); s.hide("dash"); s.show("before", "after"); } },
          { say: "The price: some wrong addresses reach the delivery team. Somebody must check them.", gap: 0.5, do: (s) => { s.show("price"); s.on("later", "hot"); } },
        ] },
      { name: "Say it in one minute", draw: (d) => d.lesson("Say it in one minute", ["The chart showed our time limit,", "not our checkout."], "Split success from errors.", "And put orders beside them.", `
          <path d="M40 278H176V290H40ZM52 290V318M164 290V318" fill="#8a5a35" stroke="#8a5a35" stroke-width="9"/>${toy(d, "phone", 108, 270, 1.7)}${d.bubble("hello", 108, 160, "Hello?", { fill: "#dff5e3" })}`),
        lines: [
          { by: "tanay", say: "The chart showed our time limit, not our checkout.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So I split success from errors, and put orders beside them.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And the toy phone? It rings, and this time nobody hangs up.", gap: 0.7, do: (s) => { s.on("phone", "shake"); s.show("hello"); } },
          { say: last, do: (s) => { s.off("phone", "shake"); s.cam(); } },
        ] },
    ] };
})();
