/* The film of a war story of React forms: one click too many, and it's twins */
(() => {
  const T = window.LabFilm.team;
  const baby = (d, id, x, y, s = 1, c = "", tag = "") => d.g(id, x, y, `
    <path d="M-44 56C-44 4 44 4 44 56Z" fill="#f4a7a0"/>
    <circle cy="-10" r="34" fill="#c99066"/><circle cx="-19" cy="-2" r="6" fill="#e8705f55"/><circle cx="19" cy="-2" r="6" fill="#e8705f55"/>
    <path d="M-17 -15q5 -7 10 0M7 -15q5 -7 10 0" stroke="#2a1d18" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-12 2q12 16 24 0z" fill="#7a2f2a"/>
    <path d="M-33 -22C-30 -60 30 -60 33 -22C16 -33 -16 -33 -33 -22Z" fill="#ffd54a"/><circle cy="-52" r="7" fill="#fff1cf"/>
    <path d="M2 -27c12 -2 12 14 0 11c-6 -2 -3 -9 2 -7" stroke="#2a1d18" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${tag ? `<circle cy="34" r="14" fill="#fff" stroke="#c0392b" stroke-width="3"/>${d.text(0, 41, tag, { size: 20, w: 800 })}` : ""}`, { s, c });
  const cradleBack = `<ellipse cx="320" cy="376" rx="220" ry="12" fill="#0003"/><path d="M140 250Q140 190 200 190H214V330H140ZM500 250Q500 190 440 190H426V330H500Z" fill="#a86e42"/>`;
  const cradleFront = `<path d="M140 290H500L474 348H166Z" fill="#b67c4c"/><path d="M140 290H500V300H140Z" fill="#fff3"/><path d="M180 290V346M230 290V346M280 290V346M330 290V346M380 290V346M430 290V346" stroke="#0002" stroke-width="5"/><path d="M130 346Q320 400 510 346" stroke="#8a5530" stroke-width="12" fill="none" stroke-linecap="round"/>`;
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  const card = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<rect x="-34" y="-42" width="68" height="84" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><rect x="-24" y="-24" width="48" height="36" fill="#7b8fd0"/><path d="M-24 12L-6 -8L8 4L16 -2L24 12Z" fill="#4aa89a"/><path d="M-22 24h44M-22 33h28" stroke="#9fb3c4" stroke-width="4"/><path d="M-20 -40C-18 -62 18 -62 20 -40Z" fill="#ffd54a"/><circle cy="-58" r="5" fill="#fff1cf"/>`, { s, c });
  const paper = (d, id, x, y, inner = "", s = 1, c = "h") => d.g(id, x, y, `<rect x="-70" y="-48" width="140" height="96" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${inner}`, { s, c });
  const glass = (d, id, x, y, ghost) => d.g(id, x, y, ghost
    ? `<path d="M-22 -30h44l-7 60h-30z" fill="#ffffff22" stroke="#fff" stroke-width="3" stroke-dasharray="6 5"/>${d.text(0, 9, "?", { size: 30, w: 800, fill: "#fff" })}`
    : `<path d="M-22 -30h44l-7 60h-30z" fill="#fff"/><path d="M-19 -18h38l-5 45h-28z" fill="#a85f2c"/><circle cx="24" cy="4" r="12" fill="#9c6238"/>`, { c: "h" });
  const person = (d, id, x, y, style, cloth, s, c = "") => d.person(id, x, y, { style, cloth, hair: "#241a18", skin: "#b97a4b", bindi: style !== "short", s, c });
  const door = (d, x) => `<rect x="${x - 46}" y="130" width="92" height="212" rx="6" fill="#7a4b2a"/><rect x="${x - 36}" y="140" width="72" height="202" fill="#a86e42"/><circle cx="${x + 24}" cy="250" r="5" fill="#f1cf6a"/>`;
  const shelf = () => `<path d="M46 116H290" stroke="#8a5a35" stroke-width="9"/>${[["#e8735a", 62, 46], ["#4aa89a", 112, 36], ["#e8b04a", 160, 52], ["#7b8fd0", 214, 40]].map(([f, x, h]) => `<rect x="${x}" y="${112 - h}" width="40" height="${h}" rx="4" fill="${f}"/><path d="M${x + 20} ${112 - h}v${h}" stroke="#fff8" stroke-width="5"/>`).join("")}`;
  const desk = `<path d="M20 334H330V348H20ZM34 348V400M316 348V400" stroke="#8a5a35" stroke-width="10" fill="#8a5a35"/>`;
  const finger = (d) => d.g("finger", 250, 300, `<path d="M36 50L8 14" stroke="#b97a4b" stroke-width="30" stroke-linecap="round"/><path d="M8 14L-6 -12" stroke="#b97a4b" stroke-width="14" stroke-linecap="round"/>`, { c: "h" });
  const boxes = (h) => ({ form: [1, 2, "Form", "📝", { c: h }], slow: [2, 2, "Slow line", "", { c: h }], server: [3, 2, "Server", "🖥️", { c: h }], drops: [4, 2, "Drops", "", { c: h }] });
  const links = ["form>slow", "slow>server", "server>drops"];
  const thing = (d) => `<path d="M24 236Q24 200 60 200H66V290H24ZM188 236Q188 200 152 200H146V290H188Z" fill="#a86e42"/>
    ${d.g("twins", 106, 232, `${baby(d, "tw1", -38, 4, 0.85, "", "1")}${baby(d, "tw2", 38, 4, 0.85, "", "2")}`)}
    <path d="M22 272H190L174 316H38Z" fill="#b67c4c"/><path d="M22 272H190V280H22Z" fill="#fff3"/><path d="M16 314Q106 346 196 314" stroke="#8a5530" stroke-width="10" fill="none" stroke-linecap="round"/>`;

  window.LabFilm.films["react-forms-war2"] = { title: "One click too many, and it's twins!", cast: { ...T },
    scenes: [
      { name: "Twins", draw: (d) => `${d.room("#f3e2cf", "#caa985", { extra: `<g fill="#e8b04a66">${[[60, 190], [96, 260], [44, 300], [590, 200], [556, 262], [600, 308]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7"/>`).join("")}</g>` })}
          <g transform="translate(320 388) scale(1.14) translate(-320 -388)">${cradleBack}${baby(d, "b1", 270, 256, 1.35)}${baby(d, "b2", 270, 256, 1.35, "h")}${cradleFront}</g>
          ${d.title("", "", 60)}${d.text(286, 60, "One click too many,", { size: 40, w: 800, fill: "#7a2f2a" })}${d.text(286, 108, "and it's twins!", { size: 40, w: 800, fill: "#b0531f" })}`.replace(/<text[^>]*data-id="t[12]"[^>]*><\/text>/g, ""),
        lines: [
          { say: "You expected one baby. And two look at you, with the same face!", gap: 0.8, do: (s) => { s.show("b2"); s.move("b2", 76, 0, 1); s.cam(320, 215, 1.04); } },
        ] },
      { name: "The stall", draw: (d) => stall(d, `${d.phone("ph", 320, 322, `${d.text(0, -20, "Drop", { size: 30, w: 800 })}
            <path d="M-30 30h11v14h-11zM-14 22h11v22h-11zM2 13h11v31H2zM18 4h11v40H18z" fill="#c6d0da"/><rect x="-30" y="30" width="11" height="14" fill="#35c46a"/><g data-id="s2"><rect x="-14" y="22" width="11" height="22" fill="#35c46a"/></g><g data-id="s3"><rect x="2" y="13" width="11" height="31" fill="#35c46a"/></g><g data-id="s4"><rect x="18" y="4" width="11" height="40" fill="#35c46a"/></g>
            <path d="M-30 46H30" stroke="#9fb3c4" stroke-width="3"/>`, { s: 0.82, c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a site where creators sell things to their fans.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "A sale is called a Drop. One day, a creator had a slow connection.", gap: 0.6, do: (s) => { s.cam(300, 270, 1.35); s.show("ph"); s.hide("s4", "s3", "s2"); } },
        ] },
      { name: "Two of them", draw: (d) => `${d.room("#e9e1ee", "#c6b3c2", { sky: "" })}${shelf()}${door(d, 436)}${door(d, 570)}
          ${person(d, "creator", 66, 290, "long", "#2f7f7c", 0.95)}${desk}
          ${d.laptop("lap", 190, 266, `<rect x="-72" y="-20" width="144" height="40" rx="10" fill="#ffd54a"/>${d.text(0, 7, "Create Drop", { size: 20, w: 800 })}`, { s: 0.85 })}
          ${d.g("tap1", 190, 266, `<ellipse rx="76" ry="28" fill="none" stroke="#ff7f66" stroke-width="5"/>`, { c: "h" })}${finger(d)}
          ${d.sign("twice", 292, 196, "× 2", { size: 30, fill: "#ff8f8f" })}
          ${card(d, "card1", 436, 196)}${card(d, "card2", 570, 196)}
          ${[[404, "short", "#c2572b"], [440, "plait", "#5c6f9e"], [474, "curly", "#7c7a3e"], [538, "bob", "#94485f"], [572, "side", "#4f7a55"], [606, "knot", "#b0812f"]].map(([x, st, col], k) => person(d, "fan" + k, x, 334, st, col, 0.46, "h")).join("")}
          ${d.bubble("where", 516, 96, "Where are you?", { fill: "#fff" })}`,
        lines: [
          { say: "The creator clicked on \"Create Drop\". Twice, very quickly.", gap: 0.4, do: (s) => { s.cam(230, 250, 1.25); s.show("finger", "tap1", "twice"); s.move("finger", -18, -14); } },
          { say: "And two Drops went live, exactly the same.", gap: 0.6, do: (s) => { s.hide("finger", "tap1", "twice"); s.cam(); s.show("card1", "card2"); } },
          { say: "Half of the fans came to one, and half to the other.", gap: 0.6, do: (s) => { s.show("fan0", "fan1", "fan2", "fan3", "fan4", "fan5", "where"); s.cam(); } },
        ] },
      { name: "How a Drop is made", draw: (d) => d.system(boxes("h"), links, `
          ${card(d, "c1", 548, 236, 0.85)}${card(d, "c2", 456, 236, 0.85)}
          ${d.sign("why", 300, 300, "So why two?", { size: 28, fill: "#ffd54a" })}`),
        lines: [
          { say: "The form sends an order to the server.", gap: 0.4, do: (s) => { s.show("form", "slow", "server"); s.go("form", "server", { t: "order", ms: 2400 }); } },
          { say: "The server gets the order, and makes a Drop.", gap: 0.4, do: (s) => { s.show("drops", "c1"); s.go("server", "drops", { t: "Drop" }); } },
          { say: "The form and the server did their job. So why are there two?", gap: 1, do: (s) => s.show("c2", "why") },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, `
          ${d.sign("lock", 320, 345, "🔒 Lock the button?", { size: 20, fill: "#fff1cf" })}
          ${paper(d, "p1", 245, 354, d.text(0, 7, "order", { size: 24, w: 800 }), 0.75)}${paper(d, "p2", 395, 354, d.text(0, 7, "order", { size: 24, w: 800 }), 0.75)}
          ${glass(d, "g1", 450, 312)}${glass(d, "g2", 390, 312, true)}
          ${d.sign("seven", 320, 362, "Order 7", { size: 22 })}`),
        lines: [
          { by: "jyotsna", say: "Lock the button after the first click!", gap: 0.4, do: (s) => { s.show("lock"); s.look("jyotsna", 1.25); } },
          { by: "raghunandan", say: "Good. But on a bad line, an order can also arrive twice.", gap: 0.6, do: (s) => { s.hide("lock"); s.show("p1", "p2"); s.look("raghunandan", 1.2); } },
          { by: "phoolchand", say: "A man calls \"one tea\", and again \"one tea\". One glass, or two?", gap: 0.8, do: (s) => { s.hide("p1", "p2"); s.show("g1", "g2"); s.cam(360, 230, 1.12); } },
          { by: "jyotsna", say: "You can't know! Not without a number on the order.", gap: 0.8, do: (s) => { s.hide("g2"); s.show("seven"); s.cam(360, 260, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#4b4468"/><path d="M0 250H640V400H0Z" fill="#62506a"/>${shelf()}${door(d, 436)}${door(d, 570)}${desk}
          <path d="M96 318H286L294 334H88Z" fill="#aab4bf"/><path d="M100 306H282L288 318H94Z" fill="#39434f"/>
          ${d.sign("wish", 320, 190, "2 Drops, 1 wish", { size: 36, c: "", fill: "#fff1cf" })}`,
        lines: [
          { say: "Now you. The next slow line will come. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Only lock the button" }, { l: "B", t: "Delete the second Drop by hand" }, { l: "C", t: "Lock it, and number the order" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That stops the second click, and it's a good first half. But a repeated order still looks new to the server. C is better: lock the button, and number the order.",
            B: "Then half of the fans stand before a closed door. And tomorrow it happens again. C is better: lock the button, and number the order.",
            C: "Good choice! The lock stops the second click. The number shows a repeat." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f0e0c4"/><path d="M0 230H640V400H0Z" fill="#d9b88c"/><path d="M0 230H640V240H0Z" fill="#fff5"/>
          ${d.node("srv", 320, 196, "Server", { icon: "🖥️", w: 150 })}
          ${[["p1", 180], ["p2", 460]].map(([id, x]) => paper(d, id, x, 296, d.text(0, -10, "Create Drop", { size: 21, w: 800 }), 1.35, "")).join("")}
          ${d.g("btn", 320, 84, `<rect x="-116" y="-34" width="232" height="68" rx="18" fill="#ffd54a" stroke="#c88a1f" stroke-width="4"/>${d.text(0, 10, "Create Drop", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.sign("open", 522, 84, "Still open", { size: 24, fill: "#ff8f8f" })}
          ${[["n1", 180], ["n2", 460]].map(([id, x]) => d.g(id, x, 326, `<circle r="22" fill="none" stroke="#c0392b" stroke-width="4" stroke-dasharray="7 6"/>`, { c: "h" })).join("")}
          ${d.rule("One wish, one number.", "The same number, the same answer.")}`,
        lines: [
          { say: "While the form was sending, the button stayed open.", gap: 0.5, do: (s) => s.show("btn", "open") },
          { say: "And the orders had no number. So they looked like two wishes.", gap: 0.6, do: (s) => { s.hide("btn", "open"); s.show("n1", "n2"); s.cam(320, 260, 1.15); } },
          { say: "One wish, one number. The same number, the same answer.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(""), links, `
          ${d.g("on", 92, 232, `<rect x="-76" y="-24" width="152" height="48" rx="14" fill="#ffd54a"/>${d.text(0, 7, "Create Drop", { size: 20, w: 800 })}`)}
          ${d.g("off", 92, 232, `<rect x="-76" y="-24" width="152" height="48" rx="14" fill="#9aa3ad"/>${d.text(0, 7, "🔒 Sending", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.sign("key", 320, 78, "Idempotency key", { size: 24, fill: "#a9ecc4" })}
          ${d.sign("tag", 244, 224, "order 7", { size: 20, fill: "#ffd54a" })}
          ${card(d, "one", 548, 236, 0.85)}
          ${d.then("Before: 2 Drops", "Now: 1 Drop", 345)}`),
        lines: [
          { say: "Now the button sleeps while the form is sending.", gap: 0.4, do: (s) => { s.hide("on"); s.show("off"); } },
          { say: "And each order has its own number, an idempotency key.", gap: 0.4, do: (s) => { s.show("key", "tag", "one"); s.go("form", "server", { t: "order 7", ms: 1600 }); } },
          { say: "If the number comes again, the server gives back the first answer.", gap: 0.8, do: (s) => { s.hide("key"); s.go("form", "server", { t: "order 7", ms: 1600 }); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Impatient fingers are normal", "Lock it, and number the order", "Twins only in the cradle", thing(d)),
        lines: [
          { by: "raghunandan", say: "On a slow line, fingers get impatient. That's normal.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So lock the button, and give each order a number.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "Twins are wonderful. But not from a double-click!", gap: 0.8, do: (s) => { s.show("l3"); s.on("twins", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("twins", "hop"); s.cam(); } },
        ] },
    ] };
})();
