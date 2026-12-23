/* War story film: the menu with forty pages (the 40-page spec nobody read) */
(() => {
  const T = window.LabFilm.team;
  // A menu or a spec as thick as a brick: cover on top, many page edges under it
  const brick = (d, id, x, y, label, { s = 1, c = "", col = "#8c3b2e" } = {}) => d.g(id, x, y, `<rect x="-92" y="-84" width="184" height="84" rx="6" fill="#f7efdb"/><g stroke="#cdbb9d" stroke-width="2">${Array.from({ length: 11 }, (_, k) => `<path d="M-88 ${-72 + k * 7}H88"/>`).join("")}</g><rect x="-98" y="-108" width="196" height="30" rx="7" fill="${col}"/><rect x="-98" y="-6" width="196" height="12" rx="5" fill="${col}"/>${d.text(0, -86, label, { size: 22, w: 800, fill: "#ffd54a" })}`, { s, c });
  const pickle = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 -34H22L16 26H-16Z" fill="#e8f2f6" stroke="#8aa0ab" stroke-width="2.5"/><path d="M-19 -18H19L15 23H-15Z" fill="#b8703a"/><path d="M-4 -40C12 -44 22 -22 14 -8C8 4 -6 0 -6 -10C-10 -22 -14 -36 -4 -40Z" fill="#5f9e3a" stroke="#3c6b22" stroke-width="2"/><g fill="#8fc45a"><circle cx="0" cy="-30" r="2"/><circle cx="7" cy="-18" r="2"/><circle cx="1" cy="-10" r="2"/></g></g>`;
  const book = (d, id, x, y, head, sum) => d.g(id, x, y, `<path d="M-78 -74Q-40 -86 0 -74Q40 -86 78 -74V14Q40 2 0 14Q-40 2 -78 14Z" fill="#fffdf6" stroke="#7d5a94" stroke-width="6"/><path d="M0 -74V14" stroke="#cdbb9d" stroke-width="3"/><path d="M-64 -40h50M-64 -22h50M14 -40h50M14 -22h50" stroke="#9fb3c4" stroke-width="3"/>${d.text(-39, -54, head, { size: 15, w: 800 })}${d.text(39, -5, sum, { size: 17, w: 800, fill: "#b83238" })}`);
  const office = (d, eve = false, extra = "") => d.room(eve ? "#8d86a6" : "#e7e4da", eve ? "#665c74" : "#c2b49c", { sky: eve ? "#3a3f6e" : "#bfe0f2", extra });
  const plant = `<g transform="translate(40 252)"><path d="M0 -20C-34 -40 -30 -76 -18 -80C-6 -60 0 -44 0 -20C0 -60 8 -96 22 -94C34 -70 14 -40 4 -20Z" fill="#3f8f5f"/><path d="M-22 -18h44l-8 40h-28z" fill="#c2572b"/></g>`;
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="20" fill="#35c46a"/><path d="M-9 1l7 8l13 -16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const rule = (d) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -34, "A yes to forty pages is a yes to nothing.", { size: 26, w: 800, fill: "#fff" })}${d.text(0, 22, "Ask for one decision at a time.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" });
  const pour = (d) => d.g("pour", 416, 318, `<path d="M-6 -44q-4 22 -1 44" stroke="#a85f2c" stroke-width="5" fill="none"/>${d.g("k2", 8, -50, `<path d="M-14 8Q-18 -16 4 -18Q26 -16 22 8Z" fill="#b9bfc6"/><path d="M-13 -3L-28 8l-1 -7L-14 -10Z" fill="#a5acb4"/><path d="M-4 -18q8 -16 18 0" stroke="#4a3020" stroke-width="4" fill="none"/>`)}`, { c: "h" });

  window.LabFilm.films["agentic-requirements-war1"] = { title: "The menu with forty pages", cast: { ...T },
    scenes: [
      { name: "The thick menu", draw: (d) => `<rect width="640" height="400" fill="#6e3f4a"/><path d="M0 250H640V400H0Z" fill="#8c5a4a"/><circle cx="320" cy="170" r="190" fill="#ffcf7a" opacity=".2"/>
          <path d="M70 0V34" stroke="#3a2414" stroke-width="3"/><path d="M50 34h40l14 30H36Z" fill="#ffe3a0" class="fl-lamp"/>
          ${d.g("guest", 0, 0, d.person("g1", 122, 262, { style: "old", hair: "#d9d9d9", moustache: "#e6e6e6", glasses: true, cloth: "#3d6f8e", skin: "#b97a4b", s: 1.1 }))}
          ${d.g("waiter", 0, 0, `${d.person("w1", 530, 252, { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#f3efe6", trim: "#8c3b2e", skin: "#a96b3d", s: 1.1 })}<path d="M507 260l23 8l23 -8v18l-23 -8l-23 8z" fill="#1f1b1a"/>`)}
          ${d.table(326)}${brick(d, "menu", 324, 344, "MENU")}
          ${d.g("open", 324, 206, `<path d="M-100 -36Q-50 -58 0 -34Q50 -58 100 -36V20Q50 0 0 22Q-50 0 -100 20Z" fill="#fffdf6" stroke="#8c3b2e" stroke-width="5"/><path d="M-84 -22h66M-84 -6h66M18 -22h66M18 -6h66" stroke="#9fb3c4" stroke-width="4"/><path d="M0 -34C16 -66 44 -70 60 -58C40 -52 18 -44 0 -34Z" fill="#f7efdb" stroke="#cdbb9d" stroke-width="2"/>`, { c: "h" })}
          ${d.bubble("yes", 122, 150, "Yes, yes!", { fill: "#fff1cf" })}${d.title("The menu with", "forty pages", 56)}`,
        lines: [
          { say: "A menu with forty pages. The guest says yes to everything. What will he get?", cap: "A menu with 40 pages. The guest says yes to everything. What will he get?", gap: 0.8, do: (s) => { s.show("open", "yes"); s.move("guest", 0, 8); } },
        ] },
      { name: "The tea stall", auto: true, draw: (d) => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + brick(d, "pile", 226, 392, "Plan", { s: 0.72, c: "h", col: "#3b6ea5" }) + pour(d) }),
        lines: [
          { by: "raghunandan", say: "A team asked an AI agent for a plan, before it wrote the code. A good idea!", gap: 0.4, do: (s) => { s.look("raghunandan"); } },
          { by: "raghunandan", say: "But they said: write down everything. And it did.", gap: 0.6, do: (s) => { s.cam(); s.show("pile", "pour"); } },
        ] },
      { name: "The end of the month", draw: (d) => `${office(d, false, plant)}${d.table()}
          ${book(d, "b1", 150, 336, "List one", "…06")}${book(d, "b2", 350, 336, "List two", "…09")}
          <g transform="translate(540 216)"><rect x="-52" y="-56" width="104" height="112" rx="8" fill="#fff"/><rect x="-52" y="-56" width="104" height="30" rx="8" fill="#e5484d"/>${d.text(0, -35, "Month", { size: 17, w: 800, fill: "#fff" })}${d.text(0, 34, "31", { size: 46, w: 800 })}</g>
          ${d.sign("diff", 250, 210, "Not the same", { fill: "#ffd54a", size: 26 })}${d.num("n", 260, 90, "A few cents", "on thousands of transactions")}`,
        lines: [
          { say: "Then the month ended. Finance compared two lists. They didn't match.", gap: 0.5, do: (s) => { s.show("diff"); } },
          { say: "The difference? A few cents. But on thousands of transactions!", gap: 0.8, do: (s) => { s.show("n"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ plan: [1, 2, "Plan", "📄"], ok: [2, 2, "Approval", "👍"], agent: [3, 2, "Agent", "🤖"], code: [4, 2, "Code", "💻"] }, ["plan>ok", "ok>agent", "agent>code"], tick(d, "t1x", 244, 100) + tick(d, "t2x", 548, 100) + d.sign("all", 320, 280, "All approved?", { fill: "#ffd54a", size: 30 })),
        lines: [
          { say: "The agent writes a plan. A person approves it. Then the agent builds exactly that.", gap: 0.4, do: (s) => { s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "plan", ms: 1500 }); } },
          { say: "The plan was approved. The code did what the plan said. So why were the accounts wrong?", gap: 0.8, do: (s) => { s.show("t1x", "t2x", "all"); } },
        ] },
      { name: "A question about tea", auto: true, draw: (d) => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + d.g("p31", 222, 98, `<rect x="-36" y="-42" width="72" height="84" rx="6" fill="#fff"/><path d="M-24 -26h48M-24 -14h48M-24 28h40" stroke="#9fb3c4" stroke-width="3"/>${d.text(0, 16, "31", { size: 34, w: 800, fill: "#b83238" })}`, { c: "h" }) + d.g("glass", 414, 100, `<circle r="46" fill="#fffdf6"/>${pickle(0, 6, 1.05)}`, { c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "The agent made a mistake in the code. They do that.", gap: 0.4, do: (s) => { s.look("jyotsna"); } },
          { by: "raghunandan", say: "No. It followed page thirty-one, word by word.", cap: "No. It followed page 31, word by word.", gap: 0.6, do: (s) => { s.cam(240, 190, 1.2); s.show("p31"); } },
          { by: "phoolchand", say: "If my menu had forty pages, who'd find the tea with pickle?", cap: "If my menu had 40 pages, who'd find the tea with pickle?", gap: 0.8, do: (s) => { s.hide("p31"); s.cam(400, 190, 1.15); s.show("glass"); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, true)}${d.table(336, "#6f4f3a")}${brick(d, "pile2", 320, 340, "Plan", { col: "#3b6ea5" })}${d.sign("big", 300, 100, "30 to 40 pages each", { fill: "#fffdf6", size: 34, c: "" })}`,
        lines: [
          { say: "Now you. Every new feature gets a plan like this. What do you change?", gap: 0.4, ask: [{ l: "A", t: "Put a summary on top" }, { l: "B", t: "Test the code against the plan" }, { l: "C", t: "Short plan, decisions first" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "It's friendly. But they had a summary, and they read only that. The rule on page thirty-one stays hidden. C is better: a short plan, decisions first.", cap: "It's friendly. But they had a summary, and they read only that. The rule on page 31 stays hidden. C is better: a short plan, decisions first." },
            B: "The test says: all correct! The code and the plan agree. The plan itself was wrong. C is better: a short plan, decisions first.",
            C: "Yes! The important decisions stand at the top. The person says yes to each one, one by one." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${d.g("tired", 0, 0, d.person("appr", 150, 182, { style: "side", hair: "#2a211d", glasses: true, tired: true, cloth: "#59616d", skin: "#c58a5a", s: 1.05 }), { c: "h" })}
          ${d.table(326)}${brick(d, "pile3", 150, 336, "Plan", { col: "#3b6ea5" })}
          ${d.g("pull", 160, 290, `<rect x="-20" y="-20" width="150" height="34" fill="#fff" stroke="#cdbb9d" stroke-width="2"/>${d.text(100, 4, "31", { size: 20, w: 800, fill: "#b83238" })}<path d="M126 -14h24q18 2 18 14t-18 14h-24q-10 -14 0 -28z" fill="#b97a4b" stroke="#7a4a2a" stroke-width="2"/><path d="M164 -10h46v28h-46z" fill="#5c6f9e"/>`, { c: "slow" })}
          ${d.g("half", 300, 110, `<rect x="-112" y="-58" width="224" height="116" rx="12" fill="#fffdf6" stroke="#cdbb9d" stroke-width="3"/>${d.text(0, -20, "Page 31", { size: 18, w: 700, fill: "#46586a" })}${d.text(0, 24, "Half: always up", { size: 24, w: 800, fill: "#b83238" })}`, { c: "h" })}
          ${d.sign("even", 494, 224, ["Half: to the", "even number"], { fill: "#d7f2dc", size: 26 })}
          ${d.g("btn", 420, 262, `<rect x="-86" y="-30" width="172" height="60" rx="30" fill="#35c46a"/>${d.text(0, 9, "Approve", { size: 28, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${rule(d)}`,
        lines: [
          { say: "Page thirty-one said: a half always goes up. Finance needed another rule: a half goes to the even number.", cap: "Page 31 said: a half always goes up. Finance needed another rule: a half goes to the even number.", gap: 0.6, do: (s) => { s.move("pull", 24, -84); s.show("half", "even"); } },
          { say: "The approvers read the summary quickly, and clicked yes. Forty pages are too many for anybody.", cap: "The approvers read the summary quickly, and clicked yes. 40 pages are too many for anybody.", gap: 0.8, do: (s) => { s.hide("half", "even", "pull"); s.show("tired", "btn"); s.cam(260, 200, 1.15); } },
          { say: "A yes to forty pages is a yes to nothing. Ask for one decision at a time.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ plan: [1, 1, "Plan", "📄"], ok: [2, 1, "Approval", "👍"], agent: [3, 1, "Agent", "🤖"], code: [4, 1, "Code", "💻"] }, ["plan>ok", "ok>agent", "agent>code"],
          `${d.g("thin", 92, 70, `<rect x="-42" y="-48" width="84" height="100" rx="6" fill="#fff"/><path d="M-28 -30h56M-28 -14h56M-28 2h56M-28 18h38" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })}
          ${d.text(244, 130, "Decisions", { size: 22, w: 800, fill: "#ffd54a", id: "dec", c: "h" })}
          ${d.g("tbl", 320, 226, `<rect x="-130" y="-72" width="260" height="144" rx="12" fill="#fffdf6"/><path d="M-130 -24H130M-130 24H130" stroke="#cdbb9d" stroke-width="2"/>${["Rounding", "Refunds", "Limits"].map((t, k) => d.text(-106, -40 + k * 48, t, { size: 22, w: 800, a: "start" })).join("")}`, { c: "h" })}
          ${tick(d, "tk", 414, 178)}${d.sign("price", 320, 346, "The price: real reading", { fill: "#ffd54a", size: 24 })}`),
        lines: [
          { say: "Now the plan is short. Rounding is one row, and Finance must confirm it.", gap: 0.5, do: (s) => { s.hide("plan"); s.show("plan-ok", "thin", "dec", "tbl", "tk"); } },
          { say: "It costs the approver a few more minutes.", gap: 0.8, do: (s) => { s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A plan nobody reads is worse", "than no plan. It looks approved."], "Keep it short, and put decisions first.", "My menu has one word: tea.", `${brick(d, "menu2", 108, 312, "MENU", { s: 0.8 })}${pickle(108, 194, 1.15)}${d.g("board", 108, 352, `<rect x="-48" y="-30" width="96" height="60" rx="8" fill="#2f5d4a" stroke="#7a4b2a" stroke-width="6"/>${d.text(0, 11, "Tea", { size: 32, w: 800, fill: "#fff" })}`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "A plan nobody reads is worse than no plan. It looks approved.", gap: 0.6, do: (s) => { s.show("l1"); } },
          { say: "Keep it short, and put decisions first.", gap: 0.5, do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "My menu has one word: tea.", gap: 0.8, do: (s) => { s.show("l3", "board"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
