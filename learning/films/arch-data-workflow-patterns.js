/* The film of the data and workflow talk: the parcel that stays on the counter */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#f0e3dc", "#cfae9f", { extra });
  const shop = (extra) => `<rect width="640" height="400" fill="#f4e2c6"/><path d="M0 320H640V400H0Z" fill="#c9a77f"/>${extra}`;
  const door = (d, van) => `<rect x="456" y="120" width="164" height="204" fill="#cfe7f5"/><path d="M456 280H620V324H456Z" fill="#b7a58c"/>${van}<rect x="456" y="120" width="164" height="204" fill="none" stroke="#7a4b2a" stroke-width="10"/>`;
  const van = (d, x, y, s = 1, c = "slow") => d.g("van", x, y, `<path d="M-44 -34H14V14H-44Z" fill="#c0453a"/><path d="M14 -20H32L44 -2V14H14Z" fill="#d35a4c"/><path d="M19 -15H30L37 -4H19Z" fill="#cfe7f5"/><circle cx="-24" cy="16" r="10" fill="#2b2b2b"/><circle cx="28" cy="16" r="10" fill="#2b2b2b"/>`, { s, c });
  const parcelShape = `<rect x="-32" y="-44" width="64" height="44" rx="3" fill="#c48d4c"/><path d="M-32 -44L-22 -54H42L32 -44Z" fill="#d8a566"/><path d="M32 -44L42 -54V-10L32 0Z" fill="#a9743a"/><path d="M0 -44V0M-32 -22H32" stroke="#efd9a7" stroke-width="5"/>`;
  const parcel = (d, id, x, y, s = 1, c = "slow") => d.g(id, x, y, parcelShape, { s, c });
  const counter = (x, w) => `<rect x="${x}" y="270" width="${w}" height="76" fill="#a8743f"/><rect x="${x - 8}" y="262" width="${w + 16}" height="14" rx="4" fill="#c48d55"/>`;
  const bookShape = (d, ok) => `<path d="M-38 -4L-30 -30Q-14 -36 0 -28Q14 -36 30 -30L38 -4Q14 -10 0 0Q-14 -10 -38 -4Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-26 -22h16M-28 -14h18" stroke="#9fb3c4" stroke-width="3"/>${ok}`;
  const mark = `<path d="M8 -18l7 7l13 -13" stroke="#2f8f5b" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const trayShape = (d, t) => `<path d="M-54 -14H54L44 12H-44Z" fill="#d8a566" stroke="#7a4b2a" stroke-width="3"/>${t ? d.text(0, 34, "Outgoing", { size: 17, w: 800, fill: "#fff" }) : ""}`;
  const env = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-22" y="-14" width="44" height="28" rx="4" fill="#fff1cf" stroke="#8a6a3a" stroke-width="2"/><path d="M-21 -13L0 3L21 -13" fill="none" stroke="#8a6a3a" stroke-width="2"/></g>`;
  const card = (d, x, t, inner) => `<rect x="${x}" y="130" width="150" height="140" rx="14" fill="#fffdf6" stroke="#8a6a5a" stroke-width="3"/>${d.text(x + 75, 166, t, { size: 21, w: 800 })}${inner}`;
  const big = (x, y) => `<circle cx="${x}" cy="${y}" r="28" fill="#35c46a"/><path d="M${x - 13} ${y}l9 10l17 -19" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const board = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;

  window.LabFilm.films["arch-data-workflow-patterns"] = { title: "Paid, saved, and nobody told", cast: { ...T },
    scenes: [
      { name: "The parcel", draw: (d) => shop(`${door(d, van(d, 510, 276))}
          ${d.text(230, 62, "Paid, saved,", { size: 36, w: 800, fill: "#4a2a1c" })}${d.text(230, 106, "and nobody told", { size: 36, w: 800, fill: "#a8552b" })}
          ${counter(150, 220)}${parcel(d, "p", 260, 262, 1.4)}`),
        lines: [{ say: "The parcel is paid. The van has left. And nobody has noticed.", gap: 0.8, do: (s) => s.move("van", 62, 0, 0.6) }] },
      { name: "Monday morning", draw: (d) => `${room(d)}${d.who("rajendra", 112, 262, 1.15)}
          <rect x="230" y="66" width="246" height="220" rx="12" fill="#20303f" stroke="#39434f" stroke-width="8"/><path d="M353 290v36" stroke="#39434f" stroke-width="12"/>${d.text(353, 98, "Inbox", { size: 20, w: 800, fill: "#fff" })}
          ${d.g("mails", 353, 130, [0, 1, 2, 3, 4].map((k) => d.g("m" + k, (k % 2 ? 12 : -12), k * 32, `${env(-70, 0, 0.8)}<path d="M-40 -4H76M-40 8H44" stroke="#8fc1ff" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })).join(""))}
          ${d.g("open", 353, 190, `<rect x="-100" y="-66" width="200" height="132" rx="10" fill="#fff1cf"/>${d.text(0, -8, "Where is", { size: 28, w: 800 })}${d.text(0, 28, "my ticket?", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.num("n", 353, 192, "37", "fans paid, no ticket")}
          ${d.who("ujwala", 564, 262, 1.1, { c: "h" })}${d.table()}
          <path d="M184 330h30l-4 36h-22z" fill="#fff" stroke="#0003"/><path d="M186 342h26l-1 10h-24z" fill="#a85f2c"/>`,
        lines: [
          { say: "On Saturday, the big tour was sold out in minutes. On Monday, there's mail.", do: (s) => { s.cam(360, 200, 1.1); s.show("m0", "m1", "m2", "m3", "m4"); } },
          { by: "rajendra", say: "\"You've taken my money. Where is my ticket? I've refreshed forty times.\"", cap: "“You've taken my money. Where is my ticket? I've refreshed 40 times.”", gap: 0.7, do: (s) => { s.cam(250, 210, 1.2); s.hide("mails"); s.show("open"); } },
          { say: "Thirty-seven fans write the same.", cap: "37 fans write the same.", gap: 0.8, do: (s) => { s.hide("open"); s.show("n"); s.cam(330, 200, 1.12); } },
          { by: "ujwala", say: "We took their money and gave them nothing?", gap: 0.9, do: (s) => { s.cam(); s.show("ujwala"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 340H640V400H0Z" fill="#cfae9f"/>
          ${d.g("c1", 0, 0, card(d, 55, "Paid", big(130, 222)), { c: "h" })}${d.g("c2", 0, 0, card(d, 245, "Order saved", big(320, 222)), { c: "h" })}
          ${d.g("c3", 0, 0, card(d, 435, "Ticket", `<rect x="460" y="194" width="100" height="56" rx="8" fill="none" stroke="#8a6a5a" stroke-width="3" stroke-dasharray="8 8"/>`), { c: "h" })}
          ${d.g("others", 0, 74, [40, 130, 220, 310, 400, 490].map((x, k) => `<g transform="translate(${x} ${(k % 2) * 18}) rotate(${k % 2 ? 8 : -8})"><rect x="-26" y="-15" width="52" height="30" rx="5" fill="#ffd54a"/><path d="M8 -15V15" stroke="#8a6a3a" stroke-width="2" stroke-dasharray="4 4"/></g>`).join(""), { c: "h slow" })}
          ${d.sign("err", 320, 312, "Errors: 0", { size: 26 })}`,
        lines: [
          { say: "The payment is there. The order is saved. Only the ticket was never made.", gap: 0.8, do: (s) => s.show("c1", "c2", "c3") },
          { say: "And there's no error anywhere. Thousands of others got their tickets.", gap: 0.8, do: (s) => { s.show("others", "err"); s.move("others", 70, 0, 1); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ fans: [1, 1, "Fans", "", { c: "h", w: 104 }], book: [2, 1, "Booking", "", { c: "h", w: 104 }], orders: [3, 1, "Orders", "", { c: "h", drum: true }], msg: [3, 3, "Messages", "", { c: "h", w: 112 }], tick: [4, 3, "Tickets", "", { c: "h", w: 104 }] },
          ["fans>book", "book>orders", "book>msg", "msg>tick"], `
          ${d.g("s1", 80, 174, `<rect x="-48" y="-24" width="96" height="48" rx="10" fill="#c9f2d6"/>${d.text(0, 7, "1 Save", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("thin", 148, 174, `<ellipse rx="14" ry="34" fill="#ffd54a" fill-opacity=".35"/><path d="M0 -24V24" stroke="#ffd54a" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("s2", 216, 174, `<rect x="-48" y="-24" width="96" height="48" rx="10" fill="#fff1cf"/>${d.text(0, 7, "2 Send", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("tk", 548, 320, `<rect x="-34" y="-18" width="68" height="36" rx="6" fill="#ffd54a"/><path d="M12 -18V18" stroke="#8a6a3a" stroke-width="2" stroke-dasharray="4 4"/><circle cx="-10" r="7" fill="#fffdf6"/>`, { c: "h" })}`),
        lines: [
          { say: "When a fan has paid, booking saves the order.", do: (s) => { s.show("fans", "book", "orders"); s.send([[92, 70], [244, 70], [396, 70]], { t: "order", fill: "#c9f2d6", wait: 600, ms: 900 }); } },
          { say: "Then it sends a message: please make a ticket.", do: (s) => { s.show("msg", "tick"); s.send([[244, 70], [396, 246], [548, 246]], { t: "make a ticket", wait: 600, ms: 1000 }); s.show("tk"); } },
          { say: "First save, then send. Between them lies only a tiny moment.", gap: 0.9, do: (s) => { s.show("s1", "s2", "thin"); s.cam(220, 170, 1.3); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board(90, 14, 360, 102)}
            ${d.g("ring", 270, 65, `<ellipse rx="172" ry="42" fill="none" stroke="#3b6ea5" stroke-width="5"/>`, { c: "h" })}
            ${["Seat", "Order", "Pay", "Ticket"].map((t, k) => d.g("b" + k, 162 + k * 72, 65, `<rect x="-31" y="-20" width="62" height="40" rx="7" fill="#dfe8f5"/>${d.text(0, 6, t, { size: 17, w: 800 })}`, { c: "h" })).join("")}`), ["pournima", "ganesh", "ujwala", "sudhir"],
          { tea: false, extra: `${[0, 1, 2].map((k) => d.g("x" + k, 188 + k * 58, 366, `<rect x="-24" y="-26" width="48" height="54" rx="7" fill="#46586a"/><path d="M-14 -12h28M-14 2h28" stroke="#2c3947" stroke-width="5"/><circle cx="13" cy="17" r="4" fill="#7df0a8"/>`, { c: "h" })).join("")}
            ${d.g("dim", 246, 366, `<rect x="-24" y="-26" width="48" height="54" rx="7" fill="#9aa1a8"/>`, { c: "h" })}
            ${d.g("let", 246, 364, env(0, 0, 0.85), { c: "h" })}` }),
        lines: [
          { by: "ganesh", say: "I've found it. After the rush, the platform switched off some copies of booking.", do: (s) => { s.look("ganesh", 1.15); s.show("x0", "x1", "x2"); s.show("dim"); } },
          { by: "ganesh", say: "One of them had saved, but not sent yet.", gap: 0.8, do: (s) => { s.cam(246, 300, 1.5); s.show("let"); } },
          { by: "pournima", say: "Before, one big save did it all. Can't we do that again?", do: (s) => { s.cam(270, 160, 1.15); s.show("b0", "b1", "b2", "b3", "ring"); } },
          { by: "sudhir", say: "Seat, order, payment and ticket live in four places now. No single save reaches them all.", gap: 0.8, do: (s) => { s.cam(320, 170, 1.08); s.hide("ring"); [-16, -6, 6, 16].forEach((x, k) => s.move("b" + k, x, k % 2 ? 14 : -14, 1)); } },
          { by: "ujwala", say: "Then who makes sure that the message goes out?", gap: 0.9, do: (s) => s.cam(300, 200, 1.08) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 15, "Monday 8:15. The next sale comes soon"),
        lines: [
          { say: "Now you. Copies will always be switched off now and then. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Send the message first, then save the order" },
            { l: "B", t: "Somebody compares orders and tickets every Monday" },
            { l: "C", t: "Save the order and its message together, in one step" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then a ticket can go out for an order that doesn't exist. C is better: both, or none.",
            B: "The fans wait until Monday, and write to you first. C is better: nothing gets lost.",
            C: "Good choice! Either both are there, or none. And a helper sends the message later." } },
        ] },
      { name: "The counter", draw: (d) => shop(`${door(d, van(d, 520, 276))}
          ${d.g("keep", 262, 232, d.person("", 0, 0, { style: "cap", hair: "#5a5450", moustache: "#2a211d", cloth: "#5c6f9e", skin: "#b97a4b", s: 1 }), { c: "slow" })}
          ${d.who("sudhir", 70, 262, 0.95, { c: "h" })}${counter(146, 262)}
          ${d.g("book", 196, 262, bookShape(d, d.g("ok", 0, 0, mark, { c: "h" })))}
          ${d.g("tray", 310, 250, trayShape(d, true), { c: "h" })}
          ${parcel(d, "p", 370, 262)}
          ${d.rule("Save order and message together.", "Send it afterwards.")}`),
        lines: [
          { say: "You pay for your parcel. The shopkeeper writes it in the book, and runs to the van.", do: (s) => { s.show("ok"); s.move("keep", 180, 10, 1); s.move("p", 76, -6, 0.9); } },
          { say: "If he's called away, the parcel stays here. And the book says: all done.", gap: 0.8, do: (s) => { s.move("p", -40, 0, 1); s.move("keep", -20, 0, 1); s.hide("keep"); s.cam(230, 250, 1.55); } },
          { by: "sudhir", say: "So put a tray beside the book. Book and tray, always together.", do: (s) => { s.cam(260, 220, 1.15); s.show("sudhir", "tray"); s.move("p", -60, -4, 0.9); } },
          { say: "The van empties the tray. If it's late, the parcel waits.", do: (s) => { s.cam(); s.move("p", 140, -2, 0.7); s.hide("p"); } },
          { say: "Save the order and the message together. Send it afterwards.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ fans: [1, 1, "Fans", "", { w: 104 }], book: [2, 1, "Booking", "", { w: 104 }], orders: [3, 1, "Orders", "", { drum: true, w: 112 }], out: [4, 1, "Outbox", "", { c: "h", w: 104, fill: "#ffd54a" }], help: [4, 2, "Helper", "", { c: "h", w: 104 }], msg: [3, 3, "Messages", "", { w: 112 }], tick: [4, 3, "Tickets", "", { w: 104 }] },
          ["fans>book", "book>orders", "out>help", "help>msg", "msg>tick"], `
          ${d.g("frame", 0, 0, `<rect x="328" y="14" width="284" height="110" rx="16" fill="none" stroke="#ffd54a" stroke-width="4" stroke-dasharray="10 8"/>`, { c: "h" })}
          ${d.g("done", 604, 224, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l9 -11" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("asked", 548, 318, "Already done?", { size: 19 })}
          ${d.then("Before: 37 lost", "Now: 0 lost", 362)}`),
        lines: [
          { say: "Now the message lies beside the order, in the same database.", do: (s) => { s.show("out", "frame"); s.send([[244, 70], [396, 70]], { t: "order", fill: "#c9f2d6", wait: 900, ms: 900 }); s.send([[244, 70], [548, 70]], { t: "message", wait: 900, ms: 900 }); } },
          { say: "A small helper takes it from there. It tries until it works.", do: (s) => { s.show("help"); s.send([[548, 70], [548, 158], [470, 202]], { t: "message", wait: 500, ms: 800, stop: true }); s.send([[548, 158], [396, 246]], { t: "message", wait: 3400, ms: 1100 }); } },
          { say: "Thirty-seven lost messages became zero.", cap: "37 lost messages became 0.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: a message may come twice. So everyone who gets one asks: did I do this already?", gap: 0.8, do: (s) => { s.hide("before", "after"); s.send([[396, 246], [548, 246]], { t: "message", wait: 500, ms: 1100 }); s.show("done", "asked"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Save and tell others:", "outbox"], "Be ready to hear it twice", "Watch the oldest message", `
          ${d.g("beep", 60, 130, d.text(0, 0, "beep", { size: 24, w: 800, fill: "#a8552b" }), { c: "h" })}
          ${counter(30, 154)}<g transform="translate(62 262) scale(.8)">${bookShape(d, mark)}</g>
          <g transform="translate(138 250) scale(.8)">${trayShape(d)}</g>${parcel(d, "p", 138, 246, 0.9)}
          ${d.g("stamp", 150, 222, `<circle r="13" fill="#35c46a"/><path d="M-6 0l4 5l8 -9" stroke="#fff" stroke-width="3" fill="none"/>`, { c: "h" })}`),
        lines: [
          { by: "ganesh", say: "You save something, and others must know? Then use an outbox.", do: (s) => s.show("l1") },
          { by: "sudhir", say: "And let everyone be ready to hear it twice.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "rajendra", say: "No mail this Monday. I almost miss it.", gap: 0.9, do: (s) => s.show("l3", "stamp", "beep") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
