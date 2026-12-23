/* Interview film: The conductor who plays every instrument (services, question 49) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  const drumOf = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-46 -20V24Q0 44 46 24V-20Z" fill="#a8433f"/><ellipse cy="-20" rx="46" ry="16" fill="#f3e6c9" stroke="#8a6a4a" stroke-width="3"/><path d="M-36 -10L-18 30L0 -4L18 30L36 -10" stroke="#f1cf6a" stroke-width="3" fill="none"/></g>`;
  const violin = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(30)"><path d="M0 -8C-20 -12 -18 8 -8 10C-24 20 -18 40 0 40C18 40 24 20 8 10C18 8 20 -12 0 -8Z" fill="#b5662f"/><path d="M-3 -40H3V24H-3Z" fill="#4a2f1f"/><circle cy="-42" r="6" fill="#4a2f1f"/></g>`;
  const trumpet = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34 -4H14L34 -18V18L14 4H-34Z" fill="#e8b23d"/><path d="M-20 4Q-20 20 -4 20Q10 20 10 4" stroke="#c9922a" stroke-width="5" fill="none"/><path d="M-14 -4v-10M-4 -4v-10M6 -4v-10" stroke="#c9922a" stroke-width="5"/></g>`;
  const note = (x, y, fill, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="-6" cy="10" rx="9" ry="7" fill="${fill}"/><path d="M3 10V-20q14 2 14 14" stroke="${fill}" stroke-width="4" fill="none"/></g>`;
  const baton = `<path d="M-30 14L34 -18" stroke="#c99a62" stroke-width="6" stroke-linecap="round"/><ellipse cx="-30" cy="14" rx="9" ry="7" fill="#7a4b2a"/>`;
  const hall = `<rect width="640" height="400" fill="#6e3f48"/><path d="M0 250H640V400H0Z" fill="#a8743f"/><circle cx="320" cy="130" r="220" fill="#ffd98a" opacity=".13"/><path d="M0 0H90Q84 140 30 250H0ZM640 0H550Q556 140 610 250H640Z" fill="#8c2f38"/>`;
  const player = (d, id, x, cloth, style) => d.person(id, x, 290, { s: 0.75, style, cloth, skin: "#b97a4b", hair: "#1f1b1a" });
  const band = (d) => `${player(d, "m1", 92, "#3d6f8e", "bob")}${player(d, "m2", 204, "#4f7a55", "short")}${player(d, "m3", 436, "#7d5a94", "bun")}${player(d, "m4", 548, "#b0812f", "curly")}`;
  const lead = (d, x, y, s = 0.95) => d.person("boss", x, y, { s, style: "side", hair: "#a09891", cloth: "#22303c", skin: "#bd8050" });
  // Sanjana only appears in pictures: short bob, dark green jacket, headset
  const sanjana = (d, id, x, y, s) => d.g(id, x, y, `${d.person(id + "p", 0, 0, { s, style: "bob", hair: "#1f1b1a", cloth: "#2f5d46", skin: "#b97a4b", bindi: true })}<g transform="scale(${s})" fill="none" stroke="#5b6470" stroke-width="5"><path d="M-33 -52Q-34 -102 0 -102Q34 -102 33 -52"/><path d="M-33 -46Q-32 -26 -10 -26"/><circle cx="-33" cy="-52" r="6" fill="#5b6470"/><circle cx="33" cy="-52" r="6" fill="#5b6470"/></g>`);
  const soup = `<path d="M-18 -2H18Q16 16 0 16Q-16 16 -18 -2Z" fill="#c2572b"/><ellipse cy="-2" rx="18" ry="5" fill="#f0b45a"/><path d="M-5 -10q-5 -7 0 -12M7 -10q-5 -7 0 -12" stroke="#c99a62" stroke-width="3" fill="none"/>`;
  const app = (d, c) => `${d.wire("w1", 152, 80, 212, 80, c)}${d.wire("w2", 348, 80, 448, 126, c)}${d.wire("w3", 280, 108, 280, 147, c)}`;
  window.LabFilm.films["services-interview-principal-q49"] = { title: "The conductor who plays every instrument", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The orchestra", draw: (d) => `${hall}${d.g("drum", 320, 176, drumOf(0, 0, 1.15))}
          ${band(d)}${d.g("i1", 92, 320, violin(0, 0, 0.9))}${d.g("i2", 204, 316, trumpet(0, 0))}${d.g("i3", 436, 316, trumpet(0, 0))}${d.g("i4", 548, 320, violin(0, 0, 0.9))}
          ${d.g("cond", 320, 320, lead(d, 0, 0, 0.95) + `<g transform="translate(46 -34)">${baton}</g>`)}
          ${d.g("gap", 320, 376, `<ellipse rx="44" ry="11" fill="none" stroke="#ffd54a" stroke-width="4" stroke-dasharray="8 8"/>`, { c: "h" })}
          ${d.title("The conductor", "who plays every instrument", 46)}`,
        lines: [ { say: "The music stops. And the conductor runs to the drum. Is that a good idea?", gap: 0.8, do: (s) => { s.move("i1", 0, 34); s.move("i2", 0, 34); s.move("i3", 0, 34); s.move("i4", 0, 34); s.move("cond", 0, -110, 0.85); s.show("gap"); } } ] },
      { name: "The question", draw: (d) => `${room(d)}
          ${d.g("baton", 408, 304, baton)}<ellipse cx="434" cy="292" rx="1" ry="1" fill="none"/>
          ${d.sign("inc", 300, 56, "Big incident. You: architect", { size: 22 })}
          ${d.g("all", 0, 0, drumOf(326, 120, 0.8) + violin(388, 70, 1.1) + trumpet(530, 90, 1.2), { c: "h" })}`,
        lines: [
          { by: "madhavi", say: "A big incident is running, and you're the principal architect. What do you do? And what don't you do?", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("inc"); } },
          { by: "tanay", say: "I know every part of the system. So I'd play every part!", gap: 0.8, do: (s) => { s.hide("inc"); s.cam(); s.show("all"); s.move("baton", 0, -30); s.on("baton", "shake"); } },
        ] },
      { name: "The night of the final", draw: (d) => `<rect width="640" height="400" fill="#4a4468"/><path d="M0 250H640V400H0Z" fill="#383354"/>
          <rect x="190" y="26" width="260" height="140" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/>
          ${[230, 320, 410].map((x) => `<g transform="translate(${x} 128)"><path d="M-36 -26L0 -54L36 -26Z" fill="#8a4f43"/><rect x="-30" y="-26" width="60" height="58" fill="#c9a58a"/><rect x="-22" y="-16" width="44" height="28" rx="3" fill="#8fe0a0"/><path d="M-8 -6l12 12" stroke="#c99a62" stroke-width="4"/><circle cx="8" cy="-6" r="4" fill="#c2483f"/></g>`).join("")}
          ${d.who("chitralekha", 120, 262, 1.2)}${sanjana(d, "sj", 530, 262, 1.2)}${d.table()}
          ${[0, 1].map((k) => d.g("bag" + k, 230 + k * 90, 180, `<path d="M-13 -8H13L16 18H-16Z" fill="#d9a92f"/><path d="M-7 -8q7 -14 14 0" stroke="#8a6a3a" stroke-width="3" fill="none"/>`, { c: "h" })).join("")}
          ${d.laptop("lap", 320, 300, d.text(0, -8, "Orders:", { size: 26, fill: "#fff" }) + d.text(0, 28, "failing", { size: 26, fill: "#ffbf80" }), { s: 0.75, c: "h" })}
          ${d.g("faces", 0, 0, `<rect x="180" y="16" width="280" height="166" rx="10" fill="#dfe8ee"/>${Array.from({ length: 32 }, (_, k) => `<g transform="translate(${200 + (k % 8) * 34} ${46 + Math.floor(k / 8) * 38})"><circle r="11" fill="${["#b97a4b", "#a96b3d", "#c58a5a", "#94592f"][k % 4]}"/><path d="M-11 -2Q0 -18 11 -2Q0 -8 -11 -2Z" fill="#241a18"/><circle cx="-4" r="1.6" fill="#111"/><circle cx="4" r="1.6" fill="#111"/></g>`).join("")}`, { c: "h" })}
          ${d.g("talk", 0, 0, Array.from({ length: 18 }, (_, k) => `<g transform="translate(${206 + (k % 6) * 46 + (k % 2) * 8} ${38 + Math.floor(k / 6) * 48})"><rect x="-20" y="-13" width="40" height="24" rx="9" fill="#fff" stroke="#8a6a4a" stroke-width="2"/><path d="M-9 -3h18M-9 3h12" stroke="#8a6a4a" stroke-width="2"/></g>`).join(""), { c: "h" })}
          ${d.g("why", 320, 130, d.text(0, 0, "?", { size: 110, w: 800, fill: "#a8481f" }), { c: "h" })}`,
        lines: [
          { say: "It's the night of the cricket final. Everybody orders food at SwiftBite.", do: (s) => { s.show("bag0", "bag1"); s.move("bag0", 90, 0); s.move("bag1", 90, 0); } },
          { by: "chitralekha", say: "The orders are failing. People are hungry, and the match is still long!", gap: 0.8, do: (s) => { s.hide("bag0", "bag1"); s.show("lap"); s.cam(220, 250, 1.3); } },
          { say: "Fifty people join the call. Every one of them has an idea.", cap: "50 people join the call. Every one of them has an idea.", do: (s) => { s.cam(); s.show("faces", "talk"); } },
          { say: "Fifty clever people, and nothing gets better. Why?", gap: 0.8, do: (s) => { s.show("why"); s.cam(320, 190, 1.04); } },
        ] },
      { name: "How the app works", draw: (d) => `${d.grid()}${app(d, "h")}
          ${d.wire("w4", 130, 108, 220, 280, "h")}${d.wire("w5", 350, 272, 470, 206, "h")}
          ${d.node("guests", 90, 80, "Guests", { w: 124, c: "h" })}${d.node("checkout", 280, 80, "Checkout", { w: 136, c: "h" })}${d.drum("db", 500, 160, "Database", { w: 140, c: "h" })}${d.node("track", 280, 176, "Tracking", { w: 136, c: "h" })}${d.node("ideas", 280, 290, "Ideas box", { w: 140, c: "h", fill: "#ffd54a" })}
          ${d.g("scoot", 368, 184, `<circle cx="-14" cy="10" r="8" fill="#dff1ff"/><circle cx="18" cy="10" r="8" fill="#dff1ff"/><path d="M-20 4H6L14 -16H22" stroke="#ffd54a" stroke-width="6" fill="none"/><rect x="-24" y="-12" width="18" height="14" fill="#c2572b"/>`, { c: "h" })}
          ${d.g("bowl", 280, 345, soup, { c: "h" })}
          ${d.sign("busy", 520, 262, "Very busy", { size: 24, fill: "#ffd9a8" })}`,
        lines: [
          { say: "A guest pays at the checkout. The order goes into the database.", do: (s) => { s.show("guests", "w1", "checkout", "w2", "db"); s.send([[90, 80], [280, 80], [500, 160]], { t: "order", wait: 400, ms: 1500 }); } },
          { say: "Then the guest can see where the food is.", do: (s) => { s.show("track", "w3", "scoot"); s.move("scoot", 46, 0); } },
          { say: "And one small box says: maybe you'd like this soup?", gap: 0.8, do: (s) => { s.show("ideas", "w4", "bowl"); s.on("ideas", "hot"); } },
          { say: "It asks the same database. For every guest, all evening.", gap: 0.8, do: (s) => { s.off("ideas", "hot"); s.show("w5"); [0, 1, 2, 3, 4].forEach((k) => s.send([[280, 290], [500, 180]], { t: "soup?", wait: 200 + k * 500 })); s.show("busy"); s.on("db", "hot"); } },
        ] },
      { name: "Tanay's idea", draw: (d) => `${room(d)}
          ${d.g("baton", 408, 304, baton)}
          ${d.g("drum", 318, 336, drumOf(0, 0, 0.75), { c: "h" })}
          ${d.g("pic", 0, 0, `<rect x="34" y="20" width="108" height="100" rx="8" fill="#fffdf6" stroke="#8a6a4a" stroke-width="4"/>${sanjana(d, "sj", 88, 108, 0.62)}${d.sign("sjn", 88, 140, "Sanjana", { size: 18, c: "" })}`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I'd look for the bug myself. I'm very quick on the keyboard!", do: (s) => { s.show("drum"); s.cam(380, 250, 1.25); } },
          { by: "madhavi", say: "And who hears the whole orchestra, while you play the drum?", gap: 0.8, do: (s) => { s.cam(240, 240, 1.2); } },
          { by: "tanay", say: "Then I take the baton, and I lead the call!", gap: 0.6, do: (s) => { s.hide("drum"); s.cam(420, 220, 1.3); s.move("baton", -80, -116, 1.4); } },
          { by: "madhavi", say: "Sanjana already leads it. What does she need from you?", gap: 0.8, do: (s) => { s.cam(220, 170, 1.15); s.show("pic"); } },
          { by: "tanay", say: "Hmm. Not my hands. Maybe the things that I know.", gap: 0.8, do: (s) => { s.hide("pic"); s.cam(360, 230, 1.12); s.move("baton", 0, 0, 1); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 20, "The final is on, and orders are failing"),
        lines: [
          { say: "Now you. You're the architect on this call. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Find the bug first, and then repair it" },
            { l: "B", t: "Tell the team to restart all copies of the order service at once" },
            { l: "C", t: "Suggest to Sanjana: turn off the ideas box" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Good for later. But the guests are hungry now, and the search can take long. C is better: stop the harm first, with a safe switch.",
            B: "Careful! Then the quick memory is empty, and all copies run to the database together. C is better: stop the harm first, with a safe switch.",
            C: "Good choice! It's quick, it's safe, and nobody needs the soup idea to pay. And Sanjana decides, not you." } },
        ] },
      { name: "The cause", draw: (d) => `${hall}${band(d)}${violin(92, 320, 0.9)}${trumpet(204, 316)}${trumpet(436, 316)}${violin(548, 320, 0.9)}${drumOf(320, 268, 0.9)}
          ${d.g("notes", 0, 0, [[60, 60, "#ffd54a"], [130, 120, "#8fc1ff"], [190, 40, "#ffb59f"], [250, 110, "#a9ecc4"], [320, 50, "#d5b8ff"], [390, 130, "#ffd54a"], [450, 46, "#8fc1ff"], [510, 110, "#ffb59f"], [580, 64, "#a9ecc4"], [290, 170, "#8fc1ff"], [150, 190, "#d5b8ff"], [480, 184, "#ffd54a"]].map(([x, y, c]) => note(x, y, c, 1.2)).join(""))}
          ${d.g("cloud", 320, 100, `<ellipse rx="130" ry="52" fill="#cdbfd6"/><circle cx="-70" cy="-30" r="40" fill="#cdbfd6"/><circle cx="20" cy="-44" r="52" fill="#cdbfd6"/><circle cx="84" cy="-22" r="38" fill="#cdbfd6"/>${[[-70, -10, "#c99a3a"], [-20, 16, "#3d6f8e"], [30, -24, "#a8433f"], [76, 8, "#4f7a55"], [6, 2, "#7d5a94"]].map(([x, y, c]) => note(x, y, c)).join("")}`, { c: "h" })}
          ${["Leads", "Repairs", "Informs", "Advises"].map((t, k) => d.g("st" + k, 101 + k * 146, 110, `<path d="M0 24V104M-22 108L0 92L22 108" stroke="#c9ced6" stroke-width="5" fill="none"/>${d.sign("sn" + k, 0, 0, t, { size: 22, c: "" })}`, { c: "h" })).join("")}
          ${d.rule("First stop the harm.", "Look for the cause later.")}`,
        lines: [
          { say: "Fifty people played fifty songs. That's why nothing got better.", gap: 0.6, do: (s) => { s.hide("notes"); s.show("cloud"); } },
          { say: "So one leads. One repairs. One tells the others what's happening. And the architect gives advice.", gap: 0.8, do: (s) => { s.hide("cloud"); s.show("st0", "st1", "st2", "st3"); } },
          { say: "First stop the harm. Look for the cause later.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${app(d, "")}
          ${d.wire("w4", 130, 108, 220, 230)}${d.wire("w5", 350, 236, 446, 190)}
          ${d.node("guests", 90, 80, "Guests", { w: 124 })}${d.node("checkout", 280, 80, "Checkout", { w: 136 })}${d.drum("db", 500, 150, "Database", { w: 140 })}${d.node("track", 280, 160, "Tracking", { w: 136 })}${d.node("ideas", 280, 240, "Ideas box", { w: 140, fill: "#ffd54a" })}
          ${d.g("glow", 280, 120, `<rect x="-82" y="-74" width="164" height="148" rx="16" fill="none" stroke="#a9ecc4" stroke-width="6"/>`, { c: "h" })}
          ${d.g("bowl", 376, 244, soup)}
          ${d.g("switch", 280, 334, `<rect x="-44" y="-50" width="88" height="92" rx="12" fill="#f3e6c9"/><rect x="-16" y="-36" width="32" height="64" rx="8" fill="#8f9aa6"/>${d.g("on", 0, -20, `<rect x="-22" y="-14" width="44" height="28" rx="6" fill="#35c46a"/>${d.text(0, 6, "On", { size: 17, w: 800 })}`)}${d.g("off", 0, 12, `<rect x="-22" y="-14" width="44" height="28" rx="6" fill="#ffd54a"/>${d.text(0, 6, "Off", { size: 17, w: 800 })}`, { c: "h" })}`)}
          ${d.who("tanay", 70, 330, 0.85)}${sanjana(d, "sj", 576, 330, 0.85)}
          ${d.bars("load", 30, 132, 160, [["Before", 3, "", "#ffbf80"], ["Now", 2, "", "#a9ecc4"]])}
          ${d.sign("well", 500, 34, "Checkout: back after 4 minutes", { size: 16, fill: "#c9f2d6" })}
          ${d.sign("dev", 170, 368, "Made by Dev", { size: 18 })}
          ${d.sign("noideas", 420, 320, "Ideas: off tonight", { size: 20, fill: "#ffd9a8" })}
          ${d.page("review", 446, 300, ["Repair", "Owner", "Date"], { head: "Review", c: "h" })}`,
        lines: [
          { by: "tanay", say: "Sanjana, we can turn off the ideas box. Checkout and tracking stay alive.", gap: 0.6, do: (s) => { s.show("glow"); } },
          { say: "Sanjana says yes. Chitralekha turns the switch.", do: (s) => { s.hide("glow", "on"); s.show("off"); s.hide("bowl", "w5", "w4"); } },
          { say: "The database has a third less work. Four minutes later, the checkout is well again.", cap: "The database has 1/3 less work. 4 minutes later, the checkout is well again.", gap: 0.8, do: (s) => { s.show("load", "well"); } },
          { by: "chitralekha", say: "Dev built this switch months ago. Tonight I'd like to send him a soup.", gap: 0.8, do: (s) => { s.show("dev", "bowl"); s.move("bowl", -200, 46); } },
          { say: "The price: no ideas for the guests tonight. And you must build such switches early.", gap: 0.6, do: (s) => { s.hide("load", "bowl", "dev"); s.show("noideas"); } },
          { say: "A few days later, they talk about it. Nobody asks who did it. Every repair gets an owner and a date.", gap: 0.8, do: (s) => { s.hide("noideas", "well"); s.show("review"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "Help the leader, not the baton.", "Stop harm first. Cause after.", "Build the switch early.", `
          ${violin(46, 120, 0.9)}${trumpet(108, 112, 0.9)}${drumOf(170, 130, 0.6)}${note(72, 62, "#c2572b")}${note(146, 72, "#3d6f8e")}
          ${d.who("tanay", 100, 270, 0.95)}${d.table(318)}
          <path d="M150 196V232" stroke="#8a6a4a" stroke-width="3"/>
          ${d.g("tri", 150, 262, `<path d="M-6 -28L-30 20H30L8 -24" stroke="#59626e" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`)}
          ${d.sign("ting", 166, 214, "ting", { size: 20, fill: "#ffd54a" })}`),
        lines: [
          { by: "tanay", say: "Help the leader, and don't take the baton.", do: (s) => s.show("l1") },
          { by: "tanay", say: "First stop the harm. Then look for the cause.", do: (s) => s.show("l2") },
          { by: "chitralekha", say: "And build the switch before you need it.", do: (s) => s.show("l3") },
          { say: "Tanay plays the triangle now. One sound, at the right moment.", gap: 0.8, do: (s) => { s.show("ting"); s.on("tri", "shake"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => { s.off("tri", "shake"); } },
        ] },
    ] };
})();
