/* The film of sa-m10-q487: Sixteen barbers, three queues */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<path d="M50 326l-8 -52h52l-8 52z" fill="#a8603f"/><path d="M68 276C40 250 30 212 42 190C66 208 72 244 68 276ZM68 276C62 232 74 192 96 176C108 208 94 252 68 276ZM68 276C84 244 108 232 124 236C116 262 94 276 68 276Z" fill="#5d8a5a"/>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(236, 384)}${extra}`;
  const arm = (d, id, sx, sy, hx, hy, held = "", c = "h") => d.g(id, 0, 0, `<path d="M${sx} ${sy}Q${(sx + hx) / 2 + (hx > sx ? 26 : -26)} ${Math.max(sy, hy) + 24} ${hx} ${hy}" stroke="#3c8a78" stroke-width="22" fill="none" stroke-linecap="round"/>${held}<circle cx="${hx}" cy="${hy}" r="12" fill="#b67a4c"/>`, { c });
  const cause = (d, ...l) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${l.map((t, k) => d.text(0, (k - (l.length - 1) / 2) * 52 + 10, t, { size: 30, w: 800, fill: k === l.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });
  const pair = (d, a, b) => `${d.who("madhavi", 62, 272, 0.66)}${d.who("tanay", 160, 272, 0.66)}${d.table(318)}${a || ""}${b || ""}`;
  const barber = (x, y, s = 1, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})"><path d="M-22 60V14Q-22 -6 0 -6Q22 -6 22 14V60Z" fill="#fbfaf6" stroke="#c9c4ba" stroke-width="2"/><rect x="4" y="16" width="13" height="14" fill="#e6e2d8"/><path d="M6 17V8M10 17V8M14 17V8" stroke="#3a2b20" stroke-width="2"/><circle cy="-22" r="16" fill="#b97a4b"/><path d="M-16 -26Q-12 -46 8 -40Q18 -36 16 -24Q0 -36 -16 -26Z" fill="#2a211d"/><circle cx="-5" cy="-22" r="2" fill="#2a1a10"/><circle cx="7" cy="-22" r="2" fill="#2a1a10"/><path d="M-6 -13Q1 -9 8 -13" stroke="#5a2a20" stroke-width="2" fill="none"/></g>`;
  const COL = ["#d2694a", "#4f7a9a", "#8a6aa8", "#c99a3a", "#5a8f6a", "#a0566e"];
  const cust = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-18 52V14Q-18 -2 0 -2Q18 -2 18 14V52Z" fill="${COL[k % 6]}"/><circle cy="-17" r="14" fill="#a96b3d"/><path d="M-14 -20Q-12 -38 4 -34Q16 -32 14 -18Q2 -28 -14 -20Z" fill="${k % 3 ? "#1f1b1a" : "#8d8681"}"/></g>`;
  const chair = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-26" y="-6" width="52" height="16" rx="6" fill="#8c3b2e"/><rect x="-6" y="10" width="12" height="22" fill="#59616d"/><rect x="-22" y="30" width="44" height="7" rx="3" fill="#59616d"/></g>`;
  const mirror = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-32" y="-42" width="64" height="84" rx="26" fill="#cfe6ee" stroke="#8a5a35" stroke-width="6"/><path d="M-18 -8L6 -30M-14 8L18 -24" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`;
  const shop = () => `<rect x="-20" width="1100" height="400" fill="#f1e3cb"/><rect x="-20" y="292" width="1100" height="108" fill="#b98a5c"/>`;
  const busy = (x, k) => `${mirror(x, 176)}${barber(x + 30, 246)}${chair(x - 6, 288)}${cust(x - 8, 252, k, 0.9)}${cust(x - 28, 312, k + 1)}${cust(x, 326, k + 3)}${cust(x + 28, 342, k + 5)}`;
  const idle = `${[0, 1, 2, 3, 4, 5].map((k) => mirror(436 + k * 88, 162, 0.72)).join("")}${[0, 1, 2, 3, 4, 5].map((k) => barber(424 + k * 88 + (k % 2 ? -12 : 12), 222, 0.75, k % 2 ? -1 : 1)).join("")}${[0, 1, 2, 3, 4, 5, 6].map((k) => `${chair(430 + k * 76, 350, 0.9)}${barber(430 + k * 76 + (k % 2 ? -8 : 8), 298, 0.95, k % 2 ? -1 : 1)}`).join("")}${[[498, 438], [650, 590], [802, 742]].map(([a, b]) => `<path d="M${a - 14} 308Q${(a + b) / 2} 262 ${b + 16} 252" stroke="#fbfaf6" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M${b - 18} 252h36M${b - 14} 252v11M${b - 5} 252v11M${b + 4} 252v11M${b + 13} 252v11" stroke="#d9891e" stroke-width="5" fill="none"/><circle cx="${b + 18}" cy="252" r="6" fill="#b97a4b"/>`).join("")}`;
  const comb = `<path d="M-13 0h26v7h-26zM-12 7v11M-6 7v11M0 7v11M6 7v11M12 7v11" stroke="#e0a63a" stroke-width="3.5" fill="#e0a63a"/>`;
  const pocket = (d, c = "") => `${d.g("comb", 482, 280, `<g transform="rotate(180) translate(0 -14)">${comb}</g>`, { c })}<path d="M464 290h36v30q-18 8 -36 0z" fill="#347a6a" stroke="#ffffff55" stroke-width="2"/>`;
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="14" fill="#35c46a"/><path d="M-6 0l4 5l8 -10" stroke="#fff" stroke-width="3.5" fill="none"/>`, { c: "h" });
  const sys = (d, y) => `${d.wire("in", 156, y, 196, y, "h")}${d.wire("c1", 322, y - 12, 420, 62, "h")}${d.wire("c2", 322, y, 420, 146, "h")}${d.wire("c3", 322, y + 8, 420, 230, "h")}`;
  const copies = (d) => [1, 2, 3].map((k) => d.node("k" + k, 480, 62 + (k - 1) * 84, "Copy " + k, { c: "h" })).join("");
  const chairs4 = [230, 335, 440, 545];

  window.LabFilm.films["sa-m10-q487"] = { title: "Sixteen barbers, three queues", cast: { ...T },
    scenes: [
      { name: "The long barber shop", draw: (d) => `${d.g("pan", 0, 0, `${shop()}${busy(80, 0)}${busy(196, 2)}${busy(312, 4)}${idle}`, { c: "slow" })}
          <rect x="140" y="14" width="360" height="108" rx="16" fill="#3a2b52"/>${d.title("Sixteen barbers,", "three queues", 62)}`,
        lines: [
          { say: "Sixteen barbers work here. Three have no time for tea. The others comb each other.", cap: "16 barbers work here. 3 have no time for tea. The others comb each other.", gap: 0.8, do: (s) => s.move("pan", -330, 0) },
        ] },
      { name: "The question", draw: (d) => interview(d, `${pocket(d)}${d.sign("q", 320, 66, "16 copies, 3 work", { size: 26 })}`),
        lines: [
          { say: "Tanay has an interview today. He has combed his hair four times.", gap: 0.5, do: (s) => { s.cam(455, 230, 1.55); s.move("comb", 0, 9); } },
          { by: "madhavi", say: "A taxi price service grew from four copies to sixteen. Why do only three do the work?", cap: "A taxi price service grew from 4 copies to 16. Why do only 3 do the work?", gap: 0.8, do: (s) => { s.cam(); s.show("q"); } },
        ] },
      { name: "The new helpers", draw: (d) => `${d.room("#efe6da", "#cdb89d", { extra: `<rect x="20" y="128" width="150" height="130" rx="8" fill="#dfeeda" stroke="#7a4b2a" stroke-width="5"/><path d="M24 180L166 214M70 132L96 254M24 230L166 150" stroke="#fff" stroke-width="7" fill="none"/>${[[50, 160], [118, 186], [70, 222], [140, 236], [130, 150]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-6" width="26" height="12" rx="4" fill="#f2b62c"/><rect x="-6" y="-12" width="13" height="7" rx="2" fill="#f2b62c"/><circle cx="-7" cy="7" r="3.5" fill="#333"/><circle cx="7" cy="7" r="3.5" fill="#333"/></g>`).join("")}` })}
          ${d.who("chitralekha", 320, 262, 1.2)}${d.table()}${d.laptop("lap", 476, 312, "", { s: 0.62 })}
          ${d.g("boxes", 0, 0, Array.from({ length: 16 }, (_, k) => { const x = 188 + (k % 8) * 34, y = 34 + Math.floor(k / 8) * 34; return d.g(k < 4 ? "a" + k : "b" + k, x, y, `<rect width="28" height="28" rx="6" fill="${k < 4 ? "#3b6ea5" : "#e2703a"}"/><path d="M7 10h14M7 18h14" stroke="#fff" stroke-width="3"/>`, { c: "h" }); }).join(""))}
          ${d.g("chart", 180, 12, `<rect width="280" height="108" rx="12" fill="#22303c"/>${Array.from({ length: 16 }, (_, k) => `<rect x="${12 + k * 16.5}" y="${k < 3 ? 30 : 92}" width="11" height="${k < 3 ? 68 : 6}" rx="3" fill="${k < 3 ? "#ffd54a" : "#8fabcf"}"/>`).join("")}${d.text(36, 24, "90%", { size: 20, w: 800, fill: "#ffd54a" })}${d.text(170, 74, "asleep", { size: 20, fill: "#cfdcec" })}`, { c: "h" })}
          ${d.g("zero", 320, 66, `<rect x="-86" y="-50" width="172" height="96" rx="14" fill="#3b6ea5"/>${d.text(0, -10, "0 calls", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 28, "z z z", { size: 22, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "We had four copies of the service, and too much work. So I added twelve.", cap: "We had 4 copies of the service, and too much work. So I added 12.", gap: 0.4, do: (s) => s.show("a0", "a1", "a2", "a3", "b4", "b5", "b6", "b7", "b8", "b9", "b10", "b11", "b12", "b13", "b14", "b15") },
          { by: "chitralekha", say: "And look. Three run at ninety percent. The others sleep.", cap: "And look. 3 run at 90%. The others sleep.", gap: 0.5, do: (s) => { s.hide("boxes"); s.show("chart"); } },
          { by: "chitralekha", say: "The new ones haven't had one single call. I nearly called them myself.", gap: 0.8, do: (s) => { s.hide("chart"); s.show("zero"); s.cam(320, 160, 1.25); } },
        ] },
      { name: "How a call arrives", draw: (d) => `${d.grid()}${sys(d, 190)}${d.wire("c4", 312, 222, 420, 326, "h")}
          ${d.node("callers", 90, 190, "Callers", { icon: "📞", w: 132, c: "h" })}${d.node("srv", 260, 190, "Service", { w: 124, fill: "#ffd54a", c: "h" })}${copies(d)}
          ${d.node("more", 480, 330, "13 more", { fill: "#8796a8", c: "h" })}
          ${d.bubble("ask", 110, 122, "Price, please?")}
          ${[1, 2, 3].map((k) => tick(d, "t" + k, 566, 62 + (k - 1) * 84)).join("")}${tick(d, "t4", 566, 330)}
          ${d.g("why", 370, 330, d.text(0, 16, "?", { size: 64, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Other programs need taxi prices. We name them the callers.", gap: 0.4, do: (s) => s.show("callers", "ask") },
          { say: "They don't know the copies. They know one address, the Service.", gap: 0.4, do: (s) => { s.hide("ask"); s.show("srv", "in"); } },
          { say: "The Service picks a copy for them.", gap: 0.5, do: (s) => { s.show("k1", "k2", "k3", "more", "c1"); s.send([[90, 190], [260, 190], [480, 62]], { t: "call" }); } },
          { say: "All sixteen copies are healthy. So why does nobody find the new ones?", cap: "All 16 copies are healthy. So why does nobody find the new ones?", gap: 0.8, do: (s) => s.show("t1", "t2", "t3", "t4", "why") },
        ] },
      { name: "First ideas", draw: (d) => interview(d, `${pocket(d)}${arm(d, "hair", 494, 268, 500, 142)}${arm(d, "hold", 494, 268, 420, 292, `<g transform="translate(396 276) scale(1.5)">${comb}</g>`)}${d.sign("when", 320, 62, "When do they choose?", { size: 25 })}`),
        lines: [
          { by: "tanay", say: "Maybe the new barbers are bad at cutting hair?", gap: 0.6, do: (s) => { s.cam(450, 210, 1.5); s.show("hair"); } },
          { by: "madhavi", say: "They've never had a customer. How could anybody know?", gap: 0.8, do: (s) => { s.hide("hair"); s.cam(195, 210, 1.5); } },
          { by: "tanay", say: "True. I also always go to the same barber. I chose him once, years ago.", gap: 0.6, do: (s) => { s.cam(420, 235, 1.4); s.hide("comb"); s.show("hold"); } },
          { by: "madhavi", say: "Interesting. And when does a caller choose?", gap: 0.8, do: (s) => { s.cam(); s.show("when"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(14, 30, "14:30, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. A few callers, sixteen copies, and three of them are full. What do you do?", cap: "Now you. A few callers, 16 copies, and 3 of them are full. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Let the autoscaler decide, by average processor use" },
            { l: "B", t: "Give every caller the list of all copies, and let it take turns" },
            { l: "C", t: "Restart the callers each time the work is uneven" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The average looks calm, because so many copies sleep. It could even take copies away. B is better: the callers take turns.",
            B: "Good choice! Now the new ones get work, too.",
            C: "It works today, because everybody chooses again. But after the next growth, it's uneven again. B is better: the callers take turns." } },
        ] },
      { name: "The cause", draw: (d) => `${shop()}
          <rect x="20" y="130" width="96" height="166" rx="6" fill="#8a5a35"/><rect x="32" y="142" width="72" height="66" rx="4" fill="#cfe6ee"/><circle cx="102" cy="222" r="5" fill="#f1cf6a"/>
          ${chairs4.map((x, k) => d.g("glow" + k, x, 244, `<ellipse rx="50" ry="100" fill="#ffd54a" opacity=".55"/>`, { c: "h" })).join("")}
          ${chairs4.map((x) => `${mirror(x, 176)}${barber(x + 28, 246)}${chair(x - 6, 288)}`).join("")}
          ${[0, 1, 2].map((k) => d.g("line" + k, chairs4[k], 0, `${cust(-8, 252, k, 0.9)}${cust(-24, 322, k + 2)}${cust(22, 340, k + 4)}`, { c: "h" })).join("")}
          ${d.g("walker", 68, 320, cust(0, 0, 3, 1.15), { c: "slow" })}
          ${d.sign("once", 92, 100, "Choose once", { size: 24, fill: "#ffd54a", c: "" })}
          ${cause(d, "One connection means one choice.", "So share the calls,", "not the connections.")}`,
        lines: [
          { say: "The Service picks a copy only once, when a connection opens.", gap: 0.5, do: (s) => s.cam(200, 220, 1.3) },
          { say: "And these callers send all their calls over one connection, for a long time.", gap: 0.5, do: (s) => { s.cam(); s.move("walker", 150, 8); [0, 1300, 2600].forEach((w) => s.send([[90, 250], [228, 205]], { t: "call", wait: w })); } },
          { say: "They chose when there were only four barbers.", cap: "They chose when there were only 4 barbers.", gap: 0.6, do: (s) => { s.hide("walker"); s.show("glow0", "glow1", "glow2", "glow3", "line0", "line1", "line2"); } },
          { say: "One connection means one choice. So share the calls, not the connections.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${sys(d, 150)}${d.wire("c4", 308, 180, 420, 298, "h").replace('class="wire h"', 'class="wire h"')}
          ${d.node("callers", 90, 150, "Callers", { icon: "📞", w: 132 })}${d.node("srv", 260, 150, "Service", { w: 124, fill: "#ffd54a" })}${[1, 2, 3].map((k) => d.node("k" + k, 480, 62 + (k - 1) * 84, "Copy " + k)).join("")}
          ${d.node("more", 480, 308, "13 more", { fill: "#8796a8" })}${d.node("more2", 480, 308, "13 more", { fill: "#a9ecc4", c: "h" })}
          ${d.who("chitralekha", 66, 342, 0.82)}
          ${d.g("list", 90, 64, `<rect x="-72" y="-30" width="144" height="60" rx="10" fill="#fffdf6"/>${d.text(0, -5, "All copies", { size: 20, w: 800 })}<path d="M-46 8h92M-46 18h92" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })}
          ${d.g("before", 250, 375, `<rect x="-100" y="-21" width="200" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "3 of 16 work", { size: 21, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}
          ${d.g("after", 480, 375, `<rect x="-110" y="-21" width="220" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "All 16 get calls", { size: 21, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("price", 270, 276, ["The price:", "set up every caller"], { size: 20, fill: "#ffd54a" })}`,
        lines: [
          { by: "chitralekha", say: "First, I restart the callers. They choose again, now from sixteen.", cap: "First, I restart the callers. They choose again, now from 16.", gap: 0.4, do: (s) => { s.on("callers", "hot"); s.show("in", "c1", "c2", "c3", "c4"); } },
          { by: "chitralekha", say: "Then each caller gets the full list and takes turns: one, two, three, and on.", gap: 0.5, do: (s) => { s.off("callers", "hot"); s.show("list"); [62, 146, 230].forEach((y, k) => s.send([[90, 150], [260, 150], [480, y]], { t: "call " + (k + 1), wait: 900 + k * 1100 })); } },
          { say: "The list needs a fresh look, every thirty seconds for example. New copies are found.", cap: "The list needs a fresh look, every 30 seconds for example. New copies are found.", gap: 0.5, do: (s) => { s.hide("more"); s.show("more2", "before", "after"); } },
          { say: "The price: every caller must be set up. For many callers, a proxy in the middle is better.", gap: 0.7, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["More copies don't help,", "if nobody chooses again."], "Take turns. Refresh the list.", "Give the new ones a chance", pair(d,
          [0, 1, 2].map((k) => `${barber(50 + k * 60, 108, 0.62)}${chair(38 + k * 60, 148, 0.75)}${cust(36 + k * 60, 127, k, 0.7)}`).join(""),
          d.g("comb2", 112, 300, `<g transform="scale(1.6)">${comb}</g><circle cx="-24" cy="10" r="9" fill="#b67a4c"/><circle cx="24" cy="10" r="9" fill="#b67a4c"/>`, { c: "h" }))),
        lines: [
          { by: "tanay", say: "More copies don't help, if nobody chooses again.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So let the callers take turns with every call. And refresh the list.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "madhavi", say: "And your barber?", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "Next time, I'll try the new one. I'm a little afraid.", gap: 0.8, do: (s) => { s.cam(); s.show("comb2"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.hide("comb2") },
        ] },
    ] };
})();
