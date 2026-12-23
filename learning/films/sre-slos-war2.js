/* War story film: the river that is shallow on average */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  // A bicycle, drawn from the middle of its wheels; the handlebar with the bell is at the top
  const bicycle = (basket = false) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="-34" cy="0" r="24" stroke="#2b2b33" stroke-width="6"/><circle cx="38" cy="0" r="24" stroke="#2b2b33" stroke-width="6"/><path d="M-34 0L-12 -34L24 -34L2 0ZM-12 -34L2 0M38 0L20 -62" stroke="#d2452f" stroke-width="7"/><path d="M-18 -40h16" stroke="#3a2a20" stroke-width="8"/><path d="M-4 -66Q8 -58 20 -64Q34 -70 46 -62" stroke="#e8eef4" stroke-width="7"/></g><circle cx="34" cy="-74" r="9" fill="#ffd54a" stroke="#8a6a1a" stroke-width="2.5"/>${basket ? `<path d="M42 -56h34l-5 26h-24z" fill="#b98a4c" stroke="#7a5428" stroke-width="3"/><path d="M48 -66Q62 -82 76 -66Q62 -50 48 -66ZM74 -66l12 -9v18z" fill="#8fc1ff"/><circle cx="56" cy="-69" r="2.4" fill="#1d1a19"/>` : ""}`;
  const waves = (x, y, n, col = "#ffffff70") => `<g stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round">${Array.from({ length: n }, (_, k) => `<path d="M${x + k * 74} ${y + (k % 2) * 14}q10 -8 20 0t20 0"/>`).join("")}</g>`;
  const machine = (d, id, x, y, w, h, label, col) => d.g(id, x, y, `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="9" fill="${col}"/><path d="M${-w / 2 + 12} ${-h / 2 + 14}h${w - 24}M${-w / 2 + 12} ${-h / 2 + 28}h${w - 24}" stroke="#0005" stroke-width="5" stroke-linecap="round"/>${d.text(0, h / 2 - 10, label, { size: 19, w: 800, fill: "#fff" })}`, { c: "h" });
  const garland = `<path d="M40 20Q130 80 220 24Q310 80 400 20" stroke="#4f7a55" stroke-width="4" fill="none"/>${Array.from({ length: 17 }, (_, k) => { const t = (k % 8.5) / 8.5, x = 40 + k * 22.5, u = (x - 40) % 180 / 180; return `<circle cx="${x}" cy="${20 + 4 * u * (1 - u) * 30 + 2}" r="8" fill="${["#ffb13d", "#ff6b5e", "#ffd54a"][k % 3]}"/>`; }).join("")}`;
  const laptopIn = (d) => `<rect x="-86" y="-48" width="172" height="28" rx="14" fill="#fff"/><circle cx="-68" cy="-35" r="6" fill="none" stroke="#5b6b7c" stroke-width="3"/><path d="M-64 -31l6 6" stroke="#5b6b7c" stroke-width="3"/>${d.text(8, -28, "Search", { size: 17, w: 600, fill: "#5b6b7c" })}`;
  const spin = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#ffffff30" stroke-width="7"/><path d="M${x} ${y - r}A${r} ${r} 0 1 1 ${x - r} ${y}" fill="none" stroke="#ffd54a" stroke-width="7" stroke-linecap="round"/>`;
  const sys = (d, extra) => d.system({ cust: [1, 2, "Customers", "🧑"], search: [2.4, 2, "Search", "🔎"], mach: [3.85, 2, "New machines"] }, ["cust>search", "search>mach"], extra);
  const bar = [18, 21, 24, 27, 30, 34, 39, 45, 56, 104];

  window.LabFilm.films["sre-slos-war2"] = { title: "This river is shallow, on average", cast: { ...T },
    scenes: [
      { name: "The river", draw: (d) => `<rect width="640" height="400" fill="#f2b279"/><circle cx="540" cy="170" r="44" fill="#ffe3a3"/><path d="M0 200Q140 160 300 196T640 180V400H0Z" fill="#7b8f63"/><path d="M0 222Q200 206 640 220V400H0Z" fill="#4f8fb5"/>${waves(30, 248, 8)}${waves(70, 368, 7)}
          ${d.g("bk", 370, 334, `<g transform="scale(1.9)">${bicycle()}</g>`)}<path d="M250 280q30 -10 60 0t60 0t60 0t60 0t40 0t40 0V400H250Z" fill="#4f8fb5"/>${waves(262, 306, 3)}
          <g transform="translate(430 168)"><ellipse rx="19" ry="12" fill="#6fbf5a"/><circle cx="-9" cy="-12" r="7" fill="#6fbf5a"/><circle cx="9" cy="-12" r="7" fill="#6fbf5a"/><circle cx="-9" cy="-13" r="3" fill="#fff"/><circle cx="9" cy="-13" r="3" fill="#fff"/><circle cx="-9" cy="-13" r="1.5"/><circle cx="9" cy="-13" r="1.5"/><path d="M-9 1q9 7 18 0" stroke="#235c1c" stroke-width="2.5" fill="none"/></g>
          <path d="M0 330Q80 318 150 356L190 400H0Z" fill="#8a6a42"/>
          <path d="M97 262h14v96H97z" fill="#6b4626"/><g transform="translate(104 262)"><rect x="-98" y="-50" width="196" height="86" rx="9" fill="#b98552" stroke="#6b4626" stroke-width="5"/>${d.text(0, -13, "Shallow,", { size: 26, w: 800, fill: "#3b2210" })}${d.text(0, 20, "on average", { size: 26, w: 800, fill: "#3b2210" })}</g>
          <rect x="96" y="12" width="448" height="112" rx="14" fill="#3f4a63"/>${d.title("This river is shallow", "on average", 62)}`,
        lines: [ { say: "The sign says that this river is shallow, on average. Would you walk through it?", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), WHO, { extra: d.kettle() + machine(d, "old", 236, 76, 92, 74, "Old", "#7b7480") + machine(d, "new", 404, 76, 92, 74, "New", "#2f7f9c") + d.g("plate", 0, 0, `<rect x="14" y="62" width="612" height="68" rx="16" fill="#1d2038e6"/>`, { c: "h" }) + d.then("Before: 95 ms", "After: 92 ms", 96) }),
        lines: [
          { by: "raghunandan", say: "A company moved its search to new machines. They measured the average time, before and after.", gap: 0.4, do: (s) => { s.cam(260, 170, 1.15); s.show("old", "new"); } },
          { by: "raghunandan", say: "First ninety-five milliseconds, then ninety-two.", cap: "First 95 ms, then 92 ms.", gap: 0.4, do: (s) => { s.cam(); s.hide("old", "new"); s.show("plate", "before", "after"); } },
          { by: "jyotsna", say: "It's faster! Were there sweets?", gap: 0.8, do: (s) => { s.hide("plate", "before", "after"); s.cam(320, 190, 1.35); } },
        ] },
      { name: "A month later", draw: (d) => `${d.room("#efe6da", "#cdb89d")}
          ${d.g("garland", 0, 0, garland)}
          ${d.sign("ok", 220, 112, "Success", { fill: "#2f8f6b", ink: "#fff", size: 30, c: "" })}
          ${d.person("p1", 92, 266, { style: "plait", cloth: "#7d5a94", bindi: true, s: 1.1 })}${d.person("p2", 556, 266, { style: "curly", cloth: "#3d6f8e", skin: "#a96b3d", s: 1.1 })}
          ${d.table(326)}${d.laptop("lap", 326, 250, laptopIn(d), { s: 1.2 })}
          ${d.g("slow", 326, 262, spin(0, -4, 17) + d.text(0, 36, "7 seconds", { size: 22, w: 800, fill: "#fff" }), { c: "h" })}`,
        lines: [
          { say: "The team is happy. But a month later, the biggest customer notices something. Some searches need seven seconds!", cap: "The team is happy. But a month later, the biggest customer notices something. Some searches need 7 seconds!", gap: 0.8, do: (s) => { s.move("garland", 0, 14); s.cam(320, 220, 1.2); s.show("slow"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => d.g("t" + k, 76 + k * 70, 262 + (k % 2) * 34, `<rect x="-30" y="-15" width="60" height="30" rx="7" fill="#dfe8f5"/>${d.text(0, 6, [88, 95, 90, 91, 86, 93, 97, 96][k] + " ms", { size: 16, w: 700 })}`, { c: "h" })).join("")}
          ${d.sign("avg", 200, 290, "Average: 92 ms", { size: 26 })}${d.sign("seven", 466, 290, "7 seconds", { fill: "#ffd1c4", size: 26 })}`),
        lines: [
          { say: "Customers send their searches. The new machines find the answers.", gap: 0.4, do: (s) => { s.go("cust", "search", { t: "search" }); s.go("search", "mach", { t: "search", wait: 1400 }); s.go("mach", "cust", { t: "answer", fill: "#c9f2d6", wait: 2900, ms: 1600 }); } },
          { say: "All the times go into one number, the average.", gap: 0.4, do: (s) => { [0, 1, 2, 3, 4, 5, 6, 7].forEach((k) => { s.show("t" + k); s.move("t" + k, (200 - 76 - k * 70) * 0.55, 0); s.hide("t" + k); }); s.show("avg"); } },
          { say: "And this number is even a little better. So how can anybody wait seven seconds?", cap: "And this number is even a little better. So how can anybody wait 7 seconds?", gap: 1, do: (s) => s.show("seven") },
        ] },
      { name: "The question", draw: (d) => d.talk(d.stall(), WHO, { extra: d.kettle("kettle", 590, 322) + d.g("deep", 320, 78, `<circle r="64" fill="#cfe8f5"/><path d="M-63 8Q-30 -2 0 8T63 8A64 64 0 0 1 -63 8Z" fill="#4f8fb5"/><path d="M-26 8V-4Q-8 6 4 -2Q20 -12 34 -2" stroke="#2b2b33" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="20" cy="-16" r="9" fill="#ffd54a" stroke="#8a6a1a" stroke-width="2.5"/><circle r="64" fill="none" stroke="#fff" stroke-width="6"/>`, { c: "h" }) + d.bubble("place", 320, 108, "The deep place!", { fill: "#fff1cf" }) }),
        lines: [
          { by: "jyotsna", say: "Maybe the customer's internet is slow?", gap: 0.6, do: (s) => s.cam(320, 190, 1.35) },
          { by: "phoolchand", say: "My father read a sign once. Shallow, on average.", gap: 0.6, do: (s) => { s.cam(460, 220, 1.4); s.move("kettle", -46, -34); } },
          { by: "phoolchand", say: "His bicycle is still in the middle of the river.", gap: 0.9, do: (s) => { s.cam(); s.show("deep"); } },
          { by: "jyotsna", say: "So we must find the deep place!", gap: 0.6, do: (s) => { s.hide("deep"); s.show("place"); s.cam(320, 180, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4d4a6e", "#373453", { sky: "#2b3160" })}${d.table(326, "#6b4c38")}${d.laptop("l", 320, 252, spin(0, 0, 22), { s: 1.1 })}
          ${d.sign("q", 320, 106, ["Average: 92 ms.", "One customer: 7 seconds."], { size: 28, c: "" })}`,
        lines: [
          { say: "Now you. The average is good, but your biggest customer waits. What do you do?", gap: 0.2, ask: [ { l: "A", t: "Trust the average" }, { l: "B", t: "Look at the slowest searches" }, { l: "C", t: "Buy even more machines" } ] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The number is right. But nobody feels an average. Your biggest customer still waits, and maybe goes away. B is better: look at the slowest searches too.",
            B: "Good choice! Put all searches in a row, from fast to slow. The deep place is at the end.",
            C: "Perhaps that helps, perhaps it doesn't. You don't know yet which searches are slow. B is better: look at the slowest searches first." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f4d3a8"/><path d="M0 150H640V400H0Z" fill="#6b4a32"/><path d="M36 150H604L590 180H470V196H420L400 180H36Z" fill="#8fd0ee"/><path d="M410 176H590V244Q500 276 410 244Z" fill="#245a85"/>
          ${d.g("sink", 0, 0, `<path d="M420 240H580V292Q500 330 420 292Z" fill="#173d5e"/>`, { c: "h" })}
          ${d.g("bk", 500, 236, `<g transform="scale(.9)">${bicycle()}</g>`)}
          ${d.sign("one", 500, 114, "1 of 100", { size: 27 })}${d.sign("most", 220, 114, "99 of 100: faster", { fill: "#c9f2d6", size: 26 })}
          ${d.then("Before: 600 ms", "After: 7 seconds", 362).replace(/#[a-f0-9]{3,6}(?=[^#]*>Before: 600)/i, "#c9f2d4").replace(/#[a-f0-9]{3,6}(?=[^#]*>After: 7)/i, "#ffc9bd")}
          ${d.rule("An average is one number for everybody.", "Nobody has to live in the average.").replace(/font-size="30"/g, 'font-size="27"')}`,
        lines: [
          { say: "One search of a hundred used difficult filters. Mostly the largest customers did that.", cap: "1% of the searches used difficult filters. Mostly the largest customers did that.", gap: 0.5, do: (s) => { s.show("one"); s.cam(440, 200, 1.2); } },
          { say: "These went from six hundred milliseconds to seven seconds.", cap: "These went from 600 ms to 7 seconds.", gap: 0.5, do: (s) => { s.cam(); s.show("sink", "before", "after"); s.move("bk", 0, 52); } },
          { say: "All the others became faster. So the average looked fine.", gap: 0.5, do: (s) => { s.hide("one"); s.show("most"); s.cam(230, 170, 1.3); } },
          { say: "An average is one number for everybody. Nobody has to live in the average.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${bar.map((h, k) => `<rect x="${110 + k * 44}" y="${350 - h}" width="30" height="${h}" rx="6" fill="${k > 7 ? "#ffb08a" : "#8fc1ff"}"/>`).join("")}
          ${d.text(125, 376, "fast", { size: 18, fill: "#fff" })}${d.text(521, 376, "slow", { size: 18, fill: "#fff" })}
          ${[["p50", 301, 316], ["p90", 477, 294], ["p99", 521, 246]].map(([t, x, y], k) => d.g("f" + k, x, y, `<path d="M0 0V-44" stroke="#fff" stroke-width="3"/><path d="M0 -46h48v24H0z" fill="#ffd54a"/>${d.text(24, -28, t, { size: 17, w: 800 })}`, { c: "h" })).join("")}
          ${d.g("line", 0, 0, `<path d="M96 302H560" stroke="#a9ecc4" stroke-width="4" stroke-dasharray="10 8"/>${d.text(170, 288, "Quick enough", { size: 20, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("price", 200, 214, "The price: more numbers", { fill: "#ffe0c2", size: 21 })}`),
        lines: [
          { say: "Now they look at the whole row, before and after each move. The middle, and the slow end.", cap: "Now they look at the whole row, before and after each move: p50, p90 and p99.", gap: 0.5, do: (s) => s.show("f0", "f1", "f2") },
          { say: "And they count how many searches are quick enough, for each group of customers. The price: more numbers to read.", gap: 0.8, do: (s) => { s.show("line"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Don't ask only for", "the average."], "Look at the slow end.", "And ask who is standing there.", `
          ${d.g("bk", 100, 322, `<g transform="scale(.95)">${bicycle(true)}</g>`)}
          <path d="M16 282q22 -10 44 0t44 0t44 0t44 0V356H16Z" fill="#4f8fb5"/>${waves(34, 304, 2)}`),
        lines: [
          { by: "raghunandan", say: "Don't ask only for the average.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Look at the slow end. And ask who is standing there.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "And if somebody finds a bicycle, it's ours!", gap: 0.8, do: (s) => { s.move("bk", 0, -58); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
