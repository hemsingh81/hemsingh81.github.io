/* The film of the news feed case: forty million followers, and her own mother is still waiting */
(() => {
  const T = window.LabFilm.people({});
  T.nikhil.color = "#a8dfff";
  const room = (d, extra = "", o = {}) => d.room("#e4e8f0", "#b6c0d2", { extra, ...o });
  // Anushka's mother: armchair, phone and yellow knitting of the given length
  const mum = (d, id, x, y, len, s = 1) => d.g(id, x, y, `<rect x="-112" y="-96" width="224" height="190" rx="44" fill="#4f7a55"/>
    ${d.person("mumface", 0, 0, { style: "bun", hair: "#a8a29c", glasses: true, bindi: true, shawl: "#c23b3b", cloth: "#7d5a94", skin: "#b97a4b", s: 1.05 })}
    <rect x="-124" y="24" width="48" height="96" rx="22" fill="#5f8f66"/><rect x="76" y="24" width="48" height="96" rx="22" fill="#5f8f66"/><rect x="-86" y="66" width="172" height="54" rx="14" fill="#3f6646"/>
    <path d="M-44 46h72v${len}h-72z" fill="#f1c338"/><path d="${Array.from({ length: Math.floor(len / 12) }, (_, k) => `M-44 ${56 + k * 12}h72`).join("")}" stroke="#d29a1c" stroke-width="3"/><path d="M-56 38L30 54M40 36L-40 56" stroke="#8a8f99" stroke-width="3" stroke-linecap="round"/>
    <circle cx="-38" cy="48" r="10" fill="#b97a4b"/><rect x="34" y="26" width="30" height="52" rx="6" fill="#23282f"/><rect x="38" y="31" width="22" height="42" rx="3" fill="#cfe6ff"/><circle cx="48" cy="72" r="10" fill="#b97a4b"/>`, { s });
  const paper = (d, big) => `<rect x="-22" y="-16" width="44" height="32" rx="3" fill="#fffdf6" stroke="#8a8f99" stroke-width="2"/><path d="M-15 -8h30M-15 0h30M-15 8h18" stroke="#8a8f99" stroke-width="2.5"/>`;
  const rack = (d) => `<rect x="-80" y="-130" width="160" height="260" rx="10" fill="#39434f"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="-66" y="${-114 + k * 48}" width="132" height="36" rx="6" fill="#5a6472"/><path d="M-52 ${-96 + k * 48}h56" stroke="#2c3947" stroke-width="6" stroke-linecap="round"/><circle cx="44" cy="${-96 + k * 48}" r="8" fill="#46586a"/>${d.g("g" + k, 44, -96 + k * 48, `<circle r="8" fill="#7df0a8"/>`, { c: "h" })}`).join("")}`;
  const boxes = (extra) => ({ maker: [1, 1, "Creator", "🎬"], post: [2, 1, "Post service"], work: [3, 1, "Workers", "🚲"], time: [4, 1, "Timelines", "", { drum: true }], follow: [4, 3, "Follower", "📱"], ...extra });
  const house = (x, y, k, lit) => `<g transform="translate(${x} ${y})"><path d="M-11 -2L0 -14L11 -2Z" fill="#a6583c"/><rect x="-9" y="-2" width="18" height="15" fill="#e9dccb"/><rect x="-4" y="1" width="8" height="8" fill="${lit ? "#ffd54a" : "#5a6472"}"/></g>`;
  const road = (k) => { const t = k / 29; return [70 + 470 * t, 352 - 226 * t + Math.sin(t * 9) * 22]; };

  window.LabFilm.films["sd-case-news-feed"] = { title: "Even her mother can't see it", cast: { ...T },
    scenes: [
      { name: "Still waiting", draw: (d) => `<rect width="640" height="400" fill="#2b3160"/><path d="M0 340H640V400H0Z" fill="#1c2140"/>
          <circle cx="130" cy="150" r="90" fill="#ffd98a" fill-opacity=".18"/><path d="M110 130h40l14 34h-68Z" fill="#ffd98a"/><path d="M130 164V340" stroke="#8c97a6" stroke-width="7"/>
          ${d.title("Even her mother", "can't see it")}${mum(d, "mum", 340, 258, 34)}`,
        lines: [{ say: "Her daughter posted a video. Forty million people follow her. So where is it?", cap: "Her daughter posted a video. 40 million people follow her. So where is it?", gap: 0.9 }] },
      { name: "The message", draw: (d) => `${room(d, "", { sky: "#3c4677" })}
          ${d.g("screen", 396, 84, `<rect x="-80" y="-48" width="160" height="92" rx="8" fill="#20303f" stroke="#46586a" stroke-width="6"/><path d="M-64 28L-26 16L6 2L30 -10L64 -30" stroke="#7df0a8" stroke-width="5" fill="none" stroke-linejoin="round"/>`)}
          ${d.who("ishaan", 100, 262, 1.25)}${d.who("sid", 540, 262, 1.2)}${d.table()}
          ${d.g("clock", 186, 66, `${d.wallClock(0, 0, 19, 38)}${d.text(0, 56, "19:38", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("ph", 250, 244, d.phone("p", 0, 0, `<rect x="-42" y="-40" width="84" height="52" rx="10" fill="#dff5e3"/>${d.text(0, -18, "Is the app", { size: 16, w: 700 })}${d.text(0, 2, "broken?", { size: 16, w: 700 })}`), { s: 1.1, c: "h" })}
          ${d.g("lap", 440, 322, d.laptop("l", 0, 0, `${d.text(0, -18, "Delivering…", { size: 20, w: 800, fill: "#fff" })}<rect x="-80" y="4" width="160" height="22" rx="8" fill="#46586a"/><rect x="-80" y="4" width="53" height="22" rx="8" fill="#7df0a8"/>`), { s: 0.85, c: "h" })}`,
        lines: [
          { say: "It's Monday evening, nineteen thirty-eight. Ishaan has a message from Anushka's manager.", cap: "It's Monday evening, 19:38. Ishaan has a message from Anushka's manager.", do: (s) => { s.show("clock"); s.cam(240, 200, 1.1); } },
          { by: "ishaan", say: "She posted thirty-eight minutes ago. Her own mother can't see it!", cap: "She posted 38 minutes ago. Her own mother can't see it!", gap: 0.8, do: (s) => { s.cam(); s.show("ph"); } },
          { by: "sid", say: "It's not broken. It's still delivering.", gap: 0.8, do: (s) => { s.hide("ph"); s.show("lap"); s.cam(340, 215, 1.04); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          ${mum(d, "mum", 160, 260, 70)}${d.g("rack", 450, 220, rack(d))}
          ${d.g("baker", 190, 240, d.phone("a", 0, 0, `<rect x="-28" y="-22" width="56" height="34" rx="6" fill="#e8a33d"/><path d="M-28 -12q14 12 28 0t28 0v-10h-56Z" fill="#fff1cf"/><path d="M0 -22v-14" stroke="#c23b3b" stroke-width="4"/><circle cy="42" r="18" fill="#2f8f6b"/><path d="M-8 42l6 7l11 -13" stroke="#fff" stroke-width="4.5" fill="none"/>`), { s: 1.2, c: "h" })}
          ${d.g("anu", 450, 240, d.phone("b", 0, 0, `<rect x="-34" y="-44" width="68" height="72" rx="8" fill="#cfd6df"/>`), { s: 1.2, c: "h" })}
          ${d.sign("n1", 190, 80, "Baker", { size: 22 })}${d.sign("n2", 450, 80, "Anushka", { size: 22 })}`,
        lines: [
          { say: "All the lamps are green, and every machine is working hard.", do: (s) => { s.cam(340, 210, 1.05); s.show("g0", "g1", "g2", "g3", "g4"); } },
          { say: "A baker's post arrives in seconds. So why does the most famous one take so long?", gap: 1, do: (s) => { s.cam(); s.hide("mum", "rack"); s.show("baker", "anu", "n1", "n2"); } },
        ] },
      { name: "How the feed works", draw: (d) => d.system({ maker: [1, 1, "Creator", "🎬", { c: "h" }], post: [2, 1, "Post service", "", { c: "h" }], work: [3, 1, "Workers", "🚲", { c: "h" }], time: [4, 1, "Timelines", "", { drum: true, c: "h" }], follow: [4, 3, "Follower", "📱", { c: "h" }] }, ["maker>post", "post>work", "work>time", "time>follow"], `
          ${d.g("door", 410, 290, `<rect x="-30" y="-46" width="60" height="92" rx="5" fill="#a6583c"/><rect x="-22" y="-40" width="44" height="86" fill="#fff1cf"/><path d="M-22 -40L4 -30V56L-22 46Z" fill="#7a4b2a"/><path d="M-40 46h80v10h-80Z" fill="#8c97a6"/><g transform="translate(16 38) scale(.7)">${paper(d)}</g>`, { c: "h" })}`),
        lines: [
          { say: "A creator posts. The post is saved.", do: (s) => { s.show("maker", "post"); s.go("maker", "post", { t: "post", wait: 700 }); } },
          { say: "Then workers carry a copy to every follower, like a newspaper to every door.", do: (s) => { s.show("work", "time"); [0, 300, 600, 900, 1200, 1500, 1800].forEach((w) => s.go("work", "time", { t: "📰", fill: "#fffdf6", wait: 600 + w })); } },
          { say: "The follower opens the door, and the news is already there. Very fast!", gap: 0.7, do: (s) => { s.show("follow", "door"); s.go("time", "follow", { t: "page", wait: 500 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["ishaan", "nikhil", "ira", "sid"], { tea: false, extra: `
          ${d.g("pile", 320, 372, [0, 1, 2, 3, 4].map((k) => `<g transform="translate(${(k % 2) * 8 - 4} ${-k * 9}) scale(1.5 .9)">${paper(d)}</g>`).join(""))}
          ${d.sign("less", 140, 70, ["Fewer fans,", "please"], { fill: "#fff1cf", size: 22 })}
          ${d.g("shoes", 170, 356, Array.from({ length: 18 }, (_, k) => { const r = k < 8 ? 0 : k < 14 ? 1 : 2, i = k - [0, 8, 14][r]; return `<path d="M${-92 + r * 22 + i * 24} ${12 - r * 17}v-13q5 -3 8 3q4 4 12 5v5Z" fill="${["#e2703a", "#3d6f8e", "#4f7a55"][k % 3]}" stroke="#fff" stroke-width="1.5"/>`; }).join(""), { c: "h" })}
          ${d.g("bars", 48, 2, `<rect x="100" y="6" width="440" height="134" rx="14" fill="#fffdf6"/>${d.bars("in", 124, 30, 390, [["All doors", 40, "40 million", "#8fc1ff"], ["Never opened", 15, "15 million", "#e2703a"]], { c: "", ink: "#22303c" })}`, { s: 0.85, c: "h" })}
          ${d.g("one", 396, 318, `<g transform="scale(2.1)">${paper(d)}</g><circle cx="-44" cy="22" r="11" fill="#b97a4b"/><circle cx="44" cy="22" r="11" fill="#b97a4b"/>`, { c: "h" })}` }),
        lines: [
          { by: "ishaan", say: "Could we ask her to be a little less famous?", gap: 0.8, do: (s) => { s.show("less"); s.cam(280, 210, 1.08); } },
          { by: "nikhil", say: "Or more workers! We only need forty million pairs of shoes.", cap: "Or more workers! We only need 40 million pairs of shoes.", gap: 0.8, do: (s) => { s.hide("less"); s.cam(280, 250, 1.1); s.show("shoes"); } },
          { by: "sid", say: "Fifteen million of those doors belong to people who never open them.", cap: "15 million of those doors belong to people who never open them.", gap: 0.8, do: (s) => { s.hide("shoes"); s.cam(); s.show("bars"); } },
          { by: "ira", say: "So must every piece of news really travel to every door?", gap: 0.9, do: (s) => { s.hide("bars", "pile"); s.show("one"); s.cam(380, 250, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 38, "Monday, 19:38. One third is delivered"),
        lines: [
          { say: "Now you. How should posts reach their readers from now on?", gap: 0.2, ask: [
            { l: "A", t: "Copies to every door, with more workers" },
            { l: "B", t: "No copies. Readers visit every creator" },
            { l: "C", t: "Copies for most creators, a board for the stars" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It gets faster, and very expensive. The next star needs even more workers. C is better: for stars, one copy is enough.",
            B: { say: "Posting is easy now. But a reader must ask three hundred creators, each time. That's slow. C is better: it mixes both.", cap: "Posting is easy now. But a reader must ask 300 creators, each time. That's slow. C is better: it mixes both." },
            C: "Good choice! Small news comes to your door. Big news hangs on one board, and you look there too." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#8a93bd"/><path d="M0 390C200 360 330 250 640 110V400H0Z" fill="#4f7a55"/>
          <path d="M${Array.from({ length: 30 }, (_, k) => road(k).map(Math.round).join(" ")).join("L")}" stroke="#d8c08a" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          ${Array.from({ length: 29 }, (_, k) => { const [x, y] = road(k); return house(x, y - 20, k, k < 10); }).join("")}
          ${d.g("more", 0, 0, [10, 11, 12, 13].map((k) => { const [x, y] = road(k); return house(x, y - 20, k, true); }).join(""), { c: "h" })}
          ${d.g("post", 62, 344, `<circle cy="-42" r="11" fill="#b97a4b"/><path d="M-12 -30h24l4 30h-32Z" fill="#c2572b"/><path d="M-8 0v18M8 0v18" stroke="#39434f" stroke-width="6" stroke-linecap="round"/><ellipse cx="-24" cy="-12" rx="20" ry="24" fill="#a8743f"/><path d="M-36 -28h24v10h-24Z" fill="#fffdf6"/>`, { c: "slow" })}
          ${d.g("home", 560, 112, `<path d="M-46 -12L0 -52L46 -12Z" fill="#a6583c"/><rect x="-38" y="-12" width="76" height="62" fill="#e9dccb"/><rect x="-22" y="-4" width="44" height="40" fill="#ffd98a"/>${d.person("atwin", 0, 26, { style: "bun", hair: "#a8a29c", glasses: true, bindi: true, shawl: "#c23b3b", cloth: "#7d5a94", skin: "#b97a4b", s: 0.3 })}<path d="M-12 34h24v62q0 14 -20 14h-28v-12h24Z" fill="#f1c338"/><path d="M-12 46h24M-12 60h24M-12 74h24" stroke="#d29a1c" stroke-width="3"/>`, { c: "h" })}
          ${d.num("n", 190, 80, "38 minutes", "40 million deliveries: 1/3", { c: "h" })}
          ${d.rule("Bring small news to the door.", "Pin big news on a board.")}`,
        lines: [
          { say: "One post became forty million deliveries. After thirty-eight minutes, a third was done.", cap: "One post became 40 million deliveries. After 38 minutes, 1/3 was done.", gap: 0.8, do: (s) => { const p = road(9); s.show("n", "more"); s.move("post", p[0] - 62, p[1] - 360); } },
          { say: "Her mother simply lives at the end of the road.", gap: 0.9, do: (s) => { s.hide("n"); s.show("home"); s.cam(520, 140, 1.5); } },
          { say: "Bring small news to the door. Pin big news on a board.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({ star: [3, 2, "Star board", "⭐", { fill: "#ffd54a", c: "h" }] }), ["maker>post", "post>work", "work>time", "time>follow", "post>star", "star>follow"], `
          ${d.then("Before: 38 minutes", "Now: seconds", 366)}
          ${d.g("boards", 512, 318, [0, 1, 2, 3, 4].map((k) => `<rect x="${-92 + k * 38}" y="-22" width="32" height="44" rx="4" fill="${k === 2 ? "#ffd54a" : "#dfe8f5"}"/>${k === 2 ? d.text(0, 7, "★", { size: 20, w: 800 }) : `<path d="M${-84 + k * 38} -8h16M${-84 + k * 38} 2h16" stroke="#8a93a6" stroke-width="3"/>`}`).join(""), { c: "h" })}
          ${d.sign("fifty", 512, 372, "50 at most", { fill: "#fff1cf" })}`),
        lines: [
          { say: "Now Anushka's post is written once, on the star board.", cap: "Now Anushka's post is written 1 time, on the star board.", gap: 0.6, do: (s) => { s.show("star"); s.go("post", "star", { t: "post", wait: 700 }); } },
          { say: "When a follower opens the app, both come together: the door and the board.", gap: 0.6, do: (s) => { s.go("time", "follow", { t: "small news", fill: "#fffdf6", wait: 600, ms: 1800 }); s.go("star", "follow", { t: "big news", wait: 600, ms: 1800 }); } },
          { say: "From thirty-eight minutes to a few seconds.", cap: "From 38 minutes to a few seconds.", gap: 0.7, do: (s) => s.show("before", "after") },
          { say: "The price: each reader must look at up to fifty boards. So only a few creators get one.", cap: "The price: each reader must look at up to 50 boards. So only a few creators get one.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("boards", "fifty"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Deliver most posts early,", "so that reading is fast."], "Write a star's post once, and collect it later.", "Look at the cost, not the fame.", `
          ${mum(d, "mum", 104, 238, 44, 0.72)}
          ${d.g("long", 98, 290, `<path d="M-22 -16h34v70q0 24 -30 24h-46v-22h42Z" fill="#f1c338"/><path d="M-22 0h34M-22 16h34M-22 32h34M-22 48h34" stroke="#d29a1c" stroke-width="3"/>`, { c: "h" })}
          ${d.bubble("seen", 110, 108, "Seen it!")}`),
        lines: [
          { by: "ira", say: "Deliver most posts early, so that reading is fast.", do: (s) => s.show("l1") },
          { by: "nikhil", say: "Write a star's post once, and collect it when you read.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "And her mother? She's seen it. She's also finished a very long scarf.", gap: 0.9, do: (s) => s.show("l3", "seen", "long") },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => { s.cam(); s.hide("seen"); } },
        ] },
    ] };
})();
