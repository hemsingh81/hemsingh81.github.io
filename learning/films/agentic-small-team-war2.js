/* War story film: the parrot that answered itself (the bot that called itself) */
(() => {
  const T = window.LabFilm.team;
  const parrot = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `
    <path d="M-70 92H70" stroke="#7a4b2a" stroke-width="13" stroke-linecap="round"/><path d="M0 92V150M-40 150H40" stroke="#7a4b2a" stroke-width="10" stroke-linecap="round"/>
    <path d="M14 40C40 80 56 120 62 148C38 134 12 108 -4 70Z" fill="#1f8a5b"/><path d="M22 60C40 100 44 128 42 150C24 124 10 100 6 76Z" fill="#3b6ea5"/>
    <ellipse cx="0" cy="22" rx="47" ry="66" fill="#3fbd6a"/><ellipse cx="-12" cy="34" rx="24" ry="40" fill="#9fe08a"/><path d="M14 -6C54 10 52 60 26 84C8 58 4 28 14 -6Z" fill="#1f8a5b"/>
    <circle cx="-4" cy="-54" r="42" fill="#3fbd6a"/><path d="M-10 -94q4 -26 20 -28q-6 12 -2 28M6 -92q14 -20 28 -16q-14 8 -18 22" fill="#ffd54a"/>
    <circle cx="-14" cy="-62" r="13" fill="#fff"/><circle cx="-17" cy="-61" r="6.5" fill="#1d1a19"/><circle cx="-15" cy="-64" r="2" fill="#fff"/>
    <path class="beak" d="M-34 -58C-72 -62 -76 -30 -60 -14C-58 -28 -50 -34 -32 -34C-26 -42 -26 -52 -34 -58Z" fill="#e5484d" stroke="#8f1f24" stroke-width="2.5"/><path d="M-50 -32C-48 -22 -38 -20 -30 -30Z" fill="#b83238"/>
    <path d="M-18 86v10M-6 87v10M10 87v10M22 86v10" stroke="#e8a33d" stroke-width="7" stroke-linecap="round"/>`, { s, c });
  const say = (d, id, x, y, t, { c = "h", fill = "#fffdf6", s = 1, o = 1 } = {}) => d.g(id, x, y, `<g opacity="${o}"><rect x="-82" y="-25" width="164" height="50" rx="25" fill="${fill}"/><path d="M28 22l26 20l-4 -24z" fill="${fill}"/>${d.text(0, 8, t, { size: 23, w: 800 })}</g>`, { s, c });
  const card = (d, k) => d.g("c" + k, 362, 52 + k * 44, `<rect x="-78" y="-18" width="156" height="38" rx="8" fill="#fffdf6" stroke="#cdbb9d" stroke-width="2"/><circle cx="-58" cy="1" r="11" fill="#7c8cff"/>${d.text(-58, 7, "B", { size: 15, w: 800, fill: "#fff" })}<path d="M-38 -5h100M-38 7h70" stroke="#9fb3c4" stroke-width="4" stroke-linecap="round"/>`, { c: "h" });
  const CS = [0, 1, 2, 3, 4, 5];
  const office = (d, extra = "", eve = false) => d.room(eve ? "#8d86a6" : "#e3ece4", eve ? "#665c74" : "#b9cbbb", { sky: eve ? "#3a3f6e" : "#bfe0f2", extra: `<g transform="translate(46 250)"><path d="M0 -20C-34 -40 -30 -76 -18 -80C-6 -60 0 -44 0 -20C0 -60 8 -96 22 -94C34 -70 14 -40 4 -20C16 -42 34 -50 42 -40C34 -20 16 -16 4 -14Z" fill="#3f8f5f"/><path d="M-22 -18h44l-8 40h-28z" fill="#c2572b"/></g>${extra}` });
  const balcony = () => `<rect width="640" height="400" fill="#4d4a86"/><path d="M0 170H640V400H0Z" fill="#8a5f8c"/><circle cx="520" cy="206" r="34" fill="#ffcf7a"/>
    <path d="M0 262C80 170 160 190 230 250C300 190 380 180 440 240C500 190 580 184 640 240V400H0Z" fill="#3f7d58"/><path d="M0 300C110 236 220 270 300 300C420 244 520 262 640 290V400H0Z" fill="#2f6a48"/>
    <path d="M0 338H640V400H0Z" fill="#b98a6a"/><g stroke="#f3e2c4" stroke-width="10"><path d="M0 306H640"/>${Array.from({ length: 11 }, (_, k) => `<path d="M${20 + k * 60} 306V352"/>`).join("")}</g>`;
  const tara = (d, x, y, s) => d.person("tara", x, y, { style: "bob", bindi: true, cloth: "#2f7f7c", skin: "#bd8050", s });
  const rule = (d) => d.rule("A name in a text isn't always a call.", "First ask who's speaking.");

  window.LabFilm.films["agentic-small-team-war2"] = { title: "The parrot that answered itself", cast: { ...T },
    scenes: [
      { name: "The parrot", draw: (d) => `${balcony()}${parrot(d, "p", 320, 240, 1)}${say(d, "tea", 150, 176, "Tea, please!", { s: 1.1 })}${say(d, "echo", 540, 232, "Tea, please!", { o: 0.6, c: "h slow" })}${d.title("The parrot that", "answered itself", 56)}`,
        lines: [
          { say: "This parrot hears a call from the hills. It answers. And the hills call again!", gap: 0.8, do: (s) => { s.show("tea", "echo"); s.move("echo", -24, -62); } },
        ] },
      { name: "The tea stall", auto: true, draw: (d) => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + d.sign("week", 130, 92, "Week 3", { size: 24 }) + d.bubble("nice", 320, 94, "Nice work, bot!") + d.g("pour", 416, 318, `<path d="M-6 -44q-4 22 -1 44" stroke="#a85f2c" stroke-width="5" fill="none"/>${d.g("k2", 8, -50, `<path d="M-14 8Q-18 -16 4 -18Q26 -16 22 8Z" fill="#b9bfc6"/><path d="M-13 -3L-28 8l-1 -7L-14 -10Z" fill="#a5acb4"/><path d="M-4 -18q8 -16 18 0" stroke="#4a3020" stroke-width="4" fill="none"/>`)}`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "It was at a small company, in week three with their new bot.", gap: 0.4, do: (s) => { s.look("raghunandan"); s.show("week"); } },
          { by: "raghunandan", say: "The bot read new code, and wrote a short comment. Everybody liked it.", gap: 0.4, do: (s) => { s.cam(); s.show("nice", "pour"); } },
        ] },
      { name: "The busy bot", draw: (d) => `${office(d)}${d.wallClock(540, 184, 3, 40, 1.3)}${d.table()}${d.laptop("lap", 176, 262, `<circle cy="-12" r="30" fill="#7c8cff"/><g fill="#fff"><circle cx="-10" cy="-16" r="5"/><circle cx="10" cy="-16" r="5"/></g><path d="M-11 0q11 9 22 0" stroke="#fff" stroke-width="3" fill="none"/>${d.text(0, 40, "Bot", { size: 20, w: 800, fill: "#fff" })}`)}
          ${CS.map((k) => card(d, k)).join("")}${d.num("n", 166, 110, "12", "runs in 40 minutes")}`,
        lines: [
          { say: "One day, the bot started. And again. And again.", gap: 0.5, do: (s) => { s.show("c0", "c1", "c2", "c3", "c4", "c5"); } },
          { say: "Twelve times in forty minutes. And nobody had called it!", cap: "12 times in 40 minutes. And nobody had called it!", gap: 0.8, do: (s) => { s.show("n"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ comment: [1, 1, "Comment", "💬"], listener: [3, 1, "Listener", "👂"], bot: [3, 3, "Bot", "🤖"] }, ["comment>listener", "listener>bot", "bot>comment"], d.sign("who", 160, 300, "Who calls?", { fill: "#ffd54a", size: 30 })),
        lines: [
          { say: "A listener reads every new comment. Does it see the bot's name? Then it starts the bot.", cap: "A listener reads every new comment. Does it see the name @claude? Then it starts the bot.", gap: 0.4, do: (s) => { s.send([[92, 70], [396, 70], [396, 246]], { t: "@claude", ms: 1500 }); } },
          { say: "The bot does its work, and writes a comment. So who called it twelve times?", cap: "The bot does its work, and writes a comment. So who called it 12 times?", gap: 0.8, do: (s) => { s.go("bot", "comment", { t: "done", ms: 1500 }); s.show("who"); } },
        ] },
      { name: "Who wants tea?", auto: true, draw: (d) => d.talk(d.stall(parrot(d, "p2", 590, 196, 0.5)), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + say(d, "tea2", 530, 88, "Tea, please!") + d.sign("q", 320, 90, "?", { fill: "#ffd54a", size: 34 }) }),
        lines: [
          { by: "jyotsna", say: "Somebody clicked too often. Or two people called at the same time?", gap: 0.4, do: (s) => { s.look("jyotsna"); } },
          { by: "phoolchand", say: "My neighbour's parrot shouts: Tea, please! Do I look who's calling, before I pour?", gap: 0.8, do: (s) => { s.cam(460, 190, 1.15); s.show("tea2"); } },
          { by: "jyotsna", say: "Oh! Who wrote that comment?", gap: 0.8, do: (s) => { s.cam(400, 190, 1.15); s.show("q"); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "", true)}${d.table(336, "#6f4f3a")}${d.laptop("lap2", 320, 270, d.text(0, 10, "Bot", { size: 34, w: 800, fill: "#ffd54a" }))}${d.sign("big", 300, 100, "Run number 12", { fill: "#fffdf6", size: 36, c: "" })}`,
        lines: [
          { say: "Now you. The bot starts again and again. What do you do?", gap: 0.4, ask: [{ l: "A", t: "Only team members can call it" }, { l: "B", t: "Give the bot a new name" }, { l: "C", t: "Switch the bot off" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Yes! The listener ignores comments from bots. It looks at the person first, and then at the words.",
            B: "It's quiet for a day. Then the bot writes its new name in a comment, and it starts again. A is better: only team members can call it.",
            C: "That stops it. But the team loses a good helper. A is better: only team members can call it." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${d.g("big", 250, 196, `<rect x="-206" y="-100" width="412" height="200" rx="16" fill="#fffdf6" stroke="#cdbb9d" stroke-width="4"/><circle cx="-168" cy="-62" r="20" fill="#2f7f7c"/>${d.text(-134, -56, "A person wrote:", { size: 20, w: 700, a: "start", fill: "#46586a" })}<rect x="-188" y="-24" width="376" height="62" rx="10" fill="#ffefb0"/>${d.text(0, 17, "ask @claude for tests", { size: 30, w: 800 })}<path d="M-180 66h300M-180 82h200" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`)}
          ${parrot(d, "p3", 520, 158, 0.66)}
          ${d.g("copy", 330, 346, `<rect x="-150" y="-36" width="300" height="72" rx="12" fill="#fffdf6" stroke="#7c8cff" stroke-width="4"/>${d.text(0, -8, "The bot wrote:", { size: 17, w: 700, fill: "#46586a" })}${d.text(0, 22, "ask @claude for tests", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("loop", 0, 0, `<path d="M62 260C24 290 40 344 160 348" stroke="#e5484d" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M146 334l24 14l-24 14z" fill="#e5484d"/><path d="M488 346C570 344 590 310 548 280" stroke="#e5484d" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M566 278l-28 -6l8 26z" fill="#e5484d"/>`, { c: "h" })}
          ${rule(d)}`,
        lines: [
          { say: "Here's the cause. A person had written: ask the bot for tests.", cap: "Here's the cause. A person had written: ask @claude for tests.", gap: 0.5, do: (s) => { s.cam(280, 190, 1.1); } },
          { say: "The bot repeated these words in its own comment. The listener saw the name, and started the bot.", gap: 0.8, do: (s) => { s.cam(); s.show("copy", "loop"); } },
          { say: "A name in a text isn't always a call. First ask who's speaking.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ comment: [1, 2, "Comment", "💬"], who: [2, 2, "Who?", "🚪", { c: "h", fill: "#d7f2dc" }], listener: [3, 2, "Listener", "👂"], bot: [4, 2, "Bot", "🤖"] }, ["comment>listener", "comment>who", "who>listener", "listener>bot"],
          d.g("tr", 0, 0, `${tara(d, 92, 290, 0.75)}${d.text(92, 370, "Ritu", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" }) + d.sign("budget", 300, 286, "Budget per run", { fill: "#d7f2dc", size: 22 }) + d.sign("one", 500, 286, "One at a time", { fill: "#d7f2dc", size: 22 })),
        lines: [
          { say: "Now a comment from a bot goes no further.", gap: 0.6, do: (s) => { s.hide("comment-listener"); s.show("who", "tr"); s.send([[92, 158], [244, 158]], { t: "bot", fill: "#ff9f9f", stop: true, ms: 1100 }); s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "Ritu", fill: "#a9ecc4", wait: 2400 }); } },
          { say: "And two limits had kept the damage small. A budget per run, and one run at a time.", gap: 0.8, do: (s) => { s.show("budget", "one"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A helper can wake itself", "with its own words."], "So set the limits before the first run.", "And the parrot gets water, not tea.", `${parrot(d, "p4", 108, 200, 0.85)}${d.g("bowl", 180, 372, `<path d="M-30 -8H30C26 20 -26 20 -30 -8Z" fill="#c2572b"/><ellipse cy="-8" rx="30" ry="8" fill="#8fd0f0" stroke="#c2572b" stroke-width="3"/>`, { c: "h slow" })}`),
        lines: [
          { by: "raghunandan", say: "A helper can wake itself with its own words.", gap: 0.5, do: (s) => { s.show("l1"); } },
          { say: "So set the limits before the first run, not after the first trouble.", cap: "So set the limits before the first run, not after the first trouble.", gap: 0.5, do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "And the parrot gets water, not tea.", gap: 0.8, do: (s) => { s.show("l3", "bowl"); s.move("bowl", -66, -10); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
