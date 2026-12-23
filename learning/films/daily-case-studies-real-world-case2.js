/* Daily case film: many spare keys, one closed door (the deleted database) */
(() => {
  const T = window.LabFilm.people({
    architect: ["w83", "The architect", { style: "long", hair: "#211a18", bindi: 1, cloth: "#2f7f7c", skin: "#b97a4b" }],
    engineer: ["m88", "The engineer", { style: "curly", hair: "#221b19", glasses: 1, cloth: "#b0812f", skin: "#a96b3d" }],
    manager: ["w84", "The delivery manager", { style: "bob", hair: "#4a413d", glasses: 1, cloth: "#94485f", skin: "#c58a5a" }] });
  const room = (d, o) => d.room("#efe8d8", "#c9b48f", o);
  const COL = ["#f1c04f", "#c9ced6", "#d98b4a", "#f1c04f", "#9fb7c9"];
  // one key, hanging down from (0,0)
  const key = (col, len = 70) => `<circle cy="14" r="13" fill="none" stroke="${col}" stroke-width="8"/><path d="M0 27V${len}M0 ${len - 16}h14M0 ${len - 3}h11" stroke="${col}" stroke-width="8" stroke-linecap="round" fill="none"/>`;
  // the ring with many keys; y is the middle of the ring
  const bunch = (d, id, x, y, s, c = "") => d.g(id, x, y, `
    ${[-58, -30, -3, 26, 55].map((a, k) => `<g transform="rotate(${a}) translate(0 30)">${key(COL[k], 62 + (k % 3) * 12)}</g>`).join("")}
    <circle r="34" fill="none" stroke="#7b6a55" stroke-width="12"/><circle r="34" fill="none" stroke="#e9dcc0" stroke-width="5"/>`, { s, c });
  const door = (x, y, w, h) => `<rect x="${x - 10}" y="${y - 10}" width="${w + 20}" height="${h + 10}" rx="8" fill="#5a3a22"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#a86f3f"/><path d="M${x + w / 3} ${y}v${h}M${x + (2 * w) / 3} ${y}v${h}" stroke="#8a5830" stroke-width="3"/><circle cx="${x + 24}" cy="${y + h / 2}" r="14" fill="#e3bd62"/><path d="M${x + 24} ${y + h / 2 - 4}v10" stroke="#4a2f16" stroke-width="5" stroke-linecap="round"/><circle cx="${x + 24}" cy="${y + h / 2 - 4}" r="4" fill="#4a2f16"/>`;
  const BOX = ["#e08a5b", "#6fa8a0", "#d9b24c", "#8d7bb5", "#c96f7e", "#7b9ccc"];
  // the engineer of January, seen from behind, at a desk
  const back = (d, x) => d.g("jan", x, 262, `<path d="M-52 70C-52 14 -30 -8 0 -8C30 -8 52 14 52 70Z" fill="#4f7a8a"/><rect x="-10" y="-22" width="20" height="20" fill="#a96b3d"/><circle cy="-42" r="30" fill="#2a1f1b"/><circle cx="-30" cy="-38" r="6" fill="#a96b3d"/><circle cx="30" cy="-38" r="6" fill="#a96b3d"/><rect x="-44" y="30" width="88" height="62" rx="10" fill="#6b4a33"/>`);
  const calendar = (d, x, y) => d.g("cal", x, y, `<rect x="-54" y="-44" width="108" height="92" rx="8" fill="#fffdf6" stroke="#0002"/><rect x="-54" y="-44" width="108" height="24" rx="8" fill="#b5533c"/>${d.text(0, 14, "31", { size: 34, w: 800 })}${d.text(0, 37, "January 2017", { size: 15, w: 700 })}`);
  const hookRing = (d) => `<rect x="92" y="78" width="26" height="30" rx="5" fill="#7a4b2a"/><path d="M105 96v22q0 12 12 8" stroke="#8793a0" stroke-width="7" fill="none" stroke-linecap="round"/>${bunch(d, "hk", 105, 160, 1.15)}`;
  const tag = (d, id, x, y) => d.g(id, x, y, `<rect x="-24" y="-19" width="48" height="38" rx="9" fill="#fff" stroke="#8a6a3a" stroke-width="2"/><text y="9" font-size="26" text-anchor="middle">🚲</text>`, { c: "h" });

  window.LabFilm.films["daily-case-studies-real-world-case2"] = { title: "Many spare keys, one closed door", cast: { ...T },
    scenes: [
      { name: "The keys", draw: (d) => `<rect width="640" height="400" fill="#4a3a35"/><path d="M0 366H640V400H0Z" fill="#3a2c27"/>
          ${door(212, 148, 216, 222)}
          <g>${bunch(d, "big", 320, 224, 1.35)}<animateTransform attributeName="transform" type="rotate" values="-4 320 190;4 320 190;-4 320 190" dur="4.5s" repeatCount="indefinite"/></g>
          ${d.title("Many spare keys,", "one closed door", 56)}`,
        lines: [ { say: "So many spare keys! But did anybody try them?", gap: 0.8 } ] },
      { name: "Monday", draw: (d) => `${room(d)}
          ${d.who("engineer", 176, 262, 1.3)}${d.who("architect", 464, 262, 1.3)}${d.table()}${d.cups(240, 390)}
          ${bunch(d, "ring", 320, 300, 0.62)}
          <g data-id="soft" class="h"><rect width="640" height="400" fill="#3b2a55" opacity=".16"/></g>`,
        lines: [
          { by: "engineer", say: "I have a spare key for everything. So I sleep very well.", gap: 0.5, do: (s) => { s.cam(250, 230, 1.25); s.on("ring", "shake"); } },
          { by: "architect", say: "And which one opens your front door?", gap: 0.8, do: (s) => { s.off("ring", "shake"); s.cam(410, 220, 1.3); } },
          { by: "engineer", say: "One of these. I think.", gap: 0.8, do: (s) => { s.cam(320, 260, 1.3); } },
          { by: "architect", say: "Then I'll tell you a true story.", gap: 0.6, do: (s) => { s.cam(); s.show("soft"); } },
        ] },
      { name: "A day in January", draw: (d) => `${room(d)}
          ${calendar(d, 76, 140)}
          <rect x="164" y="98" width="232" height="232" rx="6" fill="#7a4b2a"/><rect x="174" y="108" width="212" height="212" fill="#e9d9bd"/><path d="M174 176h212M174 246h212" stroke="#7a4b2a" stroke-width="8"/>
          ${Array.from({ length: 12 }, (_, k) => d.g("b" + k, 205 + (k % 4) * 50, 154 + Math.floor(k / 4) * 70 + (k > 7 ? 2 : 0), `<rect x="-21" y="-30" width="42" height="48" rx="5" fill="${BOX[k % 6]}"/><path d="M-12 -16h24" stroke="#fff9" stroke-width="5" stroke-linecap="round"/>`, { c: k < 4 ? "" : "h" })).join("")}
          ${d.sign("name", 280, 68, "Main database", { c: "", size: 22 })}
          ${back(d, 482)}
          <rect x="404" y="330" width="236" height="14" rx="5" fill="#8a5a35"/><path d="M416 344v56M626 344v56" stroke="#8a5a35" stroke-width="12"/>
          ${d.person("colleague", 592, 262, { style: "bun", hair: "#2a211d", cloth: "#7d5a94", skin: "#bd8050", s: 0.8, c: "h" })}
          ${d.g("tea", 554, 314, `<path d="M-13 -10h26l-4 26h-18z" fill="#fff"/><path d="M-10 -4h20l-1 7h-18z" fill="#a85f2c"/><path d="M-4 -18q-6 -8 0 -14M7 -18q-6 -8 0 -14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("spare", 468, 98, `${bunch(d, "sp", 0, -20, 0.6)}<rect x="-58" y="48" width="116" height="34" rx="9" fill="#fff" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 72, "Backups", { size: 21, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "It's January, twenty seventeen. A company that hosts code has too much work for its main database.", cap: "It's January 2017. A company that hosts code has too much work for its main database.", gap: 0.4, do: (s) => { s.show("b4", "b5", "b6", "b7", "b8", "b9", "b10", "b11"); } },
          { say: "An engineer wants to help. By accident, he deletes data on that main server.", gap: 0.8, do: (s) => { s.cam(330, 210, 1.04); s.hide("b0", "b2", "b3", "b4", "b5", "b7", "b8", "b10", "b11"); } },
          { say: "That can happen to every one of us. And there are backups. Spare copies, like spare keys.", gap: 0.5, do: (s) => { s.cam(); s.show("colleague", "tea", "spare"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.system({ users: [1, 2, "Users", "👥"], db: [2.5, 2, "Main database", "", { drum: true, w: 156 }], backups: [4, 2, "Backups", "💾"], code: [2.5, 4, "Code", "📄"] }, ["users>db", "db>backups"])}
          <path data-id="gone" class="h" d="M242 124V192C242 214 398 214 398 192V124C398 104 242 104 242 124Z" fill="#3c4450" opacity=".5"/>
          ${d.g("ok", 408, 334, `<circle r="20" fill="#35c46a"/><path d="M-9 0l7 8l12 -15" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("fall" + k, 404 + k * 34, 228 + (k % 2) * 10, `<g transform="rotate(${-40 + k * 40}) translate(0 -26) scale(.6)">${key(COL[k], 62)}</g>`, { c: "h" })).join("")}`,
        lines: [
          { say: "All day, people write comments and tasks. That goes into the database. Backups keep a copy.", gap: 0.4, do: (s) => { s.go("users", "db", { t: "comment", fill: "#c9f2d6" }); s.go("db", "backups", { t: "copy", wait: 2200 }); } },
          { say: "The code itself is safe. But the comments and tasks are gone.", gap: 0.8, do: (s) => { s.show("ok", "gone"); } },
          { say: "The team tries one backup, then another. They don't work as expected. So what now?", gap: 0.8, do: (s) => { [0, 1, 2].forEach((k) => s.send([[548, 158], [410 + k * 20, 168]], { t: "🗝️", wait: k * 1400, ms: 1100, stop: true })); s.show("fall0", "fall1", "fall2"); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(room(d), ["engineer", "manager", "architect"])}
          ${bunch(d, "ring", 320, 338, 0.42)}
          ${d.g("waiting", 478, 92, `<rect x="-148" y="-62" width="296" height="112" rx="16" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${[0, 1, 2, 3, 4].map((k) => `<g transform="translate(${-112 + k * 56} 0)"><path d="M-18 40C-18 12 18 12 18 40Z" fill="${BOX[k]}"/><circle cy="4" r="12" fill="${["#b97a4b", "#a96b3d", "#c58a5a", "#94592f", "#bd8050"][k]}"/><rect x="10" y="14" width="11" height="19" rx="2" fill="#23282f"/>${d.text(0, -24, "?", { size: 26, w: 800, fill: "#8a5a35" })}</g>`).join("")}`, { c: "h" })}`,
        lines: [
          { by: "engineer", say: "I would say nothing. First repair it, then talk.", gap: 0.4, do: (s) => s.cam(260, 230, 1.18) },
          { by: "manager", say: "Or write: a small problem, all is nearly fine.", gap: 0.5, do: (s) => s.cam(320, 230, 1.18) },
          { by: "architect", say: "And what do the people think who wait?", gap: 0.8, do: (s) => { s.cam(440, 180, 1.25); s.show("waiting"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 5, "10:05, and the users are waiting"),
        lines: [
          { say: "Now you. This time it's your own system. It's broken, and you don't know everything yet. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Say nothing until you know everything" },
            { l: "B", t: "Tell them now, and say when the next news comes" },
            { l: "C", t: "Write that all will be fine very soon" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then people think that nobody is in control. B is better: tell them now, and say when the next news comes.",
            B: { say: "Good choice! It's like a pilot who says: next news at ten thirty. People stay calm.", cap: "Good choice! It's like a pilot who says: next news at 10:30. People stay calm." },
            C: "You don't know that yet. If it's wrong, the trust is gone. B is better: say what you know, and when the next news comes." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d, { sky: "" })}
          ${door(478, 92, 134, 290)}
          <path d="M70 118Q235 62 400 118" stroke="#7b6a55" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M70 118Q235 62 400 118" stroke="#e9dcc0" stroke-width="5" fill="none" stroke-linecap="round"/>
          ${[[85, 112], [235, 90], [385, 112]].map(([x, y], k) => d.g("try" + k, x, y, `<g transform="scale(1.6)">${key(COL[k * 2 % 5], 70)}</g>`)).join("")}
          ${[[85, 268], [235, 246], [385, 268]].map(([x, y], k) => d.sign("no" + k, x, y, "Doesn't work", { fill: "#c9ced6", size: 17 })).join("")}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -30, "A spare key helps only if it opens the door.", { size: 25, w: 800, fill: "#fff" })}${d.text(0, 30, "Try your spare key today. Not on the bad day.", { size: 25, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Why did the door stay closed? The keys were there. But several of them didn't work.", gap: 0.5, do: (s) => { s.show("no0", "no1", "no2"); } },
          { say: "A spare key helps only if it opens the door.", gap: 0.8, do: (s) => s.cam(420, 236, 1.35) },
          { say: "Try your spare key today. Not on the bad day.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${room(d, { sky: "" })}
          <rect x="30" y="34" width="250" height="112" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="8"/>
          ${d.g("readers", 155, 106, [0, 1, 2, 3].map((k) => `<g transform="translate(${-90 + k * 60} 0)"><path d="M-20 38C-20 8 20 8 20 38Z" fill="${BOX[k + 1]}"/><circle cy="0" r="13" fill="${["#b97a4b", "#a96b3d", "#c58a5a", "#94592f"][k]}"/><path d="M-13 -3C-13 -18 13 -18 13 -3C6 -9 -6 -9 -13 -3Z" fill="#221b19"/><circle cx="-4" cy="1" r="1.8" fill="#221b19"/><circle cx="6" cy="1" r="1.8" fill="#221b19"/></g>`).join(""), { c: "h" })}
          ${[[66, "curly", "#4f7a8a"], [150, "knot", "#a6583c"], [234, "short", "#4f7a55"]].map(([x, style, cloth], k) => d.person("p" + k, x, 280, { style, hair: "#2a211d", cloth, skin: ["#a96b3d", "#c58a5a", "#94592f"][k], s: 0.8 })).join("")}
          ${d.table(330)}
          ${d.g("notes", 540, 210, `<rect x="-76" y="-100" width="152" height="200" rx="8" fill="#fff" stroke="#0003" stroke-width="2"/><rect x="-76" y="-100" width="152" height="40" rx="8" fill="#3b6ea5"/>${d.text(0, -73, "Our notes", { size: 21, w: 800, fill: "#fff" })}<path d="M-54 -36h108M-54 -10h90M-54 16h108M-54 42h70M-54 68h96" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`)}
          ${d.laptop("live", 544, 290, `${[0, 1, 2].map((k) => `<g transform="translate(${-52 + k * 52} 18)"><path d="M-20 38C-20 6 20 6 20 38Z" fill="${BOX[k]}"/><circle cy="-2" r="13" fill="#b97a4b"/></g>`).join("")}<circle cx="-32" cy="-34" r="8" fill="#e5484d"/>${d.text(8, -26, "Live", { size: 24, w: 800, fill: "#fff" })}`, { s: 0.8, c: "h" })}
          ${d.g("open", 548, 214, `<rect x="-70" y="-122" width="140" height="238" rx="6" fill="#5a3a22"/><rect x="-58" y="-110" width="116" height="226" fill="#ffe3a0"/><path d="M-58 -110L-20 -90V132L-58 116Z" fill="#a86f3f"/><path d="M-58 116L58 116L90 150H-30Z" fill="#ffe3a066"/><g transform="translate(14 -20) rotate(90) scale(1.1)">${key("#8a6a3a", 66)}</g>`, { c: "h" })}
          ${d.num("lost", 366, 214, "6 hours", "of data lost")}
          ${d.g("learn", 452, 210, `<rect x="-122" y="-104" width="244" height="208" rx="9" fill="#fff" stroke="#0003" stroke-width="2"/><rect x="-122" y="-104" width="244" height="42" rx="9" fill="#3b6ea5"/>${d.text(0, -76, "What we learned", { size: 21, w: 800, fill: "#fff" })}${["What happened", "Our mistakes", "What we change"].map((l, k) => `<circle cx="-96" cy="${-27 + k * 45}" r="6" fill="#d98b4a"/>${d.text(-78, -20 + k * 45, l, { size: 20, a: "start" })}`).join("")}`, { c: "h" })}
          ${d.sign("careful", 452, 64, "Open, but careful", { size: 24, fill: "#ffd54a" })}
          ${d.g("daily", 0, 0, `${room(d)}${d.who("architect", 230, 262, 1.4)}${d.table()}${d.cups(96, 540)}<g transform="translate(402 232) rotate(5)"><rect x="-80" y="-86" width="160" height="164" rx="8" fill="#fff" stroke="#0003" stroke-width="2"/><rect x="-80" y="-86" width="160" height="34" rx="8" fill="#3b6ea5"/>${d.text(0, -63, "What we learned", { size: 16, w: 800, fill: "#fff" })}<path d="M-56 -28h112M-56 -2h90M-56 24h112M-56 50h74" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/></g><path d="M300 292Q310 262 326 266" stroke="#2f7f7c" stroke-width="22" fill="none" stroke-linecap="round"/><circle cx="328" cy="262" r="14" fill="#b97a4b"/>`, { c: "h" })}`,
        lines: [
          { say: "This company does something rare. Everybody can read its notes while it works.", gap: 0.4, do: (s) => { s.move("notes", -166, 0); s.show("readers"); } },
          { say: "It even shows the repair live on video.", gap: 0.4, do: (s) => { s.show("live"); } },
          { say: "At last, one copy works. It's about six hours old. So about six hours of data are lost.", cap: "At last, one copy works. It's about 6 hours old. So about 6 hours of data are lost.", gap: 0.8, do: (s) => { s.hide("notes", "live"); s.show("open", "lost"); } },
          { say: "Later it writes down what went wrong. Its own mistakes too, and what it will change.", gap: 0.5, do: (s) => { s.hide("open", "lost"); s.show("learn"); } },
          { by: "architect", say: "Many developers respected that. People still study that page today.", gap: 0.5, do: (s) => { s.show("daily"); s.cam(300, 220, 1.2); } },
          { say: "But be careful: after an attack, don't publish details that help the attacker.", gap: 0.8, do: (s) => { s.cam(); s.hide("daily"); s.show("careful"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Try it on Monday", ["Test your backups", "before you need them."], "Tell bad news early, and say when next.", "I tried my keys.", `${hookRing(d)}${tag(d, "bi1", 46, 268)}${tag(d, "bi2", 166, 266)}`),
        lines: [
          { by: "architect", say: "Test your backups before you need them.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Tell bad news early. And say when the next news comes.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "engineer", say: "I tried my keys. Two of them are for an old bicycle!", gap: 0.8, do: (s) => { s.show("l3", "bi1", "bi2"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.on("hk", "hop") },
        ] },
    ] };
})();
