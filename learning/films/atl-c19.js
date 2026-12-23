/* The film of Chapter 19 of The Architecture Atlas: one white horse and two weddings */
(() => {
  const T = window.LabFilm.people({ owner: ["m21", "The horse owner", { style: "short", hair: "#9a948e", moustache: "#8d8681", cloth: "#d0763a", skin: "#a96b3d" }] });
  const horse = (d, id, x, y, s = 1) => d.g(id, x, y, `
    <path d="M-72 -8Q-104 6 -98 58" stroke="#e4ddd0" stroke-width="18" fill="none" stroke-linecap="round"/>
    <g stroke="#e9e4da" stroke-width="15" stroke-linecap="round"><path d="M-52 20L-56 82M-26 26L-22 82M30 26L28 82M52 18L60 82"/></g><g stroke="#8b8378" stroke-width="15" stroke-linecap="round"><path d="M-56 80v4M-22 80v4M28 80v4M60 80v4"/></g>
    <ellipse rx="76" ry="38" fill="#fbf8f1" stroke="#cfc6b6" stroke-width="2.5"/>
    <path d="M36 -18L66 -82Q76 -96 90 -86L118 -56Q122 -40 106 -42L84 -52L74 6Z" fill="#fbf8f1" stroke="#cfc6b6" stroke-width="2.5"/><path d="M70 -92l2 -20l13 17z" fill="#fbf8f1" stroke="#cfc6b6" stroke-width="2"/>
    <path d="M68 -84Q42 -62 34 -18" stroke="#ded5c4" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M84 -74q6 -5 11 0" stroke="#33302c" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${[[66, -92, "#e98ba4"], [54, -76, "#f2b95a"], [45, -60, "#e98ba4"], [39, -44, "#f2b95a"]].map(([a, b, f]) => `<circle cx="${a}" cy="${b}" r="8" fill="${f}"/><circle cx="${a}" cy="${b}" r="3" fill="#a85f2c"/>`).join("")}`, { s });
  const saddle = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-62 14Q-66 -34 -38 -36Q-20 -10 4 -12Q30 -12 44 -44Q66 -40 62 14Q0 34 -62 14Z" fill="#8c3b4a" stroke="#d8dde5" stroke-width="5"/><path d="M-30 16V46" stroke="#b9c2cc" stroke-width="6"/><path d="M-42 46h24l4 14h-32z" fill="#c9d0d9"/>${[[-44, -6], [-20, 6], [6, 8], [32, 4], [48, -18]].map(([a, b]) => `<g fill="#eef1f5"><circle cx="${a}" cy="${b - 6}" r="4"/><circle cx="${a - 5}" cy="${b}" r="4"/><circle cx="${a + 5}" cy="${b}" r="4"/><circle cx="${a}" cy="${b + 6}" r="4"/></g><circle cx="${a}" cy="${b}" r="3" fill="#e0a93a"/>`).join("")}`, { s, c });
  const plan = (d, id, x, y, head = "", s = 1, c = "h") => d.g(id, x, y, `<rect x="-62" y="-58" width="124" height="112" rx="7" fill="#fffdf6" stroke="#b9a98a" stroke-width="3"/>${head ? d.text(0, -34, head, { size: 19, w: 800 }) : ""}<path d="M-42 -10H36M-42 26H36M-14 -10V26M8 -10V26" stroke="#7b8fa6" stroke-width="3"/>${[0, 1, 2, 3].map((k) => `<rect x="${-52 + k * 27}" y="-19" width="22" height="17" rx="3" fill="#8fc1ff"/><rect x="${-52 + k * 27}" y="18" width="22" height="17" rx="3" fill="#ffd54a"/>`).join("")}`, { s, c });
  const groom = (d, x, col) => `${d.person("gr" + x, x, 262, { style: "short", cloth: "#efe6d0", trim: "#d9a62e", moustache: "#1f1b1a", skin: "#b97a4b", s: 1.15 })}<path d="M${x - 40} 169C${x - 44} 112 ${x + 44} 112 ${x + 40} 169Q${x} 152 ${x - 40} 169Z" fill="${col}"/><path d="M${x - 36} 152Q${x} 134 ${x + 36} 148" stroke="#fff5" stroke-width="4" fill="none"/><circle cx="${x}" cy="146" r="6" fill="#f2c94c"/>`;
  const paper = (d, id, x, y) => d.g(id, x, y, `<rect x="-56" y="-32" width="112" height="64" rx="7" fill="#fffdf6"/>${d.text(0, -5, "Chandni", { size: 18, w: 800 })}<path d="M-12 16l8 9l17 -18" stroke="#35a866" stroke-width="6" fill="none"/>`, { c: "h" });
  const stable = (x, y, id, d) => `<g transform="translate(${x} ${y})"><path d="M-32 0L0 -28L32 0Z" fill="#a85f2c"/><rect x="-26" y="0" width="52" height="34" fill="#e9d3b0"/><rect x="-9" y="12" width="18" height="22" fill="#7a4b2a"/></g>${d.g(id, x, y - 44, `<circle r="10" fill="#35c46a"/>`, { c: "h" })}`;

  window.LabFilm.films["atl-c19"] = { title: "One white horse and two weddings", cast: { ...T },
    scenes: [
      { name: "The road", draw: (d) => `<rect width="640" height="400" fill="#3d3566"/><path d="M0 200H640V400H0Z" fill="#8a5a78"/><path d="M0 322H640V400H0Z" fill="#6b5a58"/>
          ${[20, 58].map((y, r) => `<path d="M0 ${y}Q320 ${y + 44} 640 ${y}" stroke="#2a2350" stroke-width="3" fill="none"/>${Array.from({ length: 13 }, (_, k) => `<circle cx="${20 + k * 50}" cy="${y + 4 + 22 * (1 - ((k * 50 - 300) / 320) ** 2)}" r="6" fill="#ffe3a0" class="fl-lamp" style="--d:${(k + r) * 0.3}s"/>`).join("")}`).join("")}
          ${groom(d, 92, "#b83c44")}${groom(d, 548, "#3f62b5")}${horse(d, "ch", 316, 276, 1.05)}
          ${d.title("One white horse", "and two weddings", 112)}${paper(d, "p1", 92, 78)}${paper(d, "p2", 548, 78)}${d.num("g", 320, 130, "300", "guests")}`,
        lines: [
          { say: "One white horse. Two bridegrooms. Three hundred guests. And both families have a promise.", cap: "One white horse. Two bridegrooms. 300 guests. And both families have a promise.", gap: 0.5 },
          { say: "Nobody lied, and nobody was lazy. So what happened?", gap: 0.9, do: (s) => { s.hide("t1", "t2"); s.show("p1", "p2"); } },
        ] },
      { name: "The saddle", draw: (d) => `${d.naksha()}${d.who("owner", 170, 262, 1.3)}${d.who("nachiket", 480, 262, 1.3)}${d.table()}
          ${d.g("env", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => `<g transform="translate(${210 + k * 44} 360)"><rect x="-19" y="-13" width="38" height="26" rx="3" fill="#fff"/><path d="M-19 -13L0 3L19 -13" fill="none" stroke="#9fb3c4" stroke-width="2.5"/></g>`).join(""))}
          ${plan(d, "plan", 322, 206)}${saddle(d, "sad", 320, 312, 1.1, "h")}`,
        lines: [
          { say: "The Monday before, Nachiket is alone in the office. Six clients visit him.", gap: 0.4, do: (s) => s.look("nachiket", 1.15) },
          { say: "He draws something beautiful for the first one, a river office.", gap: 0.5, do: (s) => { s.cam(380, 210, 1.2); s.show("plan"); } },
          { say: "Then comes a man who rents horses for weddings.", gap: 0.4, do: (s) => { s.hide("plan", "env"); s.show("sad"); s.look("owner", 1.25); } },
          { by: "nachiket", say: "What a saddle! Which horse wears it?", gap: 0.6, do: (s) => s.cam(330, 290, 1.4) },
          { by: "owner", say: "That is a sad story.", gap: 0.8, do: (s) => s.cam(220, 250, 1.4) },
        ] },
      { name: "The wish", draw: (d) => `${d.naksha()}<rect x="190" y="20" width="270" height="118" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M240 100L325 80L412 104" stroke="#b9a98a" stroke-width="4" stroke-dasharray="7 6" fill="none"/>${stable(236, 92, "h1", d)}${stable(325, 72, "h2", d)}${stable(414, 92, "h3", d)}
          ${d.who("owner", 130, 262, 1.3)}${d.who("nachiket", 500, 262, 1.3)}${d.table()}${d.cups(300)}
          ${plan(d, "mine", 424, 300, "", 1)}${plan(d, "river", 230, 300, "River", 1)}${plan(d, "horses", 408, 300, "Horses", 1)}`,
        lines: [
          { by: "owner", say: "We've got three stables. When one books a horse, the others must know.", gap: 0.5, do: (s) => { s.show("h1"); s.show("h2", "h3"); } },
          { by: "nachiket", say: "Must know? I have just the right drawing!", gap: 0.7, do: (s) => { s.show("mine"); s.cam(440, 250, 1.25); } },
          { say: "It's the river's drawing. Again.", gap: 0.9, do: (s) => { s.hide("mine"); s.show("river", "horses"); s.cam(320, 270, 1.2); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ lake: [1, 1, "Lake Road"], msg: [2.5, 1, "Messages", "✉️"], town: [4, 1, "Old Town"], l1: [1, 2.3, "Own list"], l2: [4, 2.3, "Own list"] }, ["lake>msg", "msg>town", "lake>l1", "town>l2"], `
          ${d.sign("free", 548, 262, "Chandni: free", { size: 19 })}
          ${d.g("t1", 92, 262, `<rect x="-76" y="-24" width="152" height="48" rx="10" fill="#a9ecc4"/>${d.text(0, 7, "✓ Chandni", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("t2", 548, 314, `<rect x="-76" y="-22" width="152" height="44" rx="10" fill="#a9ecc4"/>${d.text(0, 7, "✓ Chandni", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("stuck", 206, 70, `<rect x="-46" y="-15" width="92" height="30" rx="7" fill="#ffd54a"/>${d.text(0, 6, "Chandni", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.sign("wait", 228, 140, "Waits 11 minutes", { size: 20, fill: "#ffd1a8" })}`),
        lines: [
          { say: "Each stable keeps its own list, and sends messages to the others.", gap: 0.4, do: (s) => { s.go("lake", "msg", { t: "booked" }); s.go("msg", "town", { t: "booked", wait: 1400 }); } },
          { say: "On Thursday, Lake Road promises Chandni. The line is weak, and the message waits.", gap: 0.6, do: (s) => { s.show("t1", "stuck", "wait"); } },
          { say: "In Old Town, the screen still says free. So they promise her, too.", gap: 0.8, do: (s) => { s.show("free", "t2"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.naksha("#f2c79a"), ["nachiket", "lopamudra", "maitreyi", "gargi"], { extra: `
          ${d.num("clk", 244, 90, "20:00", "the wedding")}
          ${d.g("copies", 0, 0, [0, 1, 2, 3, 4, 5].map((k) => `<g opacity=".92">${plan(d, "c" + k, 556 + (k - 3) * 2, 70 + (k - 3) * 2, "", 0.85, "")}</g>`).join(""), { c: "h" })}` }),
        lines: [
          { by: "nachiket", say: "In the end, all stables will know!", gap: 0.5, do: (s) => s.look("nachiket", 1.35) },
          { by: "lopamudra", say: "In the end of what? The wedding is at eight.", gap: 0.8, do: (s) => { s.show("clk"); s.cam(244, 200, 1.3); } },
          { by: "nachiket", say: "We could send a correction!", gap: 0.4, do: (s) => { s.hide("clk"); s.look("nachiket", 1.35); } },
          { by: "maitreyi", say: "The horse won't read it. What did you draw for the others?", gap: 0.8, do: (s) => { s.cam(420, 180, 1.2); s.show("copies"); } },
          { by: "gargi", say: "Six clients, and one drawing. What did you ask them?", gap: 1, do: (s) => { s.hide("copies"); s.look("gargi", 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 14, "Saturday 19:14, five more drawings out"),
        lines: [
          { say: "Now you. The other five clients trust their drawings. What does Nachiket do?", gap: 0.2, ask: [
            { l: "A", t: "Repair the stable first, and correct the other drawings when somebody complains" },
            { l: "B", t: "Ask Gargi to choose all six shapes tonight, because she has seen more systems" },
            { l: "C", t: "Call all six drawings back now. Then collect the facts, and compare three ideas for each" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It's polite, and each time too late. A client who trusts you complains last. C is better: call now, before they build.",
            B: "Her answers would be better. But nobody could check them, or learn from them. C is better: collect the facts, and compare.",
            C: "Good choice! It costs six phone calls, and some pride. And the river's drawing may even be right." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#efd9b4"/><path d="M0 300H640V400H0Z" fill="#c19a63"/><g stroke="#a9835a" stroke-width="10"><path d="M0 44H640M40 44V300M340 44V300"/></g>
          ${horse(d, "ch", 176, 252, 1.2)}<path d="M400 340L420 270M480 340L460 270M410 270H470" stroke="#7a4b2a" stroke-width="10" fill="none" stroke-linecap="round"/>
          ${d.who("owner", 562, 270, 1.15)}
          ${d.g("sadg", 440, 236, saddle(d, "sad", 0, 0, 1.15), { c: "slow" })}
          ${d.sign("yrs", 440, 90, "41 years", { size: 34, fill: "#fff1cf" })}
          ${plan(d, "plan", 440, 140, "", 1)}${d.g("frame", 440, 140, `<rect x="-72" y="-68" width="144" height="132" rx="10" fill="none" stroke="#d9a62e" stroke-width="7"/><rect x="-86" y="34" width="172" height="134" rx="10" fill="none" stroke="#d9a62e" stroke-width="7"/>`, { c: "h" })}
          ${d.rule("First measure the horse.", "Then buy the saddle.")}`,
        lines: [
          { by: "owner", say: "My grandfather bought this saddle first. Then he looked for a horse.", gap: 0.5, do: (s) => { s.move("sadg", -262, -14, 1.7); } },
          { by: "owner", say: "We've been looking for forty-one years.", cap: "We've been looking for 41 years.", gap: 0.9, do: (s) => { s.move("sadg", 0, 0, 1); s.show("yrs"); } },
          { say: "Nachiket did the same. He had the drawing first, and then looked for reasons.", gap: 0.5, do: (s) => { s.hide("yrs"); s.show("plan", "frame"); } },
          { say: "First measure the horse. Then buy the saddle.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ lake: [1, 1, "Lake Road"], town: [2.5, 1, "Old Town"], third: [4, 1, "Stable 3"], l1: [1, 2.3, "Own list"], l2: [2.5, 2.3, "Own list"], l3: [4, 2.3, "Own list"], one: [2.5, 2.7, "One list", "📋", { fill: "#ffd54a", c: "h" }] }, ["lake>l1", "town>l2", "third>l3", "lake>one", "town>one", "third>one"], `
          ${d.then("Before: 9 double promises", "Now: 0", 366)}
          ${d.sign("price", 320, 366, "The price: 40 minutes on paper", { size: 22, fill: "#ffd1a8" })}
          ${d.g("cards", 0, 0, [[170, "Hotels: buy"], [470, "Choir: build nothing"]].map(([x, t]) => `<rect x="${x - 110}" y="340" width="220" height="50" rx="10" fill="#fffdf6"/>${d.text(x, 372, t, { size: 19, w: 800 })}`).join(""), { c: "h" })}`),
        lines: [
          { say: "So he sits beside the stable's phone and listens. One horse needs one place that decides.", gap: 0.5, do: (s) => { s.hide("l1", "l2", "l3"); s.show("one"); } },
          { say: "Two stables ask in the same moment. Exactly one gets a yes.", gap: 0.6, do: (s) => { s.go("lake", "one", { t: "Chandni?" }); s.go("third", "one", { t: "Chandni?" }); s.go("one", "lake", { t: "yes", fill: "#a9ecc4", wait: 1800 }); s.go("one", "third", { t: "taken", fill: "#ffc1b8", wait: 1800 }); } },
          { say: "Before, nine evenings had two promises. Now there are none.", gap: 0.6, do: (s) => { s.show("before", "after"); } },
          { say: "The price: once, the app was away, and all stables wrote on paper.", cap: "The price: once, the app was away for 40 minutes, and all stables wrote on paper.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("price"); } },
          { say: "And the others? The hotels buy a program. The choir builds nothing at all.", gap: 0.8, do: (s) => { s.hide("price"); s.show("cards"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Write down what hurts,", "before you draw a box."], "It depends on what hurts.", "If nothing hurts, build nothing.", `
          <g stroke="#7a4b2a" stroke-width="13" stroke-linecap="round" fill="none"><path d="M54 130V352M54 262H160M160 262V352M54 150H70M54 200H70"/></g><rect x="46" y="252" width="126" height="18" rx="6" fill="#a8743f"/>
          ${d.g("sadg", 112, 150, saddle(d, "sad", 0, 0, 1) + `<circle cx="-34" cy="-6" r="4" fill="#4d5661"/><circle cx="38" cy="-6" r="4" fill="#4d5661"/>`, { c: "slow" })}`),
        lines: [
          { by: "gargi", say: "Write down what hurts, before you draw a box.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "nachiket", say: "It depends on what hurts. If nothing hurts, build nothing.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "tukaram", say: "And the saddle fits, after all. Our old chair! I measured first.", gap: 0.9, do: (s) => { s.move("sadg", 0, 80); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
