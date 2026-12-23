/* The film of Case 1 of The Security Case Files: the login from two cities */
(() => {
  const T = window.LabFilm.team;
  const COL = { style: "bob", hair: "#2a1d1a", cloth: "#3f8f86", trim: "#ffe3b0", bindi: true, skin: "#bd8152" };
  // The cardboard pilot: y = his feet, about 270 high
  const captain = (d, id, x, y, s = 1, pocket = true) => d.g(id, x, y, `
    <path d="M20 -110L74 0H30Z" fill="#a87c48"/>
    <g fill="#d8ab6c" stroke="#d8ab6c" stroke-width="16" stroke-linejoin="round"><rect x="-32" y="-100" width="64" height="98"/><path d="M-48 -96V-166Q-48 -190 -22 -192H22Q48 -190 48 -166V-96Z"/><ellipse cx="0" cy="-222" rx="28" ry="32"/><path d="M-38 -236Q-42 -272 0 -274Q42 -272 38 -236Z"/></g>
    <rect x="-32" y="-100" width="64" height="98" fill="#24365c"/><path d="M0 -92V-2" stroke="#172440" stroke-width="4"/>
    <path d="M-48 -96V-166Q-48 -190 -22 -192H22Q48 -190 48 -166V-96Z" fill="#2f4a80"/><path d="M-14 -192L0 -168L14 -192Z" fill="#fff"/><path d="M-4 -176H4L7 -134L0 -126L-7 -134Z" fill="#1a2744"/>
    <path d="M-46 -112h18M-46 -104h18M28 -112h18M28 -104h18" stroke="#ffd54a" stroke-width="4"/>
    <rect x="-10" y="-202" width="20" height="14" fill="#c98f5f"/><ellipse cx="0" cy="-222" rx="28" ry="32" fill="#dba273"/>
    <circle cx="-10" cy="-224" r="4" fill="#22303c"/><circle cx="10" cy="-224" r="4" fill="#22303c"/><path d="M-17 -213Q0 -192 17 -213Z" fill="#fff" stroke="#8a4b2a" stroke-width="2.5"/>
    <path d="M-38 -240Q-42 -272 0 -274Q42 -272 38 -240Z" fill="#fff"/><rect x="-36" y="-246" width="72" height="10" fill="#24365c"/><path d="M-32 -237Q0 -222 32 -237Z" fill="#141c30"/><circle cx="0" cy="-256" r="7" fill="#ffd54a"/>
    ${pocket ? `<path d="M14 -170h9v24h-9zM24 -174h9v28h-9z" fill="#e85d9b"/><path d="M19 -172h9v24h-9z" fill="#ffd54a"/><rect x="11" y="-158" width="27" height="26" rx="3" fill="#1f3360" stroke="#fff" stroke-width="2"/>` : ""}`, { s });
  // A sign-in page, drawn as a door
  const door = (d, id, x, y, label, { frame = "#c99a5e", c = "" } = {}) => d.g(id, x, y, `<rect x="-62" y="-96" width="124" height="192" rx="8" fill="${frame}"/><rect x="-52" y="-86" width="104" height="182" rx="4" fill="#f4f7fb"/><rect x="-42" y="-76" width="84" height="54" rx="4" fill="#bfe0f2"/><path d="M-42 -22L-16 -58L2 -34L18 -50L42 -22Z" fill="#5d86a5"/><path d="M-22 -50L-16 -58L-9 -49Z" fill="#fff"/><rect x="-38" y="-8" width="76" height="16" rx="4" fill="#fff" stroke="#9fb3c4" stroke-width="2"/><rect x="-38" y="16" width="76" height="16" rx="4" fill="#fff" stroke="#9fb3c4" stroke-width="2"/><circle cx="38" cy="58" r="7" fill="#d9891e"/>${d.text(0, 66, "Sign in", { size: 17, w: 800, fill: "#2f4a80" })}${d.text(0, -108, label, { size: 19, w: 800, fill: "#fff" })}`, { c });
  const her = (d, x = 86) => `<rect x="${x - 64}" y="36" width="128" height="196" rx="14" fill="#dfe8ee"/>${d.person("her" + x, x, 170, { ...COL, s: 0.95 })}`;
  const hand = (d) => d.phone("phone", 86, 318, d.text(0, -22, "Is it you?", { size: 18.5, w: 700 }) + `<rect x="-34" y="2" width="68" height="38" rx="10" fill="#35c46a"/>` + d.text(0, 28, "Yes", { size: 22, w: 800, fill: "#fff" }), { s: 0.8 });
  const ticket = (d, id, x, y, c = "h", t = "14 days") => d.g(id, x, y, `<path d="M-62 -30H62V-10A10 10 0 0 0 62 10V30H-62V10A10 10 0 0 0 -62 -10Z" fill="#ffd54a" stroke="#a8781c" stroke-width="3"/>${d.text(0, -5, "TICKET", { size: 19, w: 800, fill: "#3d2f06" })}${d.text(0, 18, t, { size: 18, w: 700, fill: "#3d2f06" })}`, { c });
  const key = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="20" fill="none" stroke="#ffd54a" stroke-width="11"/><path d="M22 0H78M58 0V18M74 0V22" stroke="#ffd54a" stroke-width="11" stroke-linecap="round"/>`, { c });
  const city = (d, id, x, name, sky, c) => d.g(id, x, 250, `<rect x="-130" y="-98" width="260" height="206" rx="16" fill="${sky}"/>${name === "Lucknow" ? `<path d="M-130 60V20h30v-24q14 -26 28 0v24h20v88H-130ZM60 108V10h20v-26q16 -30 32 0v26h18v90Q130 108 116 108Z" fill="#0002"/>` : `<path d="M-116 108V-20h34v128ZM-72 108V20h26v88ZM60 108V-44h30v152ZM94 108V4h24v104Z" fill="#0003"/>`}<rect x="-130" y="68" width="260" height="40" rx="12" fill="#13263f"/>${name === "Lucknow" ? "" : d.text(-14, 95, name + "  10:41", { size: 21, w: 800, fill: "#fff" })}<circle cx="106" cy="88" r="12" fill="#35c46a"/><path d="M100 88l5 5l8 -10" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, { c });

  window.LabFilm.films["lock-c01"] = {
    title: "The login from two cities",
    cast: { ...T },
    scenes: [
      { name: "Two cities", draw: (d) => `${d.night()}${d.title("The login", "from two cities")}
          ${city(d, "c1", 170, "Lucknow", "#9ccbe0", "")}${d.person("her1", 170, 262, { ...COL, s: 0.9 })}<rect x="40" y="318" width="260" height="40" rx="12" fill="#13263f"/>${d.text(156, 345, "Lucknow  10:41", { size: 21, w: 800, fill: "#fff" })}<circle cx="276" cy="338" r="12" fill="#35c46a"/>
          ${d.g("c2", 0, 0, city(d, "c2in", 470, "Mumbai", "#f0b48a", "") + `<path d="M412 318V292Q414 266 446 260V246A32 36 0 1 1 494 246V260Q526 266 528 292V318Z" fill="#ffffff30" stroke="#fff" stroke-width="4" stroke-dasharray="9 8"/>` + d.text(470, 236, "?", { size: 44, w: 800, fill: "#fff" }), { c: "h" })}`,
        lines: [
          { say: "On a Tuesday morning, a woman is at work in Lucknow.", gap: 0.4 },
          { say: "At the same time, she signs in from Mumbai. And the computer says: welcome!", gap: 0.8, do: (s) => { s.show("c2");  } },
        ] },
      { name: "A pilot on the stairs", draw: (d) => `${d.tala("#dfe6ea")}${d.who("kamakshi", 310, 262, 1.3)}${captain(d, "captain", 490, 344, 1.02)}${d.table()}${d.cups(120, 330)}
          ${d.g("n22", 126, 214, `<rect x="-98" y="-62" width="196" height="124" rx="14" fill="#c0392b"/>${d.text(0, -8, "22", { size: 54, w: 800, fill: "#fff" })}${d.text(0, 20, "refunds changed", { size: 20, w: 700, fill: "#fff" })}${d.text(0, 46, "1,034,000 rupees", { size: 19, w: 700, fill: "#ffd9a8" })}`, { c: "h" })}
          ${d.g("bus", -170, 316, `<rect x="-130" y="-104" width="260" height="98" rx="16" fill="#e8a33d"/><rect x="-130" y="-34" width="260" height="12" fill="#c0392b"/>${[-112, -52, 8, 68].map((x) => `<rect x="${x}" y="-90" width="48" height="42" rx="5" fill="#dff0f8"/>`).join("")}<circle cx="32" cy="-62" r="13" fill="#bd8152"/><path d="M17 -62Q16 -80 32 -80Q48 -80 47 -62Q40 -72 32 -72Q24 -72 17 -62Z" fill="#2a1d1a"/><circle cx="-74" cy="-4" r="20" fill="#26303a"/><circle cx="74" cy="-4" r="20" fill="#26303a"/><circle cx="-74" cy="-4" r="8" fill="#cfd6dc"/><circle cx="74" cy="-4" r="8" fill="#cfd6dc"/>`, { c: "slow" })}`,
        lines: [
          { say: "This is Kamakshi, from a travel company. And this is a pilot. He's made of cardboard.", gap: 0.5, do: (s) => s.cam(400, 210, 1.2) },
          { by: "kamakshi", say: "I was at a travel fair when they called me. I didn't dare to leave him there!", gap: 0.6, do: (s) => { s.cam(420, 190, 1.35); s.on("captain", "hop"); } },
          { by: "kamakshi", say: "Somebody has changed the bank accounts of twenty-two refunds. In the name of my best colleague!", cap: "Somebody has changed the bank accounts of 22 refunds. In the name of my best colleague!", gap: 0.4, do: (s) => { s.off("captain", "hop"); s.cam(); s.show("n22"); } },
          { by: "kamakshi", say: "But this morning, she was on the bus!", gap: 0.8, do: (s) => { s.hide("n22"); s.move("bus", 320, 0); } },
        ] },
      { name: "How she signs in", draw: (d) => `${d.grid()}${d.wire("w1", 152, 150, 206, 150)}${d.wire("w2", 132, 318, 226, 270)}${d.wire("w3", 334, 140, 470, 140)}${d.wire("w4", 534, 168, 534, 262)}
          ${her(d)}${hand(d)}${door(d, "door", 270, 190, "Sign-in page")}${d.node("safar", 534, 140, "Safar", { icon: "✈️", w: 128 })}${d.node("bank", 534, 290, "Bank", { icon: "🏦", w: 128 })}
          ${ticket(d, "ticket", 402, 206)}${d.sign("pass", 270, 336, "19 characters", { fill: "#ffd54a", size: 22 })}${d.sign("how", 270, 190, "How?", { fill: "#e5484d", ink: "#fff", size: 42 })}${d.sign("six", 520, 348, "every day at 18:00", { fill: "#dff5e3", size: 18 })}`,
        lines: [
          { say: "She types her password on the sign-in page. It has nineteen characters.", cap: "She types her password on the sign-in page. It has 19 characters.", gap: 0.4, do: (s) => { s.cam(237, 200, 1.35); s.show("pass"); s.send([[150, 150], [270, 190]], { t: "••••••", fill: "#fff" }); } },
          { say: "Then the page asks her phone: is it you? And she says yes.", gap: 0.4, do: (s) => { s.cam(170, 270, 1.4); s.hide("pass"); s.on("phone", "shake"); s.send([[110, 310], [270, 240]], { t: "Yes!", fill: "#c9f2d6", wait: 1800 }); } },
          { say: "Now she gets a ticket. It opens Safar, the refund program, for fourteen days.", cap: "Now she gets a ticket. It opens Safar, the refund program, for 14 days.", gap: 0.4, do: (s) => { s.off("phone", "shake"); s.cam(420, 180, 1.3); s.show("ticket"); s.on("safar", "hot"); } },
          { say: "And every evening at six, Safar sends the refunds to the bank.", gap: 0.4, do: (s) => { s.cam(); s.off("safar", "hot"); s.show("six"); s.on("bank", "hot"); s.send([[534, 140], [534, 290]], { t: "Refunds", fill: "#ffd9a8", ms: 1400 }); } },
          { say: "Everything looks right. So how did the visitor get in?", gap: 1, do: (s) => { s.off("bank", "hot"); s.hide("six"); s.show("how"); s.cam(300, 200, 1.04); s.on("door", "shake"); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.tala("#dfe6ea")}${captain(d, "captain", 322, 330, 0.88)}${d.who("somnath", 84, 262, 1.12)}${d.who("ratnakar", 208, 262, 1.12)}${d.who("trivikram", 436, 262, 1.12)}${d.who("damayanti", 560, 262, 1.12)}${d.table()}${d.cups(140, 250, 380, 494)}
          ${d.sign("s931", 320, 366, "09:31 new password", { fill: "#c9f2d6", size: 22 })}${d.sign("s947", 320, 366, "09:47 “she” is still working!", { fill: "#e5484d", ink: "#fff", size: 22 })}`,
        lines: [
          { by: "somnath", say: "He's a genius! He has broken the password!", gap: 0.3, do: (s) => s.cam(150, 230, 1.45) },
          { by: "trivikram", say: "Or he never needed it. She got a new one this morning.", gap: 0.4, do: (s) => { s.cam(400, 270, 1.3); s.show("s931"); } },
          { by: "ratnakar", say: "And sixteen minutes later, somebody was still working in her name.", gap: 0.7, do: (s) => { s.hide("s931"); s.show("s947"); s.cam(300, 270, 1.25); } },
          { by: "damayanti", say: "Somnath, what does the captain's uniform prove?", gap: 0.5, do: (s) => { s.hide("s947"); s.cam(450, 200, 1.4); } },
          { by: "somnath", say: "That he's a pilot?", gap: 0.5, do: (s) => s.cam(200, 200, 1.4) },
          { by: "damayanti", say: "He's cardboard, Somnath.", gap: 1, do: (s) => { s.cam(322, 180, 1.6); s.on("captain", "shake"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, and the next file goes at 18:00") + d.sign("saved", 116, 190, ["13", "stopped"], { fill: "#c9f2d6", size: 34 }) + d.sign("gone", 524, 190, ["9", "gone"], { fill: "#ffd3d4", size: 34 }),
        lines: [
          { say: "Now you. It's twenty past ten. At six, more money goes to the bank. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Give her one more new password and a new second step" },
            { l: "B", t: "Block the strange network address, and watch quietly" },
            { l: "C", t: "End all her sessions, and hold back tonight's file" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It feels safe, but it's not enough. The visitor already has an open ticket, and a ticket doesn't ask for a password. C is better: end all sessions, and hold back the file.",
            B: "An address is easy to change. After a minute, the visitor comes back from another one, and the ticket is still good. C is better: end all sessions, and hold back the file.",
            C: "Good choice! You take away the open ticket. And tonight's money is safe." } },
          { say: "The team stops thirteen refunds in time. But nine are already gone.", cap: "The team stops 13 refunds in time. But 9 are already gone.", gap: 0.7, do: (s) => s.show("saved", "gone") },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}${d.wire("w1", 152, 150, 196, 150)}${d.wire("w2", 324, 150, 436, 150)}${d.wire("w3", 132, 330, 500, 290)}
          ${her(d)}${hand(d)}${door(d, "copy", 260, 190, "The copy", { frame: "#e5484d" })}${door(d, "real", 500, 190, "The real page")}${ticket(d, "ticket", 500, 336)}
          ${d.g("names", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263f"/><rect x="-270" y="-130" width="540" height="92" rx="14" fill="#dff5e3"/><rect x="-270" y="14" width="540" height="92" rx="14" fill="#ffe0e0"/>
            <text x="0" y="-74" text-anchor="middle" font-size="34" font-weight="800" fill="#22303c">login<tspan fill="#1f9d55" font-size="64">.</tspan>yatramitra.example</text><text x="0" y="70" text-anchor="middle" font-size="34" font-weight="800" fill="#22303c">login<tspan fill="#e5484d" font-size="64">-</tspan>yatramitra.example</text>${d.text(0, -146, "The real page", { size: 20, w: 800, fill: "#7df0a8" })}${d.text(0, 136, "A copy, three days old", { size: 20, w: 800, fill: "#ffb3b5" })}${["#1f9d55", "#e5484d"].map((c, k) => d.g("ring" + k, -114, k ? 54 : -81, `<circle r="27" fill="none" stroke="${c}" stroke-width="7"/>`, { c: "h" })).join("")}`)}`,
        lines: [
          { say: "On Tuesday, she got a mail with a link. Look at the two addresses.", gap: 0.7 },
          { by: "kamakshi", say: "There's a dot. And there's a line!", gap: 0.7, do: (s) => { s.show("ring0", "ring1"); s.cam(320, 200, 1.05); } },
          { say: "The page was a copy. It passed everything on to the real page, at the same moment.", gap: 0.5, do: (s) => { s.hide("names"); s.cam(); s.send([[110, 150], [260, 170], [500, 170]], { t: "••••••", fill: "#fff", wait: 700, ms: 1300 }); } },
          { say: "The real page asked her phone, and she said yes. But the ticket went to the copy.", gap: 0.9, do: (s) => { s.on("phone", "hop"); s.show("ticket"); s.move("ticket", -240, 0); s.on("copy", "shake"); } },
        ] },
      { name: "The uniform", draw: (d) => `${d.tala("#dfe6ea")}${d.who("kamakshi", 180, 262, 1.3)}${captain(d, "captain", 420, 384, 1.3)}
          ${d.g("passport", 452, 44, `<rect x="-20" y="-28" width="40" height="56" rx="5" fill="#7b1e2e" stroke="#ffd54a" stroke-width="2.5"/><circle cy="-6" r="9" fill="none" stroke="#ffd54a" stroke-width="3"/><path d="M-10 14h20" stroke="#ffd54a" stroke-width="3"/>`, { c: "h" })}${d.table(338)}${d.rule("We checked who she was.", "Nobody checked the door.")}`,
        lines: [
          { by: "kamakshi", say: "At the fair, an old man put his passport in this pocket.", gap: 0.4, do: (s) => { s.cam(350, 200, 1.12); s.show("passport"); s.move("passport", 0, 118); } },
          { by: "kamakshi", say: "And he told me: but he's wearing a uniform!", gap: 0.8, do: (s) => { s.cam(400, 170, 1.5); s.on("captain", "hop"); } },
          { say: "That's the cause. We checked who she was. Nobody checked the door.", gap: 1.1, do: (s) => { s.off("captain", "hop"); s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${her(d)}${door(d, "copy", 250, 190, "The copy", { frame: "#e5484d" })}${door(d, "real", 510, 190, "The real page")}
          ${key(d, "key", 340, 330)}${d.sign("no", 250, 190, "No!", { fill: "#e5484d", ink: "#fff", size: 40 })}${d.sign("yes", 510, 190, "Hello!", { fill: "#35c46a", ink: "#fff", size: 30 })}
          ${ticket(d, "old", 380, 146)}${d.g("cross", 380, 146, `<path d="M-50 -24L50 24M50 -24L-50 24" stroke="#e5484d" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}${ticket(d, "new", 380, 236, "h", "8 hours")}
          ${d.sign("before", 172, 350, "Before: 22 h 43 min", { fill: "#ffd3d4", size: 23 })}${d.sign("after", 470, 350, "Now: 9 minutes", { fill: "#c9f2d6", size: 23 })}`,
        lines: [
          { say: "Now everybody who moves money has a passkey. It's a key that fits only the real page.", gap: 0.5, do: (s) => { s.show("key", "yes"); s.move("key", 144, 0); s.cam(400, 220, 1.2); } },
          { say: "At the copy, the key does nothing. There's no yes that she could give away.", gap: 0.6, do: (s) => { s.hide("yes"); s.move("key", -116, 0); s.show("no"); s.on("copy", "shake"); s.cam(290, 220, 1.1); } },
          { say: "A ticket lives for eight hours now.", cap: "A ticket lives for 8 hours now.", gap: 0.4, do: (s) => { s.off("copy", "shake"); s.hide("key"); s.cam(380, 200, 1.25); s.show("old", "new"); s.show("cross"); } },
          { say: "Before, it took almost a day to notice a strange session. Now, in a test, nine minutes.", cap: "Before, it took almost a day to notice a strange session. Now, in a test, 9 minutes.", gap: 0.8, do: (s) => { s.cam(); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["We checked who she was.", "Nobody checked the door."], "Use a key that fits only one door.", "End the session, too!", captain(d, "captain", 100, 346, 0.95, false) + `<g transform="translate(212 352)"><path d="M-16 -34h15v30h-15z" fill="#e85d9b"/><path d="M3 -36h15v32h-15z" fill="#ffd54a"/><path d="M-22 -20H24V8Q24 14 18 14H-16Q-22 14 -22 8Z" fill="#1f3360" stroke="#fff" stroke-width="2.5"/></g>`),
        lines: [
          { by: "damayanti", say: "Use a key that fits only one door. And after a theft, end the session, too.", gap: 0.5, do: (s) => s.show("l1", "l2", "l3") },
          { by: "kamakshi", say: "And our captain? He can smile as much as he likes. I've taken away his pocket!", gap: 0.8, do: (s) => { s.on("captain", "hop"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("captain", "hop"); } },
        ] },
    ],
  };
})();
