/* The film of Case 7 of The Security Case Files: the little dog that always nodded */
(() => {
  const T = window.LabFilm.team;
  const nod = (v, type = "rotate", dur = 2.6) => `<animateTransform attributeName="transform" type="${type}" values="${v}" dur="${dur}s" repeatCount="indefinite"/>`;
  // The plastic dog; its head sits on a spring. x, y = the ground under it
  const dog = (d, id, x, y, s = 1, c = "", col = ["#a86b3c", "#7d4a26", "#e3bb8d"]) => d.g(id, x, y, `<ellipse cx="0" cy="2" rx="88" ry="9" fill="#0003"/>
    <path d="M-70 0Q-84 -70 -30 -84H30Q84 -70 70 0H36V-22H-36V0Z" fill="${col[0]}"/><path d="M62 -50Q96 -62 90 -90" stroke="${col[1]}" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M-10 -82l20 -8l-20 -8l20 -8l-20 -8l14 -8" stroke="#8b96a3" stroke-width="5" fill="none"/>
    <g><g><path d="M-42 -170Q-78 -168 -70 -112Q-52 -108 -42 -132ZM42 -170Q78 -168 70 -112Q52 -108 42 -132Z" fill="${col[1]}"/><rect x="-48" y="-180" width="96" height="70" rx="34" fill="${col[0]}"/>
      <ellipse cx="0" cy="-130" rx="30" ry="21" fill="${col[2]}"/><circle cx="-19" cy="-154" r="6" fill="#1d1a19"/><circle cx="19" cy="-154" r="6" fill="#1d1a19"/><ellipse cx="0" cy="-141" rx="10" ry="7" fill="#1d1a19"/><path d="M-12 -124Q0 -115 12 -124" stroke="#1d1a19" stroke-width="3" fill="none" stroke-linecap="round"/></g>${nod("0 0;0 11;0 0")
      .replace('type="rotate"', 'type="translate"')}</g>`, { s, c });
  const goldKey = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<g fill="none" stroke="#f2c14e" stroke-width="12" stroke-linecap="round"><circle cx="-36" cy="0" r="22"/><path d="M-12 0H56M34 0v20M54 0v16"/></g>`, { s, c });
  const boxes = (d, id, x, y, c = "h") => d.g(id, x, y, ["#ff8f7a", "#ffd54a", "#7fe0b0", "#8fc1ff", "#c9b6ff", "#ffb0d0"].map((f, k) => `<rect x="${-42 + (k % 3) * 29}" y="${(k > 2) * 27 - 26}" width="25" height="23" rx="4" fill="${f}"/>`).join(""), { c });
  const rain = `<g stroke="#ffffffaa" stroke-width="2" stroke-linecap="round">${[[510, 34], [532, 62], [548, 40], [574, 76], [592, 46], [600, 96], [522, 100], [566, 100]].map(([x, y]) => `<path d="M${x} ${y}l-4 12"/>`).join("")}</g>`;
  const desk = (d) => `${d.room("#dce3e8", "#b7c2cc", { sky: "#9fb4c8", extra: rain })}${d.table(322, "#a8743f")}`;
  const sys = (d) => d.system({ pk: [1, 3, "Packages", "📦"], bm: [2.5, 3, "Build machine", "⚙️", { w: 174 }], pr: [4, 3, "Production", "🌍"], ks: [2.5, 1, "Key store", "🔐"] }, ["pk>bm", "bm>pr", "ks>bm"],
    `${boxes(d, "parts", 92, 306)}${d.bars("cnt", 190, 288, 320, [["Chosen: 23", 23, "23", "#ffd54a"], ["In the app: 1,187", 1187, "1,187", "#8fc1ff"]])}`);

  window.LabFilm.films["lock-c07"] = {
    title: "The little dog that always nodded",
    cast: { ...T },
    scenes: [
      { name: "The dog", draw: (d) => `${desk(d)}${d.laptop("scr", 130, 254, d.text(0, -8, "Build: fine", { size: 24, w: 800, fill: "#8df5b4" }) + d.g("fff", 0, 30, d.text(0, 0, "fine, fine, fine", { size: 17, w: 700, fill: "#8df5b4" }), { c: "h" }), {})}
          ${dog(d, "dog", 370, 340, 1.15)}<path d="M524 270h54l-6 58h-42z" fill="#fff"/><path d="M578 282q28 6 -4 30" stroke="#fff" stroke-width="7" fill="none"/>${"<g transform=\"translate(-46 0)\">" + d.title("The little dog", "that always nodded", 46).replace('fill="#fff"', 'fill="#2f3f55"').replace('fill="#ffd54a"', 'fill="#8c3b2e"') + "</g>"}`,
        lines: [
          { say: "This little dog stands on a desk. When a new version of the app is fine, it nods.", gap: 0.6 },
          { say: "One rainy Tuesday, it nodded all morning.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.show("fff"); s.cam(290, 220, 1.2); } },
        ] },
      { name: "A polite question", draw: (d) => `${d.tala("#9fb4c8")}${d.who("damayanti", 104, 262, 1.2)}${d.who("digambar", 262, 238, 1.15)}
          <path d="M26 326L40 214M40 214q-20 4 -22 20q22 -8 44 0q-4 -18 -22 -20" stroke="#4f6d8c" stroke-width="6" fill="#4f6d8c"/>
          <g transform="translate(262 300)"><path d="M-12 -18h24l-3 26h-18z" fill="#fff"/><path d="M-9 -10h18l-2 14h-14z" fill="#b8732f"/></g>
          <rect x="372" y="128" width="244" height="200" rx="12" fill="#2d3846"/><rect x="382" y="138" width="224" height="180" rx="8" fill="#d9e4ec"/>${d.who("bhairav", 448, 262, 1.05)}${dog(d, "dog", 552, 318, 0.5)}${d.table()}
          ${goldKey(d, "key", 210, 56)}${d.sign("opens", 420, 56, "Opens: all of production", { size: 20, fill: "#ffd54a" })}
          ${d.bubble("n1", 330, 62, "Not me", { c: "h" })}${d.bubble("n2", 440, 92, "Not me")}${d.bubble("n3", 545, 58, "Not me")}`,
        lines: [
          { by: "bhairav", say: "I've got a polite question. Our deploy key is working. And none of us is.", gap: 0.8, do: (s) => { s.show("key"); s.cam(380, 210, 1.1); } },
          { say: "With this key, you can change everything that customers use.", gap: 0.5, do: (s) => { s.cam(); s.show("opens"); } },
          { by: "bhairav", say: "It asked for eight new machines, far away. I asked in the chat, and everybody wrote: not me.", gap: 0.5, do: (s) => { s.hide("key", "opens"); s.show("n1", "n2", "n3"); } },
          { by: "digambar", say: "Nice dog. Does it ever say no?", gap: 0.8, do: (s) => { s.hide("n1", "n2", "n3"); s.cam(480, 240, 1.4); } },
          { by: "bhairav", say: "No. It's only got the one spring.", gap: 0.9, do: (s) => s.cam(520, 270, 1.8) },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e6dccd"/><path d="M0 300H640V400H0Z" fill="#cdbca3"/>${goldKey(d, "key", 320, 90, 1.3, "")}
          ${["Code: no", "Logs: no", "Laptops: no"].map((t, k) => d.sign("s" + k, 120 + k * 200, 240, "✔ " + t, { size: 24 })).join("")}${d.visitor("vis", 520, 262, 1.25)}
          ${d.g("q", 400, 250, d.text(0, 30, "?", { size: 96, w: 800, fill: "#b0552f" }), { c: "h" })}`,
        lines: [
          { say: "The key is one day old. It wasn't in the code, in a log, or on a laptop.", gap: 0.7, do: (s) => s.show("s0", "s1", "s2") },
          { say: "Yet a visitor used it, one hour after a normal update. How?", gap: 1, do: (s) => { s.hide("s0", "s1", "s2"); s.show("vis"); s.move("key", 80, 140, 0.7); s.show("q"); s.move("q", -200, -30); } },
        ] },
      { name: "How the app is built", draw: (d) => sys(d),
        lines: [
          { say: "An app is made of many ready parts, called packages.", gap: 0.4, do: (s) => { s.show("parts"); s.on("pk", "hot"); } },
          { say: "The team chose twenty-three. With all their friends, it's one thousand one hundred and eighty-seven.", cap: "The team chose 23. With all their friends, it's 1,187.", gap: 0.6, do: (s) => s.show("cnt") },
          { say: "The build machine opens all parts, tests them, and makes the app.", gap: 0.5, do: (s) => { s.hide("cnt"); s.off("pk", "hot"); s.on("bm", "hot"); s.move("parts", 228, 0); } },
          { say: "Then it puts the app online, with the key.", gap: 0.6, do: (s) => { s.off("bm", "hot"); s.send([[320, 70], [320, 246]], { t: "🔑", ms: 1100 }); s.send([[320, 246], [548, 246]], { t: "app", fill: "#7fe0b0", wait: 1300, ms: 1100 }); s.on("pr", "hot"); } },
        ] },
      { name: "The team", draw: (d) => `${d.tala("#9fb4c8")}${d.who("somnath", 100, 262, 1.12)}${d.who("trivikram", 246, 262, 1.12)}${d.who("kalindi", 394, 262, 1.12)}${d.who("bhairav", 540, 262, 1.12)}${d.table()}${dog(d, "dog", 540, 366, 0.42)}${d.cups(170, 312)}
          ${d.g("car", 150, 92, `<ellipse rx="70" ry="42" fill="#fff"/><path d="M-10 38l-14 22l30 -22z" fill="#fff"/><path d="M-40 10v-12l14 -2l12 -16h28l14 16l14 4v10z" fill="#c2572b"/><circle cx="-22" cy="12" r="9" fill="#2d3846"/><circle cx="26" cy="12" r="9" fill="#2d3846"/>`, { c: "h" })}
          ${d.sign("green", 420, 112, "31 updates: all green", { size: 21, fill: "#d9f3e1" })}`,
        lines: [
          { by: "somnath", say: "A genius broke into the key store! From a car outside!", gap: 0.6, do: (s) => { s.show("car"); s.cam(160, 190, 1.3); } },
          { by: "trivikram", say: "Or somebody simply gave the key away.", gap: 0.5, do: (s) => { s.hide("car"); s.cam(250, 225, 1.4); } },
          { by: "kalindi", say: "May I ask what changed today, please?", gap: 0.5, do: (s) => s.cam(394, 225, 1.4) },
          { by: "bhairav", say: "Thirty-one packages. We read the notes, and all was green.", cap: "31 packages. We read the notes, and all was green.", gap: 0.5, do: (s) => { s.show("green"); s.cam(430, 200, 1.15); } },
          { by: "kalindi", say: "Whose notes?", gap: 0.8, do: (s) => s.cam(394, 225, 1.5) },
          { by: "bhairav", say: "The authors' notes. Oh.", gap: 0.9, do: (s) => { s.hide("green"); s.cam(530, 250, 1.6); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 52, "11:52, and a new build is on its way"),
        lines: [
          { say: "Now you. The key is still alive, and the next build has started. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Find the bad package, and build a clean version as fast as you can" },
            { l: "B", t: "Stop the builds, make the key invalid now, then replace the four secrets it could read" },
            { l: "C", t: "Leave the key alive for an hour, and watch the visitor" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "You'd repair the way in, but the visitor is already inside. And the clean version would be built beside the same key. B is better: stop the builds, and make the key invalid.",
            B: "Good choice! The visitor can't come back with this key. There are no new versions today, but the website keeps running.",
            C: "It sounds clever. But this key can change everything, and each minute can cost data. The logs are written anyway. B is better: stop the builds, and make the key invalid." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e3d3cf", "#c4a9a1", { sky: "#bfe0f2" })}
          ${d.g("row", 0, 0, ["#8fc1ff", "#7fe0b0", "#c9b6ff", "#ffb0d0"].map((f, k) => `<rect x="${30 + (k % 2) * 76}" y="${190 + (k > 1) * 70}" width="66" height="60" rx="8" fill="${f}"/><path d="M${30 + (k % 2) * 76} ${206 + (k > 1) * 70}h66" stroke="#0003" stroke-width="3"/>`).join(""))}
          <rect x="246" y="118" width="196" height="212" rx="30" fill="#9aa9b8"/><rect x="272" y="140" width="144" height="56" rx="12" fill="#2d3846"/><circle cx="316" cy="168" r="8" fill="#8df5b4"/><circle cx="372" cy="168" r="8" fill="#8df5b4"/>
          <path d="M270 210h148v86q-74 30 -148 0z" fill="#f4e4c4"/><path d="M308 236h72v46h-72z" fill="#e2cda4"/>
          ${goldKey(d, "key", 340, 250, 0.55, "")}${d.table(330)}
          ${d.g("tiny", 150, 300, `<rect x="-48" y="-40" width="96" height="62" rx="9" fill="#ffd54a" stroke="#a8781c" stroke-width="3"/>${d.text(0, 46, "dosti-dates", { size: 18, w: 800, fill: "#3d2f06" })}${d.g("spot", 16, -14, `<circle r="12" fill="#7d8389"/>`, { c: "h" })}`, { c: "h" })}
          ${d.g("hand", 208, 270, `<path d="M-30 12Q20 10 44 -6l14 -10M44 -6l22 -2M44 -6l18 12" stroke="#7d8389" stroke-width="9" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("rat", 540, 0, d.who("ratnakar", 0, 262, 1.15) + `<circle cx="-40" cy="290" r="17" fill="#fffaf0" stroke="#7a4b2a" stroke-width="5"/><path d="M-40 290v-10M-40 290h8" stroke="#22303c" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("times", 530, 74, ["09:46 no key", "10:03 key"], { size: 22 })}${dog(d, "dog", 290, 394, 0.55, "h")}${d.rule("Strangers' code is in the room.", "So keep the keys outside.")}`,
        lines: [
          { say: "One tiny package turns dates into words like \"tomorrow\". That morning, a visitor had changed it.", gap: 0.5, do: (s) => { s.show("tiny", "spot"); s.cam(220, 260, 1.25); } },
          { say: "The build machine opened the box. A hidden script looked for keys.", gap: 0.5, do: (s) => { s.move("tiny", 30, -6); s.show("hand"); s.cam(300, 250, 1.3); } },
          { by: "ratnakar", say: "It asked twice. The first time, the pocket was empty.", gap: 0.5, do: (s) => { s.cam(); s.show("rat", "times"); } },
          { say: "The second time, the key was there.", gap: 0.8, do: (s) => { s.hide("times"); s.move("hand", 92, -14); s.show("dog"); setTimeout(() => { s.move("hand", 0, 0); s.move("key", -160, 28, 0.55); }, 1300); } },
          { say: "Strangers' code is in the room. So keep the keys outside.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ pk: [1, 3, "Packages", "📦"], bj: [2, 3, "Build job"], dj: [3, 3, "Deploy job"], pr: [4, 3, "Production"], po: [3, 1, "Pass office", "🎫"] }, ["pk>bj", "bj>dj", "dj>pr", "po>dj"],
          `${boxes(d, "parts", 92, 190)}${d.sign("nokey", 244, 312, "No key", { size: 21, fill: "#ffd54a" })}${d.then("Before: 28 minutes", "Now: 7 days", 372)}${d.sign("price", 320, 362, "The price: 10 minutes, not 6", { size: 22 })}`),
        lines: [
          { say: "Now there are two jobs. The first one opens all boxes, and has no key.", gap: 0.5, do: (s) => { s.show("parts"); s.move("parts", 152, 0); s.show("nokey"); s.on("bj", "hot"); } },
          { say: "The second one never opens a stranger's box. It shows who it is, and gets a short pass.", gap: 0.5, do: (s) => { s.off("bj", "hot"); s.on("dj", "hot"); s.send([[396, 70], [396, 246]], { t: "pass", ms: 1100 }); s.send([[396, 246], [548, 246]], { t: "app", fill: "#7fe0b0", wait: 1400, ms: 1100 }); } },
          { say: "New packages wait seven days. Before, it was twenty-eight minutes.", gap: 0.6, do: (s) => { s.off("dj", "hot"); s.on("pk", "hot"); s.show("before", "after"); } },
          { say: "The price: a new version takes ten minutes, and not six.", gap: 0.7, do: (s) => { s.off("pk", "hot"); s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", "Strange code: no keys near", "Green: but what was asked?", "The cat can say no",
          `${dog(d, "dog", 76, 326, 0.8)}<path d="M50 252l26 -14l26 14" stroke="#8a5a35" stroke-width="2.5" fill="none"/><rect x="34" y="250" width="86" height="28" rx="7" fill="#fff" stroke="#8a5a35" stroke-width="2"/>${d.text(77, 270, "Retired", { size: 17, w: 800 })}
          ${d.g("cat", 172, 344, `<ellipse cx="0" cy="2" rx="34" ry="5" fill="#0003"/><path d="M-30 0Q-34 -50 0 -52Q34 -50 30 0Z" fill="#9aa1a9"/><g><g><path d="M-26 -80l-2 -30l20 14M26 -80l2 -30l-20 14" fill="#848c95"/><circle cy="-70" r="28" fill="#9aa1a9"/><circle cx="-10" cy="-74" r="4" fill="#1d1a19"/><circle cx="10" cy="-74" r="4" fill="#1d1a19"/><path d="M-5 -62q5 5 10 0M-14 -64h-18M14 -64h18" stroke="#1d1a19" stroke-width="2" fill="none"/></g><animateTransform attributeName="transform" type="translate" values="0 0;-8 0;8 0;0 0" dur="2.8s" repeatCount="indefinite"/></g>`, { c: "h" })}`),
        lines: [
          { by: "damayanti", say: "Never open strangers' boxes with a key in your pocket.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "And a green light only answers the question that you asked.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "bhairav", say: "We have a cat now. When the build job wants a key, it shakes its head.", gap: 0.9, do: (s) => s.show("cat", "l3") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(320, 215, 1.05) },
        ] },
    ],
  };
})();
