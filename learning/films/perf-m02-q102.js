/* The film of one interview question: perf-m02-q102 */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -34 -96 -30 -104C-8 -90 0 -66 0 -40C0 -76 8 -108 16 -118C28 -94 18 -62 0 -40C12 -62 30 -72 42 -72C38 -50 20 -40 0 -40Z" fill="#4f7a55"/><path d="M-20 -40H20L14 0H-14Z" fill="#b5653f"/></g>`;
  const talk = (d, back = "", front = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${back}${d.who("madhavi", 150, 262, 1.3)}${d.who("tanay", 490, 262, 1.3)}${d.table()}${d.cups(215, 395)}${front}`;
  const mad = (s) => s.cam(200, 200, 1.35), tan = (s) => s.cam(440, 200, 1.35);
  const arm = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 34} ${x2} ${y2}" stroke="#3c8a78" stroke-width="19" fill="none" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="11" fill="#b67a4c"/>`;

  const LOOK = [["short", "#3d6f8e", "#b97a4b"], ["side", "#a6583c", "#94592f"], ["plait", "#7d5a94", "#c58a5a"], ["curly", "#4f7a55", "#a96b3d"], ["bun", "#b0812f", "#bd8050"], ["long", "#94485f", "#94592f"]];
  const shopper = (d, id, x, y, s, k, c = "") => d.person(id, x, y, { style: LOOK[k % 6][0], cloth: LOOK[k % 6][1], skin: LOOK[k % 6][2], s, c });
  const till = (d, x, y, k) => `${d.person("cash" + k, x - 16, y - 24, { style: ["short", "plait", "bob"][k], cloth: "#c8503c", skin: ["#a96b3d", "#c58a5a", "#b97a4b"][k], s: 0.6 })}<rect x="${x - 62}" y="${y}" width="124" height="${62}" rx="7" fill="#8fa3b0"/><rect x="${x - 70}" y="${y - 8}" width="140" height="16" rx="6" fill="#46586a"/><rect x="${x + 28}" y="${y - 32}" width="30" height="24" rx="4" fill="#23282f"/><rect x="${x + 33}" y="${y - 28}" width="20" height="10" fill="#7df0a8"/>`;
  const FRUIT = ["#e5663f", "#f0b429", "#8fbf4a", "#c0455f"];
  const shelf = (y) => `<rect x="14" y="${y}" width="612" height="9" rx="3" fill="#7a4b2a"/>${Array.from({ length: 24 }, (_, k) => `<circle cx="${34 + k * 25}" cy="${y - 10}" r="10" fill="${FRUIT[(k >> 2) % 4]}"/>`).join("")}`;
  const market = () => `<rect width="640" height="400" fill="#5d8577"/><path d="M0 270H640V400H0Z" fill="#d8cbb0"/>${shelf(152)}${shelf(196)}`;
  const bag = (x, y, full) => `<g transform="translate(${x} ${y})">${full ? `<circle cx="-8" cy="-2" r="9" fill="#e5663f"/><circle cx="8" cy="-4" r="10" fill="#8fbf4a"/>` : ""}<path d="M-18 0H18L14 34H-14Z" fill="#d8a566"/><path d="M-8 0V-8C-8 -16 8 -16 8 -8V0" stroke="#7a4b2a" stroke-width="3" fill="none"/></g>`;
  const basket = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 -6C-30 -46 30 -46 30 -6" stroke="#7a4b2a" stroke-width="6" fill="none"/><path d="M-40 -8H40L30 30H-30Z" fill="#c8913f"/><ellipse cy="-8" rx="40" ry="9" fill="#5a3b1c"/><path d="M-34 6H34M-31 18H31M-18 2L-14 30M0 2V30M18 2L14 30" stroke="#8a5a28" stroke-width="3" fill="none"/></g>`;
  const box = (d, id, x, y, broken, s = 1, c = "") => d.g(id, x, y, `<rect x="-24" y="-32" width="48" height="64" rx="8" fill="#e8eef5"/><path d="M-14 -16h28M-14 -4h28" stroke="#8793a0" stroke-width="4"/><circle cx="0" cy="17" r="7" fill="${broken ? "#e58a4a" : "#35c46a"}"/>${broken ? `<g transform="rotate(-28 6 -10)"><rect x="-14" y="-18" width="42" height="15" rx="7" fill="#f2b98f"/><rect x="0" y="-16" width="13" height="11" fill="#e39a6c"/></g>` : ""}`, { s, c });
  const srv = (d, id, y, label, fill) => d.node(id, 396, y, label, { icon: "🖥️", w: 140, fill });
  const wires = (d) => `${d.wire("bb", 138, 170, 170, 170)}${d.wire("a", 290, 160, 326, 82)}${d.wire("b", 290, 170, 326, 170)}${d.wire("cw", 290, 180, 326, 262)}`;

  window.LabFilm.films["perf-m02-q102"] = { title: "The shortest queue in the supermarket", cast: { ...T },
    scenes: [
      { name: "The shortest queue", draw: (d) => `${market()}
          ${till(d, 108, 270, 0)}${till(d, 320, 270, 1)}${till(d, 532, 270, 2)}
          ${[0, 1, 2].map((k) => shopper(d, "l" + k, 70 + k * 34, 318 + k * 20, 0.5, k)).join("")}${[0, 1, 2].map((k) => shopper(d, "m" + k, 282 + k * 34, 318 + k * 20, 0.5, k + 3)).join("")}
          ${d.title("The shortest queue", "in the supermarket", 54)}`,
        lines: [
          { say: "Everybody loves the shortest queue. But why is it so short?", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => talk(d, "", d.g("bk", 0, 0, `${arm(462, 322, 420, 270)}${basket(410, 302, 1)}`)),
        lines: [
          { say: "Tanay has an interview today. He comes from the supermarket, and his basket is empty.", gap: 0.4 },
          { by: "madhavi", say: "One broken server gets forty percent of all requests. Why, and how do you stop it?", cap: "One broken server gets 40% of all requests. Why, and how do you stop it?", gap: 0.8, do: (s) => mad(s) },
          { by: "tanay", say: "The broken one is the favourite? That sounds like my supermarket!", gap: 0.8, do: (s) => { s.cam(440, 230, 1.45); s.move("bk", 0, -14); } },
        ] },
      { name: "The ticket shop", draw: (d) => `${d.room("#d9cbe0", "#bfa890", { sky: "#f2a86b" })}
          ${[[40, "#c0455f"], [130, "#3d6f8e"]].map(([x, c]) => `<rect x="${x + 190}" y="30" width="76" height="100" rx="5" fill="${c}"/><circle cx="${x + 228}" cy="66" r="18" fill="#ffd54a"/><path d="M${x + 204} 106h48M${x + 212} 118h32" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`).join("")}
          ${[0, 1, 2, 3, 4, 5].map((k) => box(d, "s" + k, 366 + k * 48, 226, k === 3, 0.88)).join("")}
          ${d.g("zz", 486, 164, d.text(0, 0, "z z z", { size: 26, w: 800, fill: "#3b4a6b" }), { c: "h" })}
          ${d.sign("q", 510, 162, "?", { size: 40, fill: "#ffd54a" })}
          ${d.who("chitralekha", 120, 262, 1.25)}${d.table()}
          ${d.laptop("lap", 252, 298, d.g("err", 0, 0, `${d.text(0, 0, "38%", { size: 44, w: 800, fill: "#ffb0a0" })}${d.text(0, 34, "errors", { size: 22, fill: "#fff" })}`, { c: "h" }), { s: 0.8 })}`,
        lines: [
          { say: "Chitralekha looks after a site that sells tickets.", gap: 0.4 },
          { by: "chitralekha", say: "Nearly four in ten requests end with an error.", cap: "38% of all requests end with an error.", gap: 0.6, do: (s) => { s.cam(220, 250, 1.4); s.show("err"); } },
          { by: "chitralekha", say: "But only one server is broken. The others are fine, and half asleep!", gap: 0.6, do: (s) => { s.cam(470, 220, 1.5); s.show("zz"); s.on("s3", "shake"); } },
          { say: "One server among many. So how can it spoil so much?", gap: 1, do: (s) => { s.cam(); s.off("s3", "shake"); s.hide("zz"); s.show("q"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}${d.wire("bb", 138, 170, 170, 170, "h")}${d.wire("a", 290, 160, 326, 82, "h")}${d.wire("b", 290, 170, 326, 170, "h")}${d.wire("cw", 290, 180, 326, 262, "h")}
          ${d.wire("ac", 466, 86, 514, 150, "h")}${d.wire("bc", 466, 170, 500, 170, "h")}${d.wire("cc", 466, 260, 514, 194, "h")}
          ${d.g("broke", 0, 0, `<path d="M466 260L482 239M498 217L514 194" stroke="#ff9f7a" stroke-width="5"/><path d="M482 239l10 2M498 217l-10 -3" stroke="#ff9f7a" stroke-width="4"/>`, { c: "h" })}
          ${d.node("bu", 74, 170, "Buyers", { icon: "🎟️", w: 128, c: "h" })}${d.node("lb", 230, 170, "Balancer", { icon: "⚖️", w: 126, c: "h" })}
          ${d.g("srvs", 0, 0, `${srv(d, "sa", 80, "Server A")}${srv(d, "sb", 170, "Server B")}${srv(d, "sc", 260, "Server C")}`, { c: "h" })}
          ${d.drum("cache", 562, 170, "Cache", { w: 126, c: "h" })}
          ${d.sign("least", 170, 76, "Who is least busy?", { size: 20 })}${d.sign("ms80", 396, 126, "80 ms", { fill: "#ffd54a", size: 20 })}
          ${d.bubble("sorry", 520, 300, "Sorry!", { fill: "#ffc1b8" })}${d.sign("ms2", 396, 326, "2 ms", { fill: "#ffd54a", size: 22 })}`,
        lines: [
          { say: "A load balancer stands in front. It sends each request to one server.", gap: 0.4, do: (s) => { s.show("bu", "lb", "srvs", "bb", "a", "b", "cw"); s.send([[74, 170], [230, 170]], { t: "ticket?", wait: 900, ms: 1400 }); } },
          { say: "It picks the server with the fewest open requests. That sounds fair.", gap: 0.4, do: (s) => { s.show("least"); s.send([[230, 170], [396, 80]], { t: "ticket?", ms: 1400 }); } },
          { say: "A healthy server asks the cache, its quick memory. After eighty milliseconds, it answers.", cap: "A healthy server asks the cache, its quick memory. After 80 milliseconds, it answers.", gap: 0.4, do: (s) => { s.hide("least"); s.show("cache", "ac", "bc", "cc"); s.send([[396, 80], [562, 170], [396, 80]], { t: "ticket?", ms: 1200 }); s.show("ms80"); } },
          { say: "The third one has lost its cache. It says sorry after two milliseconds.", cap: "The third one has lost its cache. It says sorry after 2 milliseconds.", gap: 0.8, do: (s) => { s.hide("ms80", "cc"); s.show("broke", "sorry", "ms2"); s.on("sc", "shake"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => talk(d, "", `${d.g("ring", 320, 176, `<circle r="66" fill="none" stroke="#6b5a80" stroke-width="5" stroke-dasharray="14 12"/>${box(d, "r1", 0, -66, false, 0.8)}${box(d, "r2", -58, 34, false, 0.8)}${box(d, "r3", 58, 34, true, 0.8)}`, { c: "h" })}
          ${d.g("free", 320, 236, `<rect x="-66" y="34" width="132" height="54" rx="7" fill="#8fa3b0"/><rect x="-74" y="26" width="148" height="16" rx="6" fill="#46586a"/>${shopper(d, "cs", 0, 0, 0.55, 2)}<rect x="-74" y="26" width="148" height="16" rx="6" fill="#46586a"/>`, { c: "h" })}
          ${d.sign("cards", 320, 150, "Sorry, no cards", { fill: "#ffd54a", size: 22 })}`),
        lines: [
          { by: "tanay", say: "Then the servers should take turns!", gap: 0.5, do: (s) => { s.cam(400, 200, 1.3); s.show("ring"); } },
          { by: "madhavi", say: "And who gets the broken one?", gap: 0.8, do: (s) => { s.cam(250, 200, 1.3); s.move("r3", 6, 4, 1.4); } },
          { by: "tanay", say: "Hm. Still some people. Fewer, but they all get an error.", gap: 0.6, do: (s) => { s.cam(400, 200, 1.3); s.on("r3", "shake"); } },
          { by: "madhavi", say: "What happened in your supermarket?", gap: 0.8, do: (s) => { s.hide("ring"); mad(s); } },
          { by: "tanay", say: "One till was always free. Its card reader was broken. And everybody went there, me too!", gap: 0.8, do: (s) => { s.cam(360, 220, 1.2); s.show("free", "cards"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 0, "One broken server, and 38% errors"),
        lines: [
          { say: "Now you. This will happen again one day. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Let all servers take turns" },
            { l: "B", t: "Every server without the cache stops its work" },
            { l: "C", t: "Take a server out after five errors in a row" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It's better than today. But the broken one still gets its share. C is better: take it out.",
            B: "If the cache stops for everyone, all servers leave at once. C is better: take out the odd one.",
            C: { say: "Good choice! Here, five errors come in ten milliseconds. It's out almost at once.", cap: "Good choice! Here, 5 errors come in 10 milliseconds. It's out almost at once." } } },
        ] },
      { name: "The fast sorry", draw: (d) => `${market()}
          ${till(d, 150, 270, 0)}${till(d, 486, 270, 2)}
          ${[0, 1, 2].map((k) => shopper(d, "n" + k, 110 + k * 40, 318 + k * 20, 0.5, k)).join("")}
          ${d.sign("cards", 486, 110, "Sorry, no cards", { fill: "#ffd54a", size: 22, c: "" })}
          ${d.g("arrow", 262, 108, `<path d="M-80 0H60" stroke="#ffd54a" stroke-width="14" stroke-linecap="round"/><path d="M50 -20L86 0L50 20Z" fill="#ffd54a"/>`, { c: "h" })}
          ${d.g("full", 0, 0, `${shopper(d, "f", 262, 330, 0.55, 3)}${bag(292, 334, true)}`, { c: "h" })}
          ${d.g("go1", 0, 0, `${shopper(d, "g1", 420, 324, 0.5, 4)}${bag(446, 330, false)}`, { c: "h" })}${d.g("go2", 0, 0, `${shopper(d, "g2", 494, 350, 0.5, 5)}${bag(520, 356, false)}`, { c: "h" })}
          ${d.sign("s12", 150, 110, "12 a second", { size: 24 })}${d.sign("s500", 486, 56, "500 a second", { fill: "#ffc1b8", size: 24 })}
          ${d.rule("Fast isn't the same as good.", "So count the errors, too.")}`,
        lines: [
          { say: "Here's the cause. The balancer counts who is busy. It never asks who is good.", gap: 0.4, do: (s) => { s.show("arrow"); s.on("arrow", "shake"); } },
          { say: "A healthy server answers about twelve requests a second, one after the other.", cap: "A healthy server answers about 12 requests a second, one after the other.", gap: 0.4, do: (s) => { s.off("arrow", "shake"); s.hide("arrow"); s.show("s12", "full"); s.move("full", 40, 6); } },
          { say: "The broken one says sorry five hundred times. So it always looks free.", cap: "The broken one says sorry 500 times. So it always looks free.", gap: 0.6, do: (s) => { s.hide("full", "n2"); s.show("s500", "go1", "go2"); s.move("go1", 16, -6); s.move("go2", 36, -6); } },
          { say: "Fast isn't the same as good. So count the errors, too.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${wires(d)}${d.wire("ac", 466, 86, 514, 150)}${d.wire("bc", 466, 170, 500, 170)}${d.wire("cc2", 466, 260, 514, 194, "h")}
          ${d.g("broke", 0, 0, `<path d="M466 260L482 239M498 217L514 194" stroke="#ff9f7a" stroke-width="5"/><path d="M482 239l10 2M498 217l-10 -3" stroke="#ff9f7a" stroke-width="4"/>`)}
          ${d.node("bu", 74, 170, "Buyers", { icon: "🎟️", w: 128 })}${d.node("lb", 230, 170, "Balancer", { icon: "⚖️", w: 126 })}
          ${srv(d, "sa", 80, "Server A")}${srv(d, "sb", 170, "Server B")}${d.g("old", 0, 0, srv(d, "sc", 260, "Server C", "#e9c8b8"))}${d.g("new", 0, 0, srv(d, "sc2", 260, "Server C", "#c9f2d6"), { c: "h" })}
          ${d.drum("cache", 562, 170, "Cache", { w: 126 })}
          ${d.g("dimC", 396, 260, `<rect x="-72" y="-30" width="144" height="60" rx="13" fill="#1d3550" opacity=".62"/>`, { c: "h" })}
          ${d.g("dimA", 396, 80, `<rect x="-72" y="-30" width="144" height="60" rx="13" fill="#1d3550" opacity=".62"/>`, { c: "h" })}
          ${d.g("tea", 492, 52, `<path d="M-16 -8H16L12 20H-12Z" fill="#fff"/><path d="M15 -3C28 -4 28 12 13 12" stroke="#fff" stroke-width="4" fill="none"/><path d="M-6 -14q-5 -8 0 -15M6 -14q-5 -8 0 -15" stroke="#fff9" stroke-width="3" fill="none"/>`, { c: "h" })}
          ${d.sign("rule5", 190, 84, "5 errors = break", { fill: "#ffd54a", size: 22 })}${d.sign("rule30", 190, 84, "At most 30% rest", { fill: "#ffd54a", size: 22 })}
          ${d.then("Before: 38% errors", "Test goal: under 1%", 350)}`,
        lines: [
          { by: "chitralekha", say: "First, I replace the broken server. The new one finds its cache again.", gap: 0.4, do: (s) => { s.hide("old", "broke"); s.show("new", "cc2"); } },
          { by: "chitralekha", say: "Then the balancer gets a rule. Five errors in a row, and you take a break.", cap: "Then the balancer gets a rule. 5 errors in a row, and you take a break.", gap: 0.4, do: (s) => { s.show("rule5", "dimC"); s.send([[230, 170], [396, 80]], { t: "ticket?", wait: 900, ms: 1200 }); s.send([[230, 170], [396, 170]], { t: "ticket?", wait: 2000, ms: 1200 }); } },
          { say: "But never all servers together. At most thirty percent may rest.", cap: "But never all servers together. At most 30% may rest.", gap: 0.5, do: (s) => { s.hide("rule5"); s.show("rule30"); } },
          { say: "Now we break one server as a test. Errors must stay under one percent.", cap: "Now we break one server as a test. Errors must stay under 1%.", gap: 0.6, do: (s) => { s.hide("rule30"); s.show("before", "after"); } },
          { say: "The price: bad requests can send a healthy server on a break, too.", gap: 0.5, do: (s) => { s.hide("before", "after", "dimC"); s.show("dimA", "tea"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Failing fast looks free", "Count errors per server", "Never remove them all", `<g transform="translate(105 262) scale(.95)">${till(d, 0, 0, 1)}</g>${d.sign("cl", 105, 140, "Closed", { fill: "#ffd54a", size: 26, c: "" })}`)}
          ${d.who("tanay", 244, 362, 0.55)}${d.who("madhavi", 592, 362, 0.55)}${basket(282, 362, 0.55)}
          ${d.g("queue", 0, 0, `${market()}${till(d, 110, 250, 1)}${[0, 1, 2, 3].map((k) => shopper(d, "u" + k, 196 + k * 66, 300, 0.68, k)).join("")}${d.who("tanay", 494, 300, 0.8)}${basket(542, 340, 0.8)}<g transform="translate(578 168)"><ellipse rx="20" ry="27" fill="#e0a93a"/><path d="M-13 -14L13 16M13 -14L-13 16M-18 0H18" stroke="#a86f1c" stroke-width="3"/><path d="M0 -26L-18 -52L-4 -40L0 -60L6 -40L19 -52Z" fill="#4f8a4a"/></g>`, { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A broken server looks free, because it fails so fast.", gap: 0.4, do: (s) => s.show("l1") },
          { by: "tanay", say: "So I count errors for each server, and take the odd one out.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "madhavi", say: "And your basket?", gap: 0.8, do: (s) => s.cam(480, 290, 1.35) },
          { by: "tanay", say: "Still empty. Today, I'll take the long queue!", gap: 0.8, do: (s) => { s.cam(); s.hide("l1", "l2", "l3"); s.show("queue"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
