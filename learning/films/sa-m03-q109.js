/* The film of question 109 of Solution Architect module 3: three villages, one bridge */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(62 326)"><path d="M0 -38C-34 -60 -30 -100 -8 -84C-12 -124 20 -124 10 -84C34 -102 40 -62 4 -38Z" fill="#5d8f62"/><path d="M-22 -38H22L16 0H-16Z" fill="#b5653f"/></g>`;
  const interview = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(132, 498) + extra });
  const paddle = `<path d="M0 -150V40" stroke="#a8743f" stroke-width="13" stroke-linecap="round"/><path d="M-12 -156h24" stroke="#7a4b2a" stroke-width="11" stroke-linecap="round"/><path d="M-8 30C-30 60 -28 110 0 112C28 110 30 60 8 30Z" fill="#c99a63" stroke="#7a4b2a" stroke-width="4"/>`;
  const house = (x, y, col = "#c96f4a") => `<g transform="translate(${x} ${y})"><path d="M-22 0V-26H22V0Z" fill="#fff1d6"/><path d="M-28 -24L0 -48L28 -24Z" fill="${col}"/><rect x="-7" y="-16" width="14" height="16" fill="#7a4b2a"/></g>`;
  const village = (x, y) => `${house(x - 46, y)}${house(x + 4, y - 8, "#a8577a")}${house(x + 50, y + 2, "#5c7fa8")}<path d="M${x - 20} ${y + 6}v-40" stroke="#5b4636" stroke-width="4"/>`;
  const glow = (x, y) => `<circle cx="${x - 20}" cy="${y - 38}" r="10" fill="#ffd54a" stroke="#b58a1d" stroke-width="3"/>`;
  const stones = (col = "#b8aa96", edge = "#8a7c68") => `<path d="M-42 -62H42L58 58H-58Z" fill="${col}" stroke="${edge}" stroke-width="4"/><path d="M-46 -32H46M-50 -2H50M-54 28H54M-14 -62V-32M20 -32V-2M-18 -2V28M16 28V58" stroke="${edge}" stroke-width="3"/><path d="M-46 -64L-64 60M46 -64L64 60" stroke="${edge}" stroke-width="9" stroke-linecap="round"/>`;
  const river = (d, lit) => `<rect width="640" height="400" fill="#fbe3c0"/><circle cx="584" cy="66" r="30" fill="#fff1b8"/><path d="M0 150Q160 124 320 146T640 140V400H0Z" fill="#a9c98a"/>
      <path d="M0 252Q160 238 320 252T640 248V330Q480 342 320 330T0 334Z" fill="#8fc4dd"/><path d="M60 286q20 -8 40 0M470 304q20 -8 40 0M150 312q20 -8 40 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M110 206Q200 244 300 236M320 200V232M530 206Q440 244 340 236" stroke="#e5cfa0" stroke-width="14" fill="none" stroke-linecap="round"/>
      ${village(105, 200)}${village(320, 192)}${village(535, 200)}${lit ? glow(105, 200) + glow(320, 192) + glow(535, 200) : ""}
      <g transform="translate(320 292)">${stones()}</g>
      <g transform="translate(320 388)"><path d="M-80 -8H80V12H-80Z" fill="#a8743f"/>${[-56, 0, 56].map((x, k) => `<path d="M${x - 24} -30H${x + 24}L${x + 18} -18H${x - 18}Z" fill="${["#c96f4a", "#e0a93a", "#5c7fa8"][k]}"/><path d="M${x - 16} -18v10M${x + 16} -18v10" stroke="#7a4b2a" stroke-width="3"/>`).join("")}</g>`;
  const book = `<path d="M-6 0L-20 40H20L6 0Z" fill="#7a4b2a"/><path d="M-46 -34Q-22 -44 0 -32Q22 -44 46 -34V6Q22 -4 0 8Q-22 -4 -46 6Z" fill="#fffdf6" stroke="#8a3f2f" stroke-width="5"/><path d="M0 -32V8M-36 -24h24M-36 -14h24M12 -24h24M12 -14h24" stroke="#9fb3c4" stroke-width="3"/>`;
  const office = `<rect x="40" y="34" width="340" height="214" rx="12" fill="#cfe3d8" stroke="#7a4b2a" stroke-width="7"/><path d="M70 90Q130 50 190 92T300 84Q360 100 350 160T250 208Q160 232 100 196T70 90Z" fill="#e9d9ae"/>`;
  const spot = (d, x, y, n) => `<circle cx="${x}" cy="${y}" r="17" fill="#35c46a" stroke="#fff" stroke-width="4"/>${d.text(x, y + 44, "Region " + n, { size: 18, w: 800 })}`;
  const off = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#8d939b" stroke="#fff" stroke-width="4"/>`;
  const regions = { r1: [1, 1, "Region 1", "🏘️"], r2: [1, 2.5, "Region 2", "🏘️"], r3: [1, 4, "Region 3", "🏘️"] };

  window.LabFilm.films["sa-m03-q109"] = { title: "Three villages, one bridge", cast: { ...T },
    scenes: [
      { name: "The bridge", draw: (d) => `${river(d, true)}${d.text(320, 58, "Three villages,", { size: 40, w: 800, fill: "#5b3420" })}${d.text(320, 104, "one bridge", { size: 40, w: 800, fill: "#a8452f" })}`,
        lines: [
          { say: "Three villages are proud of their markets. And all three use the same bridge.", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => interview(d, `${d.g("pad", 538, 214, paddle, { c: "h" })}
          ${d.g("shoe", 322, 290, `<circle r="44" fill="#fffdf6" stroke="#8a7c68" stroke-width="4"/><path d="M-28 -6Q-30 14 -20 16H22Q32 14 28 4Q10 2 2 -12L-10 -6Q-18 -2 -28 -6Z" fill="#6b4630"/><path d="M-22 22q-5 9 0 9q5 0 0 -9M2 22q-5 9 0 9q5 0 0 -9M22 -22q-5 9 0 9q5 0 0 -9" fill="#4aa3d8"/>`, { c: "h" })}
          ${d.sign("down", 215, 52, ["3 regions offline:", "90 minutes"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Tanay has an interview today. He has brought a paddle, and his left shoe is wet.", gap: 0.8, do: (s) => { s.show("pad", "shoe"); s.cam(380, 215, 1.12); } },
          { by: "madhavi", say: "A ticket site runs in three regions. One region has a problem, and all three are gone for ninety minutes. Why?", cap: "A ticket site runs in 3 regions. One region has a problem, and all 3 are gone for 90 minutes. Why?", gap: 0.8, do: (s) => { s.cam(260, 190, 1.12); s.show("down"); } },
          { by: "tanay", say: "Three regions should be safer than one. That's why people pay for three!", cap: "3 regions should be safer than 1. That's why people pay for 3!", gap: 0.8, do: (s) => { s.hide("down"); s.look("tanay", 1.3); } },
        ] },
      { name: "The quiet shop", draw: (d) => `${d.room("#e8e0d0", "#c7b49a", { sky: "" })}${office}${spot(d, 110, 120, 1)}${spot(d, 215, 165, 2)}${spot(d, 310, 120, 3)}
          ${d.g("o1", 0, 0, off(110, 120), { c: "h" })}${d.g("o2", 0, 0, off(215, 165), { c: "h" })}${d.g("o3", 0, 0, off(310, 120), { c: "h" })}
          ${d.who("chitralekha", 510, 262, 1.25)}${d.table()}${d.laptop("lap", 310, 322, d.text(0, 8, "Tickets", { size: 30, w: 800, fill: "#fff" }), { s: 0.75 })}${d.cups(580)}`,
        lines: [
          { say: "Chitralekha looks after the ticket site. First, one lamp on the map goes out.", gap: 0.4, do: (s) => s.show("o1") },
          { by: "chitralekha", say: "No problem. We have two more regions for exactly this day.", cap: "No problem. We have 2 more regions for exactly this day.", gap: 0.8, do: (s) => s.cam(470, 220, 1.3) },
          { say: "Then the second lamp goes out, and then the third.", gap: 0.8, do: (s) => { s.cam(); s.show("o2", "o3"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ ...regions, hub: [2.4, 2.5, "Hub", "🛡️"], net: [4, 1.5, "Internet", "🌍"], off: [4, 3.5, "Office", "🏢"] }, ["r1>hub", "r2>hub", "r3>hub", "hub>net", "hub>off"],
          `${d.sign("fw", 305, 140, "Firewall", { size: 18, fill: "#ffd54a" })}${d.sign("ord", 420, 270, "orders", { size: 18, fill: "#dff5e3" })}
          ${d.g("book", 305, 278, `<g transform="scale(.8)">${book}</g>`, { c: "h" })}${d.sign("ask", 325, 360, "Where's my database?", { size: 18, fill: "#dff5e3" })}`),
        lines: [
          { by: "chitralekha", say: "The apps in regions two and three are healthy. So why can't anybody buy a ticket?", cap: "The apps in regions 2 and 3 are healthy. So why can't anybody buy a ticket?", gap: 0.8 },
          { say: "Every region sends its traffic through one hub. The guard at the door, the firewall, sits there.", gap: 0.4, do: (s) => { s.show("fw"); s.on("hub", "hot"); ["r1", "r2", "r3"].forEach((r, k) => s.send([[92, [70, 202, 334][k]], [305, 202], [548, 114]], { wait: k * 400 })); } },
          { say: "The line to the company's own office starts there too.", gap: 0.4, do: (s) => { s.off("hub", "hot"); s.show("ord"); s.go("hub", "off", { t: "orders" }); } },
          { say: "And the hub has the address book. Every app asks it: where's my database?", gap: 0.8, do: (s) => { s.hide("ord"); s.show("book", "ask"); s.go("r3", "hub", { t: "?", fill: "#c9f2d6" }); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${d.g("pad", 538, 220, `<g transform="rotate(14)">${paddle}</g>`, { c: "slow" })}
          ${d.g("boat", 316, 68, `<rect x="-76" y="-50" width="152" height="100" rx="10" fill="#fffdf6" stroke="#8a6a3a" stroke-width="4"/><rect x="-70" y="14" width="140" height="30" fill="#8fc4dd"/><path d="M-44 6H44L28 30H-28Z" fill="#a8743f"/><path d="M0 6V-36L30 -4Z" fill="#c96f4a"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "So I'd add a fourth region?", cap: "So I'd add a 4th region?", gap: 0.8, do: (s) => s.look("tanay", 1.3) },
          { by: "madhavi", say: "And which bridge would the fourth village use?", cap: "And which bridge would the 4th village use?", gap: 0.8, do: (s) => s.look("madhavi", 1.3) },
          { by: "tanay", say: "The same one. Oh! Our bridge is closed today. That's why I came by boat.", gap: 0.8, do: (s) => { s.cam(); s.move("pad", -10, -40); s.show("boat"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "10:00, and the next big ticket sale is coming"),
        lines: [
          { say: "Now you. The site is back, but there's still only one hub. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Put a bigger firewall in the hub" },
            { l: "B", t: "Give every region a second address book, in another region" },
            { l: "C", t: "Copy the apps to a fourth region" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "It looks stronger. But it stands in the same place, and falls with the same region. B is better: a second address book, somewhere else." , cap: "It looks stronger. But it stands in the same place, and falls with the same region. B is better: a second address book, elsewhere." },
            B: { say: "Good choice! It's cheap, and it removes the widest risk first. After that, you build the new hubs." },
            C: { say: "Many people say this. But the apps were healthy. The new copy would need the same hub. B is better: a second address book, somewhere else.", cap: "Many say this. But the apps were healthy. The new copy would need the same hub. B is better: a second address book, elsewhere." } } },
        ] },
      { name: "The cause", draw: (d) => `${river(d, true)}
          ${d.g("grey", 320, 292, stones("#8d939b", "#5f646b"), { c: "h" })}
          ${d.g("rope", 320, 254, `<path d="M-56 -22V14M56 -22V14" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/><path d="M-56 -14Q0 18 56 -14" stroke="#d2452f" stroke-width="6" fill="none"/>`, { c: "h" })}
          ${d.g("abook", 320, 304, book)}
          ${d.g("near", 525, 90, `<circle r="78" fill="#fffdf6" stroke="#8a6a3a" stroke-width="5"/>${house(-42, 28)}${house(42, 28, "#5c7fa8")}${d.text(0, 14, "?", { size: 44, w: 800, fill: "#a8452f" })}`, { c: "h" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -50, "Three regions don't help,", { size: 30, w: 800, fill: "#fff" })}${d.text(0, -8, "if they share one bridge.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 52, "Each one needs its own.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. The apps lived in three places, but the network lived in one.", cap: "Here's the cause. The apps lived in 3 places, but the network lived in 1.", gap: 0.5, do: (s) => { s.show("grey", "rope"); s.cam(320, 240, 1.08); } },
          { say: "Without the address book, even neighbours in one village couldn't find each other.", gap: 0.5, do: (s) => { s.cam(); s.show("near"); } },
          { say: "Three regions don't help, if they share one bridge. Each one needs its own.", cap: "3 regions don't help, if they share one bridge. Each one needs its own.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ ...regions, h1: [2.4, 1, "Hub 1", "🛡️", { c: "h" }], h2: [2.4, 2.5, "Hub 2", "🛡️", { c: "h" }], h3: [2.4, 4, "Hub 3", "🛡️", { c: "h" }], net: [4, 2.5, "Internet", "🌍"] }, ["r1>h1", "r2>h2", "r3>h3", "h1>net", "h2>net", "h3>net"],
          `${d.sign("own", 505, 76, ["Guard, line,", "address book"], { size: 19, fill: "#ffd54a" })}
          ${d.g("cut", 305, 70, `<rect x="-66" y="-29" width="132" height="58" rx="12" fill="#6b7078"/>${d.text(0, 8, "Cut off", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.sign("t2", 420, 202, "ticket", { size: 18, fill: "#dff5e3" })}${d.sign("t3", 420, 286, "ticket", { size: 18, fill: "#dff5e3" })}
          ${d.sign("bef", 500, 76, ["Before: 1 problem,", "3 regions down"], { size: 19, fill: "#ffe3dd" })}${d.sign("aft", 500, 328, ["Now: 1 problem,", "1 region down"], { size: 19, fill: "#dff5e3" })}
          ${d.sign("price", 500, 328, ["The price:", "2 more hubs"], { size: 22, fill: "#ffd1a8" })}
          ${d.g("scales", 320, 200, `<rect x="-322" y="-202" width="644" height="404" fill="#1d3550"/><path d="M0 -70V130M-60 134H60" stroke="#e2cfa8" stroke-width="12" stroke-linecap="round"/><path d="M-180 -106L180 -34" stroke="#e2cfa8" stroke-width="10" stroke-linecap="round"/><circle cy="-70" r="13" fill="#ffd54a"/>
            <path d="M-180 -106L-236 -10M-180 -106L-124 -10M180 -34L124 62M180 -34L236 62" stroke="#e2cfa8" stroke-width="3"/><path d="M-244 -10H-116Q-124 22 -180 22T-244 -10ZM116 62H244Q236 94 180 94T116 62Z" fill="#c99a63"/>${d.text(-180, 62, "2 hubs", { size: 28, w: 800, fill: "#fff" })}${d.text(180, 134, "90 minutes", { size: 28, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`),
        lines: [
          { by: "chitralekha", say: "Now every region has its own hub: its own guard, its own line, its own address book.", gap: 0.4, do: (s) => s.show("h1", "h2", "h3", "own") },
          { by: "chitralekha", say: "Then we practise. We cut off one hub, and the other two must go on selling.", cap: "Then we practise. We cut off 1 hub, and the other 2 must go on selling.", gap: 0.5, do: (s) => { s.hide("own", "h1"); s.show("cut", "t2", "t3"); s.go("h2", "net", { t: "ticket" }); s.go("h3", "net", { t: "ticket", wait: 600 }); } },
          { say: "Before, one problem stopped three regions. Now it stops one.", cap: "Before, 1 problem stopped 3 regions. Now it stops 1.", gap: 0.4, do: (s) => { s.hide("t2", "t3"); s.show("bef", "aft"); } },
          { say: "The price: two extra hubs, and three sets of rules that must stay the same.", cap: "The price: 2 extra hubs, and 3 sets of rules that must stay the same.", gap: 0.5, do: (s) => { s.hide("bef", "aft"); s.show("price"); } },
          { say: "Compare it with one ninety-minute outage a year. In big ticket sales, the hubs usually win.", cap: "Compare it with one 90-minute outage a year. In big ticket sales, the hubs usually win.", gap: 0.8, do: (s) => { s.hide("price"); s.show("scales"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "What do all regions share?", "One hub for each region", "Cut one off, and test it", `
          <g transform="translate(78 270) scale(.75)">${stones()}</g>${d.g("second", 156, 270, `<g transform="scale(.55 .75)">${stones("#d9c7a3")}</g>`, { c: "h" })}
          <g transform="translate(105 120) rotate(70) scale(.6)">${paddle}</g>`),
        lines: [
          { by: "tanay", say: "I look for the thing that all regions share.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "First a second address book, then one hub for each region.", gap: 0.5, do: (s) => s.show("l2") },
          { say: "Tanay's village is getting a second bridge. He's keeping the paddle, just in case.", gap: 0.8, do: (s) => s.show("l3", "second") },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
