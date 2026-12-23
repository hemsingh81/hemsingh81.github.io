/* The film of the Security Case Files, season 4, case 5: two umpires, one match */
(() => {
  const T = window.LabFilm.team;
  const bg = (w, f, y = 250) => `<rect width="640" height="400" fill="${w}"/><path d="M0 ${y}H640V400H0Z" fill="${f}"/>`;
  const arm = (p) => `<path d="${p}" fill="none" stroke="#f4f4ee" stroke-width="15" stroke-linecap="round"/>`;
  const POSE = { up: "M-24 8L-52 -20L-54 -80", wide: "M-24 8L-88 4M24 8L88 4", down: "M-28 8L-48 54M28 8L48 54", both: "M-24 8L-52 -20L-54 -80M24 8L52 -20L54 -80" };
  const ump = (d, id, pose) => `<path d="M-20 60V104M20 60V104" stroke="#3a4250" stroke-width="16"/>${arm(POSE[pose])}${d.person(id, 0, 0, { s: 0.85, cloth: "#f4f4ee", trim: "#b9c2cc", style: "short" })}<path d="M-34 -84Q0 -118 34 -84Z" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-44 -84H44" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`;
  const wicket = (x, y) => `<path d="M${x - 14} ${y}v-70M${x} ${y}v-70M${x + 14} ${y}v-70M${x - 18} ${y - 70}h36" stroke="#c9822f" stroke-width="6" stroke-linecap="round" fill="none"/>`;
  const field = (sky = "#2f3a66") => `${bg(sky, "#6f9a55", 230)}<ellipse cx="320" cy="340" rx="190" ry="40" fill="#c9ad7c"/><path d="M0 230Q160 206 320 230T640 230V240H0Z" fill="#4f7a40"/>`;
  const radio = (x, y, col) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-22" width="26" height="44" rx="5" fill="${col}" stroke="#22262d" stroke-width="3"/><path d="M6 -22v-16" stroke="#22262d" stroke-width="4"/><circle cy="-7" r="6" fill="#22262d"/></g>`;
  const cup = (x, y) => `<path d="M${x} ${y}h18l-3 20h-12z" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M${x + 3} ${y + 5}h12" stroke="#a85f2c" stroke-width="5"/>`;
  const plain = (w = "#2c3a44", f = "#3d4b55") => bg(w, f);
  const greens = Array.from({ length: 44 }, (_, k) => `<circle cx="${45 + (k % 11) * 55}" cy="${134 + Math.floor(k / 11) * 34}" r="7" fill="#35c46a" class="fl-lamp" style="--d:${(k % 7) * 0.3}s"/>`).join("");
  const receipt = (d, id, x, buyer) => d.g(id, x, 184, `<path d="M-100 -96H100V96L80 84L60 96L40 84L20 96L0 84L-20 96L-40 84L-60 96L-80 84L-100 96Z" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/><path d="M-70 -68h140" stroke="#c3c9d1" stroke-width="5"/>${d.g(id + "n", 0, -26, `<rect x="-78" y="-22" width="156" height="34" rx="8" fill="#ffe28a"/>${d.text(0, 2, "Sale No. 1", { size: 23, w: 800 })}`)}${d.text(0, 30, "Sold to", { size: 19 })}${d.text(0, 56, buyer, { size: 22, w: 800 })}`);
  const sys = (d, extra, three) => d.system({ gw: [1, 2, "Gateways", "🚪"], e1: [2.5, 1, "Engine 1", "⚙️"], e2: [2.5, 3, "Engine 2", "⚙️", { c: three ? "" : "h" }], ...(three ? { wt: [3.9, 2, "Witness", "👁️", { fill: "#ffd54a" }] } : { wd: [3.9, 2, "Watchdog", "🐕", { c: "h" }] }) }, three ? ["gw>e1", "e1>e2", "e1>wt", "e2>wt"] : ["gw>e1", "e1>e2", "e1>wd", "e2>wd"], extra);
  const E1 = [320, 70], E2 = [320, 246], W = [533, 158];

  window.LabFilm.films["sc-s4-c5"] = { title: "Two umpires, one match", cast: { ...T },
    scenes: [
      { name: "The match", draw: (d) => `${field()}${d.title("Two umpires,", "one match", 46)}
          <g transform="translate(262 232)">${d.person("bat", 0, 0, { s: 0.7, cloth: "#f4f4ee", style: "cap" })}<path d="M22 30l36 70" stroke="#c9822f" stroke-width="13" stroke-linecap="round"/></g>${wicket(318, 330)}
          <g transform="translate(92 250)">${ump(d, "u1", "up")}</g><g transform="translate(428 250)">${ump(d, "u2", "wide")}</g>
          <g transform="translate(578 264)">${d.person("sc", 0, 0, { s: 0.55, cloth: "#7d5a94", style: "side", glasses: true })}<rect x="-52" y="36" width="104" height="14" rx="4" fill="#7a4b2a"/><path d="M-40 50v50M40 50v50" stroke="#7a4b2a" stroke-width="8"/></g>
          ${d.bubble("out", 100, 122, "Out!", { fill: "#ffd1a8", w: 90 })}${d.bubble("no", 430, 122, "Not out!", { fill: "#dff5e3", w: 112 })}
          ${d.g("book", 566, 334, `<rect x="-48" y="-32" width="96" height="66" rx="5" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/>${d.text(0, -8, "Out", { size: 18, w: 800 })}${d.text(0, 20, "Not out", { size: 18, w: 800 })}`, { c: "h" })}`,
        lines: [{ say: "One umpire says out. The other says not out. And the scorer writes down both.", gap: 0.9, do: (s) => { s.show("out", "no", "book"); } }] },
      { name: "A green evening", draw: (d) => `${plain()}<rect x="24" y="112" width="592" height="130" rx="10" fill="#1d2830"/>${greens}
          ${d.g("team", 0, 0, d.who("kumud", 150, 262, 1.2) + d.who("naveen", 490, 262, 1.2))}${d.table()}
          <rect x="530" y="338" width="44" height="30" rx="5" fill="#a6432f"/><rect x="539" y="344" width="26" height="10" fill="#cde9c0"/>
          <rect x="220" y="340" width="96" height="34" rx="4" fill="#94485f"/>${d.text(268, 363, "Why Book", { size: 16, w: 800, fill: "#fff" })}
          ${d.g("pens", 0, 0, `<path d="M218 320l-16 -62M244 320l14 -62" stroke="#ffd54a" stroke-width="9" stroke-linecap="round"/><path d="M202 258l-3 -11M258 258l3 -11" stroke="#22303c" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.num("acc", 320, 60, "104 million", "accounts")}
          ${d.g("tv", 0, 0, `${bg("#e9d2b8", "#a9805c", 290)}<path d="M150 0H190L175 40H165Z" fill="#7a4b2a"/><path d="M140 40h60l24 36h-108z" fill="#f1cf6a"/><path d="M116 76L60 290H290L224 76Z" fill="#fff4cf" opacity=".5"/><rect x="236" y="150" width="168" height="170" rx="40" fill="#94485f"/>${d.who("shankar", 320, 256, 1.25)}<rect x="240" y="304" width="160" height="56" rx="18" fill="#7b2d52"/>${d.sign("live", 540, 60, "Live", { fill: "#d2452f", ink: "#fff", size: 26, c: "" })}${d.sign("fair", 516, 180, "Fair: 9 times", { fill: "#fffdf6", size: 23 })}`, { c: "h" })}`,
        lines: [
          { say: "It's year four. Tvara has a hundred and four million accounts.", cap: "It's year 4. Tvara has 104 million accounts.", do: (s) => { s.show("acc"); } },
          { by: "kumud", say: "My first night on duty. I brought two pens, in case one stops working.", gap: 0.8, do: (s) => { s.hide("acc"); s.show("pens"); s.cam(210, 260, 1.4); } },
          { say: "Shankar is on television. He talks about his fair exchange.", do: (s) => { s.cam(); s.hide("pens", "team"); s.show("tv"); } },
          { by: "shankar", say: "Fair! Every order, fair and fast!", gap: 0.8, do: (s) => { s.show("fair"); s.cam(350, 200, 1.1); } },
        ] },
      { name: "The puzzle", draw: (d) => `${bg("#d9d3e0", "#a99c95", 320)}${receipt(d, "a", 150, "buyer A")}${receipt(d, "b", 490, "buyer B")}
          ${d.g("why", 320, 200, d.text(0, 20, "?", { size: 80, w: 800, fill: "#5b4a7a" }), { c: "h" })}`,
        lines: [
          { say: "Then two receipts appear with the same number. But they show different sales.", gap: 0.7, do: (s) => { s.cam(320, 195, 1.05); s.on("an", "hop"); s.on("bn", "hop"); } },
          { say: "No machine has crashed. So how can one market have two truths?", gap: 1, do: (s) => { s.cam(); s.show("why"); } },
        ] },
      { name: "How the backup works", draw: (d) => sys(d, `${d.g("copy", 374, 202, d.text(0, 0, "copy", { size: 19, w: 700, fill: "#fff" }), { c: "h" })}${d.sign("clk", 533, 228, "⏱ 1.5 s", { fill: "#fff1cf", size: 22 })}`),
        lines: [
          { say: "Engine one runs the market. Every moment, it says: I'm alive.", cap: "Engine 1 runs the market. Every moment, it says: I'm alive.", do: (s) => { s.show("wd"); s.send([E1, W], { t: "I'm alive", wait: 600, ms: 900 }); s.send([E1, W], { t: "I'm alive", wait: 2200, ms: 900 }); s.send([E1, W], { t: "I'm alive", wait: 3800, ms: 900 }); } },
          { say: "Engine two copies everything. If it's quiet for one and a half seconds, engine two takes over.", cap: "Engine 2 copies everything. If it's quiet for 1.5 seconds, engine 2 takes over.", gap: 0.8, do: (s) => { s.show("e2", "copy", "clk"); s.send([E1, E2], { t: "copy", wait: 700, ms: 900 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => `${plain("#4a5a66", "#5d6b73")}
          ${d.who("kumud", 130, 262, 1.22)}${d.who("naveen", 320, 262, 1.22)}${d.who("hari", 510, 262, 1.22)}${d.table()}${d.cups(215, 405)}
          ${d.g("frame", 530, 62, `<rect x="-74" y="-48" width="148" height="96" rx="8" fill="#bfe0f2" stroke="#22303c" stroke-width="7"/>`)}${d.who("sahana", 530, 76, 0.5)}
          ${d.sign("disk", 300, 64, "Disk: 2.1 seconds frozen", { fill: "#1f2630", ink: "#ffd54a", size: 21 })}
          ${d.g("glass", 440, 340, cup(0, 0), { c: "h" })}`,
        lines: [
          { by: "kumud", say: "Two engines are selling? But engine one was dead!", cap: "Two engines are selling? But Engine 1 was dead!", gap: 0.8, do: (s) => s.cam(300, 215, 1.06) },
          { by: "naveen", say: "It stopped, and two seconds later it went on. Its disk was frozen.", cap: "It stopped, and 2.1 seconds later it went on. Its disk was frozen.", gap: 0.7, do: (s) => { s.cam(320, 205, 1.08); s.show("disk"); } },
          { by: "hari", say: "It didn't die. It only took a nap. And nobody can hear the difference.", gap: 0.9, do: (s) => { s.hide("disk"); s.cam(400, 215, 1.08); s.show("glass"); } },
          { by: "sahana", say: "We tested what happens when it dies. Never what happens when it comes back.", gap: 0.9, do: (s) => s.cam(470, 130, 1.4) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 35, "21:35, and the biggest coin is closed"),
        lines: [
          { say: "Now you. How do you make sure that two engines never sell again?", gap: 0.2, ask: [
            { l: "A", t: "Wait longer before the second engine takes over" }, { l: "B", t: "Let a person decide every time" }, { l: "C", t: "Give each new leader a higher number, and ignore the lower one" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then a longer nap brings the same trouble. C is better: a number for each leader.",
            B: "The team did it that night. But a person needs minutes, not seconds. C is better: a number for each leader.",
            C: "Good choice! The old engine may wake up when it wants. Nobody listens to it any more." } },
        ] },
      { name: "The cause", draw: (d) => `${field("#bfe0f2")}${wicket(320, 330)}
          <rect x="530" y="230" width="86" height="100" rx="10" fill="#7a4b2a"/><g transform="translate(573 250)">${d.person("ref", 0, 0, { s: 0.7, cloth: "#59616d", style: "old", hair: "#d9d9d9", glasses: true })}</g><rect x="524" y="296" width="98" height="20" rx="6" fill="#5f3820"/>
          ${d.g("u1a", 130, 250, ump(d, "u1", "down"))}${d.g("u1b", 130, 250, ump(d, "u1x", "up"), { c: "h" })}
          ${d.g("u2w", 530, 250, d.g("u2a", 0, 0, ump(d, "u2", "down")) + d.g("u2b", 0, 0, ump(d, "u2x", "up"), { c: "h" }), { c: "h slow" })}
          ${d.g("on", 0, 0, radio(198, 270, "#35c46a"))}${d.g("off", 0, 0, radio(198, 270, "#9aa0a8"), { c: "h" })}
          ${d.num("n", 320, 70, "9,640", "sales cancelled")}
          ${d.rule("Quiet doesn't mean dead.", "Give each leader a number.")}`,
        lines: [
          { say: "The first umpire's radio goes quiet. So the referee sends a second one.", gap: 0.5, do: (s) => { s.hide("on"); s.show("off", "u2w"); s.move("u2w", -100, 0); } },
          { say: "Then the radio works again. Nobody told the first one, so he goes on.", gap: 0.6, do: (s) => { s.hide("off", "u1a", "u2a"); s.show("on", "u1b", "u2b"); } },
          { say: "For two seconds, two engines sold the same things. Nine thousand six hundred and forty sales had to be cancelled.", cap: "For 2.1 seconds, two engines sold the same things. 9,640 sales had to be cancelled.", gap: 0.7, do: (s) => { s.show("n"); } },
          { say: "Quiet doesn't mean dead. The old leader must know that he's old.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.sign("b41", 438, 70, "41", { fill: "#ffd1a8", size: 24, c: "" })}${d.sign("b42", 438, 246, "42", { fill: "#a9ecc4", size: 24 })}
          ${d.g("pale", 320, 70, `<rect x="-70" y="-30" width="140" height="62" rx="12" fill="#1d3550" opacity=".65"/>`, { c: "h" })}
          ${d.then("Before: 9,640 cancelled", "Now: 0 double sales", 352)}
          ${d.sign("price", 320, 352, "The price: 0.000036 seconds", { fill: "#fff1cf", size: 22 })}`, true),
        lines: [
          { say: "Now there are three. Two of them must agree on a new leader.", cap: "Now there are 3. 2 of them must agree on a new leader.", gap: 0.6, do: (s) => { s.send([E2, W], { t: "✓", wait: 500, ms: 900 }); s.send([W, E2], { t: "✓", wait: 1700, ms: 900 }); s.show("b42"); } },
          { say: "The old engine wakes up with number forty-one. Everybody knows forty-two, and doesn't listen.", cap: "The old engine wakes up with number 41. Everybody knows 42, and doesn't listen.", gap: 0.7, do: (s) => { s.send([E1, [130, 150]], { t: "41", wait: 500, ms: 1100, stop: true }); s.show("pale"); } },
          { say: "In the test, the engine sleeps for three seconds. There's no double sale.", cap: "In the test, the engine sleeps for 3 seconds. There are 0 double sales.", gap: 0.6, do: (s) => { s.show("before", "after"); } },
          { say: "The price: each answer waits for a second engine. That's a tiny part of a second.", cap: "The price: each answer waits for a second engine. That's 36 millionths of a second.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Test that it can die.", "And that it can come back."], "", "Every leader needs a number.", `
          ${wicket(52, 330)}<g transform="translate(70 215)">${ump(d, "u42", "down")}</g>${d.sign("n42", 70, 236, "42", { fill: "#a9ecc4", c: "" })}
          ${d.g("old", 162, 270, `<path d="M-30 20v90M30 20v90M-30 64h60" stroke="#7a4b2a" stroke-width="8"/>${d.person("o", 0, 0, { s: 0.55, cloth: "#f4f4ee", style: "old", hair: "#a09891" })}${d.sign("n41", 0, 26, "41", { fill: "#ffd1a8", size: 17, c: "" })}${cup(18, 40)}`, { c: "h" })}`),
        lines: [
          { by: "kumud", say: "Test that a machine can die. And test that it can come back.", gap: 0.8, do: (s) => s.show("l1") },
          { say: "Every leader needs a number, and the highest one counts.", gap: 0.8, do: (s) => s.show("l3") },
          { by: "naveen", say: "And the old umpire? He saw the number, and went for tea.", gap: 0.9, do: (s) => { s.show("old"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.02); } },
        ] },
    ] };
})();
