/* Daily case study 3 for architects: one new knife, one rule */
(() => {
  const T = window.LabFilm.people({
    architect: ["w83", "The architect", { style: "long", hair: "#211a18", bindi: 1, cloth: "#2f7f7c", skin: "#b97a4b" }],
    engineer: ["m88", "The engineer", { style: "curly", hair: "#221b19", glasses: 1, cloth: "#b0812f", skin: "#a96b3d" }],
    manager: ["w87", "The delivery manager", { style: "bob", hair: "#4a413d", glasses: 1, cloth: "#94485f", skin: "#c58a5a" }],
    sponsor: ["m87", "The sponsor", { style: "side", hair: "#7a736e", moustache: "#7a736e", cloth: "#46698a", skin: "#b97a4b" }],
    careful: ["w87", "The careful engineer"], client: ["m91", "The client"] });
  T.careful.voice = "af_aoede";                         // not the voice of the manager
  const room = (d, o = {}) => d.room("#efe8d8", "#c9b48f", o);
  // the knife lies flat; blade to the left, blue handle to the right
  const knife = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M20 -16H-70Q-108 -8 -118 14Q-60 22 20 12Z" fill="#e4ebf2" stroke="#8a96a3" stroke-width="3"/><path d="M-96 10Q-50 14 16 6" stroke="#fff" stroke-width="3" fill="none"/><rect x="18" y="-18" width="96" height="32" rx="12" fill="#2f6fd0"/><circle cx="42" cy="-2" r="4" fill="#dfe8f5"/><circle cx="92" cy="-2" r="4" fill="#dfe8f5"/>`, { s, c });
  const tomato = (x, y, r = 24) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#d9402f"/><path d="M${x} ${y - r}l-10 -5l10 2l2 -10l3 10l10 -3l-9 8z" fill="#4f8a3a"/>`;
  const half = (x, y, r = 22) => `<path d="M${x} ${y - r}A${r} ${r} 0 0 0 ${x} ${y + r}Z" fill="#d9402f"/><path d="M${x} ${y - r + 7}a${r - 8} ${r - 8} 0 0 0 0 ${2 * r - 14}Z" fill="#f59a85"/>`;
  const slice = (x, y) => `<circle cx="${x}" cy="${y}" r="16" fill="#d9402f"/><circle cx="${x}" cy="${y}" r="10" fill="#f59a85"/>`;
  const bread = (x, y) => `<path d="M${x - 40} ${y + 20}V${y - 6}Q${x - 46} ${y - 30} ${x} ${y - 30}Q${x + 46} ${y - 30} ${x + 40} ${y - 6}V${y + 20}Z" fill="#d99a4e" stroke="#a8692a" stroke-width="3"/>`;
  const mail = (x, y, w = 60) => `<rect x="${x - w / 2}" y="${y - 18}" width="${w}" height="36" rx="3" fill="#fffdf6" stroke="#8a7a62" stroke-width="2"/><path d="M${x - w / 2} ${y - 18}L${x} ${y + 3}L${x + w / 2} ${y - 18}" fill="none" stroke="#8a7a62" stroke-width="2"/>`;
  const board = (d, id, x, y, inner = "", c = "") => d.g(id, x, y, `<rect x="-86" y="-40" width="172" height="80" rx="16" fill="#d8a566" stroke="#8a5a35" stroke-width="4"/><circle cx="70" cy="-22" r="7" fill="#8a5a35"/><path d="M-70 -20h90M-60 22h110" stroke="#8a5a3540" stroke-width="4"/>${inner}`, { c });
  const clientPic = (d, id, x, y, c = "h") => d.g(id, x, y, `<clipPath id="pic-${id}"><circle r="56"/></clipPath><circle r="61" fill="#fff"/><circle r="56" fill="#cfe4ee"/><g clip-path="url(#pic-${id})">${d.who("client", 0, 42, 0.68)}</g>`, { c });
  const door = (d, id, x, t) => d.g(id, x, 0, `<rect x="-62" y="100" width="124" height="220" rx="8" fill="#a8743f" stroke="#7a4b2a" stroke-width="7"/><circle cx="40" cy="220" r="7" fill="#f1cf6a"/><rect x="-48" y="118" width="96" height="34" rx="6" fill="#fffdf6"/>${d.text(0, 142, t, { size: 20, w: 800 })}`);
  const mini = (x, y, col, hair = "#221b19") => `<g transform="translate(${x} ${y})"><path d="M-22 44C-22 8 -10 0 0 0S22 8 22 44Z" fill="${col}"/><circle cy="-14" r="17" fill="#b97a4b"/><path d="M-17 -17C-16 -38 16 -38 17 -17C6 -27 -6 -27 -17 -17Z" fill="${hair}"/><circle cx="-6" cy="-14" r="2.4" fill="#221b19"/><circle cx="6" cy="-14" r="2.4" fill="#221b19"/><path d="M-5 -6q5 4 10 0" stroke="#6b2a22" stroke-width="2" fill="none"/></g>`;
  const round = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="90" ry="26" fill="#a8743f"/><path d="M${x} ${y + 22}v60M${x - 34} ${y + 82}h68" stroke="#7a4b2a" stroke-width="10" stroke-linecap="round"/>`;
  const stand = (d, id, x, y, lines, extra = "") => d.g(id, x, y, `<path d="M-60 140L0 80L60 140M0 80V150" stroke="#7a4b2a" stroke-width="8" fill="none" stroke-linecap="round"/><rect x="-124" y="-140" width="248" height="240" rx="10" fill="#fffdf6" stroke="#c9b48f" stroke-width="3"/>${d.text(0, -100, "Our rules", { size: 28, w: 800 })}<path d="M-100 -82H100" stroke="#c9b48f" stroke-width="3"/>${lines.map((t, k) => d.g("ln" + k, 0, -44 + k * 40, d.text(0, 0, t, { size: 21, w: 700 }), { c: "h" })).join("")}${extra}`);
  const kitchen = (d, o) => `${room(d, o)}${d.table(300)}`;

  window.LabFilm.films["daily-case-studies-architect-case3"] = { title: "One new knife, one rule", cast: { ...T },
    scenes: [
      { name: "The new knife", draw: (d) => `${kitchen(d)}
          <path d="M180 322H470L494 362H156Z" fill="#f4efe4"/>${knife(d, "knife", 326, 334, 1.35)}
          <g transform="translate(398 330)"><path d="M0 0C-36 -40 -48 8 0 0C48 8 36 -40 0 0L-18 34M0 0L18 34" stroke="#e5484d" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
          ${tomato(62, 338, 26)}${tomato(116, 352, 22)}${bread(560, 344)}
          ${d.text(240, 90, "One new knife,", { size: 42, w: 800, fill: "#2f5d8c", id: "t1" })}${d.text(240, 140, "one rule", { size: 42, w: 800, fill: "#b23a2a", id: "t2" })}`,
        lines: [{ say: "There's a new knife in the office kitchen. And everybody has an opinion.", gap: 0.8 }] },
      { name: "The kitchen", draw: (d) => `${kitchen(d, { sky: "" })}
          ${board(d, "board", 320, 50)}
          ${d.who("engineer", 110, 252, 1.15)}${d.who("careful", 320, 252, 1.15)}${d.who("architect", 530, 252, 1.15)}${d.table(300)}
          ${d.g("arms", 320, 278, `<path d="M-64 -4Q-10 30 46 -2M64 -4Q10 30 -46 -2" stroke="#7d5a94" stroke-width="19" fill="none" stroke-linecap="round"/><circle cx="46" cy="-2" r="10" fill="#b97a4b"/><circle cx="-46" cy="-2" r="10" fill="#b97a4b"/>`, { c: "h" })}
          ${d.g("whole", 0, 0, bread(70, 340) + tomato(158, 345) + mail(232, 348))}
          ${d.g("halves", 0, 0, `<g transform="translate(-10 0)"><path d="M30 360V334Q24 310 64 310V360Z" fill="#d99a4e" stroke="#a8692a" stroke-width="3"/></g><path d="M84 310Q122 310 116 334V360H84Z" fill="#d99a4e" stroke="#a8692a" stroke-width="3"/>${half(152, 345)}<g transform="translate(342 0) scale(-1 1)">${half(168, 345)}</g>${mail(220, 348, 28)}${mail(266, 352, 28)}`, { c: "h" })}
          ${mail(322, 376)}${knife(d, "knife", 368, 334, 0.6)}
          ${d.g("ai", 405, 333, `<rect x="-20" y="-14" width="40" height="27" rx="6" fill="#fff"/>${d.text(0, 7, "AI", { size: 19, w: 800, fill: "#2f6fd0" })}`, { c: "h" })}
          ${d.g("phone", 548, 348, `<g class="slow"><rect x="-22" y="-38" width="44" height="76" rx="8" fill="#23282f"/><rect x="-16" y="-30" width="32" height="56" rx="3" fill="#46586a"/></g>`)}
          ${d.g("ring", 548, 348, `<rect x="-22" y="-38" width="44" height="76" rx="8" fill="#23282f"/><rect x="-16" y="-30" width="32" height="56" rx="3" fill="#aef0c0"/><path d="M-32 -24q-12 22 0 44M32 -24q12 22 0 44" stroke="#35a85a" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h slow" })}
          ${clientPic(d, "pic", 140, 66)}`,
        lines: [
          { by: "engineer", say: "This knife is great! I cut the bread, the tomatoes, and the post.", gap: 0.6, do: (s) => { s.cam(180, 270, 1.4); s.hide("whole"); s.show("halves"); } },
          { by: "careful", say: "And who looks at your fingers?", gap: 0.8, do: (s) => { s.cam(320, 220, 1.5); s.show("arms"); } },
          { say: "The new knife is AI that helps to write code. Some teams use it already. Others say no.", gap: 0.4, do: (s) => { s.cam(); s.show("ai"); } },
          { say: "Then a worried client calls.", gap: 0.5, do: (s) => { s.hide("phone", "arms"); s.show("ring"); s.move("ring", -26, -96); } },
          { by: "client", say: "Is AI writing our code?", gap: 0.8, do: (s) => { s.show("pic"); s.cam(); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d, { sky: "" })}
          ${door(d, "d1", 96, "Team 1")}${door(d, "d2", 544, "Team 2")}
          ${d.phone("ph", 320, 226, d.text(0, -26, "Client", { size: 20, w: 800 }) + d.text(0, 24, "📞", { size: 38 }))}
          ${d.sign("yes", 96, 62, "Yes", { fill: "#cdeed3", size: 30 })}${d.sign("no", 544, 62, "No", { fill: "#ffd9cf", size: 30 })}
          ${d.g("q", 320, 60, d.text(0, 34, "?", { size: 100, w: 800, fill: "#c2572b" }), { c: "h" })}`,
        lines: [
          { say: "One team would say yes. Another team would say no. And there are no shared rules.", gap: 0.5, do: (s) => s.show("yes", "no") },
          { say: "It's a fair question. So what's the honest answer?", gap: 1, do: (s) => { s.hide("yes", "no"); s.show("q"); } },
        ] },
      { name: "Three groups", draw: (d) => `${room(d, { sky: "" })}
          ${d.g("g1", 0, 0, mini(70, 226, "#46698a") + mini(120, 214, "#b0812f") + mini(170, 226, "#94485f") + round(120, 272) + knife(d, "k", 124, 268, 0.55), { c: "h" })}
          ${d.g("g2", 0, 0, mini(270, 226, "#2f7f7c") + mini(320, 214, "#7d5a94", "#4a413d") + mini(370, 226, "#4f7a55") + round(320, 272), { c: "h" })}
          ${d.g("g3", 0, 0, mini(470, 226, "#a6583c") + mini(570, 226, "#5c6f9e") + mini(520, 214, "#8a5b3f", "#7a736e") + round(520, 272) + `<g transform="translate(520 240)"><rect x="-40" y="-30" width="80" height="52" rx="3" fill="#eeeae0" stroke="#8a7a62" stroke-width="2"/><path d="M0 -30V22M-32 -18h24M-32 -6h24M-32 6h24M8 -18h24M8 -6h24M8 6h24" stroke="#8a7a62" stroke-width="3"/></g>`, { c: "h" })}
          ${d.sign("s1", 120, 142, "Love it", { fill: "#cdeed3", size: 24 })}${d.sign("s2", 320, 142, "Worry", { fill: "#ffe2a8", size: 24 })}${d.sign("s3", 520, 142, "Not tried", { size: 24 })}
          ${d.sign("five", 320, 60, "5 projects, 3 groups", { size: 26 })}`,
        lines: [
          { say: "First, the architect asks five projects. She finds three groups.", cap: "First, the architect asks 5 projects. She finds 3 groups.", gap: 0.5, do: (s) => s.show("g1", "g2", "g3", "five") },
          { say: "The first group loves the tool. Sometimes they forget the check.", gap: 0.5, do: (s) => { s.hide("five"); s.show("s1"); s.cam(160, 220, 1.6); } },
          { say: "The second group worries about quality, security and their jobs.", gap: 0.5, do: (s) => { s.hide("s1"); s.show("s2"); s.cam(320, 220, 1.6); } },
          { say: "The third group hasn't tried it.", gap: 0.6, do: (s) => { s.hide("s2"); s.show("s3"); s.cam(480, 220, 1.6); } },
        ] },
      { name: "The team talks", draw: (d) => `${room(d, { sky: "" })}
          ${d.who("engineer", 92, 262, 1.1)}${d.who("manager", 244, 262, 1.1)}${d.who("careful", 396, 262, 1.1, { tired: true })}${d.who("architect", 548, 262, 1.1)}${d.table()}
          <path d="M250 344H390L406 384H234Z" fill="#f4efe4"/>${knife(d, "knife", 320, 362, 0.65)}
          ${d.g("box", 176, 356, `<rect x="-40" y="-24" width="80" height="50" rx="6" fill="#7a4b2a"/><rect x="-40" y="-24" width="80" height="14" rx="6" fill="#96643c"/><path d="M-9 -4v-8a9 9 0 0 1 18 0v8" stroke="#c9c9c9" stroke-width="5" fill="none"/><rect x="-13" y="-6" width="26" height="20" rx="3" fill="#f1cf6a"/>`, { c: "h" })}
          ${d.g("page", 560, 352, `<rect x="-36" y="-42" width="72" height="84" rx="5" fill="#fff" stroke="#8a7a62" stroke-width="3"/>`, { c: "h slow" })}`,
        lines: [
          { by: "engineer", say: "Give it to everybody, today!", gap: 0.5, do: (s) => s.cam(130, 230, 1.45) },
          { by: "manager", say: "Or we lock it away. Then nothing can happen.", gap: 0.6, do: (s) => { s.show("box"); s.cam(236, 270, 1.4); } },
          { by: "careful", say: "Nobody asks me. I only see problems.", gap: 0.8, do: (s) => s.cam(400, 230, 1.55) },
          { by: "architect", say: "Then who should write the rules?", gap: 1, do: (s) => { s.hide("box"); s.cam(); s.show("page"); s.move("page", -164, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 0, "11:00, and the page is still empty"),
        lines: [
          { say: "Now you. Three groups, one new tool, and an empty page. Who writes the rules?", gap: 0.2, ask: [
            { l: "A", t: "The careful engineer, with a fan of the tool and a security person" },
            { l: "B", t: "The biggest fans. They know the tool best" },
            { l: "C", t: "The boss. One order for all teams" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! She sees risks that the others miss. And now the rules are hers too.",
            B: "They know it well. But they miss risks that careful people see. A is better: the careful engineer writes with them.",
            C: "An order is quick. But it doesn't take away the worries. A is better: the careful engineer writes them, together with two others." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d, { sky: "" })}
          <g transform="translate(470 100)"><circle cy="-32" r="6" fill="#7a4b2a"/><path d="M0 -32V6q0 16 -14 14" stroke="#7a4b2a" stroke-width="7" fill="none" stroke-linecap="round"/>${d.g("tag", 0, 54, `<rect x="-42" y="-18" width="84" height="34" rx="6" fill="#fffdf6" stroke="#8a7a62" stroke-width="2"/>${d.text(0, 6, "Rules", { size: 19, w: 800 })}`)}</g>
          ${d.g("cp", 0, 0, d.who("careful", 110, 240, 1.15), { c: "h" })}${d.table(300)}
          ${d.g("bd", 270, 100, `<g class="slow">${board(d, "b", 0, 0)}</g>`)}
          ${d.g("bd2", 270, 100, board(d, "b2", 0, 0), { c: "h slow" })}
          ${tomato(300, 338)}${knife(d, "knife", 436, 340, 0.8)}
          ${d.g("rev", 222, 340, d.text(0, 8, "Review", { size: 19, w: 800, fill: "#3b2210" }), { c: "h" })}
          ${d.g("ai", 100, 250, `<rect x="-52" y="-32" width="104" height="64" rx="6" fill="#cfe4ff" stroke="#2f6fd0" stroke-width="3"/>${d.text(0, 7, "AI code", { size: 20, w: 800 })}`, { c: "h slow" })}
          ${d.g("our", 540, 250, `<rect x="-58" y="-32" width="116" height="64" rx="6" fill="#fffdf6" stroke="#8a7a62" stroke-width="3"/>${d.text(0, 7, "Our code", { size: 20, w: 800 })}`, { c: "h slow" })}
          ${d.rule("A new tool.", "The same check.")}`,
        lines: [
          { say: "The knife was never the problem. It had no rule.", gap: 0.6, do: (s) => s.cam(430, 204, 1.3) },
          { by: "careful", say: "Cut what you like. But always on the board.", gap: 0.6, do: (s) => { s.cam(); s.hide("bd"); s.show("cp", "bd2"); s.move("bd2", 0, 240); s.move("cp", 40, 0); } },
          { say: "The board is our review. Code from AI gets the same check as all other code.", gap: 0.5, do: (s) => { s.show("rev", "ai", "our"); s.move("ai", 110, 0); s.move("our", -170, 0); } },
          { say: "A new tool. The same check.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${room(d, { sky: "" })}
          ${d.g("arch", 0, 0, d.who("architect", 90, 262, 1.15))}${d.table(348)}
          ${stand(d, "stand", 320, 196, ["Same review", "No client secrets", "Tell the client", "Check rare cases"])}
          ${d.g("ph", 164, 318, `<rect x="-18" y="-30" width="36" height="60" rx="7" fill="#23282f"/><rect x="-13" y="-23" width="26" height="44" rx="3" fill="#cfe4ff"/>`, { c: "h" })}
          ${clientPic(d, "pic", 544, 96)}
          ${d.g("copy", 370, 190, `<rect x="-32" y="-42" width="64" height="84" rx="5" fill="#fffdf6" stroke="#8a7a62" stroke-width="3"/><path d="M-20 -24h40M-20 -8h40M-20 8h40M-20 24h28" stroke="#0005" stroke-width="3"/>`, { c: "h slow" })}
          ${d.g("two", 0, 0, `${round(170, 250)}${round(470, 250)}${board(d, "t1", 170, 236)}${board(d, "t2", 470, 236)}${knife(d, "n1", 176, 232, 0.55)}${knife(d, "n2", 434, 232, 0.45)}${tomato(130, 244, 14)}${tomato(518, 244, 8)}<circle cx="518" cy="244" r="34" fill="#dff1ff66" stroke="#46586a" stroke-width="7"/><path d="M540 270l30 34" stroke="#7a4b2a" stroke-width="12" stroke-linecap="round"/>${d.text(320, 110, "2 projects, 6 weeks", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.sign("price", 540, 240, ["The price:", "time to check"], { fill: "#ffe2a8", size: 19 })}
          ${d.g("loose", 170, 240, [-70, 0, 70].map((x, k) => `<g transform="translate(${x} 0) rotate(${(k - 1) * 14})"><rect x="-28" y="-36" width="56" height="72" rx="5" fill="#fffdf6" stroke="#8a7a62" stroke-width="2"/>${d.text(0, 14, "?", { size: 40, w: 800, fill: "#c2572b" })}</g>`).join(""), { c: "h" })}
          ${d.g("one", 470, 150, `<rect x="-46" y="-60" width="92" height="120" rx="6" fill="#fffdf6" stroke="#35a85a" stroke-width="4"/><path d="M-28 -34h56M-28 -14h56M-28 6h56M-28 26h40" stroke="#0005" stroke-width="4"/>`, { c: "h" })}
          ${d.sign("before", 170, 140, "Before: no shared rules", { fill: "#ffd9cf", size: 20 })}${d.sign("after", 470, 250, "Now: one page for all", { fill: "#cdeed3", size: 20 })}`,
        lines: [
          { say: "The rules fit on one page. No client secrets go into the tool. And clients hear how we use it.", gap: 0.5, do: (s) => s.show("ln0", "ln1", "ln2") },
          { by: "architect", say: "AI helps us with simple code and tests. An engineer checks every line.", gap: 0.5, do: (s) => s.show("ph", "pic") },
          { by: "client", say: "Good. Can our teams have your page too?", gap: 0.8, do: (s) => { s.show("copy"); s.move("copy", 164, 14); } },
          { say: "Two projects try it for six weeks. One sees that tests from AI often miss rare cases.", cap: "2 projects try it for 6 weeks. One sees that tests from AI often miss rare cases.", gap: 0.5, do: (s) => { s.hide("stand", "arch", "ph", "pic", "copy"); s.show("two"); } },
          { say: "So the page gets one more rule. The price: a good check still takes time.", gap: 0.6, do: (s) => { s.hide("two"); s.show("stand", "ln0", "ln1", "ln2", "ln3", "price"); } },
          { say: "After three months, most projects use the tool. They saw that it works.", gap: 0.8, do: (s) => { s.hide("stand", "price"); s.show("before", "after", "loose", "one"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Try it on Monday", ["Let the careful person", "write the rules."], "Safety rules start on day one.", "The post? With your hands.", `
          ${board(d, "b", 104, 268)}${knife(d, "k", 108, 250, 0.6)}${slice(52, 290)}${slice(84, 290)}${slice(116, 290)}${slice(148, 290)}
          ${d.g("shut", 104, 150, `<g transform="scale(1.8)">${mail(0, 0)}</g>`)}
          ${d.g("open", 104, 150, `<path d="M-54 -32L0 -76L54 -32Z" fill="#e8dfcc" stroke="#8a7a62" stroke-width="3"/><rect x="-42" y="-66" width="84" height="70" rx="3" fill="#fff" stroke="#8a7a62" stroke-width="2"/><path d="M-28 -48h56M-28 -34h56" stroke="#0005" stroke-width="3"/><path d="M-54 -32L0 6L54 -32V32H-54Z" fill="#fffdf6" stroke="#8a7a62" stroke-width="3"/>`, { c: "h" })}`),
        lines: [
          { by: "architect", say: "Let the careful person write the rules.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Good results convince people better than orders. But safety rules start on day one.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "engineer", say: "And from now on, I open the post with my hands.", gap: 0.8, do: (s) => { s.show("l3", "open"); s.hide("shut"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
