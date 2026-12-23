/* War story film: the waiter who stood and waited (blocking calls) */
(() => {
  const T = window.LabFilm.people({});
  const STALL = ["raghunandan", "jyotsna", "phoolchand"];
  // the waiter, feet at 0,0: white jacket, black bow tie, long moustache, towel on his arm
  const waiter = (d, id, x, y, s = 1, c = "", extra = "") => d.g(id, x, y, `<path d="M-15 -48V-4M15 -48V-4" stroke="#2b2b33" stroke-width="17" stroke-linecap="round"/><path d="M-24 0h20M4 0h20" stroke="#1d1a19" stroke-width="9" stroke-linecap="round"/>${d.person(id + "-p", 0, -114, { style: "side", hair: "#1f1b1a", cloth: "#f7f5ee", trim: "#cfcabc", skin: "#a96b3d", moustache: "#1f1b1a" })}<path d="M-26 -186C-12 -172 -4 -172 0 -176C4 -172 12 -172 26 -186C16 -164 4 -168 0 -170C-4 -168 -16 -164 -26 -186Z" fill="#1f1b1a"/><path d="M-16 -112L0 -104L16 -112V-94L0 -102L-16 -94Z" fill="#1d1a19"/><path d="M40 -100l24 6l-6 46l-22 -6Z" fill="#e8f0f4" stroke="#9fb3c4" stroke-width="2"/><path d="M40 -84l22 5" stroke="#e5484d" stroke-width="4"/>${extra}`, { s, c });
  const guest = (d, id, x, k, hand = true) => d.g(id, x, 296, `${d.person(id + "-p", 0, 0, { style: ["plait", "short", "bob", "curly"][k], cloth: ["#2f8f6b", "#c23b3b", "#5b4aa0", "#3f74a8"][k], skin: ["#bd8050", "#a96b3d", "#c58a5a", "#b97a4b"][k], s: 0.66 })}${hand ? `<path d="M${k < 2 ? -34 : 34} 8Q${k < 2 ? -56 : 56} -6 ${k < 2 ? -50 : 50} -60" stroke="${["#2f8f6b", "#c23b3b", "#5b4aa0", "#3f74a8"][k]}" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="${k < 2 ? -50 : 50}" cy="-68" r="9" fill="#b97a4b"/>` : ""}`);
  const eatTable = (x) => `<rect x="${x - 86}" y="318" width="172" height="14" rx="6" fill="#fffaf0"/><path d="M${x - 70} 332h140l-10 30h-120z" fill="#c8614a"/><path d="M${x} 362v30" stroke="#8a5a35" stroke-width="10"/><ellipse cx="${x - 30}" cy="317" rx="20" ry="5" fill="#dfe8ee"/><ellipse cx="${x + 34}" cy="317" rx="20" ry="5" fill="#dfe8ee"/>`;
  const resto = () => `<rect width="640" height="400" fill="#f6dfae"/><rect y="290" width="640" height="110" fill="#d8ac74"/><rect width="640" height="132" fill="#8a4a35"/><path d="M0 132${"q20 22 40 0".repeat(16)}V126H0Z" fill="#8a4a35"/><rect x="246" y="158" width="148" height="112" rx="8" fill="#5a3426"/><rect x="256" y="168" width="128" height="96" fill="#ffd98a"/><path d="M272 196h26v18h-26zM346 192a14 14 0 0 1 28 0z" fill="#b9bfc6"/><rect x="236" y="262" width="168" height="12" rx="4" fill="#7a4b2a"/>`;
  const boxes = { cu: [1, 2, "Customers"], sv: [2, 2, "Service"], ca: [4, 2, "Carrier", "🚚"] };
  const wires = ["cu>sv", "sv>ca"];
  const worker = (d, x, y, c = "") => d.g("worker", x, y, `<path d="M-8 30v18M8 30v18" stroke="#ffd54a" stroke-width="9" stroke-linecap="round"/>${d.person("worker-p", 0, 0, { style: "curly", cloth: "#e2703a", skin: "#c58a5a", s: 0.48 })}`, { c });
  const copies = (d, id, n) => d.g(id, 244, 158, Array.from({ length: n }, (_, k) => { const i = n - k; return `<rect x="${-52 + i * 6}" y="${-24 - i * 7}" width="104" height="48" rx="10" fill="${k % 2 ? "#c9d8ec" : "#aebfda"}" stroke="#1f2f45" stroke-width="1.5"/>`; }).join(""), { c: "h" });
  const bub = (d, id, x, y, t = "My parcel?") => d.bubble(id, x, y, t, { fill: "#fff3c9" });
  const card = (d, inner) => d.g("card", 420, 86, `<rect x="-76" y="-32" width="152" height="68" rx="14" fill="#fffdf6" stroke="#0002" stroke-width="2"/><path d="M40 35l24 16l-2 -16Z" fill="#fffdf6"/>${inner}`, { c: "h" });
  const glass = (x) => `<path d="M${x} 340h22l-3 25h-16z" fill="#fff"/><path d="M${x + 2} 345h18l-1 7h-16z" fill="#a85f2c"/>`;

  // the middle line of the lesson is long: put it on two lines, so it stays easy to read
  const two = (d, html, a, b) => html.replace(/<text[^>]*>@@<\/text>/, d.text(0, -11, a, { size: 21, w: 700, fill: "#46586a" }) + d.text(0, 16, b, { size: 21, w: 700, fill: "#46586a" }));

  window.LabFilm.films["net-async-memory-war1"] = { title: "The waiter who stood and waited", cast: { ...T },
    scenes: [
      { name: "The restaurant", draw: (d) => `${resto()}${d.title("The waiter", "who stood and waited", 56)}${guest(d, "g1", 62, 0)}${guest(d, "g2", 156, 1, false)}${guest(d, "g3", 484, 2, false)}${guest(d, "g4", 578, 3)}${eatTable(109)}${eatTable(531)}${waiter(d, "w", 320, 388, 1.02)}${d.sign("q", 416, 180, "?", { size: 44, c: "h" })}`,
        lines: [ { say: "A full restaurant, and one waiter. He isn't lazy. So why does he stand still?", gap: 0.8, do: (s) => { s.show("q"); s.on("g1", "hop"); } } ] },
      { name: "The tea stall", draw: (d) => d.talk(d.stall(), STALL, { extra: d.kettle() }),
        lines: [
          { by: "raghunandan", say: "It was at a parcel company, on a Tuesday. For one colleague, the very first day." },
          { by: "jyotsna", say: "Oh! I hope it was a quiet one.", gap: 0.8, do: (s) => s.cam(250, 225, 1.1) } ] },
      { name: "Lunch time", draw: (d) => `${d.room("#e6eef0", "#c4d2d6")}${d.wallClock(70, 84, 12, 10, 1.3)}<rect x="160" y="66" width="320" height="220" rx="14" fill="#39434f"/><rect x="170" y="76" width="300" height="200" rx="6" fill="#20303f"/><path d="M296 286h48l10 30h-68z" fill="#aab4bf"/>${d.text(320, 104, "Where is it?", { size: 18, w: 700, fill: "#8fc1ff" })}<rect x="450" y="316" width="180" height="14" rx="4" fill="#a8743f"/><path d="M466 330v70M614 330v70" stroke="#a8743f" stroke-width="10"/><g transform="translate(540 316)"><rect x="-36" y="-36" width="72" height="36" rx="8" fill="#e5484d"/><rect x="-36" y="-36" width="72" height="12" rx="6" fill="#ff8a7a"/><path d="M-10 -36q10 -16 20 0" stroke="#8c2f22" stroke-width="5" fill="none"/></g>
        ${bub(d, "q1", 90, 160)}${bub(d, "q2", 90, 240)}${bub(d, "q3", 550, 130)}${bub(d, "q4", 550, 210)}${bub(d, "q5", 100, 320)}
        ${d.num("n", 320, 164, "14 seconds", "the slowest answers", { fill: "#ffe0d6" })}${d.g("cpu", 320, 244, `<rect x="-130" y="-20" width="260" height="30" rx="8" fill="#55687d"/><rect x="-130" y="-20" width="47" height="30" rx="8" fill="#a9ecc4"/>${d.text(20, 2, "Processor: 18% busy", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { say: "At lunch time, people ask where their parcels are. Four million questions an hour.", cap: "At lunch time, people ask where their parcels are. About 4 million questions an hour.", do: (s) => { s.show("q1", "q2", "q3", "q4", "q5"); s.send([[90, 160], [240, 180]], { t: "My parcel?" }); s.send([[550, 210], [400, 180]], { t: "My parcel?", wait: 400 }); } },
          { say: "The slowest answers now take fourteen seconds.", cap: "The slowest answers now take 14 seconds.", gap: 0.8, do: (s) => s.show("n") },
          { say: "But the processors are nearly asleep.", gap: 0.8, do: (s) => { s.show("cpu"); s.cam(320, 210, 1.04); } } ] },
      { name: "The parcel service", draw: (d) => d.system(boxes, wires, `${worker(d, 244, 228)}${bub(d, "w1", 80, 230)}${bub(d, "w2", 92, 280)}${bub(d, "w3", 104, 330)}${d.g("when", 92, 104, `<rect x="-40" y="-17" width="80" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 6, "When?", { size: 18, w: 800 })}`, { c: "h" })}${d.sign("c12", 396, 80, "12 copies", { fill: "#dfe8f5" })}${d.sign("c30", 396, 80, "30 copies", { fill: "#ffd54a" })}`, d.grid() + copies(d, "k12", 4) + copies(d, "k30", 10)),
        lines: [
          { say: "Each copy of the service starts with one worker, called a thread.", do: (s) => s.cam(244, 200, 1.4) },
          { say: "The worker takes a question, and asks the carrier.", do: (s) => { s.cam(); s.show("when"); s.move("when", 456, 0); s.send([[92, 158], [244, 158], [548, 158]], { t: "When?" }); } },
          { say: "The team makes thirty copies instead of twelve. Nothing gets better. So why?", cap: "The team makes 30 copies instead of 12. Nothing gets better. So why?", gap: 0.8, do: (s) => { s.hide("when"); s.show("k12", "c12"); s.show("k30", "c30"); s.hide("c12"); s.show("w1", "w2", "w3"); } } ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), STALL, { extra: d.kettle() + d.g("more", 0, 0, `<path d="M466 253Q470 290 469 345" stroke="#a85f2c" stroke-width="4" fill="none"/>` + glass(458), { c: "h" }) + card(d, `<rect x="4" y="-24" width="52" height="40" fill="#ffd98a" stroke="#7a4b2a" stroke-width="5"/><path d="M14 8a16 14 0 0 1 32 0z" fill="#b9bfc6"/>${waiter(d, "mini", -30, 30, 0.29)}`) }),
        lines: [
          { by: "jyotsna", say: "Then the machines are too weak. Let's take stronger ones!", do: (s) => s.cam(320, 230, 1.08) },
          { by: "phoolchand", say: "Too weak, and nearly asleep? My nephew had one waiter. He stood at the kitchen window until the food came.", gap: 0.8, do: (s) => { s.cam(390, 215, 1.08); s.show("card"); } },
          { by: "raghunandan", say: "And the other guests?", do: (s) => s.cam(250, 230, 1.08) },
          { by: "phoolchand", say: "They came to me, for tea.", gap: 0.8, do: (s) => { s.cam(390, 240, 1.1); s.hide("card"); s.move("kettle", -80, -40); s.show("more"); } } ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 27, "12:27, and answers take 14 seconds"),
        lines: [
          { say: "Now you. The workers stand and wait. What do you do first?", ask: [ { l: "A", t: "Take stronger processors" }, { l: "B", t: "Go back to the last version" }, { l: "C", t: "Restart all the copies" } ] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "They're nearly asleep already. Stronger ones would sleep too. B is better: go back to the last version, and then look for the cause.",
            B: { say: "Good choice! At twelve thirty-one, the old version is back, and the trouble ends.", cap: "Good choice! At 12:31, the old version is back, and the trouble ends." },
            C: "The new copies start with one worker each, and soon that one waits too. B is better: go back to the last version, and then look for the cause." } } ] },
      { name: "The cause", draw: (d) => `${resto()}${d.sign("car", 320, 112, "Carrier", { c: "", size: 24 })}${d.g("plate", 352, 252, `<ellipse rx="34" ry="8" fill="#fff"/><path d="M-22 -2a22 17 0 0 1 44 0z" fill="#c8612f"/><circle cx="-6" cy="-10" r="5" fill="#4f9a55"/>`, { c: "h" })}${waiter(d, "w", 228, 388)}${waiter(d, "w2", 100, 388, 0.94, "h")}${waiter(d, "w3", 448, 388, 0.94, "h")}${waiter(d, "w4", 566, 388, 0.94, "h")}${d.sign("stand", 470, 180, "Stand here!", { fill: "#fff3c9" })}${d.sign("test", 500, 236, ["Test:", "always ready"], { fill: "#dff5e3" })}${d.rule("Slow answers, quiet processor?", "Look for somebody who waits.")}`,
        lines: [
          { say: "Here's the cause. One line of the program said: stand here until the carrier answers.", gap: 0.8, do: (s) => s.show("stand") },
          { say: "More copies only brought more waiters who stood there.", do: (s) => { s.hide("stand"); s.show("w2", "w3", "w4"); } },
          { say: "In the tests, the food was always ready. So nobody saw it.", gap: 0.8, do: (s) => { s.hide("w2", "w3", "w4"); s.show("plate", "test"); s.cam(400, 240, 1.3); } },
          { say: "Slow answers, quiet processor? Look for somebody who waits.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } } ] },
      { name: "The repair", draw: (d) => d.system(boxes, wires, `${bub(d, "w1", 100, 300)}${bub(d, "w2", 244, 300)}${bub(d, "w3", 388, 300)}${worker(d, 244, 222)}${[100, 244, 388].map((x, k) => d.g("ok" + k, x + 72, 300, `<circle r="13" fill="#35c46a"/><path d="M-6 0l4 5l8 -10" stroke="#fff" stroke-width="3.5" fill="none"/>`, { c: "h" })).join("")}${d.g("ans", 548, 104, `<rect x="-44" y="-17" width="88" height="34" rx="9" fill="#a9ecc4"/>${d.text(0, 6, "answer", { size: 18, w: 800 })}`, { c: "h" })}${d.sign("queue", 400, 228, "In the queue: ...", { fill: "#fff3c9" })}`)
          + d.g("les", 0, 0, two(d, d.lesson("Told at the tea stall", "Waiting isn't the same as working.", "@@", "And measure the queue.", waiter(d, "lw", 96, 318, 1.05, "", `<g transform="translate(-58 -92)"><ellipse rx="26" ry="6" fill="#fff" stroke="#9fb3c4" stroke-width="2"/><path d="M-16 -2a16 13 0 0 1 32 0z" fill="#c8612f"/></g>`) + d.g("shoes", 96, 318, `<path d="M-28 1h24M6 1h24" stroke="#e5484d" stroke-width="13" stroke-linecap="round"/><path d="M-24 -2h10M10 -2h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M-42 -10h-14M-42 2h-20" stroke="#8a6a3a" stroke-width="3" stroke-linecap="round"/>`, { c: "h" })), "Don't stand at the window.", "Take the next order."), { c: "h" }),
        lines: [
          { say: "Now the worker asks, and helps others until the answer comes. That's called async.", do: (s) => { s.move("worker", -110, 14); s.show("ok0", "ok1", "ok2", "ans"); s.move("ans", -304, 0); s.send([[548, 158], [244, 158]], { t: "answer", fill: "#a9ecc4" }); } },
          { say: "And a screen shows how many questions are in the queue.", do: (s) => { s.hide("ans"); s.show("queue"); } },
          { by: "raghunandan", say: "Waiting isn't the same as working.", gap: 0.8, do: (s) => { s.hide("cu", "sv", "ca", "queue", "worker", "w1", "w2", "w3", "ok0", "ok1", "ok2"); s.show("les", "l1"); } },
          { say: "Don't stand at the window. Take the next order.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "My nephew's waiter runs now. He needed new shoes.", gap: 0.8, do: (s) => { s.show("l3", "shoes"); s.move("lw", 14, 0); s.move("shoes", 14, 0); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam(320, 200, 1.04) } ] },
    ] };
})();
