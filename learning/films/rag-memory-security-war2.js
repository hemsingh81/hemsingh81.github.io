/* War story film: the barber who remembers everything (the cache that ignored the badge) */
(() => {
  const T = window.LabFilm.team;
  const TRIO = ["raghunandan", "jyotsna", "phoolchand"];
  const barber = (d, id, x, y, s) => d.person(id, x, y, { style: "side", hair: "#2a211d", moustache: "#2a211d", cloth: "#2f7f7c", skin: "#b97a4b", s });
  const tools = (d, id, x, y, s = 1) => d.g(id, x, y, `<g transform="translate(-58 0) rotate(-18)"><rect x="-22" y="-8" width="44" height="12" rx="3" fill="#3a302b"/><path d="M-18 4v13M-10 4v13M-2 4v13M6 4v13M14 4v13" stroke="#3a302b" stroke-width="4"/></g>
    <g transform="translate(58 0)"><path d="M-6 -4L14 -34M6 -4L-14 -34" stroke="#8d99a6" stroke-width="6" stroke-linecap="round"/><g fill="none" stroke="#c0453a" stroke-width="5"><circle cx="-10" cy="6" r="9"/><circle cx="10" cy="6" r="9"/></g></g>`, { s });
  const chat = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-28 -18H28Q36 -18 36 -10V8Q36 16 28 16H12L22 30L-2 16H-28Q-36 16 -36 8V-10Q-36 -18 -28 -18Z" fill="#fff" stroke="#46586a" stroke-width="2.5"/><path d="M-22 -7h44M-22 4h28" stroke="#8793a0" stroke-width="4" stroke-linecap="round"/>`, { c });
  const pole = `<rect x="592" y="120" width="26" height="170" rx="12" fill="#fff" stroke="#46586a" stroke-width="3"/>${[0, 1, 2, 3, 4].map((k) => `<path d="M594 ${140 + k * 30}l22 -14v14l-22 14z" fill="${k % 2 ? "#3b6ea5" : "#c0453a"}"/>`).join("")}<circle cx="605" cy="114" r="12" fill="#d9a441"/><circle cx="605" cy="296" r="12" fill="#d9a441"/>`;
  const lock = (s = 1, col = "#d9a441") => `<g transform="scale(${s})"><path d="M-12 -2v-10a12 12 0 0 1 24 0v10" fill="none" stroke="#8d99a6" stroke-width="6"/><rect x="-18" y="-4" width="36" height="30" rx="6" fill="${col}"/><circle cy="9" r="4.500" fill="#4a3020"/><path d="M0 11v7" stroke="#4a3020" stroke-width="3.500"/></g>`;
  const badge = (d, t = "") => `<rect x="-24" y="-30" width="48" height="60" rx="6" fill="#fff" stroke="#46586a" stroke-width="3"/><rect x="-10" y="-36" width="20" height="10" rx="3" fill="#46586a"/>${t ? `<circle cy="-8" r="9" fill="#b97a4b"/><path d="M-15 19Q0 0 15 19Z" fill="#3b6ea5"/>` : `<g fill="none" stroke="#a9b2bd" stroke-width="3" stroke-dasharray="4 4"><circle cy="-8" r="9"/><path d="M-15 19Q0 0 15 19Z"/></g>`}`;
  const cachebox = (d) => `<rect x="-52" y="-30" width="104" height="60" rx="6" fill="#a8743f" stroke="#6b4329" stroke-width="4"/><path d="M-52 -16h104" stroke="#6b4329" stroke-width="4"/>${d.text(0, 15, "Cache", { size: 22, w: 800, fill: "#fff" })}`;
  const slip = `<rect x="-22" y="-28" width="44" height="56" rx="4" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-13 -14h26M-13 -2h26M-13 10h16" stroke="#8793a0" stroke-width="4"/>`;
  const box = (d, id, x, y, label, c = "", w = 150) => d.node(id, x, y, label, { w, c });
  const inset = `<rect x="-135" y="-58" width="270" height="112" rx="14" fill="#f3e2c4" stroke="#fff" stroke-width="5"/>`;

  window.LabFilm.films["rag-memory-security-war2"] = { title: "The barber who remembers everything", cast: { ...T },
    scenes: [
      { name: "The barber", draw: (d) => `<rect width="640" height="400" fill="#dcebe4"/><path d="M0 300H640V400H0Z" fill="#c29a72"/>
          <rect x="70" y="14" width="500" height="112" rx="18" fill="#7a3b34"/>${d.text(320, 60, "The barber who", { size: 38, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 104, "remembers everything", { size: 36, w: 800, fill: "#ffd54a", id: "t2" })}
          <rect x="36" y="146" width="130" height="150" rx="60" fill="#bfe0f2" stroke="#8a5a35" stroke-width="9"/><path d="M66 190l34 -26M66 214l52 -40" stroke="#fff" stroke-width="6" stroke-linecap="round"/><rect x="24" y="304" width="154" height="12" rx="4" fill="#8a5a35"/>
          <rect x="218" y="190" width="120" height="150" rx="24" fill="#8c4a52"/>
          ${d.person("guest", 278, 300, { style: "curly", hair: "#1f1b1a", cloth: "#f7faff", trim: "#c9d4e0", skin: "#a96b3d", s: 1.05 })}
          <path d="M206 392Q214 312 260 300H296Q342 312 350 392Z" fill="#f7faff" stroke="#c9d4e0" stroke-width="3"/>
          ${barber(d, "bar", 442, 306, 1.3)}<path d="M360 392q6 -40 46 -48h72q40 8 46 48z" fill="#2f7f7c"/>${tools(d, "tl", 442, 330, 1.1)}
          ${pole}
          ${chat(d, "b1", 500, 190)}${chat(d, "b2", 516, 226)}${chat(d, "b3", 484, 160)}`,
        lines: [
          { say: "This friendly barber remembers every answer. Is that always good?", gap: 0.8, do: (s) => { s.show("b1", "b2", "b3"); s.move("b1", 30, -36); s.move("b2", 14, 40); s.move("b3", -6, 0); s.on("tl", "shake"); } },
        ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), TRIO, { extra: `${d.kettle()}
          ${d.g("slip", 225, 345, slip, { c: "h" })}${d.g("cache", 225, 358, cachebox(d), { c: "h" })}` }),
        lines: [
          { by: "raghunandan", say: "A company had an assistant for questions about people and work.", gap: 0.4, do: (s) => s.look("raghunandan", 1.2) },
          { by: "raghunandan", say: "To save cost, they put a cache in front of it.", gap: 0.5, do: (s) => { s.cam(); s.show("cache"); } },
          { by: "jyotsna", say: "It keeps old answers, and gives them out again. Quick and cheap!", gap: 0.6, do: (s) => { s.cam(320, 250, 1.25); s.show("slip"); s.move("slip", 0, -66); } },
        ] },
      { name: "The same answer", draw: (d) => `${d.room("#e3ebe6", "#c3b49a", { sky: "" })}<rect x="264" y="30" width="112" height="96" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M320 30v96M264 78h112" stroke="#7a4b2a" stroke-width="4"/>
          ${d.person("man", 82, 262, { style: "bob", hair: "#2a211d", glasses: true, bindi: true, cloth: "#7d5a94", skin: "#bd8050", s: 1.15 })}
          <g transform="translate(96 288) scale(.6)">${badge(d, "x")}</g>
          ${d.g("cow", 558, 262, d.person("cowp", 0, 0, { style: "short", hair: "#1f1b1a", cloth: "#b0812f", skin: "#94592f", s: 1.15 }))}
          ${d.table()}
          <path d="M296 326l6 -40h36l6 40z" fill="#a6583c"/><g fill="#4f7a55"><ellipse cx="320" cy="262" rx="13" ry="30"/><ellipse cx="300" cy="270" rx="11" ry="24" transform="rotate(-35 300 270)"/><ellipse cx="340" cy="270" rx="11" ry="24" transform="rotate(35 340 270)"/></g>
          ${d.laptop("l1p", 210, 292, d.g("ans", 0, -18, d.text(0, 0, "Leave rights", { size: 22, w: 800, fill: "#fff" })) + `<g transform="translate(0 16)">${lock(0.9)}</g>`, { s: 0.75 })}
          ${d.laptop("l2p", 430, 292, "", { s: 0.75 })}
          ${d.g("page", 210, 285, `<rect x="-66" y="-30" width="132" height="60" rx="6" fill="#fff" stroke="#c0453a" stroke-width="3"/>${d.text(0, -3, "Leave rights", { size: 18, w: 800 })}<path d="M-44 13h88" stroke="#8793a0" stroke-width="4"/>`, { c: "h" })}
          ${d.bubble("ask", 500, 112, "Leave rights?", { fill: "#fff1cf", w: 170 })}
          ${d.g("wow", 604, 128, d.text(0, 0, "?!", { size: 40, w: 800, fill: "#c0453a" }), { c: "h" })}`,
        lines: [
          { say: "A manager asks about a colleague's leave rights. The answer comes from closed records.", gap: 0.5, do: (s) => s.cam(200, 260, 1.4) },
          { say: "A minute later, a co-worker of that colleague asks almost the same question.", gap: 0.5, do: (s) => { s.cam(440, 210, 1.3); s.show("ask"); } },
          { say: "And he gets the same answer. But it isn't for him.", gap: 0.9, do: (s) => { s.cam(); s.hide("ask"); s.show("page", "wow"); s.move("page", 220, 0); s.move("cow", 16, 0); } },
        ] },
      { name: "How a question travels", draw: (d) => `${d.grid()}
          ${d.wire("w1", 175, 110, 245, 110)}${d.wire("w2", 395, 110, 450, 110, "h")}${d.wire("w3", 525, 137, 525, 233, "h")}
          ${box(d, "q", 100, 110, "Question")}${box(d, "c", 320, 110, "Cache")}${box(d, "a", 525, 110, "Assistant", "h")}${box(d, "r", 525, 260, "Closed records", "h", 180)}
          ${d.g("lk", 470, 322, `<circle data-id="halo" class="h" cy="8" r="40" fill="#ffd54a" opacity=".45"/>${lock(1.3)}`, { c: "h" })}
          ${d.g("bd", 576, 336, `<g transform="scale(.85)">${badge(d, "x")}</g>`, { c: "h" })}
          ${d.sign("how", 250, 260, "Locked. So how?", { fill: "#ffd54a", size: 28 })}`,
        lines: [
          { say: "The cache looks for an old question with the same meaning.", gap: 0.4, do: (s) => { s.go("q", "c", { t: "?" }); s.cam(220, 140, 1.3); } },
          { say: "Only a new question goes on to the assistant and the records.", gap: 0.5, do: (s) => { s.cam(); s.show("a", "r", "w2", "w3", "lk", "bd"); s.go("c", "a", { t: "new ?", wait: 500 }); } },
          { say: "The records have a lock. So how did the answer come out?", gap: 1, do: (s) => { s.show("halo", "how"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), TRIO, { extra: `${d.kettle()}
          ${d.g("in", 320, 84, `${inset}${barber(d, "ib", -20, 16, 0.55)}
            ${d.g("shut", -20, 16, `<g fill="#b97a4b"><ellipse cx="-12" cy="-69" rx="9" ry="7"/><ellipse cx="12" cy="-69" rx="9" ry="7"/></g><path d="M-19 -69q7 6 14 0M5 -69q7 6 14 0" stroke="#24140d" stroke-width="2.5" fill="none" stroke-linecap="round"/>`, { s: 0.55, c: "h" })}
            ${tools(d, "it", -20, 8, 0.8)}
            ${chat(d, "ic", 80, -18, "")}`, { c: "h" })}
          ${d.g("cache", 225, 358, cachebox(d), { c: "h" })}` }),
        lines: [
          { by: "jyotsna", say: "The records need a stronger lock!", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "My barber has a very good memory. He repeats every answer.", gap: 0.5, do: (s) => { s.cam(330, 210, 1.08); s.show("in"); } },
          { by: "phoolchand", say: "But does he look first who is in the chair?", gap: 0.9, do: (s) => { s.cam(330, 160, 1.4); s.show("shut"); } },
          { by: "jyotsna", say: "No. He only hears the question. Like our cache!", gap: 0.8, do: (s) => { s.cam(320, 250, 1.2); s.hide("in"); s.show("cache"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4a4470", "#3a3357", { sky: "#2a2350" })}<circle cx="534" cy="54" r="13" fill="#ffe9b0"/>${d.table(312, "#6e5138")}
          ${d.laptop("x", 190, 300, "", { s: 0.9, glass: "#10151c" })}${d.laptop("y", 450, 300, "", { s: 0.9, glass: "#10151c" })}
          ${d.sign("same", 320, 176, "Same question, other person", { fill: "#fffdf6", size: 30, c: "" })}`,
        lines: [
          { say: "Now you. Two people ask the same thing, but they may not see the same. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Separate the cache by rights" }, { l: "B", t: "Put a stronger lock on records" }, { l: "C", t: "Keep answers for less time" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! A saved answer only goes to people with the same rights.",
            B: "A good lock is never wrong. But the second question didn't go to the records at all. A is better: separate the cache by rights.",
            C: "Then fewer people see a wrong answer, but some still do. Here, one minute was enough. A is better: separate the cache by rights." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e3d3cf"/><path d="M0 340H640V400H0Z" fill="#c4a9a1"/>
          <rect x="60" y="80" width="190" height="260" rx="8" fill="#7a4b2a"/><rect x="72" y="92" width="166" height="248" fill="#96643c"/>${d.text(155, 56, "Records", { size: 30, w: 800 })}<g transform="translate(155 200)">${lock(2.4)}</g>
          <rect x="390" y="80" width="190" height="260" rx="8" fill="#7a4b2a"/><rect x="402" y="92" width="166" height="248" fill="#3a2c28"/><path d="M580 80L622 106V366L580 340Z" fill="#96643c"/>${d.text(485, 56, "Cache", { size: 30, w: 800 })}
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${424 + (k % 2) * 16}" y="${318 - k * 17}" width="104" height="15" rx="2" fill="#fffdf6" stroke="#8793a0" stroke-width="1.500"/>`).join("")}
          ${d.g("qp", 320, 236, `<rect x="-58" y="-26" width="116" height="52" rx="6" fill="#fff" stroke="#46586a" stroke-width="3"/>${d.text(0, 7, "Question", { size: 21, w: 800 })}`, { c: "h" })}
          ${d.g("eb", 320, 312, badge(d), { c: "h" })}
          ${d.g("out", 484, 176, slip, { s: 1.4, c: "h" })}
          ${d.rule("A cache is a door too.", "It must look at the badge.")}`,
        lines: [
          { say: "The cache knew the question. It didn't know who was asking.", gap: 0.5, do: (s) => { s.show("qp", "eb"); s.cam(420, 230, 1.35); } },
          { say: "So the records had a second door, and it was open.", gap: 0.6, do: (s) => { s.cam(); s.show("out"); s.move("out", -150, -10); } },
          { say: "A cache is a door too. It must look at the badge.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 175, 110, 238, 110)}${d.wire("w2", 402, 110, 450, 110)}${d.wire("w3", 525, 137, 525, 233)}
          ${box(d, "q", 100, 110, "Question")}${box(d, "a", 525, 110, "Assistant")}${box(d, "r", 525, 260, "Closed records", "", 180)}
          <g data-id="chest"><rect x="240" y="44" width="160" height="200" rx="10" fill="#8a5a35"/>${d.text(320, 236, "Cache", { size: 20, w: 800, fill: "#fff" })}<g transform="translate(320 70) scale(.6)">${badge(d, "x")}</g></g>
          ${[["#3b6ea5", 98], ["#4f7a55", 138], ["#a6583c", 178]].map(([c, y], k) => d.g("d" + k, 320, y + 16, `<g data-id="col${k}" class="h"><rect x="-68" y="-17" width="136" height="34" rx="5" fill="${c}"/></g><rect x="-68" y="-17" width="136" height="34" rx="5" fill="none" stroke="#f1cf9a" stroke-width="3"/><rect x="-16" y="-4" width="32" height="8" rx="4" fill="#f1cf6a"/>`)).join("")}
          ${d.g("heart", 90, 340, `<rect x="-34" y="-42" width="68" height="84" rx="5" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M0 -8C-8 -28 -30 -12 0 8C30 -12 8 -28 0 -8Z" fill="#d2607a"/><g transform="translate(0 16)">${lock(0.55)}</g>`, { c: "h" })}
          ${d.sign("per", 320, 340, "Personal: not saved", { fill: "#ffd54a", size: 24 })}`,
        lines: [
          { say: "The repair: separate drawers, for each company and each set of rights.", gap: 0.5, do: (s) => { s.show("col0", "col1", "col2"); s.move("d2", 0, 8, 1.1); s.send([[100, 110], [320, 194]], { t: "question + badge", fill: "#a9ecc4", ms: 1700, w: 178 }); } },
          { say: "Or don't keep personal answers at all.", gap: 0.7, do: (s) => { s.move("d2", 0, 0); s.show("heart", "per"); s.move("heart", 455, 0); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A cache is one more way", "to find things."], "Look who's asking, then answer.", "Barber: only the weather", `
          ${barber(d, "lb", 104, 264, 1.35)}
          ${d.g("fing", 104, 222, `<rect x="-7" y="-22" width="14" height="44" rx="7" fill="#b97a4b" stroke="#3a140866" stroke-width="2"/><rect x="-16" y="12" width="34" height="28" rx="12" fill="#b97a4b" stroke="#3a140866" stroke-width="2"/>`)}
          ${d.g("sun", 148, 76, `<path d="M-32 -26H32Q40 -26 40 -18V20Q40 28 32 28H-6L-30 46L-22 28H-32Q-40 28 -40 20V-18Q-40 -26 -32 -26Z" fill="#fff" stroke="#46586a" stroke-width="2.500"/><circle r="11" fill="#ffc93c"/><g stroke="#ffc93c" stroke-width="3.500" stroke-linecap="round"><path d="M0 -21v5M0 16v5M-21 1h5M16 1h5M-14 -14l4 4M10 10l4 4M14 -14l-4 4M-10 10l-4 4"/></g>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "A cache is one more way to find things.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So look who's asking, before you answer.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And with my barber, I only talk about the weather.", gap: 0.8, do: (s) => s.show("l3", "sun") },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
