/* The film of the video case: fifty-eight seconds of video, four hours of waiting */
(() => {
  const T = window.LabFilm.people({
    anushka: ["w7", "Anushka, a creator", { style: "long", bindi: true, hair: "#1f1b1a", cloth: "#c2558a", skin: "#bd8050" }],
  });
  T.nikhil.color = "#a8dfff";
  const room = (d, extra = "") => d.room("#e4e8f0", "#b6c0d2", { extra });
  // the running joke: the grey card with its turning circle
  const card = (d) => `<rect x="-58" y="-54" width="116" height="108" rx="16" fill="#cfd4dc" stroke="#8a93a6" stroke-width="3"/><g transform="translate(0 -14)"><path d="M0 -20A20 20 0 1 1 -20 0" stroke="#59616d" stroke-width="7" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="4s" repeatCount="indefinite"/></path></g>${d.text(0, 36, "Processing…", { size: 16, w: 700, fill: "#46586a" })}`;
  const diya = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-10" r="22" fill="#ffd98a" fill-opacity=".25"/><path d="M0 -22Q9 -10 0 -2Q-9 -10 0 -22Z" fill="#ffd54a"/><path d="M-18 0H18Q14 14 0 14Q-14 14 -18 0Z" fill="#c2572b"/></g>`;
  const lights = Array.from({ length: 14 }, (_, k) => `<circle cx="${22 + k * 46}" cy="${22 + (k % 2) * 8}" r="6" fill="${["#ffd54a", "#ff9f7a", "#a9ecc4"][k % 3]}"/>`).join("");
  const strip = (w, n) => `<rect x="${-w / 2}" y="-38" width="${w}" height="76" rx="6" fill="#39434f"/>${Array.from({ length: n }, (_, k) => `<rect x="${-w / 2 + 8 + k * (w - 16) / n}" y="-22" width="${(w - 16) / n - 6}" height="44" rx="3" fill="#8fd0ee"/>`).join("")}<path d="M${-w / 2 + 8} -30H${w / 2 - 8}M${-w / 2 + 8} 30H${w / 2 - 8}" stroke="#fff" stroke-width="5" stroke-dasharray="6 8"/>`;
  const roll = `<circle r="30" fill="#59616d"/><circle r="7" fill="#dfe8f5"/>${[0, 72, 144, 216, 288].map((a) => `<circle cy="-18" r="7" fill="#dfe8f5" transform="rotate(${a})"/>`).join("")}`;
  const chair = `<path d="M-48 80V172M48 80V172" stroke="#7a4b2a" stroke-width="10"/><rect x="-60" y="-70" width="120" height="150" rx="16" fill="#96643c"/>`;
  const cook = (d) => d.person("cookface", 0, 0, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#f4f0e6", skin: "#b97a4b", s: 0.95 }) + `<path d="M-30 -102V-130Q-46 -146 -22 -152Q-12 -172 10 -158Q38 -166 34 -140Q42 -132 30 -126V-102Z" fill="#fff" stroke="#0002"/>`;

  window.LabFilm.films["sd-case-video"] = { title: "Fifty-eight seconds, four hours", cast: { ...T },
    scenes: [
      { name: "The grey card", draw: (d) => `<rect width="640" height="400" fill="#2b2350"/><path d="M0 338H640V400H0Z" fill="#7a4b2a"/><path d="M0 338H640v10H0Z" fill="#96643c"/>
          ${[76, 170, 470, 564].map((x) => diya(x, 322, 1.3)).join("")}
          ${d.title("Fifty-eight seconds,", "four hours", 54)}
          ${d.g("ph", 320, 236, d.phone("p", 0, 0, `<g transform="scale(.76)">${card(d).replace('font-size="16"', 'font-size="18"')}</g>`), { s: 1.25 })}`,
        lines: [{ say: "A video of fifty-eight seconds. And a small circle that turns, and turns.", cap: "A video of 58 seconds. And a small circle that turns, and turns.", gap: 0.9 }] },
      { name: "Friday evening", draw: (d) => `${d.room("#e4e8f0", "#b6c0d2", { extra: lights })}
          ${d.g("night", 556, 72, `<rect x="-50" y="-42" width="100" height="84" fill="#1c2140" opacity=".8"/>`, { c: "h" })}
          <rect x="70" y="210" width="420" height="130" rx="34" fill="#7d5a94"/>${d.who("anushka", 180, 252, 1.2)}<rect x="56" y="300" width="450" height="80" rx="24" fill="#94485f"/>
          <rect x="190" y="266" width="30" height="52" rx="6" fill="#23282f"/><circle cx="204" cy="316" r="11" fill="#bd8050"/>
          ${d.g("card", 400, 262, card(d), { c: "slow" })}
          ${d.g("lamps", 390, 150, [-90, -30, 30, 90].map((x) => diya(x, 0, 1.2)).join(""), { c: "slow" })}
          ${d.sign("time", 80, 90, "19:04", { size: 24 })}
          ${d.num("hours", 320, 72, "4 hours", "of waiting")}
          ${d.g("ish", 560, 262, `<rect x="-58" y="-112" width="116" height="200" rx="18" fill="#23282f"/><rect x="-49" y="-98" width="98" height="172" rx="8" fill="#eef4fa"/>${d.who("ishaan", 0, 34, 0.62)}<path d="M-38 50L-28 -14M38 50L28 -14" stroke="#5c6f9e" stroke-width="9" stroke-linecap="round"/><circle cx="-27" cy="-18" r="10" fill="#b97a4b"/><circle cx="27" cy="-18" r="10" fill="#b97a4b"/>`, { c: "h" })}`,
        lines: [
          { say: "It's the Friday before Diwali. Anushka has made a video for her biggest sale.", do: (s) => { s.show("time"); s.cam(240, 220, 1.1); } },
          { by: "anushka", say: "Forty million people are waiting. And my phone says: this may take a while.", cap: "40 million people are waiting. And my phone says: this may take a while.", gap: 0.8, do: (s) => { s.cam(300, 240, 1.12); s.move("card", -60, 0); } },
          { say: "It takes four hours.", cap: "It takes 4 hours.", gap: 0.9, do: (s) => { s.cam(); s.hide("time"); s.show("night", "hours"); s.move("lamps", 0, 14, 0.75); } },
          { by: "ishaan", say: "Our biggest creator, and we showed her a loading circle!", gap: 0.8, do: (s) => { s.hide("hours"); s.show("ish"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          ${d.g("strip", 150, 200, strip(220, 4))}${d.sign("len", 150, 278, "58 seconds", { c: "", size: 22 })}
          ${d.g("ok", 150, 118, `<circle r="26" fill="#2f8f6b"/><path d="M-12 0l9 10l16 -19" stroke="#fff" stroke-width="6" fill="none"/>`, { c: "h" })}
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<g transform="translate(${340 + k * 56} ${200 + (k % 2) * 10})">${roll}</g>`).join("")}
          ${d.sign("since", 470, 110, "Since yesterday", { fill: "#fff1cf", size: 22 })}`,
        lines: [
          { say: "For a hundred creators, this worked fine. Nothing is broken today.", cap: "For 100 creators, this worked fine. Nothing is broken today.", do: (s) => { s.cam(220, 200, 1.12); s.show("ok"); } },
          { say: "So why does one short minute need a whole evening?", gap: 1, do: (s) => { s.cam(); s.show("since"); } },
        ] },
      { name: "How a video gets ready", draw: (d) => d.system({ ph: [1, 1, "Phone", "📱", { c: "h" }], shop: [2.5, 1, "Shop server", "", { c: "h" }], maker: [4, 1, "Video maker", "", { c: "h" }], store: [4, 3, "Storage", "", { drum: true, c: "h" }], view: [2.5, 3, "Viewer", "👀", { c: "h" }] }, ["ph>shop", "shop>maker", "maker>store", "store>view"], `
          ${d.g("spin", 548, 134, `<path d="M0 -16A16 16 0 1 1 -16 0" stroke="#ffd54a" stroke-width="6" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3s" repeatCount="indefinite"/></path>`, { c: "h" })}`),
        lines: [
          { say: "The phone sends the video to our server.", do: (s) => { s.show("ph", "shop"); s.go("ph", "shop", { t: "video", wait: 600 }); } },
          { say: "One machine then makes a new copy that other phones can play.", do: (s) => { s.show("maker", "spin"); s.go("shop", "maker", { t: "video", wait: 500 }); } },
          { say: "The copy goes into the storage, and viewers can watch.", gap: 0.7, do: (s) => { s.hide("spin"); s.show("store", "view"); s.go("maker", "store", { t: "copy", wait: 500 }); s.go("store", "view", { t: "copy", wait: 2200 }); } },
        ] },
      { name: "The team talks", draw: (d) => `${room(d)}
          ${[["ishaan", 78], ["nikhil", 196], ["ira", 314], ["sid", 432]].map(([n, x]) => d.who(n, x, 260, 1.05)).join("")}
          ${d.g("seat", 566, 262, chair)}${d.table()}
          ${d.g("card", 566, 270, card(d))}
          ${d.g("dl", 566, 270, [[-44, -58], [0, -64], [44, -58], [-60, 4], [60, 4]].map(([x, y]) => diya(x, y, 0.6)).join(""), { c: "h" })}
          ${d.g("bars", 48, 2, `<rect x="100" y="6" width="440" height="134" rx="14" fill="#fffdf6"/>${d.bars("in", 124, 30, 390, [["Before", 100, "100", "#8fc1ff"], ["Tonight", 300000, "300,000", "#e2703a"]], { c: "", ink: "#22303c" })}`, { s: 0.85, c: "h" })}
          ${d.g("big", 568, 240, `<rect x="-56" y="-180" width="112" height="350" rx="10" fill="#39434f"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="-42" y="${-164 + k * 42}" width="84" height="30" rx="6" fill="#5a6472"/><circle cx="26" cy="${-149 + k * 42}" r="6" fill="#7df0a8"/>`).join("")}`, { c: "h" })}
          ${d.g("cook", 290, 362, `<path d="M-30 20V-2Q-52 -6 -40 -24Q-34 -42 -14 -32Q0 -50 16 -32Q42 -40 42 -18Q48 -4 30 -2V20Z" fill="#fff" stroke="#8a93a6" stroke-width="2"/><g transform="translate(70 0)"><path d="M0 4H130" stroke="#8a93a6" stroke-width="12" stroke-linecap="round"/><ellipse cx="160" cy="4" rx="40" ry="24" fill="#cfd6df" stroke="#8a93a6" stroke-width="4"/></g>`, { c: "h" })}`,
        lines: [
          { by: "ishaan", say: "Can we make the circle prettier? With little Diwali lamps?", gap: 0.8, do: (s) => { s.show("dl"); s.cam(380, 230, 1.08); } },
          { by: "nikhil", say: "Three hundred thousand creators sent videos tonight. They'd all see your lamps.", cap: "300,000 creators sent videos tonight. They'd all see your lamps.", gap: 0.8, do: (s) => { s.hide("dl"); s.cam(); s.show("bars"); } },
          { by: "sid", say: "Then one giant machine for each video!", gap: 0.8, do: (s) => { s.hide("bars", "card", "seat"); s.show("big"); } },
          { by: "ira", say: "One cook, three hundred dinner guests. Does he really need a bigger spoon?", cap: "One cook, 300 dinner guests. Does he really need a bigger spoon?", gap: 0.9, do: (s) => { s.hide("big"); s.show("seat", "card", "cook"); s.cam(360, 260, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 4, "Friday, 19:04. The queue is a day long"),
        lines: [
          { say: "Now you. How does a video get ready in less than a minute?", cap: "Now you. How does a video get ready in under 1 minute?", gap: 0.2, ask: [
            { l: "A", t: "One giant machine for each video" },
            { l: "B", t: "Cut the video, and share the pieces" },
            { l: "C", t: "Show the video just as it came" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It's a bit faster, and very expensive. And if it stops near the end, all the work is lost. B is better: small pieces.",
            B: "Good choice! Many small machines work at the same time. If one stops, only its piece is made again.",
            C: "It's quick for us. But on a weak network, a big video stops all the time. B is better: it makes small copies too." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#efe6da"/><path d="M0 250H640V400H0Z" fill="#cdb89d"/>
          <path d="M0 56Q320 76 640 56" stroke="#7a6a5c" stroke-width="3" fill="none"/>
          ${[0, 1, 2].map((k) => `<rect x="${60 + k * 52}" y="${59 + k * 2}" width="34" height="46" fill="#fffdf6" stroke="#0002"/>`).join("")}
          ${d.g("slips", 0, 0, Array.from({ length: 8 }, (_, k) => `<rect x="${216 + k * 52}" y="${65 + (k < 4 ? k : 7 - k) * 2}" width="34" height="46" fill="#fffdf6" stroke="#0002"/>`).join(""), { c: "h" })}
          ${d.g("cook", 140, 262, cook(d), { c: "slow" })}
          <path d="M0 312H640V400H0Z" fill="#a8743f"/>
          <rect x="70" y="302" width="130" height="14" rx="4" fill="#d8a566"/><ellipse cx="136" cy="288" rx="24" ry="20" fill="#a0567a"/><path d="M136 268v-12" stroke="#4f7a55" stroke-width="5"/>
          <path d="M276 258H368V298Q368 312 354 312H290Q276 312 276 298Z" fill="#59616d"/><path d="M264 262h116" stroke="#46586a" stroke-width="8" stroke-linecap="round"/>
          ${[0, 1].map((k) => `<ellipse cx="${490 + k * 80}" cy="308" rx="34" ry="9" fill="#fff" stroke="#8a93a6"/>`).join("")}
          ${d.g("plate", 450, 270, `<ellipse rx="34" ry="11" fill="#fff" stroke="#8a93a6" stroke-width="2"/><ellipse cy="-4" rx="18" ry="6" fill="#e8a33d"/>`, { c: "slow" })}
          ${d.rule("Cut the work into pieces.", "Then many hands can help.")}`,
        lines: [
          { say: "One cook made each dinner alone, from the first onion to the last plate.", gap: 0.7, do: (s) => { s.move("cook", 310, 0); s.show("slips"); } },
          { say: "And when he dropped a plate at the end, he started again with the onion.", gap: 0.8, do: (s) => { s.move("plate", 0, 110); s.hide("plate"); s.move("cook", 0, 0); } },
          { say: "Cut the work into pieces. Then many hands can help.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ ph: [1, 1, "Phone", "📱"], store: [2.5, 1, "Storage", "", { drum: true }], cut: [4, 1, "Cutter", "✂️"], work: [4, 3, "Workers"], view: [2.5, 3, "Viewer", "👀"] }, ["ph>store", "store>cut", "cut>work", "work>view"])}
          ${d.g("old", 92, 246, `<rect x="-70" y="-27" width="140" height="54" rx="12" fill="#6b7482" opacity=".7"/>${d.text(0, 7, "Shop server", { size: 18, w: 700, fill: "#d5dae2" })}`)}
          ${d.num("jobs", 320, 168, "12 × 5 = 60", "small jobs")}
          ${d.g("pieces", 320, 340, Array.from({ length: 12 }, (_, k) => `<rect x="${-222 + k * 38}" y="-18" width="30" height="36" rx="3" fill="#8fd0ee" stroke="#fff" stroke-width="2"/>`).join(""), { c: "h" })}
          ${d.g("field", 320, 346, Array.from({ length: 60 }, (_, k) => `<circle cx="${-190 + (k % 20) * 20}" cy="${-20 + Math.floor(k / 20) * 20}" r="7" fill="#7df0a8"/>`).join(""), { c: "h" })}
          ${d.g("joins", 320, 344, `${strip(440, 6)}${[1, 2, 3, 4, 5].map((k) => `<path d="M${-215 + k * 70.7} -46V46" stroke="#ffd54a" stroke-width="3" stroke-dasharray="4 5"/>`).join("")}`, { c: "h" })}
          ${d.then("Before: 4 hours", "Now: 40 seconds", 366)}`,
        lines: [
          { say: "The phone sends its video straight to the storage, in eight parts. If one gets lost, only that one comes again.", cap: "The phone sends its video straight to the storage, in 8 parts. If one gets lost, only that one comes again.", do: (s) => { [0, 300, 600, 900, 1200, 1500, 1800].forEach((w) => s.go("ph", "store", { t: "part", wait: w })); s.send([[92, 70], [200, 70]], { t: "part", wait: 2100, stop: true }); s.go("ph", "store", { t: "part", wait: 4600 }); } },
          { say: "Then we cut the video into twelve pieces, and make each in five sizes.", cap: "Then we cut the video into 12 pieces, and make each in 5 sizes.", gap: 0.6, do: (s) => { s.on("cut", "hot"); s.show("pieces", "jobs"); } },
          { say: "Sixty small jobs, sixty workers. Everybody starts together.", cap: "60 small jobs, 60 workers. Everybody starts together.", gap: 0.6, do: (s) => { s.off("cut", "hot"); s.hide("pieces", "jobs"); s.show("field"); s.on("work", "hot"); } },
          { say: "Forty seconds later, people can watch. Even on a weak network, with a smaller size.", cap: "40 seconds later, people can watch. Even on a weak network, with a smaller size.", gap: 0.7, do: (s) => { s.off("work", "hot"); s.hide("field"); s.show("before", "after"); s.go("work", "view", { t: "small copy", wait: 600, ms: 1600 }); } },
          { say: "The price: more parts to look after. And where pieces meet, the picture can be a little weaker.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("joins"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Cut the work, share it,", "and put it together again."], "If something stops, repeat only the small piece.", "Making and sending are two jobs.", `
          ${d.g("seat", 104, 208, chair)}${d.g("card", 104, 220, card(d), { c: "slow" })}`),
        lines: [
          { by: "sid", say: "Cut the work, share it, and put it together again.", do: (s) => s.show("l1") },
          { by: "nikhil", say: "If something stops, repeat only the small piece.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "anushka", say: "And the grey card? I almost miss it. Almost.", gap: 0.9, do: (s) => { s.show("l3"); s.move("card", 6, -40, 0.9); s.hide("card"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
