/* Interview film, question 203: please give back the samosas */
(() => {
  const T = window.LabFilm.team;
  const plant = `<g transform="translate(62 250)"><path d="M0 0C-44 -20 -48 -68 -30 -84C-10 -62 -2 -34 0 0ZM0 0C-6 -50 4 -92 18 -104C32 -76 22 -34 0 0ZM0 0C24 -36 46 -52 58 -46C48 -18 26 -4 0 0Z" fill="#5d8a5e"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(262, 356) + extra });
  const samosa = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 12Q-6 -30 2 -28Q10 -26 24 12Q0 22 -22 12Z" fill="#d9952f" stroke="#9a5f1c" stroke-width="2"/><path d="M-12 6Q0 -14 2 -26" stroke="#f3c56a" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
  const crumbs = `<g fill="#c98a2e"><circle cx="-48" cy="-4" r="4"/><circle cx="-20" cy="8" r="3"/><circle cx="6" cy="-6" r="5"/><circle cx="30" cy="10" r="3"/><circle cx="52" cy="-2" r="4"/><circle cx="-34" cy="12" r="2"/></g>`;
  const boxArt = (inside) => `<path d="M-90 -28L-74 -84H74L90 -28Z" fill="#e6c892" stroke="#a8743f" stroke-width="3"/><path d="M-90 -28H90L76 34H-76Z" fill="#d8ad6c" stroke="#a8743f" stroke-width="3"/><path d="M-76 -20H76L66 16H-66Z" fill="#f4e2bd"/>${inside}`;
  const empty = (d, id, x, y, s, c = "") => d.g(id, x, y, boxArt(crumbs), { s, c });
  const full = (d, id, x, y, s, c = "") => d.g(id, x, y, boxArt([[-44, -4], [0, -6], [44, -4], [-22, 8], [22, 8]].map(([a, b]) => samosa(a, b)).join("")) + `<path d="M0 -84V-28" stroke="#c8243b" stroke-width="9"/><path d="M0 -84C-30 -108 -38 -78 0 -84C38 -78 30 -108 0 -84Z" fill="#c8243b"/>`, { s, c });
  const hands = (x, y) => `<ellipse cx="${x - 54}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/><ellipse cx="${x + 54}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/>`;
  const kitchen = (d) => d.room("#e9c7a4", "#c99a74", { sky: "#f5b37a", extra: `<g transform="translate(40 126)"><path d="M0 40H170" stroke="#8a5a35" stroke-width="7"/><g fill="#8793a0"><rect x="10" y="6" width="34" height="32" rx="6"/><rect x="56" y="14" width="44" height="24" rx="12"/></g><rect x="116" y="2" width="28" height="36" rx="5" fill="#c8912f"/></g>` }) + d.table(290);
  const slips = (d) => [0, 1, 2, 3, 4, 5].map((k) => d.g("s" + k, 90 + (k % 3) * 112, 80 + Math.floor(k / 3) * 82, `<rect x="-50" y="-30" width="100" height="62" rx="4" fill="#fffdf2" stroke="#d9c78f" stroke-width="2"/><circle cy="-30" r="6" fill="#d2452f"/>${d.text(0, 7, "Undoing...", { size: 17, w: 700 })}`)).join("");
  const win = (x) => `<rect x="${x - 36}" y="-40" width="72" height="80" rx="6" fill="#2c3552" stroke="#7a4b2a" stroke-width="6"/><path d="M${x - 16} 4Q${x - 24} 28 ${x} 28Q${x + 24} 28 ${x + 16} 4Z" fill="#c2803b"/><path d="M${x - 16} 4H${x + 16}M${x - 8} 4Q${x} -14 ${x + 8} 4" stroke="#f0d49a" stroke-width="3" fill="none"/>`;
  const sys = (d, extra, more) => d.system({
    can: [1, 2, "Cancelled", "❌"], undo: [2, 2, "Undo", "↩️"], card: [4, 2, "Card", "💳"],
    ...(more ? { owed: [1, 3, "Money owed", "", { drum: true, c: "h" }], person: [2, 3, "Person", "🙋", { c: "h" }], other: [4, 3, "Other way", "🔀", { c: "h" }] } : {}),
  }, ["can>undo", "undo>card", ...(more ? ["can>owed", "undo>person", "undo>other"] : [])], extra);

  window.LabFilm.films["sa-m05-q203"] = { title: "Please give back the samosas", cast: { ...T },
    scenes: [
      { name: "The empty box", draw: (d) => `${kitchen(d)}${empty(d, "box", 240, 320, 1.2)}
          ${d.g("note", 488, 300, `<g transform="rotate(4)"><rect x="-108" y="-44" width="216" height="92" rx="5" fill="#fff8c9" stroke="#d9c25f" stroke-width="2"/>${d.text(0, -8, "My samosas.", { size: 24, w: 700 })}${d.text(0, 27, "Give them back!", { size: 24, w: 800, fill: "#a3291f" })}</g>`, { c: "h" })}
          <rect width="640" height="124" fill="#3a2432d9"/>${d.title("Please give back", "the samosas", 56)}`,
        lines: [
          { say: "Some things can't be given back. For example, a samosa that somebody has eaten.", gap: 0.8, do: (s) => { s.show("note"); s.cam(); } },
        ] },
      { name: "The question", draw: (d) => room(d, `${empty(d, "box", 430, 320, 0.55)}${hands(430, 318)}
          ${d.g("slv", 484, 292, `<g fill="#e0a044"><circle r="4"/><circle cx="11" cy="9" r="3"/><circle cx="-6" cy="14" r="3"/><circle cx="14" cy="-5" r="2.5"/></g>`, { c: "h" })}
          ${d.sign("miss", 320, 72, "2% of refunds: never done", { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Tanay has an interview today. He has an empty box, and looks a little guilty.", do: (s) => s.cam(420, 260, 1.3) },
          { by: "madhavi", say: "A food site gives money back for cancelled orders. For two percent, it fails every time. What should the system do?", cap: "A food site gives money back for cancelled orders. For 2%, it fails every time. What should the system do?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.15); s.show("miss"); } },
          { by: "tanay", say: "Try again tomorrow? That's my plan for the samosas too.", gap: 0.8, do: (s) => { s.hide("miss"); s.cam(440, 250, 1.5); s.show("slv"); } },
        ] },
      { name: "The patient system", draw: (d) => `${d.room("#efe3d0", "#c8ad88", { sky: null })}${slips(d)}${d.who("chitralekha", 510, 262, 1.2)}${d.table()}
          ${d.g("try", 202, 112, `<rect x="-66" y="-40" width="132" height="78" rx="6" fill="#fff1a8" stroke="#c8912f" stroke-width="3"/>${d.text(0, -10, "Try number …", { size: 17, w: 800 })}<g stroke="#5a3a10" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M-14 8v4M14 8v4M-14 20q14 12 28 0"/></g>`, { c: "h" })}
          ${d.g("wait", 202, 262, `<rect x="-160" y="-54" width="320" height="108" rx="10" fill="#d8c3a0"/>${win(-100)}${win(0)}${win(100)}`, { c: "h" })}`,
        lines: [
          { say: "At the food site, Chitralekha finds a list of old orders. All of them say: still undoing.", do: (s) => s.cam(300, 170, 1.1) },
          { by: "chitralekha", say: "This one is still trying. It's very polite, and it never gives up.", gap: 0.8, do: (s) => { s.cam(310, 195, 1.08); s.show("try"); } },
          { say: "Nobody gets an alarm. And the customers are still waiting for their money.", gap: 0.6, do: (s) => { s.cam(); s.show("wait"); } },
        ] },
      { name: "The puzzle", draw: (d) => sys(d, `<rect x="330" y="216" width="132" height="60" rx="12" fill="none" stroke="#ffffff55" stroke-width="3" stroke-dasharray="8 8"/>${d.sign("closed", 548, 96, "Card closed", { fill: "#ffe0d8", size: 20 })}`),
        lines: [
          { by: "chitralekha", say: "The program does what we wrote. So why does it never finish?", gap: 0.8 },
          { say: "One order is many small steps. If it's cancelled, each step gets an undo step.", do: (s) => s.go("can", "undo", { t: "cancel", wait: 900, ms: 1700 }) },
          { say: "Here, the undo step is: put the money back on the card.", do: (s) => s.go("undo", "card", { t: "money", fill: "#c9f2d6", ms: 1500 }) },
          { say: "But this card is closed, or the time for a refund is over. So it tries again. And again.", gap: 0.8, do: (s) => { s.show("closed"); [0, 2600].forEach((w) => s.send([[244, 158], [488, 158]], { t: "money", fill: "#c9f2d6", wait: w, ms: 1300, stop: true })); } },
        ] },
      { name: "The first idea", draw: (d) => room(d, `${empty(d, "box", 430, 352, 0.5)}${full(d, "new", 548, 352, 0.5, "h")}`),
        lines: [
          { by: "tanay", say: "Maybe it should wait longer before it tries again?", gap: 0.8, do: (s) => s.cam(410, 240, 1.3) },
          { by: "madhavi", say: "Will the closed card open again, if you wait?", gap: 0.8, do: (s) => s.cam(230, 240, 1.3) },
          { by: "tanay", say: "No. And my sister won't get those samosas back. But I could buy her new ones!", gap: 0.8, do: (s) => { s.cam(440, 260, 1.3); s.show("new"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 30, "11:30, and the customers are waiting"),
        lines: [
          { say: "Now you. The card is closed, and the customer still needs the money. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Wait longer between the tries" },
            { l: "B", t: "Turn the money into store credit for everybody" },
            { l: "C", t: "Stop trying, and offer the customer another way" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That's right for a busy bank. But a closed card stays closed. C is better: ask the customer for another way.",
            B: "It's cheap and quick. But in many places you can't force it on people. C is better: let the customer choose.",
            C: "Good choice! Store credit or a bank transfer: the customer chooses. If that fails too, a person takes over." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d)}${empty(d, "box", 170, 326, 0.95)}${full(d, "new", 470, 326, 0.95)}
          ${d.g("hand", 60, 235, `<path d="M-60 -50L2 8" stroke="#3c8a78" stroke-width="30" stroke-linecap="round"/><ellipse cx="16" cy="22" rx="20" ry="16" fill="#b67a4c" transform="rotate(40 16 22)"/><path d="M20 30l14 20M30 24l18 14M10 34l6 22" stroke="#b67a4c" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("undo", 170, 190, "Undo", { size: 24 })}${d.sign("good", 470, 190, "Make it good", { fill: "#dff5e3", size: 24 })}
          ${d.rule("Some things can't be undone.", "They can still be made good.")}`,
        lines: [
          { say: "Here's the cause. The system thought that every undo works in the end.", gap: 0.6, do: (s) => { s.cam(220, 250, 1.25); s.show("undo", "hand"); s.move("hand", 50, 38); } },
          { say: "But the goal isn't to undo the card payment. The goal is that the customer gets the money.", gap: 0.8, do: (s) => { s.hide("hand"); s.cam(420, 250, 1.25); s.show("good"); } },
          { say: "Some things can't be undone. They can still be made good.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("lamp", 330, 228, `<path d="M0 36V8L18 -14" stroke="#e8eef7" stroke-width="5" fill="none"/><path d="M-14 36H14" stroke="#e8eef7" stroke-width="7" stroke-linecap="round"/><path d="M6 -24L32 -4L14 2Z" fill="#ffd54a"/><circle cx="24" cy="6" r="20" fill="#ffe9a0" opacity=".3"/>`, { c: "h" })}
          ${d.sign("before", 320, 322, "Before: 2% stuck for ever", { fill: "#ffe0d8", size: 20 })}${d.sign("after", 320, 368, "Now: every case ends", { fill: "#dff5e3", size: 20 })}
          ${d.sign("price", 320, 350, "The price: sorting, and people", { fill: "#fff1cf", size: 22 })}`, true),
        lines: [
          { by: "chitralekha", say: "On day one, we write down what we owe. So finance always sees it.", gap: 0.5, do: (s) => { s.show("owed"); s.go("can", "owed", { t: "we owe", wait: 500, ms: 1500 }); } },
          { by: "chitralekha", say: "A busy bank? We try again, a few times. A closed card? We ask the customer.", gap: 0.5, do: (s) => { s.on("undo-card", "dead"); s.show("other"); s.send([[244, 158], [548, 246]], { t: "choose, please", fill: "#c9f2d6", wait: 1500, ms: 1600 }); } },
          { by: "chitralekha", say: "And if there's no answer in time, the case comes to a person.", gap: 0.6, do: (s) => { s.show("person", "lamp"); s.go("undo", "person", { t: "help", fill: "#ffc1b8", wait: 500, ms: 1500 }); } },
          { say: "Before, two percent never ended. Now every case has an end.", cap: "Before, 2% never ended. Now every case has an end.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: every error must be sorted, and hard cases need people.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Can it go away, or is it final?", "Another way, then a person", "Write down what you owe", full(d, "new", 108, 292, 0.95))}${d.g("one", 108, 290, samosa(0, 0, 1.4), { c: "h slow" })}`,
        lines: [
          { by: "tanay", say: "First I ask: can this error go away, or is it final?", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "Then I offer another way, and at the end there's a person.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "Tanay's sister got twelve new samosas. He only ate one of them.", gap: 0.8, do: (s) => { s.show("l3", "one"); s.move("one", -20, -150); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
