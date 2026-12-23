/* The film of one interview question: perf-m01-q20 */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -34 -96 -30 -104C-8 -90 0 -66 0 -40C0 -76 8 -108 16 -118C28 -94 18 -62 0 -40C12 -62 30 -72 42 -72C38 -50 20 -40 0 -40Z" fill="#4f7a55"/><path d="M-20 -40H20L14 0H-14Z" fill="#b5653f"/></g>`;
  const talk = (d, back = "", front = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${back}${d.who("madhavi", 150, 262, 1.3)}${d.who("tanay", 490, 262, 1.3)}${d.table()}${d.cups(215, 395)}${front}`;
  const mad = (s) => s.cam(200, 200, 1.35), tan = (s) => s.cam(440, 200, 1.35);
  const arm = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 34} ${x2} ${y2}" stroke="#3c8a78" stroke-width="19" fill="none" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="11" fill="#b67a4c"/>`;

  const lunch = (x, y) => `<rect x="${x}" y="${y}" width="24" height="17" rx="4" fill="#d9dde2" stroke="#6b7480" stroke-width="2"/><path d="M${x + 6} ${y}v-5h12v5" stroke="#6b7480" stroke-width="3" fill="none"/>`;
  const LOOK = [["short", "#3d6f8e", "#b97a4b"], ["side", "#a6583c", "#94592f"], ["plait", "#7d5a94", "#c58a5a"], ["curly", "#4f7a55", "#a96b3d"], ["bun", "#b0812f", "#bd8050"], ["short", "#94485f", "#94592f"]];
  const worker = (d, id, x, y, s, k, c = "") => d.g(id, x, y, `${d.person(id + "p", 0, 0, { style: LOOK[k % 6][0], cloth: LOOK[k % 6][1], skin: LOOK[k % 6][2] })}${lunch(14, 30)}`, { s, c });
  const safe = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-38" y="-92" width="76" height="92" rx="8" fill="#57626f"/><rect x="-30" y="-84" width="60" height="76" rx="5" fill="#6f7c8b"/><circle cy="-48" r="16" fill="#d9dde2"/><path d="M-12 -48h24M0 -60v24" stroke="#57626f" stroke-width="4"/></g>`;
  const counter = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="${400 - y}" fill="#8a5a35"/><rect x="${x - 8}" y="${y - 8}" width="${w + 16}" height="16" rx="5" fill="#b9854f"/><rect x="${x + 16}" y="${y + 24}" width="${w - 32}" height="44" rx="6" fill="#0002"/>`;
  const cashier = (d, x, y, s, id = "cashier") => d.person(id, x, y, { style: "side", hair: "#5a5450", glasses: true, cloth: "#2f5d8c", skin: "#a96b3d", s });
  const hall = (d, inner) => d.room("#8f634c", "#c9a67a", { sky: "", extra: `<g transform="translate(556 30)"><rect width="66" height="88" rx="6" fill="#ffe2a8" stroke="#5f3f2e" stroke-width="6"/><path d="M33 0v88M0 44h66" stroke="#5f3f2e" stroke-width="4"/></g><path d="M500 30L330 400H470L612 120Z" fill="#fff3cf22"/>${inner || ""}` });
  const lock = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M-11 -6V-16C-11 -34 11 -34 11 -16V-6" stroke="#e0a93a" stroke-width="7" fill="none"/><rect x="-19" y="-8" width="38" height="31" rx="6" fill="#ffd54a" stroke="#8a5a35" stroke-width="3"/><circle cy="6" r="4" fill="#5a3b10"/>`, { c });
  const chair = (x, y) => `<g transform="translate(${x} ${y})" stroke="#7a4b2a" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-12 -30V22M-12 0H14V22"/><path d="M-12 -26h7" /></g>`;
  const ticket = (d, id, x, y, s, c) => d.g(id, x, y, `<rect x="-46" y="-28" width="92" height="56" rx="7" fill="#fffdf6" stroke="#c8963c" stroke-width="3"/>${d.text(0, -8, "Queue", { size: 16, w: 700, fill: "#8a6a3a" })}${d.text(0, 19, "1,201", { size: 27, w: 800 })}`, { s, c });
  const wires = (d) => `${d.wire("sc", 158, 100, 326, 236)}${d.wire("cc", 158, 260, 326, 250)}${d.wire("cd", 466, 240, 516, 196)}`;

  window.LabFilm.films["perf-m01-q20"] = { title: "One cashier, twelve hundred workers", cast: { ...T },
    scenes: [
      { name: "One cashier", draw: (d) => `${hall(d, safe(588, 320))}${cashier(d, 488, 276, 0.85)}${counter(424, 310, 150)}
          ${[0, 1, 2, 3, 4, 5].map((k) => worker(d, "w" + k, 50 + k * 62, 312 + (k % 2) * 14, 0.56, k)).join("")}
          ${d.title("One cashier,", "twelve hundred workers", 56)}`,
        lines: [
          { say: "It's salary day. One bank has one cashier, and twelve hundred workers wait.", cap: "It's salary day. One bank has one cashier, and 1,200 workers wait.", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => talk(d, "", `${d.g("ticket", 0, 0, `${arm(462, 322, 418, 308)}<g transform="translate(408 294) rotate(-8)"><rect x="-22" y="-14" width="44" height="28" rx="4" fill="#fffdf6" stroke="#c8963c" stroke-width="2"/><path d="M-14 -4h28M-14 5h20" stroke="#8793a0" stroke-width="3"/></g>`)}${d.g("big", 0, 0, `${arm(456, 312, 374, 236)}${ticket(d, "t", 362, 214, 1.15, "")}`, { c: "h" })}`),
        lines: [
          { say: "Tanay has an interview today. In his hand is a queue ticket from his bank.", gap: 0.4 },
          { by: "madhavi", say: "On salary day, one company's account makes a whole bank slow. What would you do?", gap: 0.8, do: (s) => mad(s) },
          { by: "tanay", say: "I know that feeling. I'm number twelve hundred and one!", cap: "I know that feeling. I'm number 1,201!", gap: 0.8, do: (s) => { tan(s); s.hide("ticket"); s.show("big"); } },
        ] },
      { name: "Salary day", draw: (d) => `${d.room("#dfe7ea", "#c9bba0", { sky: "#ffd9a0" })}
          <rect x="396" y="128" width="226" height="200" rx="8" fill="#7a4b2a"/><rect x="404" y="136" width="210" height="184" fill="#cfe8f5"/><path d="M404 270H614V320H404Z" fill="#8fbf7a"/><circle cx="436" cy="200" r="28" fill="#5d9457"/><path d="M436 220V280" stroke="#7a4b2a" stroke-width="7"/><path d="M448 268H572M448 252H572M456 268V304M564 268V304" stroke="#a8743f" stroke-width="8"/>
          ${d.person("granny", 498, 248, { style: "old", hair: "#e4e4e4", moustache: "#e4e4e4", glasses: true, cloth: "#8a5b3f", skin: "#b57748", s: 0.75 })}
          ${d.phone("ph", 570, 262, `<circle r="20" fill="none" stroke="#c8d3de" stroke-width="8"/><path d="M0 -20A20 20 0 0 1 20 0" stroke="#3b6ea5" stroke-width="8" fill="none" stroke-linecap="round"/>`, { s: 0.55 })}
          ${d.who("chitralekha", 130, 262, 1.25)}${d.table()}
          ${d.laptop("lap", 290, 296, d.g("rate", 0, 0, `${d.text(0, -8, "1,200", { size: 40, w: 800, fill: "#ffd54a" })}${d.text(0, 32, "a second", { size: 22, fill: "#fff" })}`, { c: "h" }), { s: 0.82 })}
          ${d.sign("three", 292, 150, "3 seconds", { fill: "#ffd54a", size: 24 })}${d.sign("other", 320, 70, "Another account!", { size: 26 })}`,
        lines: [
          { say: "Chitralekha is on call at an online bank. The salaries have begun.", gap: 0.4 },
          { by: "chitralekha", say: "Twelve hundred payments a second, and all from one account.", cap: "1,200 payments a second, and all from one account.", gap: 0.4, do: (s) => { s.cam(230, 250, 1.4); s.show("rate"); } },
          { say: "Some of them wait three seconds. And others wait, too.", cap: "Some of them wait 3 seconds. And others wait, too.", gap: 0.6, do: (s) => { s.cam(440, 220, 1.4); s.show("three"); s.on("ph", "shake"); } },
          { by: "chitralekha", say: "This grandfather only wants to send money to his grandson. It's not even the same account!", gap: 0.8, do: (s) => { s.cam(); s.off("ph", "shake"); s.hide("three"); s.show("other"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}${d.wire("sc", 158, 100, 326, 236, "h")}${d.wire("cc", 158, 260, 326, 250, "h")}${d.wire("cd", 466, 240, 516, 196, "h")}
          ${d.node("sal", 92, 90, "Salaries", { icon: "💼", w: 134 })}${d.node("cus", 92, 260, "Customers", { icon: "👥", w: 146 })}
          ${d.node("conn", 396, 250, "Connections", { icon: "🔌", w: 158, c: "h" })}${d.g("chairs", 396, 318, [-54, -18, 18, 54].map((x) => chair(x, 0).replaceAll("#7a4b2a", "#ffd9a0")).join(""), { c: "h" })}
          ${d.drum("db", 548, 160, "Database", { c: "h" })}${lock(d, "lk", 548, 108)}
          ${d.sign("one", 548, 296, "One at a time", { fill: "#ffd54a", size: 17 })}${d.sign("q", 396, 170, "?", { size: 40 })}`,
        lines: [
          { say: "Every payment needs a connection. It's like a chair in the waiting room.", gap: 0.4, do: (s) => { s.show("conn", "chairs", "sc", "cc"); s.send([[92, 90], [396, 250]], { t: "pay", wait: 900, ms: 1400 }); } },
          { say: "Then it locks the account, checks the money, and writes the new balance.", gap: 0.4, do: (s) => { s.show("db", "cd", "lk"); s.send([[396, 250], [548, 160]], { t: "pay", ms: 1300 }); } },
          { say: "Only one payment can hold the lock. So nobody can spend too much.", gap: 0.4, do: (s) => { s.show("one"); s.on("lk", "hop"); } },
          { say: "That's a good rule. So why does the grandfather wait?", gap: 1, do: (s) => { s.off("lk", "hop"); s.show("q"); s.send([[92, 260], [330, 250]], { t: "pay", fill: "#ffc1b8", ms: 1500, stop: true }); } },
        ] },
      { name: "Tanay thinks", draw: (d) => talk(d, "", `${d.g("chairs", 0, 0, `${chair(278, 300)}${chair(362, 300)}`, { c: "h" })}
          ${worker(d, "a", 280, 270, 0.55, 0, "h")}${worker(d, "b", 364, 270, 0.55, 1, "h")}
          ${d.g("shop", 0, 0, `${safe(286, 326)}<rect x="340" y="286" width="50" height="40" fill="#8a5a35"/><rect x="334" y="278" width="62" height="12" rx="4" fill="#b9854f"/>${cashier(d, 356, 250, 0.55, "walker")}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "We need more chairs! I mean, more connections.", gap: 0.5, do: (s) => { tan(s); s.show("chairs"); } },
          { by: "madhavi", say: "And who will sit on them?", gap: 0.8, do: (s) => mad(s) },
          { by: "tanay", say: "Hm. More factory workers.", gap: 0.6, do: (s) => { s.cam(400, 220, 1.3); s.show("a", "b"); } },
          { by: "madhavi", say: "What does the cashier do for each worker?", gap: 0.8, do: (s) => { s.hide("chairs", "a", "b"); mad(s); } },
          { by: "tanay", say: "He walks to the safe, looks, walks back, and writes. He walks too much!", gap: 0.8, do: (s) => { s.cam(360, 230, 1.3); s.show("shop"); s.move("walker", -48, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "Salary day, and the queue is growing"),
        lines: [
          { say: "Now you. The full repair needs weeks. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Open many more connections to the database" },
            { l: "B", t: "Give the salaries their own small pool of connections" },
            { l: "C", t: "Remove the lock, and check the money at night" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "They'd all wait for the same account. B is better: a small pool of its own.",
            B: "Good choice! The other customers can pay again. Only the salaries wait.",
            C: "That's fast, but the account can go below zero. B is better: a small pool of its own." } },
        ] },
      { name: "The long walk", draw: (d) => `${hall(d)}${safe(590, 330)}${cashier(d, 440, 270, 0.95)}${counter(384, 306, 140)}
          ${lock(d, "lk", 452, 130)}
          <rect x="16" y="190" width="62" height="150" rx="6" fill="#5f3f2e"/><circle cx="66" cy="268" r="4" fill="#ffd54a"/>
          ${d.g("chairs", 0, 0, [0, 1, 2, 3, 4].map((k) => chair(116 + k * 56, 344)).join(""))}
          ${d.g("sit", 0, 0, [0, 1, 2, 3, 4].map((k) => worker(d, "s" + k, 118 + k * 56, 318, 0.5, k)).join(""), { c: "h" })}
          ${d.person("gp", 47, 290, { style: "old", hair: "#e4e4e4", moustache: "#e4e4e4", glasses: true, cloth: "#8a5b3f", skin: "#b57748", s: 0.6, c: "h" })}
          ${d.bars("bars", 40, 56, 300, [["Possible", 650, "650 a second", "#a9ecc4"], ["Arriving", 1200, "1,200 a second", "#ffc1b8"]])}
          ${d.sign("lots", 210, 150, "About 3,600 wait", { size: 26 })}
          ${d.rule("Hold a lock only briefly.", "Never let one queue take every chair.")}`,
        lines: [
          { say: "Here's the cause. The lock stays closed during several trips to the database.", gap: 0.4, do: (s) => { s.show("lk"); s.move("cashier", 108, 0); } },
          { say: "In our example, one account manages six hundred and fifty payments a second. But twelve hundred arrive.", cap: "In our example, one account manages 650 payments a second. But 1,200 arrive.", gap: 0.5, do: (s) => { s.move("cashier", 0, 0); s.show("bars"); } },
          { say: "Soon, about thirty-six hundred wait. And each one keeps a chair.", cap: "Soon, about 3,600 wait. And each one keeps a chair.", gap: 0.6, do: (s) => { s.hide("bars"); s.show("lots", "sit", "gp"); } },
          { say: "Hold a lock only briefly. And never let one queue take every chair.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${wires(d)}${d.wire("sp", 158, 90, 176, 90, "h")}${d.wire("pw", 314, 90, 326, 90, "h")}${d.wire("wd", 466, 96, 510, 124, "h")}
          ${d.g("w2", 396, 34, `<rect x="-70" y="-23" width="140" height="46" rx="12" fill="#f4f7fb" opacity=".35"/>${d.text(0, 6, "Second writer", { size: 17, fill: "#fff" })}`, { c: "h" })}
          ${d.node("sal", 92, 90, "Salaries", { icon: "💼", w: 134 })}${d.node("cus", 92, 260, "Customers", { icon: "👥", w: 146 })}
          ${d.node("pool", 244, 90, "Salary pool", { w: 136, fill: "#ffd54a", c: "h" })}${d.node("wr", 396, 90, "One writer", { icon: "✍️", w: 140, fill: "#ffd54a", c: "h" })}
          ${d.node("conn", 396, 250, "Connections", { icon: "🔌", w: 158 })}${d.drum("db", 548, 170, "Database")}${lock(d, "lk", 548, 118)}
          ${d.sign("ms", 300, 340, "About 20 ms more", { fill: "#ffd54a", size: 24 })}
          ${d.then("Before: 1,200 locks a second", "Now: about 6 to 12", 364)}`,
        lines: [
          { by: "chitralekha", say: "First, the salaries get their own small waiting room.", gap: 0.4, do: (s) => { s.hide("sc"); s.show("pool", "sp"); s.send([[92, 260], [396, 250], [548, 170]], { t: "pay", fill: "#c9f2d6", wait: 900, ms: 900 }); } },
          { by: "chitralekha", say: "Then one writer takes all salaries, up to two hundred at once.", cap: "Then one writer takes all salaries, up to 200 at once.", gap: 0.4, do: (s) => { s.show("wr", "pw"); s.send([[92, 90], [244, 90], [396, 90]], { t: "200 pays", ms: 900 }); } },
          { say: "It locks the account once, and checks every payment in order.", gap: 0.4, do: (s) => { s.show("wd"); s.on("lk", "hop"); s.send([[396, 90], [548, 150]], { t: "200 pays", ms: 1400 }); } },
          { say: "So twelve hundred locks a second become about six to twelve.", cap: "So 1,200 locks a second become about 6 to 12.", gap: 0.6, do: (s) => { s.off("lk", "hop"); s.show("before", "after"); } },
          { say: "The price: a tiny wait for each payment. And a second writer must be ready.", gap: 0.5, do: (s) => { s.hide("before", "after"); s.show("ms", "w2"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Protect the others first", "Pay in groups, lock once", "Never below zero", `${cashier(d, 105, 276, 0.9)}${counter(40, 308, 130)}`)}
          ${d.g("num", 105, 126, `<rect x="-52" y="-28" width="104" height="56" rx="10" fill="#23282f"/>${d.text(0, 11, "1,201", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("wave", 154, 270, `<path d="M-22 30Q2 20 6 -8" stroke="#2f5d8c" stroke-width="15" fill="none" stroke-linecap="round"/><circle cx="7" cy="-15" r="10" fill="#a96b3d"/>`, { c: "h" })}
          ${d.who("tanay", 244, 362, 0.55)}${d.who("madhavi", 592, 362, 0.55)}`,
        lines: [
          { by: "tanay", say: "First, I protect the other customers with a separate pool.", gap: 0.4, do: (s) => s.show("l1") },
          { by: "tanay", say: "Then one writer pays in groups, and locks only once.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "madhavi", say: "And your ticket?", gap: 0.8, do: (s) => s.cam(480, 290, 1.35) },
          { by: "tanay", say: "Twelve hundred and one. Look, that's me!", cap: "1,201. Look, that's me!", gap: 0.8, do: (s) => { s.cam(); s.show("num", "wave"); s.on("wave", "shake"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.off("wave", "shake"); s.cam(); } },
        ] },
    ] };
})();
