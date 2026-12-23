/* The film of question 401 (Software Architect, part 9): the kitchen full of waiters */
(() => {
  const T = window.LabFilm.team;

  // The interview room: the same in every interview film
  const plant = `<g transform="translate(62 326)"><path d="M0 -50C-40 -70 -40 -112 -30 -130C-10 -112 -2 -84 0 -50ZM0 -50C40 -66 44 -104 34 -122C14 -108 2 -82 0 -50ZM0 -50C-12 -90 -4 -130 4 -148C16 -120 12 -84 0 -50Z" fill="#4f8a5b"/><path d="M-24 -54H24L18 0H-18Z" fill="#b8694a"/><rect x="-27" y="-58" width="54" height="10" rx="4" fill="#cf7c58"/></g>`;
  const inter = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(250, 368)}${extra}`;

  const spoon = (d, x, y, s = 1) => d.g("spoon", x, y, `<g transform="rotate(16)"><path d="M0 -20V44" stroke="#8d99a6" stroke-width="10" stroke-linecap="round"/><ellipse cy="-40" rx="18" ry="26" fill="#cdd6de" stroke="#8d99a6" stroke-width="3"/><ellipse cx="-5" cy="-48" rx="5" ry="10" fill="#fff9"/></g>`, { s });

  const soup = (d, x, y) => d.g("soup", x, y, `<path d="M-18 -44q-12 -14 0 -26t0 -24M8 -44q-12 -14 0 -26t0 -24M34 -44q-12 -14 0 -26" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-52 -34H52C50 2 26 14 0 14C-26 14 -50 2 -52 -34Z" fill="#fdf8ee" stroke="#b9a98c" stroke-width="3"/><ellipse cy="-34" rx="52" ry="11" fill="#e8913d" stroke="#b9a98c" stroke-width="3"/>`);
  const WAIT = [{ style: "side", hair: "#1f1b1a", skin: "#b97a4b", moustache: "#1f1b1a" }, { style: "short", hair: "#2a211e", skin: "#a9713f" }, { style: "curly", hair: "#1d1716", skin: "#c08a5a" }, { style: "old", hair: "#9a948d", skin: "#b57748", moustache: "#9a948d" }];
  const waiter = (d, k, x, y) => d.g("w" + k, x, y, `${d.person("wp" + k, 0, 0, { ...WAIT[k], cloth: "#f6f4ee", trim: "#cfc9bd" })}<path d="M-46 70L-36 -2L-12 6L-4 70ZM46 70L36 -2L12 6L4 70Z" fill="#33333d"/><path d="M-9 2l9 6l9 -6v14l-9 -6l-9 6Z" fill="#8a2f3c"/><rect x="36" y="24" width="24" height="40" rx="3" fill="#8fc1e0"/>`, { s: 0.6 });
  const lamp = `<path d="M285 0V0" /><path d="M285 0V18" stroke="#6a5340" stroke-width="3"/><path d="M258 38q27 -36 54 0z" fill="#c98a4a"/><ellipse cx="285" cy="40" rx="16" ry="6" fill="#fff0b8"/>`;
  const stove = `<rect x="28" y="262" width="150" height="90" rx="8" fill="#5c6774"/><g fill="#d9dfe5"><circle cx="54" cy="290" r="7"/><circle cx="82" cy="290" r="7"/></g><path d="M52 188H154V250Q154 262 140 262H66Q52 262 52 250Z" fill="#8d99a6"/><rect x="44" y="180" width="118" height="14" rx="6" fill="#a9b4bf"/><path d="M42 210h10M154 210h10" stroke="#8d99a6" stroke-width="8" stroke-linecap="round"/>`;
  const kitchen = (d, left) => `<rect width="640" height="400" fill="#efe2c9"/><g stroke="#e0cfae" stroke-width="2">${Array.from({ length: 5 }, (_, k) => `<path d="M0 ${60 + k * 56}H640"/>`).join("")}${Array.from({ length: 11 }, (_, k) => `<path d="M${40 + k * 60} 0V330"/>`).join("")}</g><path d="M0 340H640V400H0Z" fill="#b98a62"/>${lamp}${left}
    <rect x="200" y="290" width="170" height="70" fill="#a8743f"/><rect x="190" y="278" width="190" height="16" rx="5" fill="#c99a62"/>${soup(d, 285, 264)}
    ${[0, 1, 2, 3].map((k) => waiter(d, k, 412 + k * 58, 276)).join("")}`;
  const guests = (d) => `<rect x="22" y="142" width="156" height="198" rx="6" fill="#7a4b2a"/><rect x="32" y="152" width="136" height="188" fill="#c9dbe6"/>${d.person("h1", 66, 262, { style: "bun", hair: "#2a211e", cloth: "#c96f4a", skin: "#b97a4b", s: 0.5 })}${d.person("h2", 134, 262, { style: "side", hair: "#1f1b1a", cloth: "#4f7a9a", skin: "#a9713f", s: 0.5 })}<rect x="40" y="290" width="120" height="12" rx="4" fill="#fdf8ee"/><path d="M100 302V340" stroke="#8a5a35" stroke-width="9"/><g fill="#fff" stroke="#9fb3c4" stroke-width="2"><ellipse cx="70" cy="288" rx="18" ry="5"/><ellipse cx="132" cy="288" rx="18" ry="5"/></g>`;

  const fig = (d, id, x, y, c = "", col = "#4f9a8a") => d.g(id, x, y, `<circle cy="-18" r="10" fill="#b97a4b"/><path d="M-9 -23q9 -12 18 0z" fill="#2a211e"/><path d="M-15 24q0 -32 15 -32t15 32z" fill="${col}"/>`, { c });
  const paper = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-13" y="-17" width="26" height="34" rx="3" fill="#ffd95e" stroke="#8a6a1f" stroke-width="2"/><path d="M-7 -7h14M-7 1h14M-7 9h9" stroke="#8a6a1f" stroke-width="2.5"/>`, { c });
  const shelf = (d, x) => `<rect x="${x - 112}" y="222" width="224" height="106" rx="10" fill="#ffffff1f" stroke="#8fabcf" stroke-width="3"/>${d.text(x, 318, "Workers", { size: 20, w: 800, fill: "#fff" })}`;
  const boxes = (h) => ({ buyer: [1, 2, "Buyer", "", { c: h }], check: [2, 2, "Checkout", "", { c: h }], prices: [4, 2, "Prices", "", { c: h }] });
  const links = ["buyer>check", "check>prices"];
  const phone = (d, k, x, y) => d.phone("ph" + k, x, y, d.text(0, 10, "Buy", { size: 40, w: 800 }), { s: 0.45, c: "h" });

  window.LabFilm.films["sa-m09-q401"] = { title: "The kitchen full of waiters", cast: { ...T },
    scenes: [
      { name: "The warm kitchen", draw: (d) => `${kitchen(d, stove)}<rect x="130" y="50" width="380" height="112" rx="16" fill="#3a2e4ce6"/>${d.title("The kitchen", "full of waiters", 96)}`,
        lines: [
          { say: "The soup is ready. All the waiters are here. And nobody outside gets any soup.", gap: 0.8, do: (s) => { [0, 1, 2, 3].forEach((k) => s.move("w" + k, -12, 0, 1)); s.cam(330, 215, 1.06); } },
        ] },
      { name: "The question", draw: (d) => inter(d, `${spoon(d, 488, 282)}${d.sign("slow", 320, 66, ["Very slow,", "and not busy"], { fill: "#fff3c4", size: 24 })}`),
        lines: [
          { say: "Tanay has an interview today. By mistake, he brought his lunch spoon.", gap: 0.8, do: (s) => { s.cam(470, 240, 1.5); s.move("spoon", 4, -10, 1.1); } },
          { by: "madhavi", say: "When ticket sales start, a checkout gets very slow. But its processors have little to do. Why?", gap: 0.8, do: (s) => { s.cam(); s.show("slow"); } },
        ] },
      { name: "The sale starts", draw: (d) => `${d.room("#e6e0d2", "#c9bba0")}<rect x="22" y="40" width="130" height="110" rx="6" fill="#d2654f"/>${d.text(87, 90, "Tickets", { size: 24, w: 800, fill: "#fff" })}${d.text(87, 122, "today", { size: 24, w: 800, fill: "#fff" })}
          ${d.who("chitralekha", 290, 262, 1.1)}${d.table()}${d.laptop("lap", 140, 300, `<rect x="-70" y="-34" width="140" height="56" rx="8" fill="#ffd95e"/><path d="M-50 -16h100M-50 4h70" stroke="#8a6a1f" stroke-width="7"/>`, { s: 0.65 })}
          ${[190, 248, 372, 434].map((x, k) => phone(d, k, x, 80)).join("")}
          ${d.g("bars", 0, 0, `<rect x="166" y="8" width="318" height="138" rx="12" fill="#fffdf6"/>${d.bars("b2", 182, 34, 260, [["Before", 1, "180 ms", "#8fc1ff"], ["Sale", 40, "40 s", "#ffb09c"]], { c: "", ink: "#22303c" })}`, { c: "h" })}
          ${d.num("cpu", 516, 214, "25%", "processor use")}
          ${d.node("c1", 100, 196, "Checkout", { c: "h" })}${d.node("c2", 500, 290, "Checkout", { c: "h" })}${d.node("c3", 500, 224, "Checkout", { c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "The sale starts, and everybody wants a ticket.", gap: 0.5, do: (s) => s.show("ph0", "ph1", "ph2", "ph3") },
          { by: "chitralekha", say: "Our slowest orders took a hundred and eighty milliseconds. Now it's forty seconds!", cap: "Our slowest orders took 180 milliseconds. Now it's 40 seconds!", gap: 0.8, do: (s) => { s.hide("ph0", "ph1", "ph2", "ph3"); s.show("bars"); } },
          { by: "chitralekha", say: "And the processors? Twenty-five percent. They could read a book.", cap: "And the processors? 25%. They could read a book.", gap: 0.8, do: (s) => s.show("cpu") },
          { say: "She adds more copies of the service. It hardly helps.", gap: 0.6, do: (s) => { s.hide("cpu"); s.show("c1", "c2", "c3"); } },
        ] },
      { name: "How the checkout works", draw: (d) => d.system(boxes("h"), links, `${shelf(d, 244)}${fig(d, "f1", 208, 268)}${fig(d, "f2", 280, 268)}${paper(d, "p1", 232, 280)}
          ${d.sign("ok", 320, 104, "✓", { fill: "#cdeed4", size: 28 })}${d.sign("why", 244, 98, "?", { fill: "#fff3c4", size: 32 })}
          ${[0, 1, 2, 3].map((k) => paper(d, "o" + k, 108 - k * 26, 224)).join("")}
          ${d.num("forty", 480, 290, "40 s", "waiting")}`),
        lines: [
          { say: "An order comes in. A worker takes it. Programmers call this worker a thread.", gap: 0.4, do: (s) => { s.show("buyer", "check", "p1"); s.go("buyer", "check", { t: "order" }); } },
          { say: "The worker asks another service for the price.", gap: 0.4, do: (s) => { s.show("prices"); s.go("check", "prices", { t: "price?" }); } },
          { say: "The price comes back in its usual time.", gap: 0.5, do: (s) => { s.show("ok"); s.go("prices", "check", { t: "price", fill: "#9fe0ae" }); } },
          { say: "The prices are quick, and the processors are free. So where do forty seconds go?", cap: "The prices are quick, and the processors are free. So where do 40 seconds go?", gap: 1, do: (s) => { s.hide("ok"); s.show("why", "o0", "o1", "o2", "o3", "forty"); } },
        ] },
      { name: "First ideas", draw: (d) => inter(d, `${spoon(d, 488, 282)}
          ${d.g("mini", 320, 50, `<rect x="-124" y="-46" width="248" height="92" rx="12" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${fig(d, "m1", -92, 6)}${fig(d, "m2", -56, 6)}${[0, 1, 2, 3, 4].map((k) => paper(d, "mq" + k, -10 + k * 29, 4, "")).join("")}`, { c: "h" })}
          ${d.sign("do", 320, 62, "What do the workers do?", { fill: "#fff3c4", size: 22 })}`),
        lines: [
          { by: "tanay", say: "We need more machines! Many more!", gap: 0.4, do: (s) => { s.cam(460, 210, 1.35); s.move("spoon", 34, -80, 1.1); } },
          { by: "madhavi", say: "A new one may start with only two workers. And it gets its share of the crowd.", cap: "A new one may start with only 2 workers. And it gets its share of the crowd.", gap: 0.8, do: (s) => { s.cam(); s.move("spoon", 0, 0); s.show("mini"); } },
          { by: "tanay", say: "So it gets stuck, too. The machine isn't tired. Then what do the workers do?", gap: 0.8, do: (s) => { s.hide("mini"); s.cam(450, 220, 1.4); s.move("spoon", -28, -54); } },
          { by: "madhavi", say: "Yes. What does a worker do until the price comes?", gap: 0.8, do: (s) => { s.cam(); s.show("do"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 15, "12:15, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. The next big sale is coming. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Let a worker help others while the price is on its way" },
            { l: "B", t: "Start with many more workers, 200 for example" },
            { l: "C", t: "Add copies of the service when the processors are busy" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! No worker stands still. When the price comes, any free worker finishes the order.",
            B: "That helps today. But they all stand and wait again. A is better: let them help others meanwhile.",
            C: { say: "But at twenty-five percent, that rule never starts. A is better: let the workers help others meanwhile.", cap: "But at 25%, that rule never starts. A is better: let the workers help others meanwhile." } } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d, guests(d))}${d.bubble("im", 470, 172, "I'm waiting!", { w: 134, fill: "#fff" })}
          ${d.rule("Don't stand and wait.", "Help others, until it's ready.")}`,
        lines: [
          { say: "Every waiter asks for a dish, and then stands there until it comes.", gap: 0.5, do: (s) => s.cam(490, 260, 1.55) },
          { say: "Now one soup is ready. But a free waiter must bring it out. And nobody is free.", gap: 0.8, do: (s) => { s.cam(320, 215, 1.04); s.show("im"); } },
          { say: "Don't stand and wait. Help others, until it's ready.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(""), links, `${d.who("chitralekha", 80, 322, 0.8)}${shelf(d, 300)}
          ${fig(d, "f1", 228, 268)}${fig(d, "f2", 272, 268)}${fig(d, "f3", 316, 268, "h")}${fig(d, "f4", 360, 268, "h")}${paper(d, "p1", 244, 284, "")}${paper(d, "p2", 288, 284)}
          ${d.sign("now", 492, 262, "Only for now", { fill: "#fffdf6", size: 21 })}
          ${d.sign("as", 244, 98, "async", { fill: "#cdeed4", size: 24 })}
          ${d.then("40 seconds of silence", "A quick answer", 368)}
          ${d.sign("price", 320, 364, "The price: change every layer", { fill: "#22303c", ink: "#ffd1a8", size: 22 })}`),
        lines: [
          { by: "chitralekha", say: "Today, I start with more workers. It only helps for a while.", gap: 0.5, do: (s) => s.show("f3", "f4", "now") },
          { by: "chitralekha", say: "Then we change the code. It waits for the price, but it holds no worker.", gap: 0.6, do: (s) => { s.hide("now"); s.show("as", "p2"); s.move("p1", 80, -126); s.go("check", "prices", { t: "price?" }); } },
          { say: "And too many orders at once get a quick, honest no.", gap: 0.6, do: (s) => { s.hide("chitralekha"); s.show("before", "after"); s.go("check", "buyer", { t: "no", fill: "#ffc1b8" }); } },
          { say: "The price: every part of the code that asks for prices must change.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "They all stood and waited.", "Help others meanwhile.", "Never hold a worker while you wait.", `
          <rect x="44" y="138" width="126" height="30" fill="#a8743f"/><rect x="34" y="130" width="146" height="12" rx="4" fill="#c99a62"/><g transform="translate(107 119) scale(0.72)">${soup(d, 0, 0)}</g>
          ${d.who("madhavi", 66, 266, 0.68)}${d.who("tanay", 146, 266, 0.68)}${spoon(d, 176, 290, 0.55)}
          ${d.sign("queue", 100, 345, "Watch the queue", { fill: "#fffdf6", size: 17 })}`),
        lines: [
          { by: "tanay", say: "The processors were free, because all workers stood and waited.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So never hold a worker while you wait. And watch the queue, not only the processor.", gap: 0.6, do: (s) => s.show("l3", "queue") },
          { by: "madhavi", say: "And what about your lunch?", gap: 0.8, do: (s) => { s.hide("queue"); s.move("spoon", -4, -6, 0.65); } },
          { by: "tanay", say: "The soup needs ten minutes. I'll answer one more question meanwhile!", gap: 0.8, do: (s) => { s.show("l2"); s.move("spoon", 6, -66, 0.65); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.move("spoon", 0, 0, 0.55) },
        ] },
    ] };
})();
