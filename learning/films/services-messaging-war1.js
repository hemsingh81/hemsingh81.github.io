/* War story: the message that froze one order */
(() => {
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  const wheel = (x, y, r = 24) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="none" stroke="#5a3a20" stroke-width="7"/><path d="M${-r} 0H${r}M0 ${-r}V${r}M${-r * 0.7} ${-r * 0.7}L${r * 0.7} ${r * 0.7}M${r * 0.7} ${-r * 0.7}L${-r * 0.7} ${r * 0.7}" stroke="#5a3a20" stroke-width="3"/><circle r="6" fill="#3a2414"/></g>`;
  // A wooden cart, wheels touch y = 0. A broken one leans, its back wheel lies on the road
  const cart = (d, label, broken = false) => {
    const body = `<rect x="-62" y="-86" width="124" height="46" rx="5" fill="#a8743f" stroke="#5a3a20" stroke-width="3"/><path d="M-62 -70H62M-62 -55H62" stroke="#5a3a20" stroke-width="2" opacity=".5"/><path d="M62 -46L96 -34" stroke="#5a3a20" stroke-width="7" stroke-linecap="round"/><ellipse cx="-30" cy="-96" rx="26" ry="18" fill="#d9bd8a"/><ellipse cx="24" cy="-98" rx="30" ry="20" fill="#c9a870"/>${label ? `<rect x="-58" y="-80" width="116" height="34" rx="6" fill="#fffdf6"/>${d.text(0, -56, label, { size: 19, w: 800 })}` : ""}`;
    return broken ? `<g transform="rotate(-9 30 -24)">${body}${wheel(34, -24)}</g><ellipse cx="-74" cy="-4" rx="30" ry="9" fill="none" stroke="#5a3a20" stroke-width="7"/><path d="M-104 -4H-44M-74 -13V5" stroke="#5a3a20" stroke-width="3"/>` : body + wheel(-34, -24) + wheel(34, -24);
  };
  // A narrow stone bridge over a small river; the road is at y = 290
  const bridge = (d, dusk = false) => `<rect width="640" height="400" fill="${dusk ? "#6a5a80" : "#f4cf9c"}"/><rect y="150" width="640" height="150" fill="${dusk ? "#8a6478" : "#f0b98a"}" opacity=".6"/><circle cx="540" cy="86" r="34" fill="${dusk ? "#f2b98a" : "#ffe9a8"}"/><path d="M0 240Q110 180 230 232T460 220T640 230V400H0Z" fill="${dusk ? "#4f5a5c" : "#8fa872"}"/>
    <rect y="332" width="640" height="68" fill="${dusk ? "#3f5478" : "#6fa3c0"}"/><path d="M30 372q22 -10 44 0t44 0M430 384q22 -10 44 0t44 0M240 390q22 -10 44 0t44 0" stroke="#fff7" stroke-width="4" fill="none"/>
    <path d="M0 290H640V400H560C540 318 440 318 420 400H390C370 318 270 318 250 400H220C200 318 100 318 80 400H0Z" fill="${dusk ? "#7d7078" : "#b7a38c"}"/><rect y="290" width="640" height="12" fill="${dusk ? "#a2939a" : "#d6c4ac"}"/>
    <path d="M0 258H640" stroke="${dusk ? "#8d8088" : "#a8927a"}" stroke-width="8"/><path d="M20 258v32M180 258v32M340 258v32M500 258v32M620 258v32" stroke="${dusk ? "#8d8088" : "#a8927a"}" stroke-width="10"/>`;
  const three = (d, l = ["", "", ""]) => `${d.g("c3", 98, 290, cart(d, l[2]))}${d.g("c2", 268, 290, cart(d, l[1]))}${d.g("c1", 486, 290, cart(d, l[0], true))}`;
  const card = (d, id, x, t, fill) => d.g(id, x, 76, `<rect x="-78" y="-30" width="156" height="60" rx="10" fill="${fill}" stroke="#c9a46a" stroke-width="3"/>${d.text(0, 8, t, { size: 23, w: 800 })}`, { c: "h" });
  const mini = (d, id, x, y, label = "", c = "h") => d.g(id, x, y, `<g transform="translate(0 12) scale(.38)">${cart(d, "")}</g>${label ? `<rect x="-52" y="18" width="104" height="28" rx="7" fill="#ffd54a"/>${d.text(0, 38, label, { size: 17, w: 800 })}` : ""}`, { c });
  const glass = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-17 -22H17L12 24H-12Z" fill="#fff" opacity=".92"/><path d="M-14 -4H14L12 22H-12Z" fill="#a8652f"/></g>`;
  const room = (d) => `${d.room("#e9d8c4", "#b98f70", { sky: "" })}
    <rect x="30" y="232" width="190" height="90" rx="22" fill="#7a4f6a"/><rect x="18" y="276" width="214" height="70" rx="18" fill="#94607f"/><path d="M36 346v18M214 346v18" stroke="#5a3a20" stroke-width="10"/>
    <rect x="50" y="240" width="66" height="50" rx="10" fill="#e0a84a"/>`;
  const hand = (d, inner) => `<path d="M262 400L280 300Q262 276 262 250Q270 236 284 252L292 276V140H388V300Q392 344 364 364L356 400Z" fill="#b97a4b"/>${d.g("phone", 340, 192, `<rect x="-78" y="-112" width="156" height="224" rx="20" fill="#23282f"/><rect x="-68" y="-96" width="136" height="192" rx="8" fill="#eef4fa"/>${inner}`)}<g fill="#c58a5a"><rect x="252" y="196" width="28" height="20" rx="10"/><rect x="252" y="222" width="28" height="20" rx="10"/><rect x="252" y="248" width="28" height="20" rx="10"/><path d="M412 262Q430 250 428 278L404 318L386 300Z"/></g>`;
  const sys = (d, extra, aside = false) => d.system({ pro: [1, 2, "Promotions", "📣"], msg: [2.5, 2, "Messages", "✉️"], del: [4, 2, "Delivery", "🛵"], ...(aside ? { side: [4, 3, "Set aside", "📦"] } : {}) }, ["pro>msg", "msg>del", ...(aside ? ["del>side"] : [])], extra);

  window.LabFilm.films["services-messaging-war1"] = { title: "One broken cart", cast: window.LabFilm.people({ raghunandan: ["m92"], jyotsna: ["w93"], phoolchand: ["m94"] }),
    scenes: [
      { name: "The bridge", draw: (d) => `${bridge(d)}${three(d)}
          ${d.g("huh", 268, 164, `<path d="M-60 -18H60Q70 -18 70 -8V8Q70 18 60 18H14L0 30L-4 18H-60Q-70 18 -70 8V-8Q-70 -18 -60 -18Z" fill="#fff"/>${d.text(0, 7, "Move, please!", { size: 17, w: 700 })}`)}
          ${d.text(320, 62, "One broken cart", { size: 42, w: 800, fill: "#6b3f1d", id: "t1" })}${d.text(320, 110, "on a narrow bridge", { size: 42, w: 800, fill: "#a8381f", id: "t2" })}`,
        lines: [{ say: "One broken cart stands on a narrow bridge. And who pays for it? Everybody behind it.", gap: 0.8, do: (s) => s.on("c2", "shake") }] },
      { name: "The tea stall", draw: (d) => stall(d, `${card(d, "p", 135, "Placed", "#e3f0ff")}${card(d, "a", 320, "Paid", "#dff5e3")}${card(d, "c", 505, "Cancelled", "#ffdcd2")}`),
        lines: [
          { by: "raghunandan", say: "It was at a food app. Every order sent small messages to the delivery service.", gap: 0.4, do: (s) => s.cam(290, 220, 1.1) },
          { by: "raghunandan", say: "Order placed. Order paid. Order cancelled.", gap: 0.5, do: (s) => { s.cam(); s.show("p", "a", "c"); } },
          { by: "phoolchand", say: "One behind the other, like carts on our old bridge!", gap: 0.8, do: (s) => { s.hide("p", "a", "c"); s.cam(350, 220, 1.1); } },
        ] },
      { name: "The late money", draw: (d) => `${room(d)}${d.wallClock(530, 130, 19, 0, 1.7)}${d.g("late", 0, 0, d.wallClock(530, 130, 19, 55, 1.7), { c: "h slow" })}
          ${hand(d, `${d.text(0, -50, "Your order", { size: 19, fill: "#5a6673" })}${d.g("can", 0, 8, `<rect x="-60" y="-24" width="120" height="46" rx="9" fill="#ffdcd2"/>${d.text(0, 7, "Cancelled", { size: 21, w: 800 })}`, { c: "h" })}${d.g("ref", 0, 8, `<rect x="-60" y="-32" width="120" height="70" rx="9" fill="#fff1c4"/>${d.text(0, -3, "Refund:", { size: 21, w: 800 })}${d.text(0, 24, "waiting", { size: 21, w: 800, fill: "#a8521f" })}`, { c: "h" })}`)}`,
        lines: [
          { say: "A customer cancels an order, and waits for the money.", gap: 0.5, do: (s) => s.show("can") },
          { say: "Nearly an hour goes by. The money doesn't come.", gap: 0.8, do: (s) => { s.hide("can"); s.show("late", "ref"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${mini(d, "k1", 320, 218)}${mini(d, "k2", 260, 218)}${mini(d, "k3", 200, 218)}
          ${d.sign("ses", 290, 318, "Session: one line per order", { size: 24 })}${d.g("lbl", 200, 218, `<rect x="-58" y="18" width="116" height="30" rx="8" fill="#ffd54a"/>${d.text(0, 39, "Cancelled", { size: 19, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "Promotions sends a message about the order. Delivery reads it.", gap: 0.5, do: (s) => s.send([[92, 158], [320, 158], [548, 158]], { t: "placed", ms: 1300 }) },
          { say: "Messages of one order stay in one line, so nobody overtakes. That's called a session.", gap: 0.6, do: (s) => s.show("k1", "k2", "k3", "ses") },
          { say: "The word \"cancelled\" is already in the line. So why does nobody read it?", gap: 0.8, do: (s) => { s.hide("ses"); s.show("lbl"); s.cam(); s.on("lbl", "hop"); } },
        ] },
      { name: "The question", draw: (d) => stall(d, `${d.g("glasses", 0, 0, `<g transform="translate(410 100) rotate(90)">${glass(0, 0)}</g><ellipse cx="442" cy="112" rx="24" ry="5" fill="#a8652f"/>${glass(320, 92)}${glass(240, 92)}<rect x="200" y="117" width="260" height="10" rx="4" fill="#8a5a35"/>`, { c: "h" })}${d.bubble("miss", 320, 100, "Something is missing!")}`),
        lines: [
          { by: "jyotsna", say: "Maybe Delivery is asleep. I'd start it again!", gap: 0.5, do: (s) => s.cam(320, 220, 1.08) },
          { by: "raghunandan", say: "Asleep? It was working hard, always on the same message.", gap: 0.5, do: (s) => s.cam(290, 225, 1.12) },
          { by: "phoolchand", say: "Then look at the first cart. Does it have all its wheels?", gap: 0.8, do: (s) => { s.cam(330, 205, 1.04); s.show("glasses"); } },
          { by: "jyotsna", say: "The first message! Something is missing!", gap: 0.8, do: (s) => { s.cam(320, 205, 1.08); s.hide("glasses"); s.show("miss"); } },
        ] },
      { name: "You decide", draw: (d) => `${bridge(d, true)}${three(d)}${d.sign("s", 320, 100, "First message: no currency", { size: 32, c: "" })}`,
        lines: [
          { say: "Now you. The first message doesn't say which currency, which kind of money. Two others wait behind it. What do you do?", cap: "Now you. The first message doesn't say which currency (kind of money). Two others wait behind it. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Try it again, many times" }, { l: "B", t: "Put it aside at once" }, { l: "C", t: "Let the others overtake" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Trying again helps when the trouble is short. But the currency will still be missing, and the others wait longer. B is better: put the bad message aside at once.",
            B: "Good choice! The bad message waits in its own box. The others can go on.",
            C: "Then \"cancelled\" can come before \"placed\", for every order. Delivery gets confused. B is better: keep the line, and put only the bad message aside." } },
        ] },
      { name: "The cause", draw: (d) => `${bridge(d)}${three(d, ["Placed", "Paid", "Cancelled"])}
          ${d.g("cur", 486, 138, `<rect x="-92" y="-24" width="184" height="48" rx="9" fill="#fffdf6" stroke="#a8381f" stroke-width="4" stroke-dasharray="10 7"/>${d.text(0, 8, "Currency: ?", { size: 24, w: 800, fill: "#a8381f" })}`, { c: "h" })}
          ${d.num("ten", 200, 100, "10", "times")}
          ${d.rule("Some errors go away when you try again.", "A missing piece doesn't.")}`,
        lines: [
          { say: "A mistake in Promotions sent a message without a currency.", gap: 0.6, do: (s) => { s.cam(430, 220, 1.4); s.show("cur"); } },
          { say: "Delivery couldn't use it, and gave it back. It came again. Ten times!", cap: "Delivery couldn't use it, and gave it back. It came again. 10 times!", gap: 0.8, do: (s) => { s.cam(); s.show("ten"); s.on("c1", "shake"); } },
          { say: "Some errors go away when you try again. A missing piece doesn't.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.g("bad", 450, 236, `<g transform="scale(.5)">${cart(d, "", true)}</g>`, { c: "slow" })}
          ${mini(d, "paid", 250, 232, "Paid", "slow")}${mini(d, "canc", 110, 232, "Cancelled", "slow")}
          ${d.g("bell", 420, 326, `<path d="M-26 18Q-18 12 -18 -4Q-18 -26 0 -26Q18 -26 18 -4Q18 12 26 18Z" fill="#ffd54a" stroke="#8a6a1a" stroke-width="3"/><circle cy="26" r="7" fill="#8a6a1a"/><circle cy="-30" r="5" fill="#8a6a1a"/><path d="M-36 -12q-8 10 0 20M36 -12q8 10 0 20" stroke="#ffd54a" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("price", 200, 334, ["The price:", "somebody must look"], { size: 22 })}`, true),
        lines: [
          { say: "Now Delivery looks at the kind of error. Bad data goes aside on the first try.", gap: 0.6, do: (s) => { s.move("bad", 98, 108); s.move("paid", 120, 0); s.move("canc", 120, 0); } },
          { say: "This box is the dead-letter queue. When it grows, a person gets a signal, and must look.", gap: 0.8, do: (s) => { s.show("bell", "price"); s.on("bell", "shake"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Try again only when", "the trouble is short."], "Put bad data aside at once.", "And watch the box.", `
          <rect x="0" y="86" width="200" height="232" fill="#f4cf9c"/><rect y="296" width="200" height="22" fill="#b7a38c"/>
          ${d.g("side", 112, 196, `<g transform="scale(.85)">${cart(d, "", true)}</g>`)}<rect x="24" y="196" width="160" height="9" rx="4" fill="#8fa872"/>
          ${d.g("r1", 40, 296, `<g transform="scale(.42)">${cart(d, "")}</g>`, { c: "slow" })}${d.g("r2", 122, 296, `<g transform="scale(.42)">${cart(d, "")}</g>`, { c: "slow" })}`),
        lines: [
          { by: "raghunandan", say: "Try again only when the trouble is short.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Put bad data aside at once. And watch the box.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "First move the cart. Then we all get home for dinner!", gap: 0.8, do: (s) => { s.move("r1", 36, 0); s.move("r2", 36, 0); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
