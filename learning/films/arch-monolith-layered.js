/* The film of the monolith talk: four people, six weeks and one curry house */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "", o = {}) => d.room("#f0e3dc", "#cfae9f", { ...o, extra });
  const waiter = (d, id, x, y, tray = true, s = 1, c = "") => d.g(id, x, y, `<path d="M-9 26V52M9 26V52" stroke="#2c3440" stroke-width="7" stroke-linecap="round"/><path d="M-18 28Q-20 -8 0 -8Q20 -8 18 28Z" fill="#fffdf6" stroke="#0003"/><path d="M-8 -6L0 4L8 -6Z" fill="#a6583c"/><circle cy="-22" r="13" fill="#b97a4b"/><path d="M-13 -25Q0 -44 13 -25Q0 -31 -13 -25Z" fill="#1f1b1a"/>${tray ? `<path d="M14 2L34 -6" stroke="#b97a4b" stroke-width="6" stroke-linecap="round"/><ellipse cx="36" cy="-9" rx="17" ry="4" fill="#b9c2cc"/><path d="M28 -11Q36 -24 44 -11Z" fill="#e8a33d"/>` : `<path d="M-16 4L-34 -8M16 4L34 -8" stroke="#b97a4b" stroke-width="6" stroke-linecap="round"/><circle cx="-36" cy="-10" r="5" fill="#b97a4b"/><circle cx="36" cy="-10" r="5" fill="#b97a4b"/>`}`, { s, c });
  const house = (d) => `<path d="M150 130L320 62L490 130Z" fill="#8a4b32"/><rect x="170" y="130" width="300" height="200" fill="#d79a6a"/>
    ${[222, 320, 418].map((x) => `<rect x="${x - 36}" y="164" width="72" height="80" rx="6" fill="#ffe2a0" stroke="#7a4b2a" stroke-width="6"/>`).join("")}<rect x="297" y="266" width="46" height="64" rx="4" fill="#6b3f2a"/><circle cx="334" cy="300" r="3" fill="#ffd54a"/>`;
  const rice = `<path d="M-22 24Q-28 -8 -12 -18L-8 -26H8L12 -18Q28 -8 22 24Z" fill="#e9dcb8" stroke="#8a6a4a" stroke-width="3"/><path d="M-8 -18H8" stroke="#8a6a4a" stroke-width="3"/>`;
  const sari = (x, c) => `<path d="M${x} 168q14 50 0 112h26q-8 -60 0 -112Z" fill="${c}"/><path d="M${x + 1} 262h23" stroke="#ffd54a" stroke-width="5"/>`;
  const chair = (x) => `<path d="M${x - 16} 168v80M${x - 16} 216h34v32" stroke="#8a5a35" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const flag = (x, c) => `<path d="M${x} 300v-38" stroke="#6b4a32" stroke-width="3"/><path d="M${x} 262l22 7l-22 8Z" fill="${c}"/>`;
  const board = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;
  const box = (d, id, x, y, w, t, c = "h", size = 20) => d.g(id, x, y, `<rect x="${-w / 2}" y="-30" width="${w}" height="60" rx="9" fill="#e7f0fa" stroke="#3b6ea5" stroke-width="3"/>${d.text(0, 7, t, { size, w: 800 })}`, { c });
  const app = (d, c) => `${d.g("frame", 0, 0, `<rect x="22" y="126" width="454" height="128" rx="16" fill="#ffffff0f" stroke="#ffd54a" stroke-width="4"/>${d.text(420, 150, "One app", { size: 20, w: 800, fill: "#ffd54a" })}`, { c })}`;
  const system = (d, c) => `${d.grid()}${app(d, c)}
    ${d.g("orange", 0, 0, `<rect x="28" y="158" width="442" height="90" rx="10" fill="#f0a35a" fill-opacity=".55"/>`, { c: "h" })}
    ${d.g("places", 0, 0, [100, 245, 390].map((x) => `<rect x="${x - 62}" y="163" width="124" height="54" rx="12" fill="none" stroke="#ffffff66" stroke-width="3" stroke-dasharray="8 8"/>`).join(""), { c: "h" })}
    ${d.wire("w0", 100, 87, 100, 163, c)}${d.wire("w1", 162, 190, 183, 190, c)}${d.wire("w2", 307, 190, 328, 190, c)}${d.wire("w3", 452, 190, 500, 190, c)}
    ${d.node("fans", 100, 60, "Fans", { icon: "👥", c })}${d.node("pages", 100, 190, "Pages", { c })}${d.node("rules", 245, 190, "Rules", { c })}${d.node("store", 390, 190, "Storage", { c })}${d.drum("db", 562, 190, "Database", { c })}`;
  const path = [[100, 60], [100, 190], [245, 190]], path2 = [[245, 190], [390, 190], [562, 190]];

  window.LabFilm.films["arch-monolith-layered"] = { title: "Four people, six weeks and one curry house", cast: { ...T },
    scenes: [
      { name: "The curry house", draw: (d) => `<rect width="640" height="400" fill="#4a3f6b"/><circle cx="560" cy="66" r="24" fill="#ffe9b0"/><path d="M0 330H640V400H0Z" fill="#6b5a6e"/>${house(d)}
          ${waiter(d, "wt", 214, 206, true, 0.75)}${d.g("sg", 320, 120, `<rect x="-78" y="-20" width="156" height="38" rx="8" fill="#fff1cf"/>${d.text(0, 7, "Curry house", { size: 22, w: 800 })}`)}`,
        lines: [{ say: "One house, one door, three rooms. Is that enough for a whole company?", gap: 0.8 }] },
      { name: "Above the sari shop", draw: (d) => `${room(d)}<path d="M486 166H630" stroke="#7a4b2a" stroke-width="6" stroke-linecap="round"/>${sari(492, "#c2572b")}${sari(526, "#2a6f97")}${sari(560, "#94485f")}${sari(594, "#2f8f6b")}
          ${d.g("chairs", 0, 0, `${[244, 306, 368, 430].map(chair).join("")}<g transform="translate(436 206)"><rect x="-17" y="-18" width="34" height="28" rx="7" fill="#c23b3b"/><path d="M-9 -18q9 -14 18 0" stroke="#7a2424" stroke-width="4" fill="none"/></g>`, { c: "h" })}
          ${d.sign("four", 337, 120, "4 people", { size: 24 })}
          ${d.who("ujwala", 112, 262, 1.2)}<rect x="20" y="300" width="450" height="100" rx="6" fill="#a8743f"/><rect x="20" y="300" width="450" height="10" fill="#fff3"/>
          ${d.g("cal", 240, 270, `<rect x="-46" y="-32" width="92" height="62" rx="7" fill="#fffdf6" stroke="#0003"/><rect x="-46" y="-32" width="92" height="16" rx="6" fill="#c2572b"/>${d.text(0, 18, "6 weeks", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("flags", 0, 0, flag(330, "#e8a33d") + flag(372, "#2f8f6b") + flag(414, "#c23b3b"))}
          ${d.g("note", 222, 352, `<rect x="-86" y="-24" width="172" height="46" rx="4" fill="#fffdf6" transform="rotate(-2)"/>${d.text(0, 7, "We'll be ready!", { size: 20, w: 700 })}`, { c: "h" })}`,
        lines: [
          { say: "It's month zero. MelaPass is one rented desk above a sari shop.", do: (s) => { s.cam(520, 260, 1.5); setTimeout(() => s.cam(150, 220, 1.3), 2400); } },
          { say: "Downstairs they sell saris. Upstairs, Sunita has made a promise.", do: (s) => { s.cam(230, 270, 1.3); s.show("note"); } },
          { by: "ujwala", say: "Three festivals will sell their tickets with us. If we're ready in six weeks.", cap: "Three festivals will sell their tickets with us. If we're ready in 6 weeks.", gap: 0.7, do: (s) => { s.cam(220, 230, 1.35); s.show("cal"); s.move("flags", 0, -10); } },
          { say: "Her whole team has four people. One of them started last week.", do: (s) => { s.cam(); s.show("chairs", "four"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${board(168, 60, 302, 180)}${d.who("sudhir", 82, 290, 1.15)}<path d="M128 262l22 -26" stroke="#2c3440" stroke-width="7" stroke-linecap="round"/>
          ${box(d, "a", 234, 158, 108, "One app")}${box(d, "b", 382, 158, 146, "One database")}
          ${d.g("cloud", 0, 0, Array.from({ length: 10 }, (_, k) => `<rect x="${490 + (k % 3) * 42 + (k > 8 ? 42 : 0)}" y="${152 + Math.floor(k / 3) * 32}" width="34" height="22" rx="5" fill="#b9bfc7" stroke="#8a929c" stroke-width="2"/>`).join(""), { c: "h" })}
          ${d.g("qm", 308, 110, d.text(0, 0, "?", { size: 44, w: 800, fill: "#a6583c" }), { c: "h" })}`,
        lines: [
          { say: "Arjun is the most experienced of them all. He draws two boxes, and puts the pen down.", do: (s) => { s.cam(300, 190, 1.15); s.show("a", "b"); } },
          { say: "Big companies use many small services. So why does he draw only two boxes?", gap: 0.9, do: (s) => { s.cam(); s.show("cloud", "qm"); } },
        ] },
      { name: "How it works", draw: (d) => `${system(d, "h")}${d.sign("six", 245, 290, "At most 6", { size: 20 })}`,
        lines: [
          { say: "The app is one piece. But inside, it has three rooms.", do: (s) => s.show("frame", "places") },
          { say: "The first room talks to the fans. The second knows the rules: at most six tickets each.", do: (s) => { s.show("fans", "w0", "pages", "w1", "rules", "six"); s.send(path, { t: "2 tickets", wait: 1200, ms: 1400 }); } },
          { say: "The third saves everything. Each room asks only the next one.", gap: 0.7, do: (s) => { s.hide("places"); s.show("w2", "store", "w3", "db"); s.send(path2, { t: "2 tickets", wait: 900, ms: 1400 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board(126, 14, 346, 100)}
          ${d.g("nums", 300, 64, `${d.text(-70, 20, "100", { size: 58, w: 800 })}${d.text(80, 14, "4", { size: 30, w: 800, fill: "#a6583c" })}`, { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("n" + k, 190 + k * 108, 62, `<rect x="-26" y="-24" width="52" height="48" fill="#ffe27a" transform="rotate(${k * 6 - 6})"/><path d="M-16 -6h32M-16 6h22" stroke="#8a7a2a" stroke-width="3"/>`, { c: "h" })).join("")}
          ${[0, 1, 2].map((k) => d.g("q" + k, 190 + k * 108, 64, `<rect x="-42" y="-30" width="84" height="60" rx="8" fill="#e7f0fa" stroke="#3b6ea5" stroke-width="3"/>${d.text(0, 10, "?", { size: 30, w: 800 })}`, { c: "h" })).join("")}`), ["pournima", "ganesh", "milind", "sudhir"],
          { extra: d.g("mag", 100, 312, `<rect x="-44" y="-34" width="88" height="66" rx="4" fill="#fffdf6" stroke="#c2572b" stroke-width="4" transform="rotate(-5)"/>${Array.from({ length: 20 }, (_, k) => `<rect x="${-34 + (k % 5) * 14}" y="${-24 + Math.floor(k / 5) * 13}" width="10" height="8" fill="#5c6f9e"/>`).join("")}`, { c: "h" }) }),
        lines: [
          { by: "pournima", say: "That's it? I read that everyone uses small services now.", do: (s) => { s.show("mag"); s.cam(180, 240, 1.25); } },
          { by: "sudhir", say: "Everyone with a hundred engineers, maybe. We're four.", gap: 0.7, do: (s) => { s.hide("mag"); s.show("nums"); s.cam(400, 180, 1.2); } },
          { by: "milind", say: "The organisers want something new every day. Can it be quick, please?", do: (s) => { s.hide("nums"); s.show("n0", "n1", "n2"); s.cam(340, 180, 1.15); } },
          { by: "ganesh", say: "Quick, yes. But I don't want the rules lying in every corner.", do: (s) => { s.cam(300, 180, 1.15); s.move("n0", 104, 0); s.move("n2", -104, 4); } },
          { by: "sudhir", say: "Do we know already which part will be busy one day?", gap: 0.9, do: (s) => { s.hide("n0", "n1", "n2"); s.show("q0", "q1", "q2"); s.cam(360, 180, 1.1); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "Month 0, 9:00 in the morning: 6 weeks left"),
        lines: [
          { say: "Now you. Four people, six weeks. What do you build?", gap: 0.2, ask: [
            { l: "A", t: "Many small services from the start" },
            { l: "B", t: "One app, and everybody puts code where it's quickest" },
            { l: "C", t: "One app with three tidy rooms inside" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Four people then look after many services, and guess where to cut. C is better: one app, until you know more.",
            B: "That's fast for a month. Then the same rule lives in four places. C is better: one app with tidy rooms.",
            C: "Good choice! It's quick to build and cheap to run. And you can still move a wall later." } },
        ] },
      { name: "The kitchen", draw: (d) => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 300H640V400H0Z" fill="#c9a57c"/><path d="M8 70L320 16L632 70Z" fill="#8a4b32"/><path d="M8 70V310M214 70V310M426 70V310M632 70V310M8 310H632" stroke="#7a4b2a" stroke-width="8" fill="none"/>
          ${[60, 140].map((x) => `<ellipse cx="${x}" cy="246" rx="32" ry="8" fill="#a8743f"/><path d="M${x} 248v58" stroke="#8a5a35" stroke-width="7"/><ellipse cx="${x}" cy="240" rx="13" ry="4" fill="#fff"/>`).join("")}
          <path d="M270 260H370V292Q370 306 354 306H286Q270 306 270 292Z" fill="#46586a"/><rect x="262" y="250" width="116" height="12" rx="6" fill="#6b7d8f"/>
          ${d.g("steam", 320, 232, `<path d="M-24 6q-12 -18 0 -34t0 -34M6 6q-12 -18 0 -34t0 -34M34 6q-12 -18 0 -34" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          <path d="M440 140h178M440 210h178" stroke="#8a5a35" stroke-width="8"/>${[470, 530, 590].map((x) => `<g transform="translate(${x} 112)">${rice}</g>`).join("")}<g transform="translate(590 278)">${rice}</g>
          ${d.g("bag", 508, 182, rice)}
          ${d.g("slip", 108, 190, `<rect x="-20" y="-24" width="40" height="48" rx="3" fill="#fffdf6" stroke="#0004"/><path d="M-11 -10h22M-11 0h22M-11 10h14" stroke="#8793a0" stroke-width="3"/>`, { c: "h" })}
          ${waiter(d, "wt", 180, 250, false)}${d.who("sudhir", 320, 392, 0.72)}${d.rule("One house keeps it simple.", "Tidy rooms keep it easy to change.")}`,
        lines: [
          { by: "sudhir", say: "Think of a curry house. The waiter takes the order. The kitchen cooks.", do: (s) => { s.show("slip"); s.move("slip", 162, 10); s.show("steam"); } },
          { by: "sudhir", say: "The store room gives the rice. The waiter never fetches it himself.", gap: 0.8, do: (s) => { s.hide("slip"); s.move("wt", 228, 0); s.move("bag", -170, 40); setTimeout(() => s.move("wt", 0, 0), 2600); } },
          { say: "One house keeps it simple. Tidy rooms keep it easy to change.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "Was it right?", draw: (d) => `${system(d, "")}
          ${d.num("n", 245, 325, "1,800", "tickets in the first hour")}
          ${d.g("wheel", 245, 325, `<circle r="15" fill="#2f6fd0"/>${d.text(0, 6, "♿", { size: 17, fill: "#fff" })}`, { c: "h" })}
          ${d.then("Messy: 9 files", "Tidy rooms: 4 files", 330)}
          ${d.sign("pics", 245, 300, "Ticket pictures", { size: 20, fill: "#ffd9b0" })}
          ${d.who("rajendra", 560, 366, 0.9, { c: "h" })}<g data-id="cup" class="h"><path d="M482 340h26l-4 30h-18z" fill="#fff"/></g>`,
        lines: [
          { say: "They're ready in time. The first festival sells eighteen hundred tickets in an hour.", cap: "They're ready in time. The first festival sells 1,800 tickets in an hour.", do: (s) => { s.show("n"); [300, 800, 1300, 1800, 2300].forEach((w) => s.send([...path, ...path2.slice(1)], { t: "ticket", wait: w, ms: 1600 })); } },
          { say: "Then organisers want seats without steps. The new rule goes into one room.", do: (s) => { s.hide("n"); s.show("wheel"); s.move("wheel", 0, -91); s.on("rules", "hot"); } },
          { say: "In a messy app, that's nine files. Here it's four.", cap: "In a messy app, that's 9 files. Here it's 4.", gap: 0.7, do: (s) => s.show("before", "after") },
          { say: "The price comes in month nine. Forty thousand fans arrive, and one small part fills the memory.", cap: "The price comes in month 9. 40,000 fans arrive, and one small part fills the memory.", do: (s) => { s.hide("before", "after", "wheel"); s.off("rules", "hot"); s.show("orange", "pics"); } },
          { by: "rajendra", say: "The whole app restarts. Checkout too. One house, one fire.", gap: 0.9, do: (s) => { s.show("rajendra", "cup"); ["pages", "rules", "store"].forEach((n) => s.on(n, "dead")); setTimeout(() => ["pages", "rules", "store"].forEach((n) => s.off(n, "dead")), 2600); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Small team, new idea:", "one app"], "Tidy rooms from day one", "Split when it hurts", `
          <g transform="translate(-24 80) scale(.4)">${house(d)}</g><g transform="translate(106 244) scale(1)">${waiter(d, "lw", 0, 0, false)}</g>
          ${d.g("sack", 164, 280, rice, { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "A small team and a new idea? Then start with one app.", do: (s) => s.show("l1") },
          { by: "ganesh", say: "Keep the rooms tidy. Split only when it really hurts.", gap: 0.7, do: (s) => s.show("l2", "l3") },
          { say: "And the waiter? He has stopped fetching the rice himself.", gap: 0.9, do: (s) => { s.show("sack"); s.move("sack", -6, -8, 1.3); } },
          { say: "On the page, Neha asks for a bigger server. And you count the minutes that it really gives.", do: (s) => s.cam() },
        ] },
    ] };
})();
