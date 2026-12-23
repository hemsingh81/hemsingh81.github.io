/* War story film: one wedding, 340 door bells (the alert storm and the agent) */
(() => {
  const T = window.LabFilm.team;
  const slipper = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse rx="19" ry="7" fill="#d8453b" stroke="#7a1f18" stroke-width="2"/><path d="M-4 -6q8 -10 17 2" stroke="#ffd54a" stroke-width="5" fill="none"/></g>`;
  // The host stands: the bust of a person on two legs, one foot bare and one with a slipper
  const host = (d, id, x, y, s, c = "") => d.g(id, x, y, `<path d="M-22 46L-26 138M22 46L26 138" stroke="#e9dfc9" stroke-width="22" stroke-linecap="round"/><ellipse cx="-30" cy="147" rx="17" ry="8" fill="#b97a4b"/><g stroke="#7a4a2a" stroke-width="2"><path d="M-42 144l-3 3M-39 141l-3 2"/></g>${slipper(32, 148)}
    ${d.person(id + "-p", 0, 0, { style: "side", hair: "#2a211d", moustache: "#2a211d", cloth: "#d9a92f", trim: "#fffaf0", skin: "#b97a4b" })}`, { s, c });
  const bell = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -62v14" stroke="#6b4329" stroke-width="8"/><circle cy="-46" r="9" fill="none" stroke="#e8b84a" stroke-width="6"/><path d="M-30 22C-30 -18 -22 -40 0 -40C22 -40 30 -18 30 22L42 36H-42Z" fill="#e8b84a" stroke="#8a6320" stroke-width="3"/><path d="M-20 14C-20 -12 -14 -28 -4 -31" stroke="#fff3c0" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="-44" y="34" width="88" height="10" rx="5" fill="#c99a32"/><circle cy="53" r="9" fill="#8a6320"/></g>`;
  const garland = (x1, x2, y) => Array.from({ length: 13 }, (_, k) => `<circle cx="${x1 + (x2 - x1) * k / 12}" cy="${y + Math.sin(k / 12 * Math.PI) * 16}" r="8" fill="${k % 2 ? "#ffb13d" : "#ffd54a"}"/>`).join("");
  const house = () => `<rect width="640" height="400" fill="#2f3566"/><path d="M0 352H640V400H0Z" fill="#59486a"/><path d="M170 140H470V356H170Z" fill="#c98a6a"/><path d="M156 144L320 128L484 144V156H156Z" fill="#8c4a3a"/>
    <g fill="#ffd98a" stroke="#6b4329" stroke-width="5"><rect x="186" y="200" width="54" height="60" rx="4"/><rect x="408" y="200" width="50" height="60" rx="4"/></g><rect x="264" y="178" width="112" height="178" rx="6" fill="#ffd98a" stroke="#6b4329" stroke-width="8"/>${garland(258, 382, 172)}`;
  const guest = (d, id, x, o) => d.g(id, x, 0, `<path d="M-14 330v34M14 330v34" stroke="#2c2340" stroke-width="14" stroke-linecap="round"/>${d.person(id + "-p", 0, 296, { ...o, s: 0.6 })}`);
  const ding = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-42" y="-20" width="84" height="38" rx="19" fill="#fff3c9"/>${d.text(0, 7, "Ding!", { size: 22, w: 800, fill: "#7a2b10" })}`, { c });
  const msg = (k) => { const x = 454 + (k % 3) * 52, y = 150 + Math.floor(k / 3) * 27; return `<g data-id="m${k}" class="h"><rect x="${x}" y="${y}" width="46" height="21" rx="5" fill="#fff"/><circle cx="${x + 9}" cy="${y + 10}" r="4" fill="#e5484d"/><path d="M${x + 18} ${y + 7}h22M${x + 18} ${y + 14}h15" stroke="#8793a0" stroke-width="2.5"/></g>`; };
  const MS = Array.from({ length: 18 }, (_, k) => k);
  const office = (d, extra) => d.room("#e4e1d6", "#bcae98", { extra });
  const coin = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#ffd54a" stroke="#a9781f" stroke-width="2.5"/>`;

  window.LabFilm.films["agentic-deploy-sre-war2"] = { title: "One wedding, 340 door bells", cast: { ...T },
    scenes: [
      { name: "The door bell", draw: (d) => `${house()}
          ${guest(d, "q1", 44, { style: "knot", bindi: true, cloth: "#a5366f", shawl: "#f0c75e", skin: "#bd8050" })}${guest(d, "q2", 108, { style: "old", hair: "#d9d9d9", moustache: "#d9d9d9", cloth: "#4f7a55" })}${guest(d, "q3", 172, { style: "plait", bindi: true, cloth: "#2f7f7c", skin: "#c58a5a" })}
          ${host(d, "host", 320, 236, 0.86)}${bell(540, 236, 1.6)}${ding(d, "ding", 578, 166)}${d.title("One wedding,", "340 door bells", 58)}`,
        lines: [
          { say: "One wedding, and every guest rings the bell alone. Poor host!", gap: 0.8, do: (s) => { s.show("ding"); s.move("host", 16, 0); } },
        ] },
      { name: "The tea stall", auto: true, draw: (d) => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + d.bubble("prac", 222, 92, "Only a practice!", { fill: "#fff1cf" }) + d.g("pour", 416, 318, `<path d="M-6 -44q-4 22 -1 44" stroke="#a85f2c" stroke-width="5" fill="none"/>${d.g("k2", 8, -50, `<path d="M-14 8Q-18 -16 4 -18Q26 -16 22 8Z" fill="#b9bfc6"/><path d="M-13 -3L-28 8l-1 -7L-14 -10Z" fill="#a5acb4"/><path d="M-4 -18q8 -16 18 0" stroke="#4a3020" stroke-width="4" fill="none"/>`)}`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "It was at a bank. They built a helper for the night, an agent. It studies every alert.", gap: 0.4, do: (s) => { s.look("raghunandan"); } },
          { by: "raghunandan", say: "First, they practised. They played an old storm of alerts again.", gap: 0.4, do: (s) => { s.cam(); s.show("prac", "pour"); } },
        ] },
      { name: "The practice", draw: (d) => `${office(d, `<rect x="34" y="132" width="164" height="128" rx="8" fill="#20303f" stroke="#39434f" stroke-width="8"/><g fill="#ff9f7a">${[0, 1, 2, 3].map((k) => `<rect x="52" y="${150 + k * 26}" width="128" height="16" rx="4"/>`).join("")}</g>`)}
          <rect x="440" y="124" width="178" height="200" rx="10" fill="#4a5a70"/>${d.text(529, 143, "Team chat", { size: 17, w: 800, fill: "#fff" })}${MS.map(msg).join("")}
          ${d.table()}${d.laptop("lap", 320, 262, `<circle cy="-12" r="26" fill="#ffd54a"/>${d.text(0, -2, "!", { size: 34, w: 800 })}${d.text(0, 40, "Agent", { size: 20, w: 800, fill: "#fff" })}`)}
          ${d.num("n", 290, 90, "340", "alerts in 14 minutes")}`,
        lines: [
          { say: "In fourteen minutes, three hundred and forty alerts arrived.", cap: "In 14 minutes, 340 alerts arrived.", gap: 0.5, do: (s) => { s.show("n"); } },
          { say: "And the team chat got three hundred and forty messages, nearly all the same.", cap: "And the team chat got 340 messages, nearly all the same.", gap: 0.8, do: (s) => { s.show(...MS.map((k) => "m" + k)); s.cam(400, 220, 1.15); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ alerts: [1, 2, "Alerts", "🔔"], agent: [2, 2, "Agent", "🤖"], ai: [4, 2, "AI service", "✨"], chat: [2, 4, "Team chat", "💬"] }, ["alerts>agent", "agent>ai", "agent>chat"], d.sign("wait", 440, 260, "The important run waits", { fill: "#ffd54a", size: 22 })),
        lines: [
          { say: "An alert comes in. The agent starts, and asks the AI service for help.", gap: 0.4, do: (s) => { s.send([[92, 158], [244, 158], [548, 158]], { t: "alert", ms: 1400 }); s.cam(320, 190, 1.04); } },
          { say: "The AI service got slow. The one run that mattered had to wait. So why was the agent so busy?", gap: 0.8, do: (s) => { s.cam(); s.on("ai", "hot"); s.show("wait"); } },
        ] },
      { name: "Whose bell is it?", auto: true, draw: (d) => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + d.g("ten", 392, 92, `<rect x="-172" y="-36" width="344" height="72" rx="14" fill="#fffdf6"/>${d.kettle("k3", -116, 26)}${Array.from({ length: 10 }, (_, k) => `<path d="M${-70 + k * 23} -4h16l-3 26h-10z" fill="#e8f2f6" stroke="#8aa0ab" stroke-width="1.5"/><path d="M${-68 + k * 23} 4h12l-2 15h-8z" fill="#a85f2c"/>`).join("")}`, { c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "I know! The AI service is too small. Give it more room.", gap: 0.4, do: (s) => { s.look("jyotsna"); } },
          { by: "phoolchand", say: "When ten people of one family call for tea, do I make ten kettles?", gap: 0.8, do: (s) => { s.cam(392, 190, 1.15); s.show("ten"); } },
          { by: "raghunandan", say: "That's the question, Phoolchand.", gap: 0.8, do: (s) => { s.hide("ten"); s.look("raghunandan"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#8d86a6", "#665c74", { sky: "#3a3f6e" })}${d.table(336, "#6f4f3a")}${d.laptop("lap2", 320, 270, d.text(0, 8, "!", { size: 50, w: 800, fill: "#ffd54a" }))}
          ${d.sign("big", 300, 100, "340 alerts, 340 runs", { fill: "#fffdf6", size: 34, c: "" })}`,
        lines: [
          { say: "Now you. One storm starts hundreds of runs. What do you do?", gap: 0.4, ask: [{ l: "A", t: "Buy more room" }, { l: "B", t: "Study only the first alert" }, { l: "C", t: "Wait three minutes, then group alerts" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The runs get faster. But you still pay for every run, and the chat is still full. C is better: wait a little, and make one group.",
            B: "That's quiet and cheap. But the other alerts also tell a part of the story. C is better: wait a little, and make one group.",
            C: "Yes! The guests of one wedding come in together. The agent starts for the group, and not for every bell." } },
        ] },
      { name: "The cause", draw: (d) => `${house()}${[0, 1, 2, 3, 4, 5].map((k) => bell(225 + k * 38, 110, 0.36)).join("")}
          ${host(d, "host2", 320, 252, 0.72)}
          <rect x="484" y="326" width="96" height="56" rx="8" fill="#7a4b2a"/><rect x="506" y="330" width="52" height="7" rx="3" fill="#3a2414"/>${d.text(532, 364, "Cost", { size: 18, w: 800, fill: "#fff" })}
          ${d.g("coins", 0, 0, coin(532, 210) + coin(520, 240) + coin(546, 268), { c: "h slow" })}
          ${ding(d, "d1", 208, 62)}${ding(d, "d2", 320, 48)}${ding(d, "d3", 432, 62)}
          ${d.g("bh", 0, 0, `${d.person("bhavna", 72, 250, { style: "plait", bindi: true, cloth: "#7c7a3e", skin: "#c58a5a", s: 0.85 })}<rect x="10" y="300" width="160" height="100" rx="6" fill="#8a5b3f"/>${d.g("chart", 126, 270, `<rect x="-42" y="-50" width="84" height="80" rx="6" fill="#fffdf6"/><g fill="#8fc1ff"><rect x="-30" y="6" width="12" height="16"/><rect x="-12" y="0" width="12" height="22"/></g><rect x="8" y="-38" width="16" height="60" fill="#e5484d"/>`)}${d.text(80, 338, "Bhavna", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.rule("Many bells can be one visit.", "Count the visits, not the bells.")}`,
        lines: [
          { say: "Here's the cause. The agent ran once for each alert, and every run costs money.", gap: 0.5, do: (s) => { s.show("d1", "d2", "d3", "coins"); s.move("host2", 96, 0); s.move("coins", 0, 70); } },
          { say: "Bhavna, who watches the costs, saw it first.", gap: 0.5, do: (s) => { s.hide("coins", "d1"); s.show("bh"); s.move("host2", 0, 0); s.cam(200, 260, 1.25); } },
          { say: "Many bells can be one visit. Count the visits, not the bells.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ alerts: [1, 2, "Alerts", "🔔"], filter: [2, 2, "Filter", "🧺", { c: "h", fill: "#d7f2dc" }], agent: [3, 2, "Agent", "🤖"], ai: [4, 2, "AI service", "✨"], chat: [3, 3, "Team chat", "💬"] }, ["alerts>agent", "alerts>filter", "filter>agent", "agent>ai", "agent>chat"], d.sign("three", 244, 90, "Waits 3 minutes", { size: 20 }) + d.then("Before: 340 runs", "Now: 2 runs", 356)),
        lines: [
          { say: "Now simple, fixed code stands in front. It waits three minutes, and groups the alerts.", cap: "Now simple, fixed code stands in front. It waits 3 minutes, and groups the alerts.", gap: 0.4, do: (s) => { s.hide("alerts-agent"); s.show("filter", "three"); [0, 500, 1000].forEach((w) => s.go("alerts", "filter", { t: "alert", wait: w, ms: 1000 })); s.go("filter", "agent", { t: "group", wait: 2600, fill: "#a9ecc4" }); } },
          { say: "The same practice again: two runs, and not three hundred and forty.", cap: "The same practice again: 2 runs, and not 340.", gap: 0.8, do: (s) => { s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Events come in storms.", "So put a simple filter in front of the agent.", "And the host finds his second slipper.", `${bell(106, 188, 1.55)}${d.g("first", 70, 322, slipper(0, 0, -8), { s: 1.7 })}${d.g("second", 196, 372, slipper(0, 0, 8), { s: 1.7, c: "h slow" })}`),
        lines: [
          { by: "raghunandan", say: "Events come in storms.", gap: 0.5, do: (s) => { s.show("l1"); } },
          { say: "So put a simple filter in front of the agent.", gap: 0.5, do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "And the host finds his second slipper.", gap: 0.8, do: (s) => { s.show("l3", "second"); s.move("second", -32, -29); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
