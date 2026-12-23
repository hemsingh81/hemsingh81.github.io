/* The film of Case 8 of The Security Case Files: the cupboard on the pavement */
(() => {
  const T = window.LabFilm.team;
  // The cupboard. Origin: the middle of its feet. open = the back, with shelves and no wall
  const cup = (d, id, x, y, s, { open = false, c = "", col = "#9a6238", inner = "" } = {}) => d.g(id, x, y, `
    <ellipse cx="0" cy="2" rx="88" ry="8" fill="#0004"/><path d="M-64 -10V0M64 -10V0" stroke="#4d2c17" stroke-width="12" stroke-linecap="round"/>
    <rect x="-78" y="-206" width="156" height="198" rx="8" fill="${col}"/><rect x="-86" y="-216" width="172" height="16" rx="6" fill="#6b3f22"/>
    ${open ? `<rect x="-67" y="-192" width="134" height="174" fill="#3a2214"/><path d="M-67 -134H67M-67 -76H67" stroke="${col}" stroke-width="7"/>${inner}`
      : `<rect x="-69" y="-194" width="66" height="178" rx="4" fill="#0000" stroke="#0003" stroke-width="4"/><rect x="3" y="-194" width="66" height="178" rx="4" fill="#0000" stroke="#0003" stroke-width="4"/>
      <g class="eyes"><circle cx="-34" cy="-148" r="17" fill="#fff"/><circle cx="34" cy="-148" r="17" fill="#fff"/><circle cx="-30" cy="-146" r="8" fill="#1d1a19"/><circle cx="38" cy="-146" r="8" fill="#1d1a19"/></g>
      <path d="M-13 -96V-110A13 13 0 0 1 13 -110V-96" fill="none" stroke="#c9d1da" stroke-width="7"/><rect x="-22" y="-98" width="44" height="36" rx="6" fill="#ffd54a" stroke="#a8781c" stroke-width="3"/><circle cx="0" cy="-83" r="5" fill="#4d3a08"/><path d="M0 -82v11" stroke="#4d3a08" stroke-width="5"/>
      <path d="M-26 -44q26 18 52 0" fill="none" stroke="#3a2214" stroke-width="6" stroke-linecap="round"/>`}`, { s, c });
  const sheet = (d, id, x, y, col = "#fff", c = "h", s = 1) => d.g(id, x, y, `<rect x="-17" y="-22" width="34" height="44" rx="3" fill="${col}" stroke="#0003" stroke-width="2"/><path d="M-10 -11h20M-10 -2h20M-10 7h13" stroke="#0005" stroke-width="3"/>`, { s, c });
  const files = (n, y, col) => Array.from({ length: n }, (_, k) => `<rect x="${-60 + k * 17}" y="${y - 40}" width="13" height="40" rx="2" fill="${col[k % col.length]}"/>`).join("");
  const shoe = (d, id, x, y, s, c = "") => d.g(id, x, y, `<path d="M-46 -8V-50Q-32 -40 -14 -50Q-2 -28 24 -25Q50 -22 48 -8Z" fill="#e5383b"/><path d="M-50 -10H50Q54 2 44 3H-44Q-54 2 -50 -10Z" fill="#fff" stroke="#0002"/><path d="M-12 -38l12 -8M-4 -30l12 -8M6 -25l11 -7" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M-46 -46q-8 -10 -2 -14" stroke="#b3202a" stroke-width="5" fill="none" stroke-linecap="round"/>`, { s, c });
  const robot = (d, id, x, y, s, c = "h", col = "#8fa6c0") => d.g(id, x, y, `<path d="M0 -62V-76" stroke="#5c6f86" stroke-width="5"/><circle cx="0" cy="-80" r="6" fill="#e5484d"/><rect x="-32" y="-62" width="64" height="44" rx="10" fill="${col}"/><circle cx="-13" cy="-42" r="9" fill="#fff"/><circle cx="13" cy="-42" r="9" fill="#fff"/><circle cx="-11" cy="-42" r="4" fill="#111"/><circle cx="15" cy="-42" r="4" fill="#111"/><rect x="-24" y="-16" width="48" height="28" rx="6" fill="#5c6f86"/><circle cx="-14" cy="18" r="8" fill="#2d3846"/><circle cx="14" cy="18" r="8" fill="#2d3846"/><circle cx="46" cy="-8" r="14" fill="#cfe8efaa" stroke="#2d3846" stroke-width="5"/><path d="M35 2L22 8" stroke="#2d3846" stroke-width="6" stroke-linecap="round"/>`, { s, c });
  const key = (d, id, x, y, s, c = "") => d.g(id, x, y, `<circle cx="-52" cy="0" r="26" fill="none" stroke="#ffd54a" stroke-width="13"/><path d="M-26 0H72M50 0V24M70 0V28" stroke="#ffd54a" stroke-width="13" stroke-linecap="round"/>`, { s, c });
  const street = `<rect x="0" y="318" width="640" height="82" fill="#565d78"/><path d="M0 318H640V328H0Z" fill="#7a829f"/><path d="M90 328L70 400M230 328L222 400M400 328L408 400M560 328L580 400" stroke="#454b63" stroke-width="3"/>`;
  const board = (d) => `${d.wire("wp", 150, 120, 204, 120)}${d.wire("ws", 268, 150, 268, 262)}
    ${d.node("parents", 86, 120, "Parents", { icon: "👪", w: 132 })}${d.node("app", 268, 120, "App", { icon: "📱", w: 124 })}${d.node("school", 268, 290, "School", { icon: "🏫", w: 130 })}`;

  window.LabFilm.films["lock-c08"] = {
    title: "The cupboard on the pavement",
    cast: { ...T, mother: { name: "The mother", color: "#ffc6d9", voice: "af_sarah", like: /karen|samantha/i, pitch: 1.05 } },
    scenes: [
      { name: "The cupboard", draw: (d) => `${d.night()}${street}
          <path d="M110 330V150Q110 130 130 130H160" stroke="#2d3350" stroke-width="9" fill="none"/><path d="M146 130h36l10 18h-56z" fill="#2d3350"/><path d="M138 148h52l60 182H70z" fill="#ffe9a01f"/>
          ${cup(d, "front", 330, 358, 1.02)}${cup(d, "back", 330, 358, 1.02, { open: true, c: "h", inner: files(7, -138, ["#fff", "#cfe3ff"]) + files(5, -80, ["#ffd9a8", "#fff"]) + files(6, -20, ["#fff", "#c9f2d6"]) })}
          ${sheet(d, "p1", 200, 250, "#fff", "h", 1.2)}${sheet(d, "p2", 476, 220, "#ffd9a8", "h", 1.2)}${sheet(d, "p3", 510, 316, "#cfe3ff", "h", 1.2)}${sheet(d, "p4", 180, 340, "#c9f2d6", "h", 1.2)}
          ${d.title("The cupboard", "on the pavement")}`,
        lines: [
          { say: "A cupboard stands in the street. The lock on its door is perfect.", gap: 0.5 },
          { say: "But nobody has looked at the back.", gap: 0.9, do: (s) => { s.hide("t1", "t2", "front"); s.show("back", "p1", "p2", "p3", "p4"); s.on("back", "shake"); s.cam(330, 260, 1.25); } },
        ] },
      { name: "The mother", draw: (d) => `<rect width="640" height="400" fill="#f7dfc6"/><path d="M0 0H640V60H0Z" fill="#eec9a4"/><g fill="#d98c5f"><circle cx="60" cy="42" r="15"/><circle cx="110" cy="42" r="15"/><circle cx="160" cy="42" r="15"/></g>
          ${d.person("mother", 122, 262, { style: "long", hair: "#2a1d1a", cloth: "#3f8f8a", trim: "#ffd54a", bindi: true, skin: "#b87a4c", s: 1.3 })}${d.table()}
          ${d.laptop("lap", 430, 214, `<rect x="-88" y="-50" width="176" height="24" rx="12" fill="#fff"/>${d.text(-76, -33, "rare name + swimming", { size: 13, a: "start", id: "q" })}
            <g fill="#ffffff2e"><rect x="-88" y="-14" width="150" height="8" rx="4"/><rect x="-88" y="0" width="110" height="8" rx="4"/><rect x="-88" y="40" width="130" height="8" rx="4"/></g>
            ${d.g("res", 0, 24, `<rect x="-88" y="-9" width="176" height="20" rx="5" fill="#ffd54a"/>${d.text(0, 6, "2. A list", { size: 14, w: 800 })}`, { c: "h" })}
            ${d.g("list", 0, 0, `<rect x="-100" y="-60" width="200" height="118" fill="#fff"/><rect x="-100" y="-60" width="200" height="28" fill="#e5484d"/>${d.text(0, -40, "61,000 applications", { size: 17, w: 800, fill: "#fff" })}${[0, 1, 2, 3, 4].map((k) => `<circle cx="-84" cy="${-18 + k * 17}" r="6" fill="#d98c5f"/><path d="M-70 ${-18 + k * 17}h50M-10 ${-18 + k * 17}h44M44 ${-18 + k * 17}h44" stroke="#8793a0" stroke-width="6"/>`).join("")}`, { c: "h" })}`, { s: 1.5 })}`,
        lines: [
          { say: "A mother needs her daughter's swimming certificate. So she types the girl's rare name into a search engine.", gap: 0.4, do: (s) => s.cam(330, 210, 1.05) },
          { say: "The second result is a list. Names, addresses, telephone numbers.", gap: 0.5, do: (s) => { s.show("res"); s.cam(430, 220, 1.4); } },
          { by: "mother", say: "I looked for one girl. This is everybody!", gap: 0.7, do: (s) => { s.hide("q"); s.show("list"); s.on("lap", "shake"); s.cam(); } },
        ] },
      { name: "One red shoe", draw: (d) => `<rect width="640" height="400" fill="#dfe7d8"/><path d="M0 250H640V400H0Z" fill="#c3cfb8"/><path d="M430 156H620" stroke="#7a4b2a" stroke-width="10"/><path d="M450 160v18M600 160v18" stroke="#7a4b2a" stroke-width="6"/>
          ${shoe(d, "shoe", 526, 146, 1.35)}${d.who("mandira", 176, 262, 1.32)}
          <rect x="462" y="196" width="156" height="140" rx="8" fill="#33404d"/><rect x="470" y="204" width="140" height="132" fill="#e3d3cf"/>${d.who("somnath", 540, 306, 0.82)}
          ${d.sign("portal", 312, 46, "Our storage: PRIVATE", { fill: "#1d7a45", ink: "#fff", size: 22 })}${d.sign("since", 350, 118, ["Lost and found,", "2016"], { size: 18 })}${d.table()}`,
        lines: [
          { by: "mandira", say: "The list is ours! We help two hundred and fourteen schools.", cap: "The list is ours! We help 214 schools.", gap: 0.3, do: (s) => s.cam(210, 210, 1.3) },
          { by: "mandira", say: "But our cloud portal is green. It says: private!", gap: 0.7, do: (s) => { s.cam(260, 190, 1.12); s.show("portal"); } },
          { by: "somnath", say: "And why is there a red shoe behind you?", gap: 0.3, do: (s) => { s.hide("portal"); s.on("shoe", "hop"); s.cam(500, 200, 1.4); } },
          { by: "mandira", say: "Somebody lost it ten years ago. We keep it, in case the child comes back.", gap: 0.9, do: (s) => { s.off("shoe", "hop"); s.show("since"); s.cam(400, 170, 1.15); } },
        ] },
      { name: "How the system works", draw: (d) => `${d.grid()}${board(d)}${d.wire("wc", 332, 120, 404, 170)}${d.wire("wl", 334, 280, 404, 240)}${cup(d, "cup", 470, 300, 0.92)}
          ${d.g("nokey", 590, 352, `<circle cx="0" cy="-26" r="15" fill="none" stroke="#c7d4e6" stroke-width="4" stroke-dasharray="6 5"/><path d="M-26 20Q-26 -6 0 -6Q26 -6 26 20" fill="none" stroke="#c7d4e6" stroke-width="4" stroke-dasharray="6 5"/>`, { c: "h" })}
          ${d.sign("no", 440, 354, "No key, no entry", { fill: "#e5484d", ink: "#fff", size: 20 })}${d.sign("link", 150, 214, ["Link = address", "and key in one"], { fill: "#ffd54a", size: 20 })}
          ${d.sign("robo", 470, 62, "And the search engine?", { size: 20 })}`,
        lines: [
          { say: "Parents fill in one form. The app puts it into the cloud store.", gap: 0.5, do: (s) => { s.on("parents", "hot"); s.send([[86, 120], [268, 120], [450, 190]], { t: "Form", fill: "#c9f2d6", ms: 1100 }); } },
          { say: "The store is like a cupboard. Without a key, nobody gets in.", gap: 0.5, do: (s) => { s.off("parents", "hot"); s.show("nokey", "no"); s.send([[590, 330], [536, 250]], { t: "Hello?", fill: "#ffc1c1", stop: true }); s.cam(470, 260, 1.3); } },
          { say: "But schools need files too. So they get a link. It's address and key in one.", gap: 0.5, do: (s) => { s.cam(); s.hide("nokey", "no"); s.show("link"); s.send([[268, 130], [268, 290], [440, 225]], { t: "Link", ms: 1300 }); } },
          { say: "Everything looks right. So how did a search engine get in?", gap: 0.9, do: (s) => { s.hide("link"); s.show("robo"); s.on("cup", "shake"); s.cam(470, 160, 1.3); } },
        ] },
      { name: "The team", draw: (d) => `${d.tala()}${d.who("somnath", 100, 262, 1.12)}${d.who("mandira", 246, 262, 1.12)}${d.who("kalindi", 394, 262, 1.12)}${d.who("trivikram", 540, 262, 1.12)}${d.table()}${d.cups(170, 312, 460)}
          ${d.g("url", 320, 362, `<rect x="-292" y="-24" width="584" height="48" rx="10" fill="#fff" stroke="#0003" stroke-width="2"/>${d.text(-276, 7, "…/exchange/list ? sr=c & se=2031 & sig=•••••", { size: 21, w: 700, a: "start" })}`, { c: "h" })}`,
        lines: [
          { by: "somnath", say: "A genius has stolen a password!", gap: 0.3, do: (s) => s.cam(150, 235, 1.4) },
          { by: "kalindi", say: "And then he looked for swimming lessons?", gap: 0.6, do: (s) => s.cam(400, 235, 1.4) },
          { by: "somnath", say: "Then somebody set it to public!", gap: 0.3, do: (s) => s.cam(150, 235, 1.4) },
          { by: "mandira", say: "No, that switch is off.", gap: 0.5, do: (s) => s.cam(250, 235, 1.4) },
          { by: "kalindi", say: "May I see the full address, please?", gap: 0.5, do: (s) => { s.cam(320, 260, 1.05); s.show("url"); } },
          { by: "trivikram", say: "That noise at the end is a key. Our own key.", gap: 0.9, do: (s) => { s.on("url", "shake"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 45, "10:45, and the list is still open"),
        lines: [
          { say: "Now you. The list is still open. You can do one thing first. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Change the master key that signed the link. All other links from this key stop too" },
            { l: "B", t: "Ask the search engine to remove the result" },
            { l: "C", t: "Delete the list with the 61,000 applications" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! You can't call back one link. But with a new master key, all its old links die at once.",
            B: "You must do this too, and soon. But it only takes down the signpost. The door stays open for everybody who has the link. A is better: change the master key first.",
            C: "One file is gone, but thousands are still open. And you lose the names of the people you must tell. A is better: change the master key first." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#bfe0f2"/><path d="M0 250H640V320H0Z" fill="#a9c9a0"/>${street}
          ${cup(d, "cup", 150, 372, 1.35, { open: true })}
          ${[0, 1, 2, 3, 4].map((k) => sheet(d, "b" + k, 84 + k * 33, 160, "#cfe3ff", "")).join("")}${[0, 1, 2, 3].map((k) => sheet(d, "r" + k, 90 + k * 40, k % 2 ? 318 : 240, "#ff8f8f", "h", 1.15)).join("")}
          ${key(d, "key", 440, 72, 1.1)}${d.sign("one", 440, 160, ["Made for:", "1 brochure"], { size: 24, c: "" })}
          ${d.sign("all", 440, 156, ["Opens: the whole cupboard", "Valid for: 10 years"], { fill: "#e5484d", ink: "#fff", size: 22 })}
          ${d.sign("priv", 440, 250, "768 private files", { size: 26, fill: "#fff", ink: "#c0202a" })}${robot(d, "robot", 330, 350, 1.2)}
          ${d.rule("One old link opened everything.", "And nobody had a list.")}`,
        lines: [
          { say: "Five years ago, the cupboard held only brochures. Somebody made a link for one of them.", gap: 0.4 },
          { say: "But it opened the whole cupboard, for ten years!", gap: 0.6, do: (s) => { s.hide("one"); s.show("all"); s.on("key", "shake"); s.cam(420, 140, 1.25); } },
          { say: "Later, other teams put private files there. Nobody thought of the old link.", gap: 0.5, do: (s) => { s.off("key", "shake"); s.cam(); s.show("r0", "r1", "r2", "r3", "priv"); } },
          { say: "This June, a school used the link on its new web page. Then a search robot came by.", gap: 0.7, do: (s) => { s.show("robot"); s.on("robot", "hop"); s.on("all", "shake"); } },
          { say: "One old link opened everything. And nobody had a list of the data.", gap: 1.1, do: (s) => { s.cam(); s.off("robot", "hop"); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${board(d)}${d.wire("wl", 334, 284, 446, 266)}${cup(d, "old", 470, 300, 0.92, { open: true, inner: files(7, -138, ["#cfe3ff", "#ff8f8f"]) + files(6, -80, ["#ff8f8f", "#cfe3ff"]) })}
          ${d.sign("dead", 470, 60, "63 old links: dead", { fill: "#e5484d", ink: "#fff", size: 22 })}
          ${cup(d, "pub", 500, 152, 0.6, { open: true, c: "h", col: "#4f8a5b", inner: files(7, -138, ["#cfe3ff"]) + files(7, -80, ["#cfe3ff"]) + files(7, -20, ["#cfe3ff"]) })}${cup(d, "priv", 500, 324, 0.62, { c: "h" })}
          ${d.g("lpub", 594, 100, d.text(0, 0, "Public", { size: 20, w: 800, fill: "#8df5b4" }), { c: "h" })}${d.g("lpriv", 594, 262, d.text(0, 0, "Private", { size: 20, w: 800, fill: "#ffd54a" }), { c: "h" })}
          ${d.sign("one", 122, 214, ["1 file", "15 minutes"], { fill: "#ffd54a", size: 24 })}${robot(d, "robot", 400, 312, 0.8, "h", "#7fe0d8")}
          ${d.sign("before", 170, 368, "Before: 48 days", { size: 23, fill: "#2d3f5c", ink: "#ffb3b5" })}${d.sign("after", 456, 368, "Now: 1 hour, at most", { size: 23, fill: "#2d3f5c", ink: "#8df5b4" })}`,
        lines: [
          { say: "First, the team changes both master keys. All sixty-three known links die at once.", cap: "First, the team changes both master keys. All 63 known links die at once.", gap: 0.5, do: (s) => { s.show("dead"); s.on("wl", "dead"); s.on("old", "shake"); } },
          { say: "Brochures get a public place. Private files live alone, behind a lock.", gap: 0.4, do: (s) => { s.off("old", "shake"); s.hide("old", "dead"); s.show("pub", "lpub", "priv", "lpriv"); } },
          { say: "Now a school signs in, and the app makes a small link. One file, fifteen minutes.", gap: 0.5, do: (s) => { s.off("wl", "dead"); s.on("app", "hot"); s.show("one"); s.send([[268, 280], [268, 130]], { t: "Sign in", fill: "#c9f2d6", ms: 1100 }); s.send([[268, 130], [268, 290], [450, 260]], { t: "15 min", wait: 2300, ms: 1200 }); } },
          { say: "Before, a mother noticed it after forty-eight days. Now their own robot tries the door every hour.", cap: "Before, a mother noticed it after 48 days. Now their own robot tries the door every hour.", gap: 0.8, do: (s) => { s.off("app", "hot"); s.show("robot", "before", "after"); s.on("robot", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["One link, one file,", "a few minutes."], "Know what you keep, and whose it is.", "What's deleted can't leak.",
          `${shoe(d, "shoe", 104, 338, 1.55)}${d.g("string", 104, 244, `<path d="M0 -18V18" stroke="#8a5a35" stroke-width="4"/>`, { c: "h" })}${d.sign("tag", 104, 192, ["Owner: Somnath", "Delete: in 1 year"], { size: 17 })}`),
        lines: [
          { by: "trivikram", say: "One small key for one small drawer.", gap: 0.4, do: (s) => s.show("l1") },
          { say: "Know what you keep, and whose it is. What's deleted can't leak.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "mandira", say: "Even the shoe has an owner now.", gap: 0.4, do: (s) => { s.show("tag", "string"); s.on("shoe", "hop"); } },
          { say: "And the swimming certificate? It was in the shoe cupboard.", gap: 0.9, do: (s) => { s.off("shoe", "hop"); s.on("shoe", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("shoe", "shake"); s.on("shoe", "hop"); } },
        ] },
    ],
  };
})();
