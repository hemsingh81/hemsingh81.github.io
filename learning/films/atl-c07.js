/* The film of Chapter 7 of The Architecture Atlas: forty keys for one cup of tea */
(() => {
  const T = window.LabFilm.team;
  const key = (x, y, r, col = "#d9a441") => `<g transform="translate(${x} ${y}) rotate(${r})" stroke="${col}" stroke-width="4" fill="none" stroke-linecap="round"><circle r="7"/><path d="M0 7V30M0 23h7M0 30h7"/></g>`;
  const ring = (d, id, x, y, s, c = "") => d.g(id, x, y, `<circle r="30" fill="none" stroke="#9a8a6a" stroke-width="6"/>${Array.from({ length: 11 }, (_, k) => key(Math.sin((k - 5) * 0.29) * 30, Math.cos((k - 5) * 0.29) * 30, -(k - 5) * 17, k % 2 ? "#d9a441" : "#a9781f")).join("")}`, { s, c });
  const lock = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-7 0v-6a7 7 0 0 1 14 0v6" stroke="#77808a" stroke-width="4" fill="none"/><rect x="-11" y="-1" width="22" height="19" rx="4" fill="#f0c75e" stroke="#8a6420" stroke-width="2"/><path d="M0 6v6" stroke="#5a3d10" stroke-width="3"/></g>`;
  // The tea cupboard: x, y is the middle of its foot
  const cupboard = (d, id, x, y, s = 1, locks = 6, c = "") => d.g(id, x, y, `<rect x="-78" y="-196" width="156" height="196" rx="8" fill="#8a5a35"/><rect x="-70" y="-188" width="66" height="178" rx="4" fill="#a8743f"/><rect x="4" y="-188" width="66" height="178" rx="4" fill="#a8743f"/><rect x="-60" y="-176" width="46" height="60" rx="4" fill="#0002"/><rect x="14" y="-176" width="46" height="60" rx="4" fill="#0002"/>
    <g transform="translate(-37 -146)"><path d="M-13 -8h22v10q-11 10 -22 0zM9 -4q12 -2 9 6q-3 5 -9 3" fill="#fff6e0" stroke="#7a4b2a" stroke-width="2"/></g>${id === "c2" ? "" : d.text(37, -140, "TEA", { size: 18, w: 800, fill: "#fff3d0" })}
    ${locks === 6 ? [[-18, -104], [18, -104], [-18, -72], [18, -72], [-18, -40], [18, -40]].map(([a, b]) => lock(a, b)).join("") : lock(0, -80)}`, { s, c });
  const glass = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-12 -34H12L8 0H-8Z" fill="#ffffffaa" stroke="#9fb3c4" stroke-width="2"/></g>`;
  const tea = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-12 -34H12L8 0H-8Z" fill="#ffffffcc" stroke="#9fb3c4" stroke-width="2"/><path d="M-10 -26H10L7 -3H-7Z" fill="#b8682c"/><path d="M-5 -40q-6 -8 0 -15M6 -40q6 -8 0 -15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/></g>`;
  const kitchen = (d) => d.room("#efe3c8", "#cdb08a", { extra: `<g transform="translate(70 60)"><rect width="112" height="120" rx="6" fill="#cfe8f5" stroke="#7a4b2a" stroke-width="7"/><path d="M56 0v120M0 60h112" stroke="#7a4b2a" stroke-width="4"/></g><path d="M182 60L330 330H150L70 180Z" fill="#fff6dc33"/>` });
  const layers = ["web", "checks", "rules", "data", "jobs"], CAKE = ["#ffd9a0", "#f6b8c4", "#fff0c4", "#c9a06a", "#b9e3c0"];
  const room5 = ["Rooms", "Prices", "Booking", "Guests", "Reviews"];

  window.LabFilm.films["atl-c07"] = { title: "Forty keys for one cup of tea", cast: { ...T },
    scenes: [
      { name: "The cupboard", draw: (d) => `${kitchen(d)}${cupboard(d, "cup", 320, 340, 1.15)}
          <rect x="472" y="268" width="130" height="14" rx="5" fill="#8a5a35"/><path d="M488 282v68M586 282v68" stroke="#8a5a35" stroke-width="9"/>${glass(537, 268, 1.3)}
          ${ring(d, "ring", 480, 150, 1.5, "h")}<g data-id="head" class="h"><rect x="110" y="6" width="420" height="100" rx="14" fill="#2a2350d9"/>${d.title("Forty keys", "for one cup of tea", 48)}</g>`,
        lines: [
          { say: "In this kitchen, there's a cupboard with tea. It has six locks.", gap: 0.5 },
          { say: "If you want tea, you need six keys. And a lot of time.", gap: 0.9, do: (s) => { s.show("ring", "head"); } },
        ] },
      { name: "Nineteen days", auto: true, draw: (d) => `${kitchen(d)}${cupboard(d, "cup", 320, 326, 1)}
          ${d.who("vasundhara", 130, 262, 1.25)}${d.who("gargi", 510, 262, 1.25)}${d.table()}${ring(d, "ring", 320, 332, 0.8)}
          ${d.sign("early", 320, 74, "Early check-in: ₹300", { fill: "#fff1cf", size: 24 })}
          <g data-id="graph" class="h"><rect x="190" y="14" width="260" height="150" rx="14" fill="#22303cf2"/>${d.bars("b", 210, 46, 215, [["Programming: 4 days", 4, "4", "#a9ecc4"], ["Until it's live: 19 days", 19, "19", "#ffb08a"]], { c: "" })}</g>
          ${d.num("forty", 320, 90, "40", "services, 11 people")}`,
        lines: [
          { say: "Vasundhara runs the software for eleven hundred hotels. She looks for the first key.", cap: "Vasundhara runs the software for 1,100 hotels. She looks for the first key.", gap: 0.4, do: (s) => s.look("vasundhara", 1.35) },
          { by: "vasundhara", say: "We wanted one small thing. Guests come early, and pay a little more.", gap: 0.4, do: (s) => { s.cam(); s.show("early"); } },
          { by: "vasundhara", say: "Four days of programming. But it needs nineteen days to go out!", cap: "4 days of programming. But it needs 19 days to go out!", gap: 0.8, do: (s) => { s.cam(); s.hide("early"); s.show("graph"); } },
          { by: "gargi", say: "And how many services do you have?", gap: 0.6, do: (s) => { s.hide("graph"); s.look("gargi", 1.3); } },
          { by: "vasundhara", say: "Forty. And eleven people. Every service is small and clean.", cap: "40. And 11 people. Every service is small and clean.", gap: 0.5, do: (s) => { s.cam(); s.show("forty"); s.move("ring", 0, -10, 1.3); } },
        ] },
      { name: "The long evening", draw: (d) => `<rect width="640" height="400" fill="#4a4766"/><path d="M0 310H640V400H0Z" fill="#37344f"/>
          <g transform="translate(40 40)"><rect width="112" height="106" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><circle cx="80" cy="30" r="13" fill="#ffe9b0"/></g>
          ${d.g("paper", 290, 130, `<rect x="-96" y="-108" width="192" height="216" rx="8" fill="#fffdf6"/>${d.text(0, -78, "Release list", { size: 20, w: 800 })}${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M-68 ${-48 + k * 28}h102" stroke="#9fb3c4" stroke-width="7" stroke-linecap="round"/>`).join("")}`)}
          ${[0, 1].map((k) => d.g("ok" + k, 350, 82 + k * 28, `<path d="M-9 0l7 7l13 -15" stroke="#2f9e62" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })).join("")}
          ${d.g("bad", 350, 138, `<path d="M-8 -8l16 16M8 -8l-16 16" stroke="#e8822a" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}
          <rect x="420" y="272" width="200" height="14" rx="5" fill="#a8743f"/><path d="M436 286v60M604 286v60" stroke="#a8743f" stroke-width="10"/>
          ${d.laptop("lap", 520, 190, d.g("nob", 0, 0, `${d.text(0, -8, "No bookings:", { size: 21, w: 800, fill: "#ffc4b8" })}${d.text(0, 24, "38 minutes", { size: 26, w: 800, fill: "#fff" })}`, { c: "h" }))}
          <g data-id="row" class="h"><path d="M80 350H520" stroke="#e8c16a" stroke-width="4"/>${[0, 1, 2, 3, 4, 5].map((k) => `<g transform="translate(${100 + k * 80} 350)"><rect x="-28" y="-24" width="56" height="48" rx="9" fill="#f4f7fb"/><circle cy="0" r="9" fill="#35c46a"/></g>`).join("")}${d.text(300, 312, "all healthy", { size: 24, w: 800, fill: "#a9ecc4" })}</g>`,
        lines: [
          { say: "On Thursday evening, six services must go out together. The order is on paper.", gap: 0.4, do: (s) => s.cam(290, 140, 1.3) },
          { say: "The third one fails. And for thirty-eight minutes, no guest can book.", cap: "The third one fails. And for 38 minutes, no guest can book.", gap: 0.6, do: (s) => { s.cam(400, 170, 1.15); s.show("ok0", "ok1", "bad", "nob"); } },
          { say: "But every service says \"healthy\". So why can't one of them go alone?", gap: 1, do: (s) => { s.cam(); s.show("row"); } },
        ] },
      { name: "How a booking works", draw: (d) => d.system({ page: [1, 1.4, "Page", "📱"], web: [2.5, 1.4, "Booking web"], rules: [2.5, 2.7, "Booking rules"], data: [4, 2.7, "Booking data"], pr: [2.5, 4, "Prices rules", "", { c: "h" }], pd: [4, 4, "Prices data", "", { c: "h" }] }, ["page>web", "web>rules", "rules>data", "pr>rules", "pr>pd"]).replace('class="wire " d', 'class="wire " d').replace('data-id="pr-rules" class="wire "', 'data-id="pr-rules" class="wire h"').replace('data-id="pr-pd" class="wire "', 'data-id="pr-pd" class="wire h"'),
        lines: [
          { say: "This is one booking. The page asks the first service. It asks the next one.", gap: 0.4, do: (s) => { s.go("page", "web", { t: "book" }); s.go("web", "rules", { t: "book", wait: 1700 }); } },
          { say: "One service has the rules. Another has the data. Prices are cut the same way.", gap: 0.4, do: (s) => { s.go("rules", "data", { t: "room?" }); s.show("pr", "pd", "pr-rules", "pr-pd"); } },
          { say: "That evening, the price came back in a new form. The old rules couldn't read it.", gap: 0.9, do: (s) => { s.go("pr", "rules", { t: "price + extras", stop: true, ms: 2000 }); s.on("rules", "hot"); } },
        ] },
      { name: "The team asks", auto: true, draw: (d) => d.talk(d.naksha(), ["nachiket", "tukaram", "lopamudra", "gargi", "vasundhara"], { extra: `
          ${d.bubble("net", 110, 130, "Network?", { fill: "#fff1cf" })}
          <g data-id="board" class="h"><rect x="150" y="24" width="340" height="120" rx="12" fill="#22303c"/><path d="M186 84H454" stroke="#e8c16a" stroke-width="4"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${172 + k * 52}" y="62" width="36" height="44" rx="7" fill="#f4f7fb"/><circle cx="${190 + k * 52}" cy="84" r="7" fill="#35c46a"/>`).join("")}${d.text(320, 50, "Six move together", { size: 19, w: 800, fill: "#fff" })}</g>
          ${d.g("cloud", 500, 92, `<g fill="#fff" stroke="#c9d6e2" stroke-width="2"><ellipse rx="92" ry="74"/><circle cx="14" cy="88" r="10"/><circle cx="34" cy="108" r="6"/></g>${cupboard(d, "c2", 0, 56, 0.58)}`, { c: "h" })}` }),
        lines: [
          { by: "nachiket", say: "Is it the network? Or are eleven people too few?", cap: "Is it the network? Or are 11 people too few?", gap: 0.5, do: (s) => { s.look("nachiket", 1.4); s.show("net"); } },
          { by: "tukaram", say: "Which box is broken? None!", gap: 0.6, do: (s) => { s.hide("net"); s.look("tukaram", 1.5); } },
          { by: "lopamudra", say: "Six services, and none can go alone. Not forward, and not back.", gap: 0.5, do: (s) => { s.cam(); s.show("board"); } },
          { by: "gargi", say: "Vasundhara, look at your cupboard.", gap: 0.7, do: (s) => { s.hide("board"); s.cam(); s.show("cloud"); } },
          { by: "vasundhara", say: "Oh!", gap: 1, do: (s) => s.cam(470, 170, 1.4) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "Friday, 10:00, and the board wants one plan"),
        lines: [
          { say: "Now you. Forty services, and six must always move together. What do you do?", cap: "Now you. 40 services, and 6 must always move together. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Buy a tool that sends all six out together" },
            { l: "B", t: "Join what always changes together, part by part" },
            { l: "C", t: "Stop for six months, and write everything new" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Thursdays get calmer. But six services still move as one, and now you pay for it. B is better: join what changes together.",
            B: "Good choice! Every joined part helps at once. And you can stop after each step.",
            C: "The hotels get nothing for six months. And the old code knows many small things. B is better: join the parts, step by step." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#f0dfc4"/><path d="M0 310H640V400H0Z" fill="#b98a5c"/>
          <ellipse cx="170" cy="312" rx="140" ry="14" fill="#fff"/><ellipse cx="480" cy="312" rx="140" ry="14" fill="#fff"/>
          ${layers.map((n, k) => d.g("L" + k, 170, 120 + k * 38, `<rect x="-100" y="0" width="200" height="36" rx="8" fill="${CAKE[k]}" stroke="#8a5a35" stroke-width="2"/>${d.text(0, 26, n, { size: 20, w: 800 })}`)).join("")}
          ${d.g("knife", 118, 0, `<path d="M0 100V326" stroke="#5f6b78" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 8"/>${d.text(0, 90, "change", { size: 24, w: 800, fill: "#a6422e" })}`, { c: "h" })}
          ${[0, 1].map((k) => `<g transform="translate(${380 + k * 68} 120)"><rect width="64" height="188" rx="8" fill="#f6b8c4" stroke="#8a5a35" stroke-width="2"/><rect y="62" width="64" height="62" fill="#fff0c4"/><rect y="124" width="64" height="64" rx="8" fill="#c9a06a"/></g>`).join("")}
          ${d.g("piece", 548, 214, `<rect x="-32" y="-94" width="64" height="188" rx="8" fill="#f6b8c4" stroke="#8a5a35" stroke-width="2"/><rect x="-32" y="-32" width="64" height="62" fill="#fff0c4"/><rect x="-32" y="30" width="64" height="64" rx="8" fill="#c9a06a"/>`)}
          ${d.g("tag", 530, 360, `<rect x="-60" y="-24" width="120" height="40" rx="10" fill="#ffd54a"/>${d.text(0, 4, "Booking", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.rule("What changes together belongs together.", "Cut by business, not by technology.").replace(/font-size="30"/g, 'font-size="28"')}`,
        lines: [
          { say: "Here's the cause. The services were cut like the layers of a cake.", gap: 0.4, do: (s) => { s.cam(190, 220, 1.2); [0, 1, 2, 3, 4].forEach((k) => s.move("L" + k, 0, (k - 2) * 8)); } },
          { say: "One layer for the web, one for rules, one for data. So every change crosses all layers.", gap: 0.5, do: (s) => { s.cam(190, 200, 1.1); s.show("knife"); } },
          { say: "But a guest wants a piece, and not a layer.", gap: 0.6, do: (s) => { s.hide("knife"); s.cam(460, 230, 1.25); s.move("piece", 36, 16); s.show("tag"); } },
          { say: "This has a name: a distributed monolith.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w0", 118, 190, 156, 190)}${d.wire("w1", 414, 120, 470, 100, "h")}${d.wire("w2", 414, 190, 468, 190, "h")}${d.wire("w3", 414, 260, 470, 280, "h")}
          ${d.node("page", 70, 190, "Page", { icon: "📱", w: 96 })}
          ${d.g("stays", 285, 190, `<rect x="-129" y="-150" width="258" height="300" rx="18" fill="#f4f7fb"/>${d.text(0, -116, "Stays", { size: 26, w: 800 })}`)}
          ${room5.map((n, k) => d.g("r" + k, 285, 112 + k * 44, `<rect x="-104" y="-19" width="208" height="38" rx="9" fill="#ffe7b8" stroke="#c99a4a" stroke-width="2"/>${d.text(0, 7, n, { size: 20, w: 800 })}`, { c: "h" })).join("")}
          ${d.node("search", 546, 90, "Search", { w: 140, c: "h" })}${d.node("pay", 546, 190, "Payments", { w: 140, c: "h" })}${d.node("msg", 546, 290, "Messages", { w: 140, c: "h" })}
          ${d.then("Before: 19 days", "Now: 6 days", 372)}
          ${d.g("o2", 285, 200, `<rect x="-108" y="-23" width="216" height="46" rx="11" fill="none" stroke="#f08c2e" stroke-width="5"/>`, { c: "h" })}${d.g("o4", 285, 288, `<rect x="-108" y="-23" width="216" height="46" rx="11" fill="none" stroke="#f08c2e" stroke-width="5"/>`, { c: "h" })}
          ${d.sign("price", 320, 368, "The price: shared rooms", { fill: "#ffe0c2", size: 22 })}`,
        lines: [
          { say: "Forty services become four. One big program has five clear rooms inside.", cap: "40 services become 4. One big program has five clear rooms inside.", gap: 0.4, do: (s) => { s.show("r0", "r1", "r2", "r3", "r4"); s.go("page", "stays", { t: "book", wait: 1400 }); } },
          { say: "Only Search, Payments and Messages stay alone. Each has a good reason.", gap: 0.4, do: (s) => { s.show("search", "pay", "msg", "w1", "w2", "w3"); } },
          { say: "A new feature now takes six days, and not nineteen.", cap: "A new feature now takes 6 days, and not 19.", gap: 0.7, do: (s) => { s.show("before", "after"); } },
          { say: "The price: a problem in Reviews can now slow down Booking.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("o4", "o2", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["A service is good when", "a change stays inside it."], "Always together? Make them one.", "The cupboard has one lock now.", `
          ${cupboard(d, "cup", 105, 316, 1.05, 1)}
          ${d.g("open", 105, 316, `<rect x="-74" y="-198" width="148" height="188" rx="4" fill="#5f3820"/><path d="M-70 -130H70M-70 -66H70" stroke="#a8743f" stroke-width="7"/>${[-44, 0, 44].map((x) => glass(x, -134) + glass(x, -70)).join("")}<path d="M-74 -198L-92 -184V-2L-74 -10ZM74 -198L92 -184V-2L74 -10Z" fill="#a8743f"/>`, { s: 1.05, c: "h" })}
          ${tea(105, 370, 1.1)}${[0, 1, 2, 3].map((k) => d.g("cup" + k, [52, 158, 24, 186][k], 370, tea(0, 0, 0.95), { c: "h" })).join("")}`),
        lines: [
          { by: "gargi", say: "A service is good when a change stays inside it.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "If two services always go out together, make them one.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "The cupboard has one lock now. And everybody drinks too much tea.", gap: 0.8, do: (s) => { s.show("l3", "open", "cup0", "cup1", "cup2", "cup3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
