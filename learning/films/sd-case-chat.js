/* The film of the chat case: one pair of sneakers, three parcels */
(() => {
  const T = window.LabFilm.people({
    gauri: ["w9", "Gauri, network engineer", { style: "bob", bindi: true, hair: "#1f1b1a", cloth: "#e2703a", skin: "#bd8050" }],
  });
  const room = (d, extra = "") => d.room("#e4e8f0", "#b6c0d2", { extra });
  const parcel = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-38" y="-30" width="76" height="60" rx="5" fill="#b8844a"/><path d="M-38 -30h76v14h-76Z" fill="#d09f62"/><path d="M-6 -30h12v60h-12Z" fill="#e8d3a6"/></g>`;
  const shoe = `<path d="M-30 6V-12Q-20 -18 -14 -8Q-8 0 0 -10L16 -2Q32 0 32 8V10H-30Z" fill="#e2703a" stroke="#fff" stroke-width="2"/><path d="M-30 12H32" stroke="#fffdf6" stroke-width="6" stroke-linecap="round"/>`;
  const shell = `<rect x="-92" y="-124" width="184" height="248" rx="22" fill="#23282f"/><rect x="-83" y="-108" width="166" height="216" rx="8" fill="#eef4fa"/>`;
  const msg = (d, y, t = "Yes, I'll take it") => `<rect x="-76" y="${y - 17}" width="152" height="34" rx="11" fill="#dff5e3" stroke="#0002"/>${d.text(0, y + 6, t, { size: 16, w: 700 })}`;
  const hills = `<path d="M-40 250Q70 90 190 250ZM120 250Q260 70 400 250ZM330 250Q470 110 600 250ZM520 250Q620 120 700 250Z" fill="#27365a"/>`;
  const hill = `<path d="M225 340Q320 110 415 340Z" fill="#33456b"/>`;
  const boxes = { k: [1, 2, "Kunal", "📱"], svc: [2.5, 2, "Chat service"], sel: [4, 2, "Seller", "👟"], msgs: [2.5, 3.4, "Messages", "", { drum: true }] };
  const hidden = Object.fromEntries(Object.entries(boxes).map(([id, [c, r, l, i, o = {}]]) => [id, [c, r, l, i, { ...o, c: "h" }]]));

  window.LabFilm.films["sd-case-chat"] = { title: "Yes, I'll take it. Three times.", cast: { ...T },
    scenes: [
      { name: "Three parcels", draw: (d) => `<rect width="640" height="400" fill="#4a5580"/><path d="M0 140H640V400H0Z" fill="#e9c9a0"/>
          <rect x="236" y="150" width="168" height="190" rx="8" fill="#7a4b2a"/><rect x="252" y="166" width="136" height="174" rx="4" fill="#96643c"/><circle cx="370" cy="256" r="6" fill="#f1cf6a"/>
          <circle cx="470" cy="210" r="60" fill="#ffd98a" fill-opacity=".35"/><path d="M460 196h20l6 26h-32Z" fill="#ffd98a"/>
          <path d="M0 340H640V400H0Z" fill="#98877a"/>
          ${d.title("Yes, I'll take it.", "Three times.", 52)}
          ${[230, 320, 410].map((x) => parcel(x, 338, 1.1)).join("")}`,
        lines: [{ say: "Kunal bought one pair of sneakers. This is what came.", cap: "Kunal bought 1 pair of sneakers. This is what came.", gap: 0.9 }] },
      { name: "In the train", draw: (d) => `<rect width="640" height="400" fill="#7d8898"/>
          <svg x="30" y="28" width="580" height="220" viewBox="0 0 580 220"><rect width="580" height="220" fill="#5b628f"/>${d.g("hills", 0, 0, hills, { c: "slow" })}${d.g("dark", 0, 0, `<rect width="580" height="220" fill="#0b0f24" opacity=".5"/>`, { c: "h" })}</svg>
          <rect x="30" y="28" width="580" height="220" rx="14" fill="none" stroke="#46586a" stroke-width="12"/><path d="M320 28v220" stroke="#46586a" stroke-width="8"/>
          ${[70, 590].map((x) => `<circle cx="${x}" cy="262" r="34" fill="#2c3947"/><path d="M${x - 58} 400q0 -106 58 -106t58 106Z" fill="#2c3947"/>`).join("")}
          ${d.who("kunal", 240, 290, 1.3)}<path d="M0 360H640V400H0Z" fill="#3d6f8e"/>
          ${d.sign("time", 110, 66, "21:40", { size: 24 })}
          ${d.g("ph", 450, 228, `${shell}${d.g("sig", 44, -88, `<path d="M0 6v-6M10 6v-12M20 6v-18" stroke="#2f8f6b" stroke-width="6"/>`)}${d.g("m1", 0, 0, msg(d, -52), { c: "h" })}${d.g("m2", 0, 0, msg(d, -10), { c: "h" })}${d.g("m3", 0, 0, msg(d, 32), { c: "h" })}${d.g("bang", -54, -88, `<circle r="13" fill="#e5484d"/>${d.text(0, 6, "!", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}${d.g("retry", 0, 80, `<rect x="-52" y="-18" width="104" height="36" rx="18" fill="#ffd54a"/>${d.text(0, 7, "Retry", { size: 19, w: 800 })}`, { c: "h" })}${d.g("finger", 34, 108, `<path d="M0 0l20 36" stroke="#c98d5b" stroke-width="20" stroke-linecap="round"/>`, { c: "h" })}`, { c: "h" })}`,
        lines: [
          { say: "It's Tuesday evening, on a train from Pune. Kunal writes to a seller.", do: (s) => { s.cam(360, 220, 1.08); s.show("ph", "time"); } },
          { by: "kunal", say: "Yes, I'll take it!", gap: 0.7, do: (s) => s.show("m1") },
          { say: "Then the train goes between the hills, and the signal is gone.", gap: 0.7, do: (s) => { s.cam(); s.move("hills", -70, 0); s.show("dark", "bang"); s.hide("sig"); } },
          { by: "kunal", say: "Not sent? Then I'll try again. And again.", gap: 0.8, do: (s) => { s.cam(380, 250, 1.1); s.show("retry", "finger", "m2", "m3"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#c9cfe4"/><path d="M0 340H640V400H0Z" fill="#8c97a6"/>${hill}
          ${d.g("a", 130, 212, `${shell}${msg(d, -20)}${d.g("ns", 0, 36, d.text(0, 0, "Not sent", { size: 22, w: 800, fill: "#a6303c" }), { c: "h" })}`)}
          ${d.g("b", 510, 212, `${shell}${d.g("y1", 0, 0, msg(d, -52), { c: "h" })}${d.g("y2", 0, 0, msg(d, -10), { c: "h" })}${d.g("y3", 0, 0, msg(d, 32), { c: "h" })}`)}
          ${d.sign("n1", 130, 50, "Kunal", { c: "", size: 22 })}${d.sign("n2", 510, 50, "Seller", { c: "", size: 22 })}
          ${d.g("q", 320, 138, d.text(0, 0, "?", { size: 70, w: 800, fill: "#33456b" }), { c: "h" })}`,
        lines: [
          { say: "Kunal's phone says: not sent. The seller's phone says: three times yes.", cap: "Kunal's phone says: not sent. The seller's phone says: 3 times yes.", gap: 0.7, do: (s) => s.show("ns", "y1", "y2", "y3") },
          { say: "Both phones are honest. So how can that be?", gap: 1, do: (s) => { s.show("q"); s.cam(320, 210, 1.04); } },
        ] },
      { name: "How the chat works", draw: (d) => d.system(hidden, ["k>svc", "svc>sel", "svc>msgs"], d.g("tick", 92, 214, `<circle r="20" fill="#2f8f6b"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })),
        lines: [
          { say: "Kunal's phone sends the message. The chat service saves it.", do: (s) => { s.show("k", "svc", "msgs"); s.go("k", "svc", { t: "yes", wait: 700 }); s.go("svc", "msgs", { t: "yes", wait: 2400 }); } },
          { say: "Then it passes the message on, and tells Kunal: sent!", gap: 0.7, do: (s) => { s.show("sel"); s.go("svc", "sel", { t: "yes", wait: 500 }); s.go("svc", "k", { t: "sent", fill: "#c9f2d6", wait: 2200 }); s.show("tick"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["ishaan", "sid", "ira", "gauri"], { tea: false, extra: `
          ${d.g("parcels", 396, 360, [-64, 0, 64].map((x) => parcel(x, 0, 0.75)).join(""))}
          ${d.g("ring", 396, 360, `<rect x="-104" y="-34" width="208" height="68" rx="20" fill="none" stroke="#c23b3b" stroke-width="4" stroke-dasharray="9 8"/>`, { c: "h" })}
          ${d.sign("small", 244, 80, "Small feature", { fill: "#fff1cf", size: 22 })}
          ${d.g("btn", 130, 80, `<rect x="-84" y="-34" width="168" height="68" rx="34" fill="#ffd54a" stroke="#b0812f" stroke-width="4"/>${d.text(0, 10, "Retry", { size: 30, w: 800 })}`, { c: "h" })}
          ${d.g("cloth", -100, 80, `<path d="M-92 -44H92L86 46Q60 36 44 48Q20 36 0 48Q-22 36 -44 48Q-62 36 -86 46Z" fill="#7d5a94" fill-opacity=".75"/>`, { c: "slow" })}
          ${d.g("train", 180, 360, `<path d="M-110 30Q-70 -44 -30 30ZM30 30Q70 -44 110 30Z" fill="#4f7a55"/><rect x="-40" y="2" width="38" height="22" rx="5" fill="#c2572b"/><rect x="2" y="2" width="38" height="22" rx="5" fill="#3d6f8e"/><path d="M-32 9h22M10 9h22" stroke="#fff1cf" stroke-width="6"/><path d="M-60 28H60" stroke="#46586a" stroke-width="4"/>`, { c: "h" })}` }),
        lines: [
          { by: "sid", say: "I built this chat in one sprint. It was a small feature!", gap: 0.8, do: (s) => { s.show("small"); s.cam(270, 210, 1.08); } },
          { by: "ishaan", say: "Let's take away the retry button. Then nobody can press it.", gap: 0.8, do: (s) => { s.hide("small"); s.show("btn", "cloth"); s.move("cloth", 230, 0); } },
          { by: "gauri", say: "Then a lost message stays lost. Trains will always have hills.", gap: 0.8, do: (s) => { s.hide("btn", "cloth"); s.cam(); s.show("train"); } },
          { by: "ira", say: "So how can we see that three messages are really one?", cap: "So how can we see that 3 messages are really 1?", gap: 0.9, do: (s) => { s.hide("train"); s.show("ring"); s.cam(400, 250, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 40, "Tuesday, 21:40. The train is in the hills"),
        lines: [
          { say: "Now you. The network is weak, and people try again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Never send a message twice" },
            { l: "B", t: "Delete messages with the same words" },
            { l: "C", t: "The phone gives each message its own ID" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then no parcel comes twice. But on a bad day, no message comes at all. C is better: try again safely.",
            B: "Careful! Sometimes people really say yes twice, and mean it. C is better: it knows the message, not only the words.",
            C: "Good choice! The ID stays the same at every try. So the service knows: I have this one already." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#c9cfe4"/><path d="M0 340H640V400H0Z" fill="#8c97a6"/>${hill}
          <path d="M150 140Q320 20 500 140" stroke="#46586a" stroke-width="3" stroke-dasharray="7 8" fill="none"/>
          ${d.g("a", 110, 216, `<g transform="scale(.78)">${shell}</g>${d.text(0, 8, "Kunal", { size: 20, w: 800 })}`)}
          ${d.node("svc", 522, 172, "Chat service", { w: 160 })}
          ${[0, 1, 2].map((k) => d.g("p" + k, 462 + k * 62, 290, parcel(0, 0, 0.72), { c: "h" })).join("")}
          ${d.g("tick", 522, 110, `<circle r="20" fill="#2f8f6b"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.g("lost", 382, 268, `<g transform="rotate(14)"><rect x="-30" y="-15" width="60" height="30" rx="7" fill="#c9f2d6" stroke="#0004"/>${d.text(0, 6, "sent", { size: 16, w: 700 })}</g>`, { c: "h" })}
          ${d.rule("Give each message one name.", "Save each name only once.")}`,
        lines: [
          { say: "The first yes did arrive. Only the answer got lost in the hills.", gap: 0.7, do: (s) => { s.send([[160, 140], [320, 80], [500, 140]], { t: "yes" }); s.send([[500, 180], [380, 150]], { t: "sent", fill: "#c9f2d6", wait: 2200, stop: true }); s.show("tick", "p0", "lost"); } },
          { say: "So the phone asked again, and the service thought: how nice, a new order!", gap: 0.8, do: (s) => { s.hide("lost"); [400, 1800].forEach((w) => s.send([[160, 140], [320, 80], [500, 140]], { t: "yes", wait: w })); s.show("p1", "p2"); } },
          { say: "Give each message one name. Save each name only once.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes, ["k>svc", "svc>sel", "svc>msgs"], `
          ${d.sign("id", 92, 100, "ID c1", { fill: "#ffd54a", c: "" })}
          ${d.g("ring", 466, 281, `<rect x="-66" y="-29" width="132" height="58" rx="16" fill="#ffd54a" opacity=".5"/>`, { c: "h" })}
          ${d.sign("map", 466, 281, "c1 = 183", { fill: "#fff1cf" })}
          ${d.g("tick", 92, 214, `<circle r="20" fill="#2f8f6b"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}
          ${d.g("clocks", 320, 64, `${d.wallClock(-70, 0, 9, 10)}${d.wallClock(70, 0, 9, 14)}${d.text(0, 7, "400 ms", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${[183, 184, 185].map((n, k) => d.g("n" + k, 230 + k * 90, 372, `<rect x="-36" y="-19" width="72" height="38" rx="8" fill="#dff5e3"/>${d.text(0, 7, String(n), { size: 20, w: 800 })}`, { c: "h" })).join("")}
          ${d.g("house", 160, 281, `<path d="M-32 -6L0 -36L32 -6Z" fill="#c2572b"/><rect x="-24" y="-6" width="48" height="38" fill="#fff1cf"/><rect x="-8" y="10" width="16" height="22" fill="#7a4b2a"/>`, { c: "h" })}
          ${d.then("Before: 3 tries, 3 parcels", "Now: 3 tries, 1 parcel", 372)}`),
        lines: [
          { say: "Now the message carries its ID. The service saves it as number one hundred and eighty-three.", cap: "Now the message carries its ID. The service saves it as number 183.", gap: 0.6, do: (s) => { s.go("k", "svc", { t: "yes · c1", wait: 500 }); s.go("svc", "msgs", { t: "yes · c1", wait: 2200 }); s.show("map"); } },
          { say: "The same ID comes again? Nothing new is saved. Kunal just hears: sent!", gap: 0.7, do: (s) => { s.go("k", "svc", { t: "yes · c1", wait: 300 }); s.go("svc", "k", { t: "sent", fill: "#c9f2d6", wait: 2200 }); s.show("ring", "tick"); } },
          { say: "The numbers also keep the order. Clocks can't: two servers were four hundred milliseconds apart.", cap: "The numbers also keep the order. Clocks can't: two servers were 400 milliseconds apart.", gap: 0.7, do: (s) => { s.hide("ring", "tick"); s.show("clocks", "n0", "n1", "n2"); } },
          { say: "The price: each chat has one home for its numbers. From far away, it takes a little longer.", gap: 0.8, do: (s) => { s.hide("clocks", "n0", "n1", "n2", "map"); s.show("before", "after", "house"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Save the message first,", "then pass it on."], "One ID against doubles, one number for order.", "Trying again must be safe.", `
          ${parcel(104, 288, 1.4)}
          ${d.g("s1", 104, 204, shoe, { c: "h" })}${parcel(104, 204, 1.4)}
          ${d.g("s2", 104, 112, shoe, { c: "h" })}${d.g("top", 104, 120, parcel(0, 0, 1.4))}`),
        lines: [
          { by: "gauri", say: "Save the message first, then pass it on.", do: (s) => s.show("l1") },
          { by: "sid", say: "One ID against doubles, and one number for the order.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "kunal", say: "Does anybody need sneakers? I have two pairs left.", cap: "Does anybody need sneakers? I have 2 pairs left.", gap: 0.9, do: (s) => { s.show("l3", "s1", "s2"); s.move("s1", -62, 0); s.move("s2", 0, -54); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
