/* The film of Chapter 8 of The Architecture Atlas: the parcel that heard everything */
(() => {
  const BR = [268, 170];                       // the broker on the board
  const L = { orders: [92, 96], pay: [92, 244] }, R = { msg: [520, 58], inv: [520, 132], track: [520, 206], pickup: [520, 280] };
  const board = (d, extra = "") => `
    <rect width="640" height="400" fill="#13263f"/><g stroke="#ffffff0d">${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 42} 0V400M0 ${k * 42}H640"/>`).join("")}</g>
    ${d.wire("w1", 154, 96, 216, 150)}${d.wire("w2", 154, 244, 216, 192)}
    ${d.wire("w3", 320, 148, 458, 58)}${d.wire("w4", 320, 160, 458, 132)}${d.wire("w5", 320, 178, 458, 206)}${d.wire("w6", 320, 192, 458, 280)}
    ${d.node("orders", ...L.orders, "Orders", { icon: "🛒" })}${d.node("pay", ...L.pay, "Payments", { icon: "💳", w: 138 })}
    ${d.g("broker", ...BR, `<rect x="-54" y="-44" width="108" height="88" rx="14" fill="#ffd54a"/><path d="M-30 -20h60v32h-60zM-30 -20l30 20l30 -20" fill="#fff8df" stroke="#8a6a10" stroke-width="3" stroke-linejoin="round"/>${d.text(0, 34, "Broker", { size: 19, w: 800, fill: "#3d2f06" })}`)}
    ${d.node("msg", ...R.msg, "Messages", { icon: "💬", w: 140 })}${d.node("inv", ...R.inv, "Invoices", { icon: "🧾", w: 140 })}${d.node("track", ...R.track, "Tracking", { icon: "📍", w: 140 })}${d.node("pickup", ...R.pickup, "Pickup", { icon: "📦", w: 140 })}
    <path d="M40 366H640" stroke="#ffffff30" stroke-width="3" stroke-dasharray="16 12"/>${extra}`;
  const news = (s, word, fill, stop) => {
    s.send([[172, 224], BR], { t: word, fill });
    ["msg", "inv", "track"].forEach((r) => s.send([BR, [440, R[r][1]]], { t: word, fill, wait: 850, ms: 1000 }));
    s.send([BR, stop ? [388, 238] : [440, R.pickup[1]]], { t: word, fill, wait: 850, ms: stop ? 800 : 1000, stop });
  };
  const gate = (d) => d.g("gate", 432, 256, `<rect x="-7" y="-36" width="14" height="72" rx="5" fill="#e5484d"/><rect x="-150" y="42" width="164" height="50" rx="8" fill="#fff"/>${d.text(-68, 63, "Let in only:", { size: 15.5, fill: "#8c2226", w: 700 })}${d.text(-68, 83, "normal, express", { size: 17, w: 800, fill: "#22303c" })}`, { c: "h" });

  const wall = (d) => [[70, 62, 30, "#7a4b2a"], [150, 44, 22, "#c0392b"], [226, 72, 27, "#2d6a8a"], [420, 48, 24, "#2f7d57"], [494, 78, 31, "#7a4b2a"], [578, 50, 25, "#8a5aa8"], [44, 150, 23, "#2f7d57"], [586, 148, 27, "#c0392b"], [122, 126, 25, "#d08a2e"], [522, 172, 20, "#2d6a8a"]].map((c, k) => d.clockFace(...c, k)).join("");
  const shop = (d) => `
    <rect width="640" height="400" fill="#f3d9a8"/><path d="M0 0H640V230H0Z" fill="#eec98b"/>${wall(d)}
    ${d.person("maker", 320, 236, { style: "old", hair: "#e4e4e4", moustache: "#f1f1f1", glasses: true, tired: true, cloth: "#6d4a33", trim: "#d9c3a0", s: 1.3 })}
    <path d="M0 312H640V400H0Z" fill="#8a5a35"/><path d="M0 312H640V324H0Z" fill="#a8703f"/>
    ${d.parcel("parcel", 196, 350, { s: 1.12 })}${d.crow("crow", 176, 206, "KUKDOO-KOO!", 0.95)}`;

  const faces = {
    gargi: { style: "bun", hair: "#2a2422", cloth: "#12777a", shawl: "#e8a33d", bindi: true, skin: "#b27446" },
    narottam: { style: "short", hair: "#26201d", moustache: "#26201d", cloth: "#3568a8", tag: "x", skin: "#a96b3d" },
    nachiket: { style: "curly", hair: "#241c1a", cloth: "#e2703a", skin: "#c58a5a" },
    lopamudra: { style: "plait", hair: "#1d1716", cloth: "#a5366f", glasses: true, bindi: true, skin: "#bd8050" },
    tukaram: { style: "cap", hair: "#cfcfcf", beard: "#dcdcdc", cloth: "#4d6b45", skin: "#9a5f37" },
  };
  const hall = (d, inner) => `<rect width="640" height="400" fill="#d9e4ea"/><path d="M0 0H640V250H0Z" fill="#c6d5de"/>
    <g fill="#b3c5d0">${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${k * 112 - 10}" y="26" width="92" height="66" rx="4"/>`).join("")}</g><g fill="#c99a5e">${[[8, 60, 30], [44, 66, 24], [122, 58, 34], [232, 64, 26], [264, 56, 34], [350, 62, 30], [458, 58, 34], [498, 68, 22], [566, 60, 32]].map(([x, y, h]) => `<rect x="${x}" y="${y}" width="${h}" height="${92 - y}" rx="2"/>`).join("")}</g>${inner}`;
  const lamps = (d) => `<g transform="translate(236 118)"><rect x="-6" y="-8" width="180" height="128" rx="10" fill="#20303f"/>${["Orders", "Payments", "Pickup", "Tracking", "Messages", "Invoices"].map((n, k) => `<g transform="translate(16 ${12 + k * 18.5})"><circle r="6" fill="#35c46a" class="fl-lamp" style="--d:${k * 0.2}s"/><text x="16" y="6" font-size="16" font-weight="600" fill="#e7eef5">${n}</text><text x="146" y="6" font-size="15" font-weight="800" text-anchor="end" fill="#35c46a">OK</text></g>`).join("")}</g>`;

  const film = {
    title: "The parcel that heard everything",
    cast: {
      maker: { name: "Clockmaker", color: "#ffd08a", voice: "bm_george", like: /daniel|george|arthur/i, pitch: 0.8 },
      narottam: { name: "Narottam, head of operations", color: "#8fc1ff", voice: "am_michael", like: /rishi|aman|alex/i, pitch: 0.95 },
      gargi: { name: "Gargi, principal architect", color: "#7fe0d8", voice: "bf_emma", like: /tessa|moira|karen/i, pitch: 0.95 },
      nachiket: { name: "Nachiket, junior architect", color: "#ffb08a", voice: "am_fenrir", like: /rishi|aman|alex/i, pitch: 1.3 },
      lopamudra: { name: "Lopamudra, data architect", color: "#ff9fcb", voice: "af_bella", like: /karen|moira|samantha/i, pitch: 1.1 },
      tukaram: { name: "Tukaram, operations lead", color: "#b9dda9", voice: "bm_george", like: /daniel|george|arthur/i, pitch: 1 },
      parcel: { name: "The parcel", color: "#ffdf57", voice: "af_bella", like: /samantha|tessa|karen/i, pitch: 1.7 },
    },
    scenes: [
      { name: "The parcel", draw: (d) => `
          <rect width="640" height="400" fill="#1c2140"/><circle cx="540" cy="76" r="34" fill="#ffe9b0"/><circle cx="526" cy="68" r="30" fill="#1c2140"/>
          <g fill="#fff">${[[60, 60], [130, 110], [24, 126], [250, 170], [420, 150], [600, 160], [40, 190], [470, 150]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${1.6 + (k % 3) * 0.6}" class="fl-lamp" style="--d:${k * 0.37}s"/>`).join("")}</g>
          <path d="M0 330C120 300 240 320 360 312C480 304 560 322 640 308V400H0Z" fill="#2b3160"/>
          ${d.parcel("parcel", 320, 344, { s: 1.35 })}${d.crow("crow", 320, 176, "KUKDOO-KOO!", 1.15)}
          ${d.text(320, 66, "The parcel that", { size: 40, w: 800, fill: "#fff", id: "t1" })}${d.text(320, 112, "heard everything", { size: 40, w: 800, fill: "#ffd54a", id: "t2" })}`,
        lines: [
          { say: "This is the story of a parcel that wouldn't stop crowing.", gap: 0.4 },
          { by: "parcel", say: "Kook-doo, koo!", cap: "Kukdoo-koo!", gap: 0.6, do: (s) => { s.hide("t1", "t2"); s.show("crow"); s.on("parcel", "shake"); s.cam(320, 250, 1.25); } },
        ] },
      { name: "The clock shop", draw: (d) => shop(d) + `
          ${d.bubble("b1", 500, 216, "We have your order!")}${d.bubble("b2", 526, 254, "Thank you!", { fill: "#e3ecff" })}${d.bubble("b3", 498, 292, "Your label is ready!", { fill: "#fff1cf" })}
          ${d.g("count", 584, 336, `<circle r="31" fill="#e5484d"/>${d.text(0, 11, "14", { size: 32, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("days", 100, 254, `<rect x="-52" y="-34" width="104" height="60" rx="9" fill="#fff"/><rect x="-52" y="-34" width="104" height="19" rx="8" fill="#c0392b"/>${d.text(0, 14, "5 days", { size: 25, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "A clockmaker has packed a gift for a customer. It's an alarm clock, a plastic rooster.", gap: 0.4, do: (s) => s.cam(320, 220, 1.12) },
          { say: "Then he closed the box. Now the tape presses the button, and the rooster crows every ten minutes.", gap: 0.3, do: (s) => { s.cam(230, 280, 1.45); s.show("crow"); s.on("parcel", "shake"); } },
          { by: "maker", say: "I ordered a courier on Monday. Then my phone rang. Fourteen times!", gap: 0.3, do: (s) => { s.cam(); s.hide("crow"); s.off("parcel", "shake"); s.show("b1", "b2", "b3", "count"); } },
          { by: "maker", say: "Everybody told me that everything was wonderful. But nobody came.", gap: 0.7, do: (s) => { s.hide("b1", "b2", "b3", "count"); s.show("days"); s.cam(290, 220, 1.2); } },
        ] },
      { name: "Six green lamps", draw: (d) => hall(d, `${lamps(d)}
          ${d.person("narottam", 128, 262, { ...faces.narottam, s: 1.32 })}${d.person("gargi", 520, 262, { ...faces.gargi, s: 1.32 })}
          <path d="M0 340H640V400H0Z" fill="#8397a5"/><path d="M0 340H640V350H0Z" fill="#9db0bd"/>`),
        lines: [
          { by: "narottam", say: "All my screens are green. I have six services, and each one says: my work is done!", gap: 0.4, do: (s) => s.cam(290, 200, 1.12) },
          { by: "gargi", say: "Then who does the work that nobody has?", gap: 1.1, do: (s) => s.cam(400, 200, 1.3) },
        ] },
      { name: "How the system works", draw: (d) => board(d, gate(d) + d.bike("bike", 700, 352, 0.9) + d.g("gift", 134, 324, `<rect x="-92" y="-20" width="184" height="40" rx="20" fill="#e85d9b"/>${d.text(0, 7, "New word: gift 🎁", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })
          + d.g("zero", 540, 338, `<rect x="-84" y="-17" width="168" height="34" rx="8" fill="#0f3d25"/>${d.text(0, 6, "0 errors, 0 alarms", { size: 17, w: 700, fill: "#7df0a8" })}`, { c: "h" })),
        lines: [
          { say: "Here's the system. Nobody gives orders. Each service only announces what has happened.", gap: 0.4 },
          { say: "Payments says: payment taken! The broker copies this news to everybody who listens.", gap: 0.5, do: (s) => news(s, "Paid", "#c9f2d6") },
          { say: "Pickup hears it, and sends a courier. This works for thirty-eight thousand parcels a day.", cap: "Pickup hears it, and sends a courier. This works for 38,000 parcels a day.", gap: 0.5, do: (s) => { s.on("pickup", "hot"); s.move("bike", -920, 0); } },
          { say: "But Pickup has a filter at its door. It lets in two words: normal, and express.", gap: 0.5, do: (s) => { s.off("pickup", "hot"); s.show("gate"); s.cam(440, 250, 1.4); } },
          { say: "On Monday, the company starts something new: gift wrapping. So there's a new word: gift.", gap: 0.4, do: (s) => { s.cam(); s.show("gift"); } },
          { say: "The news goes out again. Messages hears it. Invoices hears it. And at Pickup's door...", gap: 1, do: (s) => news(s, "Gift 🎁", "#ffc1dc", true) },
          { say: "Nothing. No error, and no alarm. Pickup has never heard of this parcel.", gap: 0.9, do: (s) => { s.cam(520, 290, 1.7); s.on("w6", "dead"); s.show("zero"); } },
        ] },
      { name: "The war room", draw: (d) => hall(d, `
          ${d.person("nachiket", 100, 262, { ...faces.nachiket, s: 1.12 })}${d.person("lopamudra", 246, 256, { ...faces.lopamudra, s: 1.12 })}${d.person("tukaram", 394, 256, { ...faces.tukaram, s: 1.12 })}${d.person("narottam", 540, 262, { ...faces.narottam, s: 1.12 })}
          <path d="M0 326H640V400H0Z" fill="#a8743f"/><path d="M0 326H640V337H0Z" fill="#c08a52"/>
          ${d.g("cups", 0, 0, `${[178, 322, 468].map((x) => `<path d="M${x} 340h22l-3 25h-16z" fill="#fff"/><path d="M${x + 2} 345h18l-1 7h-16z" fill="#a85f2c"/>`).join("")}`)}`),
        lines: [
          { by: "nachiket", say: "The fourteen messages are the fault! Something runs in a circle!", cap: "The 14 messages are the fault! Something runs in a circle!", gap: 0.3, do: (s) => s.cam(180, 245, 1.35) },
          { by: "lopamudra", say: "Why? Messages don't send couriers.", gap: 0.4, do: (s) => s.cam(240, 245, 1.4) },
          { by: "tukaram", say: "Who gets a call when a parcel isn't collected?", gap: 0.3, do: (s) => s.cam(420, 245, 1.35) },
          { by: "narottam", say: "The customer calls us.", gap: 0.6, do: (s) => s.cam(500, 245, 1.35) },
          { by: "tukaram", say: "So the customer is the alarm.", gap: 1, do: (s) => s.cam(430, 236, 1.45) },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#2a2350"/><circle cx="320" cy="196" r="180" fill="#352c66"/>
          <g transform="translate(320 186)"><circle r="104" fill="#fffaf0" stroke="#ffd54a" stroke-width="13"/>${Array.from({ length: 12 }, (_, k) => `<path d="M0 -89v-11" transform="rotate(${k * 30})" stroke="#2a2350" stroke-width="5"/>`).join("")}<path d="M0 0V-54" transform="rotate(115)" stroke="#2a2350" stroke-width="10" stroke-linecap="round"/><path d="M0 0V-80" transform="rotate(300)" stroke="#2a2350" stroke-width="7" stroke-linecap="round"/><circle r="9" fill="#e5484d"/></g>
          ${d.text(320, 344, "15:50, and the couriers finish at 19:00", { size: 23, w: 700, fill: "#fff" })}`,
        lines: [
          { say: "Now you. It's ten to four. The couriers finish at seven. You can do one thing first. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Switch off all messages, because 2,300 customers have complained" },
            { l: "B", t: "Send all news since Monday through the broker again" },
            { l: "C", t: "Ask the database which paid parcels have no pickup, and send couriers" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The phones get quiet, but the parcels still don't move. And now nobody complains at all. That's worse than before. C is better: ask which paid parcels have no pickup.",
            B: "Be careful. All customers since Monday would get their messages again. And the gifts still don't fit the filter. C is better: ask which paid parcels have no pickup.",
            C: "Good choice! You ask about the promise to the customer, and not about the machines." } },
        ] },
      { name: "The cause", draw: (d) => hall(d, `
          ${["Orders", "Payments", "Pickup"].map((n, k) => d.g("d" + k, 100 + k * 124, 132, `<rect x="-54" y="-38" width="108" height="76" rx="10" fill="#fff" stroke="#0002" stroke-width="2"/>${d.text(0, -8, n, { size: 18.5, w: 800 })}<circle cx="0" cy="16" r="13" fill="#35c46a"/><path d="M-6 16l5 5l8 -10" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, { c: "h" })).join("")}
          ${d.g("n62", 226, 236, `<rect x="-136" y="-44" width="272" height="88" rx="14" fill="#e85d9b"/>${d.text(0, -2, "62 parcels", { size: 34, w: 800, fill: "#fff" })}${d.text(0, 28, "paid, but no pickup. All gifts", { size: 18, w: 600, fill: "#fff" })}`, { c: "h" })}
          ${d.person("lopamudra", 516, 262, { ...faces.lopamudra, s: 1.3 })}
          ${d.g("tag", 226, 250, `<g transform="rotate(-5)"><rect x="-108" y="-40" width="216" height="84" rx="12" fill="#fff"/><rect x="-108" y="-40" width="216" height="26" rx="11" fill="#e5484d"/>${d.text(0, -21, "OWNER OF", { size: 16, w: 800, fill: "#fff" })}${d.text(0, 22, "the journey?", { size: 29, w: 800 })}</g>`, { c: "h" })}
          <path d="M0 344H640V400H0Z" fill="#8397a5"/>${d.g("rule", 320, 200, `<rect x="-320" y="-200" width="640" height="400" fill="#13263fF2"/>${d.text(0, -34, "Nobody owned the whole journey.", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 22, "A missing step makes no noise.", { size: 32, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`),
        lines: [
          { say: "One question to the database finds sixty-two parcels. All of them are gifts. The couriers go out the same evening.", cap: "One question to the database finds 62 parcels. All of them are gifts. The couriers go out the same evening.", gap: 0.6, do: (s) => s.show("n62") },
          { by: "lopamudra", say: "I asked every team: whose job is it that a paid parcel gets collected?", gap: 0.3, do: (s) => { s.hide("n62"); s.show("d0", "d1", "d2"); } },
          { by: "lopamudra", say: "Every team did its own work well. But this name tag is left over.", gap: 0.7, do: (s) => { s.show("tag"); s.cam(300, 215, 1.12); } },
          { say: "That's the cause. Nobody owned the whole journey. And a missing step makes no noise.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `
          <rect width="640" height="400" fill="#13263f"/><g stroke="#ffffff0d">${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 42} 0V400M0 ${k * 42}H640"/>`).join("")}</g>
          ${d.wire("a", 164, 210, 246, 210)}${d.wire("b", 394, 210, 478, 210)}
          ${d.node("pay", 92, 210, "Payments", { icon: "💳", w: 138 })}${d.node("pickup", 548, 210, "Pickup", { icon: "📦", w: 132 })}
          ${d.g("journey", 320, 210, `<rect x="-76" y="-60" width="152" height="120" rx="16" fill="#ffd54a"/>${d.text(0, -30, "Journey", { size: 24, w: 800, fill: "#3d2f06" })}<g transform="translate(0 18)"><circle r="31" fill="#fff" stroke="#3d2f06" stroke-width="5"/><path data-id="hand" d="M0 0V-21" stroke="#e5484d" stroke-width="5" stroke-linecap="round" class="sweep"/><circle r="4" fill="#3d2f06"/></g>`)}
          ${d.rooster("rooster", 320, 134, { s: 0.9, c: "h" })}${d.crow("crow", 486, 74, "KUKDOO-KOO!", 0.95)}
          ${d.g("late", 320, 302, `<rect x="-130" y="-20" width="260" height="40" rx="10" fill="#e5484d"/>${d.text(0, 7, "4 hours, and no answer!", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("before", 178, 352, `<rect x="-140" y="-26" width="280" height="52" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "Before: 5 days", { size: 23, w: 800, fill: "#ffb3b5" })}`, { c: "h" })}
          ${d.g("after", 464, 352, `<rect x="-140" y="-26" width="280" height="52" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "Now: 4 hours", { size: 23, w: 800, fill: "#8df5b4" })}`, { c: "h" })}`,
        lines: [
          { by: "narottam", say: "So we need a rooster. One that crows when nothing happens!", gap: 0.5, do: (s) => { s.show("rooster"); s.cam(320, 170, 1.35); } },
          { say: "Now one service owns the journey. After the payment, it tells Pickup: plan a courier. And it starts a clock.", gap: 0.4, do: (s) => { s.cam(); s.send([[92, 210], [320, 210]], { t: "Paid", fill: "#c9f2d6", ms: 1100 }); s.send([[320, 210], [548, 210]], { t: "Plan a courier!", fill: "#ffd9a8", wait: 2600, ms: 1500 }); s.on("hand", "go"); } },
          { say: "If no answer comes in four working hours, the rooster crows, and a person gets a call.", gap: 0.5, do: (s) => { s.off("hand", "go"); s.show("late", "crow"); s.on("rooster", "shake"); } },
          { say: "Before, a customer noticed it after five days. Now the team knows it after four hours.", gap: 0.8, do: (s) => { s.hide("late", "crow"); s.off("rooster", "shake"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => `
          <rect width="640" height="400" fill="#f6e7cf"/><path d="M0 318H640V400H0Z" fill="#a8743f"/><path d="M0 318H640V329H0Z" fill="#c08a52"/>
          <g transform="translate(116 346)"><ellipse cx="0" cy="0" rx="58" ry="8" fill="#0003"/><path d="M-46 -112H46L52 -8Q52 0 44 0H-44Q-52 0 -52 -8Z" fill="#cfe8ef" opacity=".85"/><path d="M-50 -46H50L52 -8Q52 0 44 0H-44Q-52 0 -52 -8Z" fill="#e0a93a"/><g fill="#f4cf6b" stroke="#a8781c" stroke-width="2">${[[-32, -14], [-8, -10], [18, -14], [36, -22], [-20, -32], [6, -30], [30, -40]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="7"/>`).join("")}</g><rect x="-50" y="-122" width="100" height="14" rx="6" fill="#7a4b2a"/><rect x="-42" y="-92" width="84" height="26" rx="4" fill="#fff"/>${d.text(0, -74, "it depends", { size: 16, w: 700 })}</g>
          ${d.rooster("rooster", 116, 214, { s: 1.15 })}
          <g transform="translate(408 172)"><rect x="-206" y="-138" width="412" height="262" rx="12" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${d.text(0, -96, "A new page in the Atlas", { size: 22, w: 700, fill: "#8a6a3a" })}<path d="M-170 -80H170" stroke="#e2cfa8" stroke-width="2"/>
          ${d.g("l1", 0, -40, d.text(0, 0, "Announce what happened.", { size: 25, w: 800 }) + d.text(0, 30, "Command what must happen.", { size: 25, w: 800 }), { c: "h" })}${d.g("l2", 0, 34, d.text(0, 0, "A repeat is normal. Be ready.", { size: 23, w: 700, fill: "#46586a" }), { c: "h" })}${d.g("l3", 0, 90, `<rect x="-184" y="-30" width="368" height="46" rx="10" fill="#ffd54a"/>${d.text(0, 0, "Somebody must notice the silence.", { size: 20, w: 800 })}`, { c: "h" })}</g>`,
        lines: [
          { by: "gargi", say: "Announce what happened. But command what must happen.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "A repeat is normal, so be ready for it. And somebody must notice the silence.", gap: 0.8, do: (s) => s.show("l2", "l3") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.on("rooster", "hop"); } },
        ] },
    ],
  };
  window.LabFilm.films["atl-c08"] = film;
})();
