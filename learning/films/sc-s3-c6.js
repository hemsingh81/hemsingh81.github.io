/* The film of case 6, season 3 of the Security Case Files: the side door nobody had drawn */
(() => {
  const T = window.LabFilm.team;
  const duck = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <ellipse cy="1" rx="54" ry="7" fill="#0003"/>
    <path d="M-52 -34C-66 -52 -62 -62 -56 -66C-46 -52 -34 -54 -20 -58C10 -70 56 -52 54 -30C52 -8 30 0 0 0C-32 0 -52 -12 -52 -34Z" fill="#ffd33d"/>
    <path d="M-30 -36C-14 -48 16 -44 20 -30C10 -14 -18 -14 -30 -36Z" fill="#f2bb1f"/>
    <circle cx="22" cy="-76" r="28" fill="#ffd33d"/><path d="M45 -80C62 -82 70 -74 68 -70C62 -62 50 -62 43 -66Z" fill="#f08a24"/><path d="M45 -71h22" stroke="#b85f10" stroke-width="2"/>
    <circle cx="31" cy="-84" r="5" fill="#2b2118"/><circle cx="33" cy="-86" r="1.6" fill="#fff"/><path d="M6 -96q10 -8 22 -4" stroke="#fff8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const wear = (d, id, x, y, s, extra, c = "") => duck(d, id, x, y, s, c).replace("</g></g>", extra + "</g></g>");
  const jacket = `<path d="M-30 -52Q-10 -62 6 -48L12 -4Q-14 6 -36 -8Z" fill="#f08c2e" stroke="#fffdf6" stroke-width="3"/><path d="M-34 -28H10" stroke="#fffdf6" stroke-width="5"/>`;
  // Ma, the same in every film: white bun, round glasses, cream sari with a red border, a phone in her hand
  const ma = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "knot", hair: "#f4f2ee", glasses: true, bindi: true, cloth: "#f1e3bd", shawl: "#f8edd0", trim: "#c0392b", skin: "#b97a4b" })}
    <path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70" stroke="#c0392b" stroke-width="6" fill="none"/>
    <g transform="translate(40 30) rotate(8)"><rect x="-14" y="-24" width="28" height="46" rx="5" fill="#23282f"/><rect x="-10" y="-19" width="20" height="34" rx="2" fill="#dcecf8"/><ellipse cx="0" cy="22" rx="17" ry="10" fill="#b97a4b"/></g>`, { s, c });
  const round = (d, id, x, y, r, inner, c = "h") => d.g(id, x, y, `<circle r="${r}" fill="#dce8ee"/><clipPath id="cp-${id}"><circle r="${r}"/></clipPath><g clip-path="url(#cp-${id})">${inner}</g><circle r="${r}" fill="none" stroke="#8a5a35" stroke-width="5"/>`, { c });
  // The friendly older guard, the same as in case 4
  const guard = (d, id, x, y, s = 1) => d.g(id, x, y, `${d.person(id + "-p", 0, 0, { style: "cap", hair: "#b9b4ae", moustache: "#c9c4be", cloth: "#a2925c", trim: "#6f6238", skin: "#a96b3d" })}`, { s });
  const rivers = () => `<rect width="640" height="400" fill="#5d7fa3"/><path d="M0 150Q160 120 320 150Q480 120 640 150V400H0Z" fill="#8fa77a"/><path d="M0 172C120 176 240 190 318 224L318 400H150C170 300 90 230 0 226Z" fill="#a98258"/><path d="M640 172C520 176 400 190 322 224L322 400H490C470 300 550 230 640 226Z" fill="#4f8f76"/>`;
  const rail = (y = 326) => `<path d="M0 ${y}H640V400H0Z" fill="#c9a268"/><path d="M0 ${y}H640V${y + 9}H0Z" fill="#fff4"/><g stroke="#a8804a" stroke-width="3" opacity=".6">${Array.from({ length: 22 }, (_, k) => `<path d="M${k * 30} ${y + 12}L${k * 30 + 40} 400M${k * 30 + 40} ${y + 12}L${k * 30} 400"/>`).join("")}</g>`;
  const card = (d, id, x, y, w, lines, c = "h") => d.g(id, x, y, `<rect x="${-w / 2}" y="-30" width="${w}" height="60" rx="7" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${lines.map((l, k) => d.text(0, (lines.length > 1 ? -5 + k * 24 : 7), l, { size: 18, w: 800 })).join("")}`, { c });
  const lockAt = (x, y, col) => `<g transform="translate(${x} ${y})"><path d="M-5 -1V-6A5 5 0 0 1 5 -6V-1" stroke="${col}" stroke-width="3" fill="none"/><rect x="-8" y="-1" width="16" height="12" rx="2" fill="${col}"/></g>`;
  const sys = (d, extra, old) => `${d.grid()}${d.node("ph", 92, 70, "Phone", { icon: "📱" })}${d.node("svc", 244, 70, "Follow service", { w: 146 })}${d.drum("new", 420, 70, "New store")}${d.wire("w1", 154, 70, 171, 70)}${d.wire("w2", 317, 70, 358, 70)}${old}${extra}`;

  window.LabFilm.films["sc-s3-c6"] = { title: "The side door nobody had drawn", cast: { ...T },
    scenes: [
      { name: "Two rivers", draw: (d) => `${rivers()}${rail()}${wear(d, "duck", 120, 330, 0.8, jacket)}${d.title("The side door", "nobody had drawn", 56)}`,
        lines: [ { say: "Two rivers meet here. On the map, they're one. Look a little closer.", gap: 0.8 } ] },
      { name: "The veranda", draw: (d) => `${rivers()}${d.who("kalyani", 130, 262, 1.2)}${d.who("keerthi", 320, 262, 1.2)}${d.who("kishore", 510, 262, 1.2)}${rail()}${wear(d, "duck", 545, 394, 0.55, jacket)}
          ${d.g("old", 320, 62, `<rect x="-100" y="-46" width="200" height="94" rx="6" fill="#fff"/>${Array.from({ length: 32 }, (_, k) => `<rect x="${-86 + (k % 8) * 22}" y="${-36 + Math.floor(k / 8) * 14}" width="18" height="10" rx="2" fill="#9aa2ab"/>`).join("")}${d.text(0, 38, "Old", { size: 18, w: 800 })}`, { c: "h" })}
          ${card(d, "t1", 100, 362, 130, ["Test"], "")}${card(d, "t2", 100, 362, 140, ["Test: 09:04"])}${card(d, "sw", 320, 362, 200, ["Open: 60 seconds"])}`,
        lines: [
          { say: "Sangam's old database has a new home. The old servers can go.", gap: 0.4, do: (s) => { s.show("old"); s.cam(320, 200, 1.03); } },
          { by: "keerthi", say: "First we test it. We lock all thirty-two old servers, and nobody should notice.", cap: "First we test it. We lock all 32 old servers, and nobody should notice.", gap: 0.5, do: (s) => { s.hide("t1"); s.show("t2"); s.cam(320, 205, 1.04); } },
          { by: "kalyani", say: "And if somebody notices?", gap: 0.8, do: (s) => { s.hide("old"); s.cam(210, 230, 1.3); } },
          { by: "keerthi", say: "Then we open again in one minute. Better today than on a day when nobody watches.", cap: "Then we open again in 60 seconds. Better today than on a day when nobody watches.", gap: 0.5, do: (s) => { s.cam(320, 240, 1.15); s.show("sw"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${rivers()}${d.who("kalyani", 76, 262, 1)}${rail()}
          ${d.laptop("lap", 320, 205, `${Array.from({ length: 32 }, (_, k) => lockAt(-84 + (k % 8) * 24, -36 + Math.floor(k / 4 / 2) * 27, "#5d6f84")).join("")}${Array.from({ length: 32 }, (_, k) => d.g("k" + k, 0, 0, `<rect x="${-95 + (k % 8) * 24}" y="${-48 + Math.floor(k / 8) * 27}" width="22" height="25" fill="#20303f"/>${lockAt(-84 + (k % 8) * 24, -36 + Math.floor(k / 8) * 27, "#ffd54a")}`, { c: "h" })).join("")}`, { s: 1.5 })}
          ${d.g("bird", 560, 326, `<ellipse cy="-16" rx="18" ry="13" fill="#6a5a4c"/><circle cx="-14" cy="-28" r="9" fill="#6a5a4c"/><path d="M-22 -29l-10 3l10 3Z" fill="#e8a33d"/><path d="M14 -18l18 -8l-6 14Z" fill="#564838"/><path d="M-4 -4v5M6 -4v5" stroke="#564838" stroke-width="3"/>`, { c: "h" })}
          ${round(d, "ma", 564, 100, 62, ma(d, "mm", -8, 40, 0.65, ""))}${d.bubble("nh", 562, 196, "Nothing here!", { w: 134, fill: "#fff" })}
          ${d.g("job", 320, 362, `<rect x="-120" y="-24" width="240" height="48" rx="10" fill="#fffdf6"/><circle cx="-92" r="11" fill="#a4483c"/>${d.text(16, 7, "1 job: no answer", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "Four minutes past nine. The locks close. It's quiet.", cap: "09:04. The locks close. It's quiet.", gap: 0.8, do: (s) => { s.show(...Array.from({ length: 32 }, (_, k) => "k" + k)); s.show("bird"); } },
          { by: "kalyani", say: "Ma just made a new account. She says Sangam has nothing to show her!", gap: 0.8, do: (s) => { s.show("ma", "nh"); } },
          { say: "Nobody uses the old servers any more. So who misses them?", gap: 1, do: (s) => { s.show("job"); s.cam(320, 260, 1.2); s.hide("ma", "nh"); } },
        ] },
      { name: "How it should work", draw: (d) => sys(d, `${d.g("tick", 244, 128, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" })}`, `<path data-id="cw" class="h" d="M420 116V200" stroke="#9aa6b4" stroke-width="4" stroke-dasharray="7 7"/>${d.drum("old", 420, 246, "Old store", { fill: "#9aa2ab" })}`),
        lines: [
          { say: "You follow somebody. One service checks everything, and writes it down.", gap: 0.5, do: (s) => { s.go("ph", "svc", { t: "follow", wait: 400 }); s.go("svc", "new", { t: "follow", wait: 1800 }); s.show("tick"); } },
          { say: "The old store only gets a copy, in case they must go back.", gap: 0.6, do: (s) => { s.show("cw"); s.go("new", "old", { t: "copy", wait: 600 }); s.cam(320, 200, 1.02); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(rivers(), ["ramesh", "kishore", "lalita", "gauravi"], { tea: false, col: "#c9a268", extra: `
          ${d.g("lk", 92, 362, `<path d="M-18 -6V-18A18 18 0 0 1 18 -18V-6" stroke="#56657a" stroke-width="9" fill="none"/><rect x="-32" y="-8" width="64" height="44" rx="8" fill="#d9a33d"/><circle cy="10" r="6" fill="#5f3820"/>`, { c: "h" })}
          ${d.g("own", 244, 362, `<rect x="-66" y="-30" width="132" height="62" rx="6" fill="#fff"/>${d.text(0, -4, "Owner:", { size: 17 })}${d.text(0, 22, "nobody", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.g("pen", 244, 396, `<path d="M52 -52L70 -22" stroke="#2f5d8c" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("nap", 396, 362, `<rect x="-62" y="-30" width="124" height="62" rx="4" fill="#fffaf0"/><rect x="-50" y="-14" width="30" height="28" rx="4" fill="#8fc1ff"/><rect x="20" y="-14" width="30" height="28" rx="4" fill="#9aa2ab"/>${d.text(0, 10, "?", { size: 28, w: 800 })}`, { c: "h" })}` })}`,
        lines: [
          { by: "ramesh", say: "Did our lock break the sign-up?", gap: 0.6, do: (s) => { s.show("lk"); s.cam(180, 260, 1.25); } },
          { by: "kishore", say: "No. An old job still writes there. Three times a second. It has no owner.", cap: "No. An old job still writes there. 3.1 times a second. It has no owner.", gap: 0.7, do: (s) => { s.show("own"); s.cam(240, 260, 1.25); } },
          { by: "lalita", say: "And I see its lines in the new store. How do they get there?", gap: 0.6, do: (s) => { s.show("nap"); s.cam(400, 260, 1.25); } },
          { by: "gauravi", say: "Does this job check who is blocked?", gap: 1, do: (s) => s.cam(480, 240, 1.3) },
          { by: "kishore", say: "No.", gap: 1.1, do: (s) => { s.show("pen"); s.cam(250, 250, 1.4); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 15, "09:15, and fewer new users finish the sign-up"),
        lines: [
          { say: "Now you. New users see an empty page. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Open the old servers again" },
            { l: "B", t: "Keep them locked, and show new users a list of people" },
            { l: "C", t: "Let the old job write into the new store directly" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then everything looks fine again. And the side door stays open too. B is better: keep it closed, and help the new users.",
            B: "Good choice! They choose for themselves. And you have time to follow the side door.",
            C: "Then you've built a second side door, and nobody checks the blocks. B is better: keep it closed, and help the new users." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#c9a97a"/><rect x="24" y="18" width="592" height="364" rx="8" fill="#e6d0a4"/><path d="M50 60C190 80 250 190 340 200S500 200 600 190" stroke="#a98258" stroke-width="30" fill="none"/><path d="M50 280C190 270 250 210 340 200" stroke="#4f8f76" stroke-width="30" fill="none"/>
          <path d="M120 350C220 320 300 360 380 320S470 250 500 196" stroke="#4a86c8" stroke-width="6" fill="none"/>
          ${d.g("cup", 340, 334, `<circle r="70" fill="#fffaf0"/><circle r="48" fill="#a85f2c"/><path d="M64 -22q40 4 26 34q-10 16 -30 8" stroke="#fffaf0" stroke-width="13" fill="none"/>`, { c: "slow" })}
          ${d.sign("oj", 110, 345, "Old job", { c: "h", size: 20 })}${d.sign("os", 440, 290, "Old store", { c: "h", size: 20 })}${d.sign("ns", 530, 130, "New store", { c: "h", size: 20 })}`,
        lines: [
          { say: "Here's the side stream. Nobody had drawn it on the map.", gap: 0.8, do: (s) => s.move("cup", 250, 90) },
          { say: "The old job wrote into the old store. And a forgotten copy machine carried it into the new one.", gap: 0.6, do: (s) => { s.hide("cup"); s.show("oj", "os", "ns"); [0, 900].forEach((w) => s.send([[150, 345], [300, 350], [420, 295], [500, 196], [540, 190]], { t: "⛵", fill: "#fffdf6", wait: w, ms: 800 })); } },
        ] },
      { name: "The cause", draw: (d) => `${rivers()}${d.who("lalita", 200, 262, 1.25)}${d.who("gauravi", 440, 262, 1.25)}${rail()}
          ${d.laptop("lap", 320, 330, d.text(0, 8, "41,013", { size: 34, w: 800, fill: "#fff" }), { s: 0.75, c: "h" })}`,
        lines: [
          { by: "lalita", say: "Forty-one thousand of these lines go to people who had said \"blocked\".", cap: "About 41,000 of these lines go to people who had said \"blocked\".", gap: 0.8, do: (s) => { s.show("lap"); s.cam(290, 250, 1.2); } },
          { by: "gauravi", say: "Did anybody reach them?", gap: 1.1, do: (s) => s.cam(420, 220, 1.35) },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#8a6a86"/><path d="M0 322H640V400H0Z" fill="#6f5648"/><g stroke="#46586a" stroke-width="7" fill="none"><path d="M330 130V322M354 130V322M378 130V322M402 130V322M330 164H402M330 290H402"/></g>
          <rect x="524" y="90" width="110" height="112" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M540 120h78M540 146h78M540 172h78" stroke="#8793a0" stroke-width="6"/>${guard(d, "g", 454, 262, 0.95)}
          ${[0, 1, 2].map((k) => d.g("m" + k, 70, 190 + k * 46, `<rect x="-36" y="-15" width="72" height="30" rx="15" fill="#aab2bb"/>`, { c: "slow" })).join("")}
          ${d.num("n", 180, 92, "0", "came through")}${d.rule("Find everyone who writes.", "Then lock the old door.")}`,
        lines: [
          { by: "lalita", say: "Nobody. Every message was stopped at the gate.", gap: 0.8, do: (s) => { [0, 1, 2].forEach((k) => s.move("m" + k, 210 - k * 14, 0)); s.show("n"); } },
          { say: "You've only moved when the last writer has moved.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${d.node("job", 92, 158, "Old job")}<path data-id="jw" class="wire h" d="M154 150L215 97"/>
          ${d.g("guarded", 512, 250, `${lockAt(0, 0, "#ffd54a")}<path d="M24 8Q24 -14 36 -14Q48 -14 48 8Z" fill="#d9a33d"/><circle cx="36" cy="11" r="4" fill="#d9a33d"/>`, { c: "h" })}
          ${d.g("tick", 244, 128, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("price", 200, 340, "The price: 3 times slower", { size: 22 })}${d.then("First test: 1 forgotten job", "Second test: 0 alarms", 355)}`, `<path data-id="cw" d="M420 116V200" stroke="#9aa6b4" stroke-width="4" stroke-dasharray="7 7"/>${d.drum("old", 420, 246, "Old store", { fill: "#9aa2ab" })}`),
        lines: [
          { say: "Now the old job also goes through the service, like everybody else.", gap: 0.4, do: (s) => { s.show("jw", "tick"); s.go("job", "svc", { t: "follow", wait: 500 }); s.go("svc", "new", { t: "follow", wait: 1900 }); } },
          { say: "The copy machine is gone, and the old store has a lock with a bell.", gap: 0.6, do: (s) => { s.hide("cw"); s.show("guarded"); s.cam(320, 205, 1.03); } },
          { say: "The price: the job is three times slower.", cap: "The price: the job is 3 times slower.", gap: 0.8, do: (s) => { s.cam(); s.show("price"); } },
          { say: "Two weeks later, they lock everything again. This time, it's really quiet.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", "Every store has one owner.", "Find it yourself, on a quiet day.", "Fastest alarm: Ma", `
          <rect x="22" y="236" width="170" height="90" fill="#8fa77a"/><path d="M22 246Q80 250 105 270V326H60Q70 290 22 276Z" fill="#a98258"/><path d="M192 246Q134 250 109 270V326H154Q144 290 192 276Z" fill="#4f8f76"/><path d="M22 318H192" stroke="#c9a268" stroke-width="16"/>${wear(d, "duck", 66, 314, 0.62, jacket)}
          ${d.g("wb", 107, 68, `<rect x="-78" y="-36" width="156" height="72" rx="6" fill="#fff" stroke="#8793a0" stroke-width="5"/>${d.text(-38, 14, "0", { size: 40, w: 800, fill: "#56657a" })}${d.text(38, 14, "1", { size: 40, w: 800, fill: "#2f9e5b" })}`, { c: "h" })}
          ${round(d, "ma", 135, 172, 52, ma(d, "mm", -4, 38, 0.65, "") + d.g("wave", -32, 8, `<path d="M8 22L-2 4" stroke="#f3e6c8" stroke-width="11" stroke-linecap="round"/><circle cx="-3" r="9" fill="#b97a4b"/>`))}`),
        lines: [
          { by: "kishore", say: "Every store has one owner. And everybody else asks the owner.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "keerthi", say: "Days since the last incident: zero. Days since we found it ourselves: one!", gap: 0.9, do: (s) => s.show("l2", "wb") },
          { by: "kalyani", say: "And Ma is still our fastest alarm.", gap: 0.9, do: (s) => { s.show("l3", "ma"); s.on("wave", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("wave", "shake"); s.cam(320, 200, 1.02); } },
        ] },
    ] };
})();
