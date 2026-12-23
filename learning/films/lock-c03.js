/* The film of Case 3 of The Security Case Files: the invoice with the right logo */
(() => {
  const T = window.LabFilm.team;
  const HIM = { style: "side", hair: "#2a211d", cloth: "#4b7f52", trim: "#f3e2b5", skin: "#b57a4c" };
  // A tin of the children's telephone; the open side looks to the right (or left with flip)
  const tin = (d, id, x, y, s = 1, flip = false, c = "") => d.g(id, x, y, `<g transform="scale(${flip ? -1 : 1} 1)"><path d="M-46 -42H40V42H-46Z" fill="#b9c4cc"/><path d="M-46 -26H40V26H-46Z" fill="#2d6fa8"/><path d="M-46 -42V42M-34 -42V42M28 -42V42" stroke="#8c99a3" stroke-width="4"/><ellipse cx="40" cy="0" rx="15" ry="42" fill="#5d6a74" stroke="#dfe6ea" stroke-width="5"/><ellipse cx="-46" cy="0" rx="9" ry="42" fill="#d4dce1"/><path d="M-20 0q8 -16 16 0t16 0" stroke="#ffd54a" stroke-width="5" fill="none" stroke-linecap="round"/></g>`, { s, c });
  const thread = (id, path, w = 4) => `<path data-id="${id}" d="${path}" stroke="#e5484d" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const card = (d, id, x, face, talk = id) => `<rect x="${x - 64}" y="36" width="128" height="196" rx="14" fill="#dfe8ee"/>${d.person(talk, x, 170, { ...face, s: 0.95 })}`;
  const box = (d, id, x, y, label, s = 1) => d.g(id, x, y, `<path d="M-62 46V-18Q-62 -52 -28 -52H34Q66 -52 66 -18V46Z" fill="#c0392b"/><path d="M-62 46V-18Q-62 -52 -28 -52Q6 -52 6 -18V46Z" fill="#e05a47"/><rect x="-48" y="-14" width="40" height="9" rx="4" fill="#5a1710"/><path d="M42 -20V-74H64V-58H46" fill="#ffd54a" stroke="#ffd54a" stroke-width="5" stroke-linejoin="round"/>${d.text(2, 28, label, { size: 19, w: 800, fill: "#fff" })}`, { s });
  const oldPhone = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-44 40L-32 -8H32L44 40Z" fill="#24507a"/><circle cx="0" cy="17" r="17" fill="#f4f7fb"/><circle cx="0" cy="17" r="6" fill="#24507a"/><path d="M-54 -8Q-54 -36 0 -36Q54 -36 54 -8H30V-18H-30V-8Z" fill="#1a3c5e"/>`, { s, c });
  const ghost = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-46 60V34Q-44 8 -16 2V-12A30 34 0 1 1 16 -12V2Q44 8 46 34V60Z" fill="#ffffff2e" stroke="#fff" stroke-width="4" stroke-dasharray="9 8"/>${d.text(0, -22, "?", { size: 38, w: 800, fill: "#fff" })}`, { c });
  const letter = (d, id, x, y) => d.g(id, x, y, `<rect x="-112" y="-150" width="224" height="300" rx="6" fill="#fffef8" stroke="#0002" stroke-width="2"/><path d="M-72 -128q24 30 0 46q-24 -16 0 -46Z" fill="#2d6fa8"/>${d.text(24, -96, "Neel Rang", { size: 25, w: 800, fill: "#2d6fa8" })}<path d="M-88 -66H88" stroke="#2d6fa8" stroke-width="3"/>${d.text(0, -32, "We have a", { size: 22, w: 700 })}${d.text(0, -4, "new bank account", { size: 22, w: 800 })}<path d="M-84 24H84M-84 44H70M-84 64H80" stroke="#c4ccd3" stroke-width="7" stroke-linecap="round"/><circle cx="62" cy="108" r="27" fill="none" stroke="#c0392b" stroke-width="5"/><path d="M50 108l9 9l16 -19" stroke="#c0392b" stroke-width="6" fill="none"/>`);
  const work = (d) => `${d.grid()}${d.wire("w1", 104, 108, 104, 188)}${d.wire("w2", 172, 230, 256, 180)}${d.wire("w3", 384, 90, 466, 90)}${d.wire("w4", 536, 118, 536, 200)}
    ${d.node("neel", 104, 80, "Neel Rang", { icon: "🧵", w: 150 })}${box(d, "mail", 104, 238, "Mailbox")}${card(d, "him", 320, HIM, "asker")}${d.node("pay", 536, 90, "Payments", { icon: "💳", w: 140 })}`;
  const acc = (d, id, label, fill, c = "") => d.g(id, 536, 230, `<rect x="-80" y="-32" width="160" height="64" rx="12" fill="${fill}"/>${d.text(0, 7, label, { size: 21, w: 800 })}`, { c });

  window.LabFilm.films["lock-c03"] = {
    title: "The invoice with the right logo",
    cast: { ...T, tin: { name: "The tin", color: "#ffb3b5", voice: "am_fenrir", like: /daniel|george|arthur/i, pitch: 1.4 }, asker: { name: "The colleague who asked back", color: "#b9e6b4", voice: "am_michael", like: /rishi|aman|alex/i, pitch: 1.08 } },
    scenes: [
      { name: "Two tins", draw: (d) => `${d.night()}${thread("thr", "M190 280Q320 350 450 280")}${tin(d, "tin", 510, 280, 1.3)}${tin(d, "tin1", 130, 280, 1.3, true)}${d.title("The invoice", "with the right logo")}
          ${d.bubble("q", 164, 190, "Is it really you?")}${d.crow("yes", 480, 182, "Yes! It's me!", 1.1)}${d.sign("six", 320, 366, "6,000,000 rupees", { fill: "#e5484d", ink: "#fff", size: 30 })}`,
        lines: [
          { say: "A question goes into a tin: is it really you?", gap: 0.4, do: (s) => { s.show("q"); s.on("tin1", "hop"); } },
          { by: "tin", say: "Of course it's me!", gap: 0.5, do: (s) => { s.off("tin1", "hop"); s.show("yes"); s.on("tin", "shake"); } },
          { say: "This answer cost six million rupees.", gap: 0.7, do: (s) => { s.off("tin", "shake"); s.show("six"); } },
        ] },
      { name: "Up the stairs", draw: (d) => `${d.tala()}${d.who("vaijayanti", 320, 262, 1.3)}${d.table()}${thread("thr", "M190 318Q320 420 450 318")}${tin(d, "t1", 146, 318, 0.95, true)}${tin(d, "t2", 494, 318, 0.95)}
          ${d.g("pays", 120, 196, ["1,840,000", "2,260,000", "1,900,000"].map((t, k) => `<rect x="-90" y="${-62 + k * 44}" width="180" height="38" rx="9" fill="#c0392b"/>` + d.text(0, -35 + k * 44, t, { size: 23, w: 800, fill: "#fff" })).join(""), { c: "h" })}
          ${oldPhone(d, "tel", 520, 238, 1, "h")}${d.bubble("which", 508, 172, "Which new account?", { fill: "#ffd54a" })}`,
        lines: [
          { say: "Vaijayanti comes running up the stairs. She's a head of finance, and she has two tins.", gap: 0.4, do: (s) => s.cam(320, 230, 1.1) },
          { by: "vaijayanti", say: "It's a telephone for children. We were packing for a trade fair!", gap: 0.5, do: (s) => { s.cam(320, 250, 1.3); s.on("t1", "hop"); s.on("t2", "hop"); } },
          { by: "vaijayanti", say: "But three payments are gone. All to the new account of our supplier.", gap: 0.4, do: (s) => { s.off("t1", "hop"); s.off("t2", "hop"); s.cam(); s.show("pays"); } },
          { by: "vaijayanti", say: "This morning, the supplier called. And she said: which new account?", gap: 1, do: (s) => { s.show("tel", "which"); s.on("tel", "shake"); } },
        ] },
      { name: "Everything was right", draw: (d) => `${d.grid("#e9dcc6")}${letter(d, "letter", 170, 200)}
          ${d.sign("k1", 450, 84, "✓ The right logo", { fill: "#c9f2d6", size: 25 })}${d.sign("k2", 450, 158, "✓ The right address", { fill: "#c9f2d6", size: 25 })}${d.sign("k3", 450, 232, "✓ The right numbers", { fill: "#c9f2d6", size: 25 })}${d.sign("k4", 450, 314, "✗ The wrong account", { fill: "#e5484d", ink: "#fff", size: 25 })}`,
        lines: [
          { say: "The mail about the new account had the right logo. It came from the right address.", gap: 0.3, do: (s) => { s.on("letter", "hop"); s.show("k1", "k2"); } },
          { say: "It even had the right invoice numbers. So why did the money go to a stranger?", gap: 1, do: (s) => { s.off("letter", "hop"); s.show("k3", "k4"); } },
        ] },
      { name: "How they pay", draw: (d) => `${work(d)}${acc(d, "old", "Old account", "#c9f2d6")}${acc(d, "new", "New account", "#ffb3b5", "h")}
          ${d.sign("ask", 210, 332, "11:41 Is that right?", { size: 21 })}${d.sign("ans", 210, 332, "12:06 Yes! And a letter", { size: 21, fill: "#ffd54a" })}
          ${d.sign("m1", 130, 340, "1,840,000", { fill: "#ffd54a", size: 21 })}${d.sign("m2", 320, 340, "2,260,000", { fill: "#ffd54a", size: 21 })}${d.sign("m3", 510, 340, "1,900,000", { fill: "#ffd54a", size: 21 })}`,
        lines: [
          { say: "For eleven years, Neel Rang has dyed the yarn for Dhaga. The invoices come by mail.", gap: 0.4, do: (s) => { s.on("neel", "hot"); s.send([[104, 80], [104, 230], [310, 170]], { t: "Invoice", fill: "#fff", wait: 1500, ms: 1200 }); } },
          { say: "Then a mail asks for a new bank account. A careful colleague asks back: is that right?", gap: 0.4, do: (s) => { s.off("neel", "hot"); s.show("ask"); s.send([[300, 180], [104, 230]], { t: "Is that right?", fill: "#c9e2ff", wait: 2600, ms: 1300 }); } },
          { say: "The answer comes after twenty-five minutes: yes!", cap: "The answer comes after 25 minutes: yes!", gap: 0.5, do: (s) => { s.hide("ask"); s.show("ans"); s.on("mail", "hop"); s.send([[104, 230], [300, 180]], { t: "Yes!", fill: "#ffd54a", wait: 900, ms: 1300 }); } },
          { say: "So he changes the account. And on three Mondays, the money goes out.", gap: 0.7, do: (s) => { s.off("mail", "hop"); s.hide("ans", "old"); s.show("new", "m1", "m2", "m3"); s.cam(); [0, 1, 2].forEach((k) => s.send([[536, 90], [536, 230]], { t: "Money", fill: "#ffd54a", wait: 1500 + k * 800 })); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.tala()}${d.who("somnath", 90, 262, 1.15)}${d.who("kalindi", 238, 262, 1.15)}${d.who("vaijayanti", 402, 262, 1.15)}${d.who("trivikram", 550, 262, 1.15)}${d.table()}${d.cups(150, 470)}
          ${d.g("ph", 320, 362, `<rect x="-58" y="-20" width="116" height="38" rx="9" fill="#23282f"/><rect x="-46" y="-13" width="80" height="24" rx="3" fill="#9ccbe0"/>${d.text(-6, 5, "Bank", { size: 17, w: 800 })}<circle cx="46" cy="-1" r="5" fill="#35c46a"/>`)}
          ${d.g("notes", 320, 300, `<g fill="#fff" stroke="#7a2b10" stroke-width="1.5" font-size="46" font-weight="800"><text x="-46" y="24">♪</text><text x="-10" y="4">♫</text><text x="30" y="28">♪</text></g>`, { c: "h" })}`,
        lines: [
          { by: "somnath", say: "One letter in the address is false! An artist has painted it!", gap: 0.4, do: (s) => s.cam(200, 200, 1.4) },
          { by: "vaijayanti", say: "Can we write to the supplier?", gap: 0.3, do: (s) => s.cam(390, 200, 1.4) },
          { by: "trivikram", say: "To which address?", gap: 0.5, do: (s) => s.cam(430, 210, 1.5) },
          { by: "vaijayanti", say: "The one we always... Oh no.", gap: 0.9, do: (s) => s.cam(402, 210, 1.75) },
          { by: "kalindi", say: "May I ask who's on the phone with the bank, please?", gap: 0.4, do: (s) => { s.cam(290, 260, 1.4); s.on("ph", "shake"); } },
          { by: "vaijayanti", say: "A flute.", gap: 1, do: (s) => { s.cam(340, 260, 1.4); s.show("notes"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.stopwatch(10, 40, "10:40, and the money is moving")}
          ${d.g("frozen", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#2a2350"/>${d.text(0, -84, "6,000,000 rupees", { size: 36, w: 800, fill: "#fff" })}<rect x="-280" y="-46" width="116" height="84" rx="10" fill="#7fd0f5"/><rect x="-158" y="-46" width="438" height="84" rx="10" fill="#e5484d"/>${d.text(-222, 9, "❄️", { size: 34 })}${d.text(60, 8, "4,760,000 gone", { size: 30, w: 800, fill: "#fff" })}${d.text(-280, 76, "1,240,000 frozen", { size: 25, w: 800, fill: "#7fd0f5", a: "start" })}`, { c: "h" })}`,
        lines: [
          { say: "Now you. It's ten forty, and the money is moving. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Write to the supplier's mailbox, and ask for a full statement" },
            { l: "B", t: "Call the bank's emergency number, and ask to freeze all three payments" },
            { l: "C", t: "Disconnect the mail system, and change all passwords at Dhaga" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Careful, the visitor reads that mailbox. They'd know that you've noticed, and they'd empty the account within minutes. B is better: call the bank first.",
            B: "Good choice! Stolen money moves on quickly, so each hour counts.",
            C: "That sounds thorough, but it costs hours. And no sign points to Dhaga's own mailboxes yet. The money won't wait. B is better: call the bank first." } },
          { say: "The bank can freeze only a small part. The rest is gone for now.", gap: 0.8, do: (s) => s.show("frozen") },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}${d.wire("w1", 104, 108, 230, 180)}${d.wire("w2", 368, 190, 482, 160)}${d.node("neel", 104, 80, "Neel Rang", { icon: "🧵", w: 150 })}${ghost(d, "ghost", 300, 128)}${box(d, "mail", 298, 214, "Mailbox", 1.15)}
          ${card(d, "him", 548, HIM, "asker")}${d.sign("same", 200, 330, "accounts@neelrang.example ✓", { fill: "#c9f2d6", size: 22 })}
          ${d.g("folder", 126, 316, `<path d="M-90 -46H-34L-22 -32H90V46H-90Z" fill="#e8a33d"/><path d="M-90 -22H90V46H-90Z" fill="#ffc862"/>${d.text(0, 18, "Old newsletters", { size: 21, w: 800, fill: "#5a3a08" })}`, { c: "h" })}
          ${d.sign("isit", 440, 318, "Is that right?", { fill: "#c9e2ff", size: 23 })}${d.sign("yes", 440, 318, "Yes!", { fill: "#e5484d", ink: "#fff", size: 34 })}`,
        lines: [
          { say: "Somnath compares every letter of the address. It's the same. The mail is real!", gap: 0.6, do: (s) => s.show("same") },
          { say: "But for two weeks, a visitor had been sitting in the supplier's mailbox.", gap: 0.5, do: (s) => { s.hide("same"); s.show("ghost"); s.cam(300, 170, 1.4); } },
          { say: "A secret rule put every mail from Dhaga into a folder that nobody opens.", gap: 0.4, do: (s) => { s.cam(); s.show("folder", "isit"); s.send([[540, 180], [298, 214], [126, 316]], { t: "Is that right?", fill: "#c9e2ff", wait: 900, ms: 1200 }); } },
          { say: "So the visitor read the question. And the visitor wrote the answer.", gap: 0.8, do: (s) => { s.hide("isit"); s.show("yes"); s.on("ghost", "hop"); s.send([[300, 150], [540, 180]], { t: "Yes!", fill: "#ffd54a", wait: 2000, ms: 1200 }); } },
        ] },
      { name: "The thread", draw: (d) => `${d.tala()}<rect x="0" y="0" width="292" height="400" fill="#d5dfe6"/><path d="M0 250H292V400H0Z" fill="#a9bac6"/>${d.who("somnath", 100, 262, 1.25)}${d.who("damayanti", 566, 262, 1.15)}${d.who("kalindi", 428, 262, 1.25)}${d.table()}
          ${thread("thr", "M222 296Q300 316 344 296")}<rect x="276" y="0" width="28" height="288" fill="#7a4b2a"/><rect x="276" y="312" width="28" height="88" fill="#7a4b2a"/>${tin(d, "t1", 190, 296, 0.7, true)}${tin(d, "t2", 374, 296, 0.7)}
          ${d.bubble("b1", 150, 60, "Are you really Damayanti?")}${d.bubble("b2", 452, 60, "Yes. Really Damayanti.", { fill: "#ffd54a" })}${d.crow("her", 150, 66, "It's her!", 1.05)}${d.rule("We asked if it was true.", "We asked the same mailbox.")}`,
        lines: [
          { say: "Damayanti shows it with the tins. Somnath goes into the next room.", gap: 0.4 },
          { by: "somnath", say: "Are you really Damayanti?", gap: 0.4, do: (s) => { s.show("b1"); s.on("t1", "hop"); } },
          { by: "kalindi", say: "Yes. This is really Damayanti.", gap: 0.4, do: (s) => { s.off("t1", "hop"); s.on("t2", "hop"); s.show("b2"); } },
          { by: "somnath", say: "It's her!", gap: 0.9, do: (s) => { s.off("t2", "hop"); s.hide("b1"); s.show("her"); s.cam(); } },
          { say: "That's the cause. They asked if it was true. But they asked the same mailbox.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${work(d)}${acc(d, "old", "Old account", "#c9f2d6")}<g data-id="line" class="h"><path d="M320 236V330H20V80H28" fill="none" stroke="#7df0a8" stroke-width="6" stroke-dasharray="3 12" stroke-linecap="round"/></g>${oldPhone(d, "tel", 170, 334, 1.05, "h")}
          ${d.sign("known", 420, 334, "The number from the contract", { fill: "#c9f2d6", size: 19 })}
          ${d.sign("two", 536, 162, "2 people say yes", { fill: "#ffd54a", size: 18 })}${d.sign("max", 490, 296, "First: at most 100,000", { fill: "#ffd54a", size: 18 })}
          ${d.g("bars", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263f"/>${d.text(0, -124, "Checked with a phone call", { size: 30, w: 800, fill: "#fff" })}${d.text(-270, -56, "Before: 3 of 38", { size: 24, w: 800, fill: "#ffb3b5", a: "start" })}<rect x="-270" y="-38" width="540" height="44" rx="8" fill="#ffffff22"/><rect x="-270" y="-38" width="43" height="44" rx="8" fill="#e5484d"/>${d.text(-270, 62, "Now: 3 of 3 in two weeks", { size: 24, w: 800, fill: "#8df5b4", a: "start" })}<rect x="-270" y="80" width="540" height="44" rx="8" fill="#35c46a"/>`, { c: "h" })}
          ${d.sign("saved", 480, 334, "310,000 rupees saved", { fill: "#35c46a", ink: "#fff", size: 22 })}`,
        lines: [
          { say: "Now there's a rule. For a new account, they call a number that they already know.", gap: 0.5, do: (s) => { s.show("line", "tel", "known"); s.on("tel", "shake"); s.send([[320, 236], [320, 330], [20, 330], [20, 80]], { t: "☎", fill: "#c9f2d6", wait: 1500, ms: 900 }); } },
          { say: "Two people must say yes. And the first payment to a new account is small.", gap: 0.5, do: (s) => { s.off("tel", "shake"); s.hide("known"); s.show("two", "max"); } },
          { say: "Before, they called for three of thirty-eight changes. Now, they call every time.", cap: "Before, they called for 3 of 38 changes. Now, they call every time.", gap: 0.5, do: (s) => { s.cam(); s.hide("two", "max"); s.show("bars"); } },
          { by: "asker", say: "On Wednesday, another friendly letter came. I called the old number. They had no idea!", gap: 0.7, do: (s) => { s.hide("bars"); s.show("saved"); s.on("tel", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["If you doubt the thread,", "don't ask the thread."], "Call a number you already know.", "Two people say yes.", `<rect x="22" y="70" width="168" height="224" rx="6" fill="#7a4b2a"/><rect x="34" y="82" width="144" height="200" fill="#fffdf6"/>${thread("thr", "M122 136C196 150 20 214 88 228")}${tin(d, "t1", 90, 136, 0.72, true)}${tin(d, "t2", 122, 228, 0.72)}`),
        lines: [
          { by: "vaijayanti", say: "If you doubt the thread, don't ask the thread.", gap: 0.7, do: (s) => { s.show("l1"); s.on("t1", "hop"); } },
          { by: "damayanti", say: "Call a number that you already know. And let two people say yes.", gap: 0.6, do: (s) => { s.off("t1", "hop"); s.show("l2", "l3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.on("t1", "hop"); s.on("t2", "hop"); } },
        ] },
    ],
  };
})();
