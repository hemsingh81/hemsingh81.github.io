/* War story film: the cart that cancelled itself (ng-state) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra) => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  // The big brass lift button; <id>glow lights up the arrow
  const button = (d, id, x, y, s = 1) => d.g(id, x, y, `<rect x="-88" y="-104" width="176" height="208" rx="22" fill="#8a6a2f"/><rect x="-80" y="-96" width="160" height="192" rx="18" fill="#d9ae4e"/><circle r="62" fill="#a97f30"/><circle r="52" fill="#f1cf6a"/>${d.g(id + "glow", 0, 0, `<circle r="52" fill="#fff6b8"/>`, { c: "h" })}<path d="M0 -36L30 0H13V32H-13V0H-30Z" fill="#6b4a17"/><g fill="#8a6a2f"><circle cx="-64" cy="-80" r="5"/><circle cx="64" cy="-80" r="5"/><circle cx="-64" cy="80" r="5"/><circle cx="64" cy="80" r="5"/></g>`, { s });
  const paper = (d, id, x, y, fill = "#fff6b8", c = "h") => d.g(id, x, y, `<rect x="-22" y="-24" width="44" height="48" rx="5" fill="${fill}" stroke="#0004" stroke-width="2"/>${d.text(0, 8, "+1", { size: 22, w: 800 })}`, { c });
  const glass = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-15 -36H15L11 0H-11Z" fill="#fff" opacity=".92"/><path d="M-13 -26H13L11 0H-11Z" fill="#a85f2c"/><path d="M-15 -36H15" stroke="#9fb3c4" stroke-width="3"/>`, { c });
  const office = (d, wall, floor, sky) => d.room(wall, floor, { sky, extra: `<g transform="translate(590 120)"><path d="M0 -20C-26 -30 -24 -54 -4 -40C-8 -66 14 -66 8 -40C24 -56 30 -30 4 -20Z" fill="#4f8a55"/><path d="M-14 -22H16L11 2H-9Z" fill="#b9603f"/></g>` });
  const sys = (d, extra) => d.system({ btn: [1, 2, "Button"], cart: [2.5, 2, "Cart program"], srv: [4, 2, "Server"] }, ["btn>cart", "cart>srv"], extra);

  window.LabFilm.films["ng-state-war1"] = { title: "Three taps on the lift button", cast: { ...T },
    scenes: [
      { name: "The lift", draw: (d) => `<rect width="640" height="400" fill="#7d5a52"/><path d="M0 352H640V400H0Z" fill="#c9a97e"/><circle cx="500" cy="240" r="170" fill="#ffd98a" opacity=".2"/>
          <g transform="translate(70 142)"><rect x="-14" y="-12" width="268" height="224" rx="8" fill="#4a2f1f"/><rect width="118" height="212" fill="#a8743f"/><rect x="122" width="118" height="212" fill="#a8743f"/><g fill="none" stroke="#c9975c" stroke-width="6"><rect x="16" y="18" width="86" height="76" rx="8"/><rect x="16" y="112" width="86" height="80" rx="8"/><rect x="138" y="18" width="86" height="76" rx="8"/><rect x="138" y="112" width="86" height="80" rx="8"/></g></g>
          ${d.title("Three taps", "on the lift button")}${button(d, "b", 464, 262, 1)}
          <g fill="none" stroke="#fff3c9" stroke-width="5" stroke-linecap="round"><path d="M372 214q-20 46 0 94M352 198q-30 62 0 126M556 214q20 46 0 94"/></g>
          ${d.g("finger", 506, 296, `<path d="M-14 -26C-22 -40 -2 -48 6 -34L44 26L100 44L134 108H40L8 66C-4 52 6 40 20 46L26 52Z" fill="#c58a5a" stroke="#7a4b2a" stroke-width="3" stroke-linejoin="round"/><path d="M-11 -30q8 -8 14 0l-6 9z" fill="#f2c9b0"/>`, { c: "hop" })}`,
        lines: [{ say: "You press the lift button three times. How many lifts will come?", gap: 0.8 }] },
      { name: "The tea stall", draw: (d) => stall(d, d.g("ph", 320, 322, d.phone("p", 0, 0, d.text(0, 26, "+", { size: 84, w: 800, fill: "#2f7d57" }), { s: 0.7 }) + `<g fill="none" stroke="#fff3c9" stroke-width="4"><circle r="56" opacity=".9"/><circle r="70" opacity=".6"/><circle r="84" opacity=".35"/></g>`, { c: "h" })),
        lines: [
          { by: "raghunandan", say: "It was at a web shop. Yash was building a new shopping cart.", do: (s) => s.look("raghunandan") },
          { by: "raghunandan", say: "His colleague Ishita tried it. She tapped the plus button, three times, very quickly.", do: (s) => { s.cam(); s.show("ph"); } },
          { by: "phoolchand", say: "Hungry people knock on my table like that.", gap: 0.8, do: (s) => { s.hide("ph"); s.look("phoolchand"); } },
        ] },
      { name: "Two numbers", draw: (d) => `${office(d, "#dfe7ea", "#b9c6cc")}
          ${d.person("ishita", 104, 232, { style: "plait", hair: "#1f1b1a", cloth: "#e8b931", skin: "#bd8050", s: 1.15 })}
          ${d.person("yash", 548, 222, { style: "short", hair: "#2a211d", cloth: "#4f8a55", skin: "#b97a4b", s: 1.15 })}
          ${d.table()}
          ${d.phone("p", 238, 248, d.text(0, -40, "🛒", { size: 38 }) + d.g("one", 0, 0, d.text(0, 46, "1", { size: 80, w: 800, fill: "#2f7d57" }), { c: "h" }), { s: 1.1 })}
          ${d.laptop("l", 434, 266, d.g("three", 0, 0, d.text(0, -22, "Server", { size: 24, fill: "#cfe0f0" }) + d.text(0, 46, "3", { size: 68, w: 800, fill: "#ffd54a" }), { c: "h" }), { s: 0.95 })}
          ${d.sign("q", 330, 88, "1 or 3?", { size: 38, fill: "#ffd54a" })}`,
        lines: [
          { say: "On the phone, the cart shows one.", cap: "On the phone, the cart shows 1.", do: (s) => { s.show("one"); s.cam(220, 240, 1.3); } },
          { say: "But the server, the shop's big computer, has three.", cap: "But the server, the shop's big computer, has 3.", gap: 0.8, do: (s) => { s.cam(); s.show("three", "q"); } },
        ] },
      { name: "The messages", draw: (d) => sys(d, `${paper(d, "p1", 262, 258)}${paper(d, "p2", 320, 258)}${paper(d, "p3", 378, 258)}${paper(d, "g1", 262, 258, "#8d97a3")}${paper(d, "g2", 320, 258, "#8d97a3")}${d.num("srv3", 548, 262, "3", "on the server")}`),
        lines: [
          { say: "Each tap sends a message: one more, please!", do: (s) => { s.go("btn", "cart", { t: "+1" }); s.go("cart", "srv", { t: "+1", wait: 1000 }); } },
          { say: "When a new message came, the program cancelled the one before.", do: (s) => s.show("g1", "g2", "p3") },
          { say: "Two messages were cancelled. So why did the server have three?", cap: "Two messages were cancelled. So why did the server have 3?", gap: 0.8, do: (s) => { s.show("srv3"); s.cam(450, 200, 1.3); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.g("lift", 320, 72, `<rect x="-52" y="-32" width="104" height="62" rx="16" fill="#fff"/><path d="M-8 28L2 44L10 28Z" fill="#fff"/><circle cy="-1" r="25" fill="#f1cf6a" stroke="#8a6a2f" stroke-width="5"/><path d="M0 -17L14 0H6V14H-6V0H-14Z" fill="#6b4a17"/>`, { c: "h" })}${glass(d, "a", 456, 372)}${glass(d, "b", 496, 372)}${glass(d, "c", 536, 372)}`),
        lines: [
          { by: "jyotsna", say: "But cancelling is clever! With a lift, three taps also bring one lift.", do: (s) => { s.show("lift"); s.cam(320, 180, 1.3); } },
          { by: "raghunandan", say: "For a search, you're right. There, only the newest question counts.", do: (s) => { s.hide("lift"); s.look("raghunandan"); } },
          { by: "phoolchand", say: "And if you order tea three times, and then cover your ears?", gap: 0.8, do: (s) => { s.cam(440, 270, 1.35); s.show("a", "b", "c"); } },
          { by: "jyotsna", say: "Then there are ... three teas. Oh!", cap: "Then there are … three teas. Oh!", gap: 0.8, do: (s) => s.cam(410, 265, 1.45) },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "#5b5f7e", "#40415a", "#27345c")}${d.table(326, "#6b4a34")}${d.laptop("l", 320, 268, d.text(0, 8, "Cart", { size: 28, fill: "#cfe0f0" }), { s: 0.8 })}${d.sign("q", 300, 120, "Phone: 1, server: 3", { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. Ishita really wanted three. What do you change?", gap: 0.2, ask: [
            { l: "A", t: "Let every tap finish" }, { l: "B", t: "Cancel the old messages faster" }, { l: "C", t: "Block the button after one tap" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Every tap is an order, so each one must arrive. Then both sides count three.",
            B: "A message is on its way at once. You can't be fast enough to catch it. A is better: let every tap finish.",
            C: "Then the numbers agree. But somebody who wants three must wait after every tap. A is better: let every tap finish." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#efe2cc"/><path d="M0 344H640V400H0Z" fill="#c9a97e"/>
          ${d.phone("p", 150, 208, d.text(0, -20, "🛒", { size: 34 }) + d.text(0, 42, "1", { size: 56, w: 800, fill: "#2f7d57" }), { s: 1.4 })}
          ${d.g("hands", 150, 190, `<g fill="#c58a5a" stroke="#7a4b2a" stroke-width="3" stroke-linejoin="round"><path d="M-70 -48C-100 -62 -128 -30 -122 10L-138 70H-100L-84 30C-60 20 -56 -34 -70 -48Z"/><path d="M70 -48C100 -62 128 -30 122 10L138 70H100L84 30C60 20 56 -34 70 -48Z"/></g>`)}
          <rect x="362" y="180" width="218" height="16" rx="4" fill="#8a5a35"/><path d="M382 196v30l28 -30zM560 196v30l-28 -30z" fill="#6b4329"/>${d.text(471, 76, "Server", { size: 26, w: 800 })}
          <g fill="none" stroke="#c9b48f" stroke-width="3" stroke-dasharray="5 6"><rect x="392" y="140" width="34" height="38"/><rect x="454" y="140" width="34" height="38"/><rect x="516" y="140" width="34" height="38"/></g>
          ${glass(d, "a", 409, 180)}${glass(d, "b", 471, 180)}${glass(d, "c", 533, 180)}
          ${d.g("yash", 560, 330, d.person("y", 0, 0, { style: "short", hair: "#2a211d", cloth: "#4f8a55", skin: "#b97a4b", s: 0.95 }), { c: "h" })}
          ${d.sign("list", 380, 300, ["Sent:", "+1, +1, +1"], { size: 24 })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -30, "You can cancel a question.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 24, "You can't cancel an order that has arrived.", { size: 26, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. Cancelling only means: the phone stops listening.", do: (s) => { s.cam(320, 210, 1.05); s.move("hands", 0, 0, 0.94); } },
          { say: "But the messages had already arrived, and the server did the work.", do: (s) => { s.cam(); [0, 500, 1000].forEach((w) => s.send([[190, 190], [470, 150]], { t: "+1", fill: "#fff6b8", wait: w })); s.show("a", "b", "c"); } },
          { say: "Yash found it himself, in the list of all messages that were sent.", do: (s) => s.show("list", "yash") },
          { say: "You can cancel a question. You can't cancel an order that has arrived.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `<rect x="232" y="228" width="176" height="62" rx="10" fill="#8a5a35"/>${paper(d, "p1", 262, 258, "#fff6b8", "")}${paper(d, "p2", 320, 258, "#fff6b8", "")}${paper(d, "p3", 378, 258, "#fff6b8", "")}${d.num("b3", 92, 262, "3", "on the phone")}${d.then("Before: 1 and 3", "Now: 3 and 3")}`),
        lines: [
          { say: "Now no tap is cancelled. All three messages do their work.", do: (s) => { [0, 500, 1000].forEach((w) => s.go("cart", "srv", { t: "+1", wait: w })); s.show("before", "after"); } },
          { say: "And the phone compares its number with the server.", do: (s) => { s.go("srv", "cart", { t: "3" }); s.go("cart", "btn", { t: "3", wait: 1000 }); s.show("b3"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Not listening doesn't", "take an order back."], "Cancel old searches. Let every order finish.", "Press the lift once.", button(d, "b", 108, 200, 0.9)),
        lines: [
          { by: "raghunandan", say: "Not listening doesn't take an order back.", do: (s) => s.show("l1") },
          { say: "Cancel old searches. Let every order finish.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And press the lift once. It has heard you!", gap: 0.8, do: (s) => s.show("l3", "bglow") },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
