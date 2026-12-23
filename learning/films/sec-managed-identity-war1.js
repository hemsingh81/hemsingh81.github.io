/* War story film: the 403 that fixed itself (wet paint) */
(() => {
  const T = window.LabFilm.team;
  const leaves = (x, y, r) => `<path d="M${x - 6} ${y}h12V326h-12z" fill="#6b4a35"/><g fill="#4f7a5c"><circle cx="${x}" cy="${y - 18}" r="${r}"/><circle cx="${x - r * 0.8}" cy="${y + 4}" r="${r * 0.7}"/><circle cx="${x + r * 0.8}" cy="${y + 4}" r="${r * 0.7}"/></g>`;
  const park = () => `<rect width="640" height="400" fill="#4d5684"/><rect y="150" width="640" height="150" fill="#8d7598"/><rect y="220" width="640" height="90" fill="#dc9d7c"/>${leaves(52, 222, 38)}${leaves(592, 214, 42)}<path d="M0 296Q320 270 640 296V400H0Z" fill="#7f9a62"/><path d="M0 356H640V400H0Z" fill="#c9a574"/>`;
  // a bench, middle at 0, legs end at y = 92
  const bench = (shine = true) => `<path d="M-132 30V92M132 30V92M-96 36V84M96 36V84" stroke="#3d2f28" stroke-width="12" stroke-linecap="round"/><g fill="#3f9e6a" stroke="#2a7049" stroke-width="3"><rect x="-150" y="-82" width="300" height="30" rx="9"/><rect x="-150" y="-42" width="300" height="30" rx="9"/><rect x="-158" y="8" width="316" height="32" rx="10"/></g><path d="M-128 -82V8M128 -82V8" stroke="#2a7049" stroke-width="10"/>${shine ? `<g stroke="#d6f6e2" stroke-width="5" stroke-linecap="round" opacity=".85" fill="none"><path d="M-112 -73h46M-52 -73h12M44 -33h52M-126 18h70M-40 18h14"/></g><g fill="#3f9e6a"><path d="M-78 40q7 14 0 17q-7 -3 0 -17M62 -12q6 12 0 15q-6 -3 0 -15M118 40q6 13 0 16q-6 -3 0 -16"/></g>` : ""}`;
  const pot = `<path d="M-26 -34H26L20 16H-20Z" fill="#b9bfc6"/><ellipse cy="-34" rx="26" ry="8" fill="#3f9e6a"/><path d="M-10 -28q4 24 -2 30q-7 -6 2 -30" fill="#3f9e6a"/><g transform="rotate(62 30 6)"><rect x="26" y="-34" width="9" height="40" rx="3" fill="#a8743f"/><rect x="22" y="4" width="17" height="10" fill="#c9ced4"/><path d="M22 14h17l-3 17h-11z" fill="#3f9e6a"/></g>`;
  const paper = (l, w = 118) => `<path d="M0 -34L-26 -14M0 -34L26 -14" stroke="#5a4636" stroke-width="2.5" fill="none"/><circle cy="-34" r="4" fill="#5a4636"/><rect x="${-w / 2}" y="-16" width="${w}" height="38" rx="6" fill="#fffdf1" stroke="#c9a86a" stroke-width="2"/><text x="0" y="10" text-anchor="middle" font-size="21" font-weight="800" fill="#8a3a22">${l}</text>`;
  const bird = `<ellipse cx="0" cy="0" rx="21" ry="16" fill="#a8744e"/><circle cx="17" cy="-13" r="12" fill="#b98760"/><circle cx="21" cy="-16" r="2.8" fill="#1d1a19"/><path d="M28 -13l11 3l-11 5z" fill="#e8a33d"/><path d="M-18 -4l-20 -8l8 18z" fill="#85593b"/><path d="M-4 15v10M9 15v10M-10 26h11M5 26h11" stroke="#35b56f" stroke-width="4" stroke-linecap="round"/>`;
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle("kettle", 562, 322) + d.g("sbench", 96, 360, `<g transform="scale(.4)">${bench()}</g>`) + d.g("ssign", 96, 342, `<rect x="-46" y="-12" width="92" height="25" rx="5" fill="#fffdf1" stroke="#c9a86a" stroke-width="2"/>${d.text(0, 6, "Wet paint", { size: 17, w: 800, fill: "#8a3a22" })}`) + extra });
  const clockHands = (h, m) => `<path d="M0 0V-22" transform="rotate(${h * 30 + m / 2})" stroke="#2a2350" stroke-width="6" stroke-linecap="round"/><path d="M0 0V-33" transform="rotate(${m * 6})" stroke="#2a2350" stroke-width="4" stroke-linecap="round"/>`;
  const sheet = (d, label) => `<path d="M-58 -20L54 -28L62 22L-52 30Z" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${d.text(2, 7, label, { size: 19, w: 800 })}`;
  const badge = (d, t) => `<circle r="19" fill="#ffd54a"/>${d.text(0, 8, t, { size: 23, w: 800 })}`;

  window.LabFilm.films["sec-managed-identity-war1"] = { title: "Please don't touch, the paint is wet", cast: { ...T },
    scenes: [
      { name: "The bench", draw: (d) => `${park()}
          ${d.title("Please don't touch,", "the paint is wet", 58)}
          ${d.g("bench", 328, 268, bench(), { s: 1.12 })}
          ${d.g("psign", 328, 238, paper("Wet paint", 134), { s: 1.2 })}
          ${d.g("pot", 92, 348, pot, { s: 1.15 })}
          ${d.g("bird", 432, 150 + 4, bird, { s: 1.1 })}
          <g fill="#35b56f"><path d="M520 372l7 -9l3 10l8 -5l-3 12h-12zM566 386l7 -9l3 10l8 -5l-3 12h-12zM606 368l7 -9l3 10l8 -5l-3 12h-12z"/></g>`,
        lines: [
          { say: "A new bench. It isn't broken. It only needs a little time.", gap: 0.8, do: (s) => { s.on("psign", "shake"); } },
        ] },
      { name: "At the tea stall", draw: (d) => `${stall(d,
          d.g("arm", 0, 0, `<path d="M486 292Q430 300 392 268" stroke="#8c4a52" stroke-width="22" fill="none" stroke-linecap="round"/><circle cx="388" cy="265" r="12" fill="#9c6238"/><path d="M382 258l-30 -18" stroke="#9c6238" stroke-width="8" stroke-linecap="round"/>`, { c: "h" }) +
          d.g("card", 140, 100, `<rect x="-86" y="-38" width="172" height="76" rx="12" fill="#f4f7fb"/><rect x="-86" y="-38" width="172" height="12" rx="6" fill="#3b6ea5"/>${d.text(0, -1, "New app", { size: 23, w: 800 })}${d.text(0, 26, "✓ No password", { size: 17, w: 700, fill: "#1f7a48" })}`, { c: "h" }))}`,
        lines: [
          { by: "phoolchand", say: "Careful, my bench is fresh today!", gap: 0.8, do: (s) => { s.cam(280, 270, 1.15); s.show("arm"); s.on("ssign", "hot"); } },
          { by: "raghunandan", say: "Like a team with a new app. It had its own identity, a staff card without a password.", gap: 0.4, do: (s) => { s.hide("arm"); s.cam(280, 200, 1.1); s.show("card"); } },
        ] },
      { name: "The long search", draw: (d) => `${d.room("#eee2cc", "#bd9a72", { sky: "#f6d9a8" })}
          <g transform="translate(112 104)"><circle r="50" fill="#fffaf0" stroke="#7a5a3c" stroke-width="8"/><path d="M0 -42v7M42 0h-7M0 42v-7M-42 0h7" stroke="#2a2350" stroke-width="4"/></g>
          ${d.g("t1", 112, 104, clockHands(2, 0))}${d.g("t2", 112, 104, clockHands(4, 0), { c: "h" })}
          <path d="M190 268H610V290H190Z" fill="#8a5c34"/><path d="M214 290V400M586 290V400" stroke="#73492a" stroke-width="18"/>
          ${d.laptop("lap", 400, 184, `<g data-id="err" class="h">${d.text(0, 16, "403", { size: 58, w: 800, fill: "#ffab9b" })}</g><g data-id="ok" class="h"><circle r="40" cy="-2" fill="#35c46a"/><path d="M-20 -2l14 16l27 -32" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/></g>`)}
          ${d.g("p1", 300, 360, sheet(d, "Firewall"), { c: "h" })}${d.g("p2", 560, 358, sheet(d, "Settings"), { c: "h" })}
          ${d.g("hands", 150, 300, `<path d="M-52 20Q-92 -16 -84 -76M52 20Q92 -16 84 -76" stroke="#46697f" stroke-width="24" fill="none" stroke-linecap="round"/><circle cx="-84" cy="-88" r="14" fill="#a96f45"/><circle cx="84" cy="-88" r="14" fill="#a96f45"/><path d="M-4 -104v-22M-34 -96l-14 -18M28 -96l14 -18" stroke="#8a3a22" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("eng", 150, 300, `<path d="M-66 100V44C-66 6 -40 -8 0 -8C40 -8 66 6 66 44V100Z" fill="#46697f"/><rect x="-12" y="-24" width="24" height="24" fill="#a96f45"/><circle cx="-34" cy="-44" r="8" fill="#a96f45"/><circle cx="34" cy="-44" r="8" fill="#a96f45"/><circle cy="-46" r="35" fill="#221c1a"/><rect x="-72" y="40" width="144" height="60" rx="16" fill="#5a4a42"/>`)}`,
        lines: [
          { by: "raghunandan", say: "But the first requests came back with four hundred and three. That means: you may not come in.", cap: "But the first requests came back with 403. That means: you may not come in.", gap: 0.4, do: (s) => { s.show("err"); s.cam(380, 210, 1.18); } },
          { by: "raghunandan", say: "An engineer checked the firewall and the storage settings, for two hours.", cap: "An engineer checked the firewall and the storage settings, for 2 hours.", gap: 0.5, do: (s) => { s.cam(); s.show("p1", "p2"); s.hide("t1"); s.show("t2"); } },
          { by: "raghunandan", say: "Then the engineer asked for help. And suddenly it worked.", gap: 0.8, do: (s) => { s.hide("err"); s.show("ok", "hands"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w", 178, 220, 462, 220)}
          ${d.node("app", 112, 220, "New app", { icon: "📱", w: 134 })}${d.node("sto", 528, 220, "Storage", { icon: "🗄️", w: 134 })}
          <g transform="translate(112 312)"><rect x="-50" y="-34" width="100" height="70" rx="9" fill="#ffd54a"/><circle cx="-24" cy="-4" r="11" fill="#7a5a3c"/><path d="M-40 24q16 -24 32 0z" fill="#7a5a3c"/><path d="M2 -10h34M2 4h34M2 18h22" stroke="#7a5a3c" stroke-width="5" stroke-linecap="round"/></g>
          <g transform="translate(518 104)"><rect x="-96" y="-64" width="192" height="122" rx="10" fill="#fffdf6"/>${d.text(0, -36, "Who may come in", { size: 18, w: 800 })}<path d="M-76 -22H76M-76 10H76M-76 40H76" stroke="#c9bfa8" stroke-width="3"/></g>
          ${d.g("n1", 112, 164, `<rect x="-42" y="-19" width="84" height="38" rx="10" fill="#ffd54a"/>${d.text(0, 7, "1  App", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("n2", 356, 96, `<rect x="-46" y="-19" width="92" height="38" rx="10" fill="#ffd54a"/>${d.text(0, 7, "2  Role", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.g("tag", 236, 278, `<rect x="-55" y="-18" width="110" height="36" rx="8" fill="#c9f2d6"/>${d.text(0, 6, "New app", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("q", 518, 122, d.text(0, 8, "?", { size: 58, w: 800, fill: "#d2452f" }), { c: "h" })}
          ${d.sign("later", 318, 344, "2 hours later: it works", { fill: "#c9f2d6", size: 22 })}`,
        lines: [
          { say: "The app shows its card. The storage looks for its role, its right to come in.", gap: 0.4, do: (s) => { s.go("app", "sto", { t: "card", ms: 1600, stop: true }); s.on("sto", "hot"); } },
          { say: "The team first started the app. One step later, they gave it the role.", gap: 0.5, do: (s) => { s.off("sto", "hot"); s.show("n1", "n2", "tag"); s.move("tag", 140, -82); } },
          { say: "Nobody repaired anything. So why did it work two hours later?", cap: "Nobody repaired anything. So why did it work 2 hours later?", gap: 1, do: (s) => { s.hide("tag"); s.show("q", "later"); } },
        ] },
      { name: "Back at the stall", draw: (d) => `${stall(d,
          d.g("story", 392, 92, `<rect x="-150" y="-44" width="300" height="90" rx="18" fill="#fffdf6"/><g transform="translate(-74 -6) scale(.34)">${bench()}</g>${d.text(-74, 37, "Four: wet", { size: 17, w: 800, fill: "#8a3a22" })}<g transform="translate(76 -6) scale(.34)">${bench(false)}</g>${d.text(76, 37, "Five: dry", { size: 17, w: 800, fill: "#1f7a48" })}<path d="M-10 -2h18l-7 -7M8 -2l-7 7" stroke="#8a6a3a" stroke-width="4" fill="none"/>`, { c: "h" }) +
          d.bubble("wall", 320, 100, "Surely the firewall!", { fill: "#fff1cf" }) + d.bubble("time", 320, 100, "Time!", { fill: "#c9f2d6", w: 100 }))}`,
        lines: [
          { by: "jyotsna", say: "Surely something in the firewall was wrong!", gap: 0.4, do: (s) => { s.cam(300, 250, 1.12); s.show("wall"); } },
          { by: "phoolchand", say: "My bench was wet at four, and dry at five. Did I repair it?", gap: 0.8, do: (s) => { s.hide("wall"); s.cam(320, 230, 1.08); s.show("story"); } },
          { by: "jyotsna", say: "No. It only needed time!", gap: 0.8, do: (s) => { s.hide("story"); s.cam(290, 240, 1.15); s.show("time"); s.on("sbench", "hot"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 0, "The new app says 403"),
        lines: [
          { say: "Now you. The app and its role are brand new, and you see four hundred and three. What do you do?", cap: "Now you. The app and its role are brand new, and you see 403. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Open the firewall" }, { l: "B", t: "Wait ten minutes, then search" }, { l: "C", t: "Give the app every right" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That takes away a protection, and the role still isn't there. B is better: wait ten minutes, then search.",
            B: { say: "Good choice! A new role needs time to arrive everywhere. If the four hundred and three stays, then you search.", cap: "Good choice! A new role needs time to arrive everywhere. If the 403 stays, then you search." },
            C: "A new right needs time too. And now the app may do much more than it needs. B is better: wait ten minutes, then search." } },
        ] },
      { name: "The cause", draw: (d) => `${park()}
          <g transform="translate(400 150)"><path d="M-90 80V190M90 80V190" stroke="#6b4a35" stroke-width="10"/><rect x="-118" y="-100" width="236" height="192" rx="12" fill="#fffdf6" stroke="#8a6a3a" stroke-width="6"/>${d.text(0, -66, "Who may come in", { size: 22, w: 800 })}<path d="M-96 -48H96M-96 16H96M-96 66H96" stroke="#c9bfa8" stroke-width="3"/></g>
          ${d.g("wet", 400, 150, `${d.text(-14, -8, "New app", { size: 30, w: 800, fill: "#9fcdb2" })}${d.text(80, -10, "wet", { size: 17, w: 700, fill: "#5c8fb4" })}<path d="M-62 -2q5 10 0 13q-5 -3 0 -13M-4 -1q5 11 0 14q-5 -3 0 -14" fill="#9fcdb2"/>`, { c: "h" })}
          ${d.g("dry", 400, 150, `${d.text(-14, 52, "New app", { size: 30, w: 800, fill: "#1f7a48" })}${d.text(80, 50, "dry ✓", { size: 17, w: 700, fill: "#1f7a48" })}`, { c: "h" })}
          ${d.g("bench", 300, 316, bench(), { s: 0.72 })}
          ${d.g("card", 140, 232, `<path d="M-22 56V98M22 56V98" stroke="#3b4a5c" stroke-width="10" stroke-linecap="round"/><rect x="-56" y="-62" width="112" height="124" rx="12" fill="#ffd54a" stroke="#8a6a3a" stroke-width="3"/>${d.text(0, -30, "New app", { size: 20, w: 800 })}<circle cy="6" r="16" fill="#7a5a3c"/><path d="M-26 46q26 -38 52 0z" fill="#7a5a3c"/><path d="M50 4Q84 0 96 -18" stroke="#3b4a5c" stroke-width="10" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("knock", 178, 130, d.text(0, 0, "Knock, knock!", { size: 24, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.rule("New rights need time.", "First wait, then search.")}`,
        lines: [
          { say: "Here's the cause. The app knocked before its role was there.", gap: 0.5, do: (s) => { s.show("card", "knock"); } },
          { say: "Then the role had to spread to all places. That takes time, like paint.", gap: 0.8, do: (s) => { s.hide("knock"); s.cam(380, 190, 1.15); s.show("wet", "dry"); } },
          { say: "New rights need time. First wait, then search.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 168, 170, 180, 170)}${d.wire("w2", 312, 170, 324, 170)}${d.wire("w3", 456, 170, 482, 170)}
          ${d.node("app", 104, 170, "New app", { w: 126 })}${d.node("ident", 248, 170, "Identity", { w: 126 })}${d.node("role", 392, 170, "Role", { w: 126 })}
          ${d.node("sto", 548, 170, "Storage", { w: 126 })}
          ${d.g("b1", 104, 112, badge(d, "1"), { c: "h" })}${d.g("b2", 248, 112, badge(d, "2"), { c: "h" })}${d.g("b3", 392, 112, badge(d, "3"), { c: "h" })}
          ${d.g("keys", 104, 228, `<circle r="17" fill="none" stroke="#e8c15a" stroke-width="6"/><g stroke="#e8c15a" stroke-width="7" fill="none" stroke-linecap="round"><path d="M-8 16l-12 36M-17 43l11 4M8 16l12 36M17 43l-11 4M0 18v38M0 52h11"/></g>`, { c: "h" })}
          ${d.sign("price", 270, 330, "The price: one more thing", { fill: "#fff1cf", size: 22 })}
          ${d.bars("bars", 170, 272, 330, [["Wait", 10, "10 minutes", "#7df0a8"], ["Search", 60, "1 hour", "#ffb29c"]])}`,
        lines: [
          { by: "raghunandan", say: "Now they make the identity and its role first. The app comes last.", gap: 0.5, do: (s) => { s.move("app", 288, 0); s.move("ident", -144, 0); s.move("role", -144, 0); s.show("b1", "b2", "b3"); } },
          { by: "raghunandan", say: "The price: the identity is a thing of its own, and somebody must look after it.", gap: 0.5, do: (s) => { s.show("keys", "price"); } },
          { by: "raghunandan", say: "And for a new four hundred and three: ten minutes of tea, before one hour of searching.", cap: "And for a new 403: 10 minutes of tea, before 1 hour of searching.", gap: 0.8, do: (s) => { s.hide("keys", "price"); s.show("bars"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Wet paint isn't broken paint.", "Wait a little longer", "First the identity and the role, then the app.", `
          ${d.g("bench", 108, 268, bench(), { s: 0.58 })}
          ${d.g("back", 106, 236, `<path d="M-30 56L-34 138H-8L0 80L8 138H34L30 56Z" fill="#8b6a4a"/><path d="M-38 144h32M6 144h32" stroke="#3d2f28" stroke-width="12" stroke-linecap="round"/><path d="M-40 66V6C-40 -18 -24 -26 0 -26C24 -26 40 -18 40 6V66Z" fill="#5f7350"/><path d="M-40 6L-50 58M40 6L50 58" stroke="#5f7350" stroke-width="14" stroke-linecap="round"/><circle cx="-51" cy="68" r="7" fill="#b67a4c"/><circle cx="51" cy="68" r="7" fill="#b67a4c"/><rect x="-9" y="-40" width="18" height="18" fill="#b67a4c"/><circle cx="-26" cy="-56" r="7" fill="#b67a4c"/><circle cx="26" cy="-56" r="7" fill="#b67a4c"/><circle cy="-58" r="27" fill="#a39d96"/><ellipse cy="-70" rx="13" ry="10" fill="#b67a4c"/><g stroke="#3fc57d" stroke-width="7"><path d="M-31 72H31M-32 90H-5M5 90H32M-33 108H-6M6 108H33"/></g>`)}
          ${d.g("ring", 106, 326, `<ellipse rx="50" ry="36" fill="none" stroke="#d2452f" stroke-width="5" stroke-dasharray="10 8"/>`, { c: "h" })}`),
        lines: [
          { by: "phoolchand", say: "Wet paint isn't broken paint.", gap: 0.8, do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "First the identity and the role, then the app.", gap: 0.5, do: (s) => { s.show("l3"); } },
          { by: "raghunandan", say: "I waited too. But not long enough, look at my trousers!", gap: 0.8, do: (s) => { s.show("l2", "ring"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.hide("ring"); } },
        ] },
    ] };
})();
