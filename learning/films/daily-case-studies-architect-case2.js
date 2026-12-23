/* Daily case study 2 for architects: the tea that got cold */
(() => {
  const T = window.LabFilm.people({
    architect: ["w83", "The architect", { style: "long", hair: "#211a18", bindi: 1, cloth: "#2f7f7c", skin: "#b97a4b" }],
    engineer: ["m88", "The engineer", { style: "curly", hair: "#221b19", glasses: 1, cloth: "#b0812f", skin: "#a96b3d" }],
    manager: ["w87", "The delivery manager", { style: "bob", hair: "#4a413d", glasses: 1, cloth: "#94485f", skin: "#c58a5a" }],
    sponsor: ["m87", "The sponsor", { style: "side", hair: "#7a736e", moustache: "#7a736e", cloth: "#46698a", skin: "#b97a4b" }],
    director: ["m90", "The IT director"], clinical: ["w86", "The clinical manager"] });
  T.clinical.voice = "af_aoede";                        // not the voice of the storyteller
  const room = (d, o = {}) => d.room("#efe8d8", "#c9b48f", o);
  const cup = (d, id, x, y, s = 1) => d.g(id, x, y, `<ellipse cy="34" rx="46" ry="8" fill="#fff" stroke="#c9bda8" stroke-width="2"/><path d="M26 -14C52 -18 52 18 24 18" stroke="#3f74a8" stroke-width="8" fill="none"/><path d="M-32 -26H32L26 24Q24 34 12 34H-12Q-24 34 -26 24Z" fill="#4f8ac0"/><ellipse cy="-26" rx="32" ry="7" fill="#a85f2c" stroke="#fff" stroke-width="3"/>`, { s });
  const steam = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<g stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".95"><path d="M-14 0q-12 -16 0 -30t0 -30M4 -4q-12 -18 0 -34t0 -32M22 0q-12 -16 0 -30t0 -30"/></g>`, { s, c });
  const boxes = (d, id, c = "h") => d.g(id, 0, 0, [0, 1, 2].map((k) => { const x = 74 + k * 96; return `<rect x="${x - 34}" y="70" width="68" height="46" fill="#c06a9a"/><rect x="${x - 34}" y="70" width="68" height="10" fill="#4a2038"/><rect x="${x - 6}" y="80" width="12" height="36" fill="#ffd54a"/>`; }).join(""), { c });
  const lid = (x) => `<rect x="${x - 40}" y="56" width="80" height="16" rx="4" fill="#d985b4"/><path d="M${x} 56c-18 -22 -30 0 0 0c30 0 18 -22 0 0" stroke="#ffd54a" stroke-width="5" fill="none"/>`;
  const card = (d, id, x, y, t, c = "h") => d.g(id, x, y, `<rect x="-88" y="-28" width="176" height="56" rx="10" fill="#fffdf6" stroke="#c9b48f" stroke-width="3"/>${d.text(0, 7, t, { size: 19, w: 800 })}`, { c });
  const days = (d) => ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((t, k) => { const x = 176 + k * 90; return `<rect x="${x}" y="70" width="84" height="150" rx="8" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/><rect x="${x}" y="70" width="84" height="34" rx="8" fill="#c8605a"/>${d.text(x + 42, 93, t, { size: 15.5, w: 800, fill: "#fff" })}`; }).join("");
  const papers = (n, x, y) => Array.from({ length: n }, (_, k) => `<rect x="${x + (k % 3) * 4}" y="${y - k * 9}" width="84" height="8" rx="2" fill="#fffdf6" stroke="#b9a88a"/>`).join("");
  const clock = (d, id, x, y, label, green) => d.g(id, x, y, `<circle r="62" fill="#fffaf0" stroke="#7a4b2a" stroke-width="7"/>${green ? `<path d="M0 0V-55A55 55 0 0 1 44.5 32.3Z" fill="#7fd694"/>` : `<circle r="55" fill="#c9c9c9"/>`}<path d="M0 0V-42M0 0L28 14" stroke="#333" stroke-width="5" stroke-linecap="round"/><circle r="6" fill="#c0392b"/><rect x="-106" y="-118" width="212" height="38" rx="9" fill="${green ? "#cdeed3" : "#e2e2e2"}"/>${d.text(0, -93, label, { size: 18, w: 800 })}`, { c: "h" });

  window.LabFilm.films["daily-case-studies-architect-case2"] = { title: "The tea that got cold", cast: { ...T },
    scenes: [
      { name: "The cup", draw: (d) => `${room(d)}${d.table(316)}
          ${cup(d, "cup", 320, 250, 2.3)}${steam(d, "steam", 312, 182, 1.2)}
          ${d.text(190, 58, "The tea", { size: 42, w: 800, fill: "#2f5d8c", id: "t1" })}${d.text(190, 106, "that got cold", { size: 42, w: 800, fill: "#a8521f", id: "t2" })}`,
        lines: [{ say: "This is a cup of tea. It'll show you how much a man trusts you.", gap: 0.8, do: (s) => s.hide("steam") }] },
      { name: "The first meeting", draw: (d) => `${room(d, { sky: "" })}
          ${boxes(d, "boxes")}${d.g("open", 0, 0, `<g transform="translate(0 -24)">${lid(74)}${lid(170)}${lid(266)}</g>`, { c: "h" })}
          ${d.who("director", 170, 262, 1.2)}${d.who("architect", 470, 262, 1.2)}${d.table()}
          ${cup(d, "c1", 262, 340, 0.6)}${cup(d, "c2", 560, 340, 0.6)}${steam(d, "st1", 260, 318, 0.6)}${steam(d, "st2", 558, 318, 0.6)}
          ${d.g("parts", 372, 360, `<path d="M-44 -18H-14C-22 -36 6 -36 -2 -18H12V16H-44Z" fill="#46a0a0"/><path d="M26 -18H74V16H26V6C8 14 8 -16 26 -6Z" fill="#e2903a"/>`, { c: "h" })}
          ${card(d, "plan", 470, 84, "Drawing: Thursday")}`,
        lines: [
          { say: "A healthcare company needs help with a small job: connecting its systems.", gap: 0.4, do: (s) => s.show("parts") },
          { by: "director", say: "Three companies promised us AI miracles this year. We got none.", cap: "3 companies promised us AI miracles this year. We got none.", gap: 0.6, do: (s) => { s.cam(270, 200, 1.1); s.show("boxes", "open"); } },
          { by: "architect", say: "I promise you only one drawing. By Thursday.", gap: 0.5, do: (s) => { s.cam(370, 200, 1.1); s.show("plan"); } },
          { by: "director", say: "We'll see.", gap: 0.8, do: (s) => { s.cam(250, 270, 1.45); s.hide("st1"); } },
        ] },
      { name: "Month one", draw: (d) => `${room(d, { sky: "" })}
          ${d.g("cal", 0, 0, days(d) + `<ellipse cx="488" cy="160" rx="34" ry="34" fill="none" stroke="#e08a1e" stroke-width="6"/>`, { c: "h" })}
          ${d.g("small", 0, 0, `<rect x="24" y="292" width="140" height="14" rx="5" fill="#8a5a35"/><path d="M40 306v70M148 306v70" stroke="#8a5a35" stroke-width="9" stroke-linecap="round"/>${cup(d, "cold", 94, 258, 0.95)}`)}
          ${d.g("q", 94, 170, d.text(0, 20, "?", { size: 84, w: 800, fill: "#c2572b" }), { c: "h" })}
          ${d.g("draw", 320, 300, `<rect x="-32" y="-40" width="64" height="80" rx="6" fill="#fff" stroke="#2f5d8c" stroke-width="3"/><rect x="-20" y="-26" width="18" height="14" fill="#7fc4c4"/><rect x="4" y="4" width="18" height="14" fill="#f0c060"/><circle cx="12" cy="-18" r="8" fill="#e2903a"/><path d="M-12 -12V11H4M-2 -19H4" stroke="#333" stroke-width="2.5" fill="none"/>`, { c: "h slow" })}
          ${d.g("reps", 0, 0, [0, 1, 2, 3].map((k) => d.page("r" + k, 110 + k * 140, 160, ["_______", "_______", "_______"], { head: "Risks" })).join(""), { c: "h" })}
          ${d.g("talk", 0, 0, d.who("director", 170, 262, 1.2) + d.who("architect", 470, 262, 1.2) + d.table() + cup(d, "k1", 270, 340, 0.6) + cup(d, "k2", 560, 340, 0.6) + steam(d, "st", 268, 318, 0.55), { c: "h" })}
          ${d.g("japan", 320, 84, `<ellipse rx="112" ry="62" fill="#fff"/><circle cx="-84" cy="66" r="10" fill="#fff"/><circle cx="-100" cy="86" r="6" fill="#fff"/><path d="M-90 30L-36 -36L18 30Z" fill="#5c7fb0"/><path d="M-52 -16L-36 -36L-20 -16L-28 -10L-36 -18L-44 -10Z" fill="#fff"/><path d="M92 40C66 20 50 0 30 -24M62 14L86 -6" stroke="#7a4b2a" stroke-width="5" fill="none" stroke-linecap="round"/><g fill="#f29ab8"><circle cx="30" cy="-24" r="10"/><circle cx="52" cy="-2" r="9"/><circle cx="86" cy="-6" r="10"/><circle cx="68" cy="20" r="8"/></g>`, { c: "h" })}`,
        lines: [
          { say: "He has heard too many promises. So how can you win his trust?", gap: 0.8, do: (s) => { s.cam(160, 240, 1.5); s.show("q"); } },
          { say: "The architect doesn't talk about AI at all. And the drawing comes on Wednesday.", gap: 0.5, do: (s) => { s.cam(); s.hide("q"); s.show("cal", "draw"); s.move("draw", 78, -142); } },
          { say: "Every week he gets a short report. It's always on time, with the risks first.", gap: 0.4, do: (s) => { s.hide("cal", "draw", "small"); s.show("reps"); } },
          { say: "They also talk about his daughter, and about his trip to Japan.", gap: 0.6, do: (s) => { s.hide("reps"); s.show("talk", "japan"); } },
        ] },
      { name: "Month two", draw: (d) => `${room(d, { sky: "" })}
          <g transform="translate(486 26)"><rect width="130" height="100" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M28 96V62M92 96V56" stroke="#7a4b2a" stroke-width="7"/><circle cx="28" cy="52" r="22" fill="#4f8a55"/><circle cx="92" cy="44" r="27" fill="#5c9a5a"/></g>
          <path d="M312 0V400" stroke="#8a5a35" stroke-width="10"/>
          ${d.who("architect", 150, 262, 1.2)}${d.who("clinical", 420, 262, 1.2)}${d.table()}
          ${d.g("ph", 236, 268, `<rect x="-18" y="-32" width="36" height="64" rx="7" fill="#23282f"/><rect x="-13" y="-25" width="26" height="48" rx="3" fill="#cfe4ff"/>`)}
          ${d.g("stack", 0, 0, papers(14, 512, 336))}${d.g("more", 0, 0, papers(7, 512, 210), { c: "h" })}
          ${d.g("pen", 226, 340, `<path d="M-6 20L18 -26" stroke="#2f5d8c" stroke-width="9" stroke-linecap="round"/><rect x="-60" y="10" width="54" height="36" rx="3" fill="#fffdf6"/><path d="M-50 22h32M-50 33h22" stroke="#0005" stroke-width="3"/>`, { c: "h" })}
          ${d.num("num", 220, 90, "60+ hours", "every week")}`,
        lines: [
          { by: "clinical", say: "We check patient papers against a list of codes. Hours every week! My head falls asleep.", gap: 0.5, do: (s) => { s.cam(450, 220, 1.35); s.show("more"); } },
          { by: "architect", say: "How many papers? And how long does one take?", gap: 0.6, do: (s) => { s.cam(180, 260, 1.45); s.show("pen"); } },
          { say: "Four hundred a week, ten minutes each. That's more than sixty hours.", cap: "About 400 a week, about 10 minutes each: more than 60 hours.", gap: 0.8, do: (s) => { s.cam(); s.show("num"); } },
        ] },
      { name: "The team talks", draw: (d) => `${room(d, { sky: "" })}
          <rect x="504" y="166" width="102" height="160" rx="14" fill="#8a5a35"/><rect x="520" y="182" width="70" height="144" rx="8" fill="#a8743f"/>
          ${d.g("e", 0, 0, d.who("engineer", 90, 262, 1.15))}${d.who("manager", 245, 262, 1.15)}${d.who("architect", 395, 262, 1.15)}${d.table()}
          <g transform="translate(320 356)"><path d="M-30 -14Q-34 24 0 24Q34 24 30 -14Z" fill="#c2572b"/><path d="M28 -6L52 -22L46 -26L26 -14M-30 -8C-52 -10 -50 16 -28 12" stroke="#c2572b" stroke-width="7" fill="none"/><ellipse cy="-14" rx="30" ry="6" fill="#e07a4a"/><circle cy="-22" r="6" fill="#7a3018"/></g>
          ${cup(d, "cold", 556, 340, 0.75)}`,
        lines: [
          { by: "engineer", say: "AI can help here! I'll build a demo tonight.", gap: 0.5, do: (s) => { s.cam(130, 250, 1.4); s.move("e", 0, -22); } },
          { by: "manager", say: "Let's not tell the IT director yet. He'll say no.", gap: 0.5, do: (s) => s.cam(250, 250, 1.4) },
          { by: "architect", say: "And what does he need, before he can say yes?", gap: 0.8, do: (s) => s.cam(440, 260, 1.35) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 0, "16:00, month three, and the idea is ready"),
        lines: [
          { say: "Now you. You have an idea with AI, and a director who doesn't believe in AI. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Show him a beautiful demo as soon as possible" },
            { l: "B", t: "Show the idea to other managers, and tell him later" },
            { l: "C", t: "Ask him first what such a tool must prove" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "He has seen three promises already. This looks like number four. C is better: ask first what the tool must prove.",
            B: "Then he hears it last, and he can stop it. C is better: ask first what the tool must prove.",
            C: "Good choice! His worries become the plan. Now it's his idea too." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d, { sky: "" })}
          ${boxes(d, "boxes", "")}${[0, 1, 2].map((k) => d.g("lid" + k, 0, 0, `<g transform="translate(0 -26)">${lid(74 + k * 96)}</g>`, { c: "slow" })).join("")}
          ${d.who("director", 170, 262, 1.2)}${d.who("architect", 470, 262, 1.2)}${d.table()}${cup(d, "c1", 270, 340, 0.6)}
          ${card(d, "k1", 112, 76, "Data stays here")}${card(d, "k2", 320, 76, "Show the source")}${card(d, "k3", 528, 76, "A person decides")}
          ${d.rule("Ask first.", "Then offer.")}`,
        lines: [
          { say: "AI wasn't the real problem. The empty promises were.", gap: 0.6, do: (s) => { s.cam(200, 130, 1.4); [0, 1, 2].forEach((k) => s.move("lid" + k, 0, 26)); } },
          { by: "director", say: "Our data stays with us. I see the source of each answer. And a person always decides.", gap: 0.5, do: (s) => { s.cam(); s.hide("boxes", "lid0", "lid1", "lid2"); s.show("k1", "k2", "k3"); } },
          { say: "Ask first. Then offer.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `<rect width="640" height="400" fill="#a8743f"/><g stroke="#0002" stroke-width="3"><path d="M0 80H640M0 190H640M0 300H640"/></g><rect width="640" height="400" fill="url(#fl-room)"/>
          ${d.g("page", 320, 200, `<rect x="-115" y="-176" width="230" height="352" rx="8" fill="#fffdf6" stroke="#d8cdb8" stroke-width="3"/>${d.text(0, -136, "Proposal", { size: 28, w: 800 })}<path d="M-90 -118H90" stroke="#d8cdb8" stroke-width="3"/>`)}
          ${[["Data stays here", 120], ["Show the source", 186], ["A person decides", 252]].map(([t, y], k) => d.g("m" + k, 100, y - 14, `<rect x="-88" y="-28" width="176" height="56" rx="10" fill="#ffe9a8"/>${d.text(0, 7, t, { size: 19, w: 800 })}`, { c: "slow" })).join("")}
          ${d.g("test", 320, 336, `<rect x="-104" y="-20" width="208" height="40" rx="8" fill="#cdeed3"/>${d.text(0, 7, "6 weeks, 1 department", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("dir", 0, 0, d.who("director", 540, 250, 1.15) + `<rect x="452" y="318" width="188" height="82" fill="#8a5a35"/>` + cup(d, "dc", 540, 350, 0.7) + steam(d, "ds", 538, 324, 0.5), { c: "h" })}
          ${clock(d, "n", 170, 190, "Normal: 35% faster", true)}${clock(d, "h", 470, 190, "Difficult: not good yet", false)}
          ${d.g("arch", 0, 0, d.who("architect", 320, 330, 1.2), { c: "h" })}
          ${d.g("step1", 180, 300, `<rect x="-140" y="-32" width="280" height="80" rx="8" fill="#cdeed3"/>${d.text(0, 14, "Now: normal papers", { size: 21, w: 800 })}`, { c: "h" })}
          ${d.g("step2", 468, 220, `<rect x="-148" y="-32" width="296" height="160" rx="8" fill="#ffe9a8"/>${d.text(0, 10, "Phase two: difficult papers", { size: 19, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "The proposal is one page. It's built on his three rules. The test: six weeks, one department.", cap: "The proposal is one page. It's built on his three rules. The test: 6 weeks, 1 department.", gap: 0.6, do: (s) => { [0, 1, 2].forEach((k) => s.move("m" + k, 220, 0)); s.show("test"); } },
          { by: "director", say: "This is the first AI proposal that starts with our worries. Let's try it.", gap: 0.5, do: (s) => { s.show("dir"); } },
          { say: "The test saves thirty-five percent of the time on normal papers. With difficult ones, it does badly.", cap: "The test saves about 35% of the time on normal papers. With difficult ones, it does badly.", gap: 0.5, do: (s) => { s.cam(); s.hide("page", "m0", "m1", "m2", "test", "dir"); s.show("n", "h"); } },
          { by: "architect", say: "I'll show him both.", gap: 0.6, do: (s) => { s.show("arch"); s.move("n", 8, 0); s.move("h", -8, 0); } },
          { say: "The price: the difficult papers must wait. But the client pays for the start, and for phase two.", gap: 0.8, do: (s) => { s.hide("n", "h", "arch"); s.show("step1", "step2"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Try it on Monday", "Keep the small promises first.", "Ask early. Show both sides.", "Drink the tea hot.", `
          ${cup(d, "big", 104, 270, 1.6)}${steam(d, "hot", 100, 222, 1, "h")}`),
        lines: [
          { by: "architect", say: "Keep the small promises first.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Ask early what the person needs who can say no. And show the weak side too.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "director", say: "You know, this tea is very good. When it's hot!", gap: 0.8, do: (s) => s.show("l3", "hot") },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
