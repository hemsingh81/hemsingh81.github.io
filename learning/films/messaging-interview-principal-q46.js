/* The interview film messaging-interview-principal-q46: one full sink, and every tap is shut */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const dec = (d, h, m, t) => d.stopwatch(h, m, t);
  const tap = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M14 30V6Q14 -6 2 -6H-14Q-22 -6 -22 4V10" fill="none" stroke="#c99a3a" stroke-width="9" stroke-linecap="round"/><path d="M2 -8V-20M-10 -22H14" stroke="#a87c24" stroke-width="6" stroke-linecap="round"/></g>`;
  const basin = (x, y, full) => `<g transform="translate(${x} ${y})">${full ? `<path d="M-52 -2Q-30 -14 0 -8Q30 -16 52 -2Z" fill="#5fb4e0"/><path d="M-50 0q-8 16 -3 34M50 0q9 14 4 30" stroke="#5fb4e0" stroke-width="5" fill="none" stroke-linecap="round"/>` : ""}<path d="M-54 -2H54L42 28H-42Z" fill="#f4f7fb" stroke="#8fa3b8" stroke-width="3"/>${full ? `<path d="M-48 2H48L40 22H-40Z" fill="#5fb4e0"/>` : ""}<path d="M0 28V40" stroke="#8fa3b8" stroke-width="10"/></g>`;
  const flat = (d, x, y, k, full, stream) => `<g transform="translate(${x} ${y})"><rect width="250" height="136" fill="${["#ffe6b8", "#f6d3c0", "#dbe9d2", "#e9dcf0"][k]}" stroke="#8a5a35" stroke-width="5"/><rect x="100" y="14" width="44" height="36" fill="#ffd98a" stroke="#8a5a35" stroke-width="3"/></g>${full ? "" : d.person("f" + k, x + 60, y + 94, { s: 0.56, style: ["bun", "short", "plait"][k], cloth: ["#3f74a8", "#d08a3e", "#4f7a55"][k], skin: "#b97a4b" })}${tap(x + 184, y + 58)}${stream ? d.g("st" + k, x + 162, y + 70, `<path d="M0 0V26" stroke="#5fb4e0" stroke-width="7" stroke-linecap="round"/>`) : ""}${basin(x + 162, y + 95, full)}`;
  const house = (d, stream = false) => `${d.room("#f3d2a8", "#cfa276", { sky: "" })}<path d="M50 112L320 92L590 112Z" fill="#b8694a"/>${flat(d, 70, 112, 0, false, stream)}${flat(d, 320, 112, 1, false, stream)}${flat(d, 70, 248, 2, false, stream)}${flat(d, 320, 248, 3, true, stream)}`;
  const handle = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-30 10H30" stroke="#a87c24" stroke-width="10" stroke-linecap="round"/><path d="M0 10V-22M-22 -24H22" stroke="#c99a3a" stroke-width="10" stroke-linecap="round"/><circle cx="-24" cy="-24" r="8" fill="#e6c15a"/><circle cx="24" cy="-24" r="8" fill="#e6c15a"/>`, { s });
  const mail = (x, y, fill = "#fffdf6") => `<g transform="translate(${x} ${y})"><rect x="-10" y="-7" width="20" height="14" rx="2" fill="${fill}"/><path d="M-10 -6L0 2L10 -6" stroke="#8793a0" stroke-width="1.5" fill="none"/></g>`;
  const ask = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="22" fill="#fff"/>${d.text(0, 10, "?", { size: 30, w: 800, fill: "#46586a" })}`, { c });
  const parcelBox = (x, y, w = 56, h = 40) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#c48d4c"/><path d="M${x + w / 2 - 6} ${y}h12v${h / 2}h-12z" fill="#e7cc92"/>`;
  const shelves = `<g>${[0, 1].map((r) => `<path d="M12 ${120 + r * 80}H196" stroke="#6d5137" stroke-width="8"/>${parcelBox(22, 76 + r * 80)}${parcelBox(86, 86 + r * 80, 44, 30)}${parcelBox(138, 72 + r * 80, 48, 44)}`).join("")}</g>`;
  const boxes = (ch) => { const x = ch ? 1.75 : 1, m = ch ? 2.9 : 2.5; return { orders: [x, 1, "Orders", "🛒", ch ? {} : { c: "h" }], labels: [x, 2, "Labels", "🏷️", ch ? {} : { c: "h" }], scan: [x, 3, "Scanners", "📟", ch ? {} : { c: "h" }], msg: [m, 2, "Messages", "", ch ? {} : { c: "h" }], wh: [4, 2, "Warehouse", "", ch ? {} : { c: "h" }] }; };
  const LINES = ["orders>msg", "labels>msg", "scan>msg", "msg>wh"];
  const gate = (d, id, x, y) => d.g(id, x, y, `<rect x="-5" y="-22" width="10" height="44" rx="3" fill="#fffdf6"/><path d="M-5 -10l10 -8M-5 6l10 -8M-5 22l10 -8" stroke="#e5484d" stroke-width="5"/>`, { c: "h" });

  window.LabFilm.films["messaging-interview-principal-q46"] = { title: "One full sink, and every tap is shut", cast: { ...T },
    scenes: [
      { name: "The house", draw: (d) => `${house(d)}${d.title("One full sink,", "and every tap is shut", 40).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#8a3a16")}${ask(d, "q0", 180, 160)}${ask(d, "q1", 430, 160)}${ask(d, "q2", 180, 296)}<ellipse data-id="ring" class="h" cx="482" cy="345" rx="78" ry="42" fill="none" stroke="#e5484d" stroke-width="5"/>`,
        lines: [
          { say: "One sink is full. And in the whole house, no tap gives water.", gap: 0.8, do: (s) => { s.show("q0", "q1", "q2", "ring"); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${handle(d, "handle", 440, 352)}${d.sign("stand", 320, 58, "All senders stand still", { size: 24 })}`),
        lines: [
          { by: "madhavi", say: "It's a very busy shopping evening. Every program that sends messages stands still.", gap: 0.4, do: (s) => { s.cam(290, 200, 1.08); s.show("stand"); } },
          { by: "madhavi", say: "Walk me through it, please. What do you do?", gap: 0.8, do: (s) => { s.hide("stand"); s.cam(); s.on("handle", "hop"); } },
          { by: "tanay", say: "That's like our house on Sunday. I even brought the tap!", gap: 0.8, do: (s) => { s.off("handle", "hop"); s.move("handle", -8, -90, 1.2); s.cam(420, 230, 1.3); } },
        ] },
      { name: "The warehouse", draw: (d) => `${d.room("#eadbc4", "#c2a785", { sky: "#f6b77c" })}${shelves}${d.wallClock(428, 172, 7, 12, 1.1)}${d.who("chitralekha", 270, 258, 1.15)}${d.table(316)}<g transform="translate(420 300)"><rect x="-56" y="-50" width="112" height="70" rx="10" fill="#4d5661"/><rect x="-36" y="-64" width="72" height="18" rx="4" fill="#39434f"/><rect x="-32" y="-14" width="64" height="9" rx="3" fill="#1d252e"/></g>${d.g("wait", 550, 316, `${parcelBox(-42, -46, 84, 56)}`)}${d.g("label", 420, 318, `<rect x="-32" y="-12" width="64" height="44" rx="3" fill="#fff"/><path d="M-22 0h44M-22 10h30M-22 20h38" stroke="#39434f" stroke-width="3"/>`, { c: "h" })}${d.g("ph", 140, 270, d.phone("p", 0, 0, `${d.text(0, -30, "Health", { size: 19 })}${d.text(0, -6, "check:", { size: 19 })}<circle cy="24" r="11" fill="#35c46a"/>${d.text(0, 60, "green", { size: 19, w: 800, fill: "#1f7a45" })}`, { s: 1 }), { c: "h" })}`,
        lines: [
          { say: "In the warehouse, it's suddenly quiet. No new orders, no labels.", gap: 0.4, do: (s) => { s.cam(440, 260, 1.45); } },
          { by: "chitralekha", say: "Every sender waits. But the message system tells me: I'm healthy!", gap: 0.8, do: (s) => { s.show("ph"); s.cam(240, 230, 1.25); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system(boxes(false), LINES, `${[0, 1, 2].map((k) => d.g("qu" + k, 320, 222 + k * 24, `<rect x="-52" y="-11" width="104" height="22" rx="6" fill="#ffffff22"/>${mail(-30, 0)}${mail(0, 0)}${mail(30, 0)}`, { c: "h" })).join("")}${d.sign("why", 320, 342, "Why can nobody send?", { fill: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Orders, labels and scanners send messages. A message system keeps them in queues.", gap: 0.4, do: (s) => { s.show("orders", "labels", "scan", "msg"); s.go("orders", "msg", { t: "order", wait: 1200 }); s.show("qu0", "qu1", "qu2"); } },
          { say: "On the other side, the warehouse reads them. And reading still works!", gap: 0.8, do: (s) => { s.show("wh"); s.go("msg", "wh", { t: "order", wait: 700 }); } },
          { say: "So nothing is broken. Then why can nobody send?", gap: 0.8, do: (s) => { s.on("orders-msg", "dead"); s.on("labels-msg", "dead"); s.on("scan-msg", "dead"); s.show("why"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => interview(d, `${handle(d, "handle", 384, 262, 1.2)}${d.g("full", 320, 70, `<rect x="-86" y="-50" width="172" height="102" rx="22" fill="#fff"/>${basin(0, 0, true)}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd restart everything, and hope!", gap: 0.8, do: (s) => { s.cam(420, 240, 1.3); s.on("handle", "shake"); } },
          { by: "madhavi", say: "And if it isn't broken?", gap: 0.8, do: (s) => { s.off("handle", "shake"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "Then somebody shut the taps on purpose. So, where's the full sink?", gap: 0.8, do: (s) => { s.cam(); s.move("handle", 8, 90, 0.85); s.show("full"); } },
        ] },
      { name: "You decide", draw: (d) => dec(d, 19, 12, "19:12, and the shop is full of people"),
        lines: [
          { say: "Now you. The system is healthy, but nobody can send. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Restart the whole message system" },
            { l: "B", t: "Find the biggest queue, and give it more readers" },
            { l: "C", t: "Raise the memory limit, and leave it like that" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It isn't broken, so a restart doesn't repair the cause. B is better: find the full queue, and empty it.",
            B: "Good choice! The queue gets shorter, and memory is free again. Then all the others can send.",
            C: "It helps for a short time. But later, the whole system can run out of memory. B is better: find the full queue, and empty it." } },
        ] },
      { name: "The cause", draw: (d) => `${house(d, true)}<path d="M32 400V66H470V112" fill="none" stroke="#7f8b97" stroke-width="16" stroke-linejoin="round"/>${d.g("v1", 190, 66, `<circle r="28" fill="none" stroke="#c0452f" stroke-width="9"/><path d="M-28 0H28M0 -28V28" stroke="#c0452f" stroke-width="7"/>`)}${d.g("v2", 190, 66, `<circle r="28" fill="none" stroke="#c0452f" stroke-width="9"/><path d="M-20 -20L20 20M20 -20L-20 20" stroke="#c0452f" stroke-width="7"/>`, { c: "h" })}<rect x="470" y="378" width="24" height="14" rx="3" fill="#7a4b2a"/>${d.num("n", 350, 300, "12 million", "messages in one queue")}${d.sign("zero", 380, 372, "Readers: 0", { fill: "#ffd54a", size: 22 })}${d.rule("A full sink may shut its own tap.", "Never all the others.")}`,
        lines: [
          { say: "When memory goes over its limit, the system protects itself. It stops every sender, not only one.", gap: 0.4, do: (s) => { s.hide("v1"); s.show("v2"); s.hide("st0", "st1", "st2", "st3"); } },
          { say: "And the full sink? The scanners' queue, with twelve million messages.", cap: "And the full sink? The scanners' queue, with 12 million messages.", gap: 0.4, do: (s) => { s.cam(430, 300, 1.45); s.show("n"); } },
          { say: "Its readers were set to zero, by mistake, in an earlier change.", gap: 0.4, do: (s) => { s.hide("n"); s.show("zero"); } },
          { say: "A full sink may shut its own tap. Never all the others.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(true), LINES, `${d.who("chitralekha", 62, 290, 0.85)}${d.g("qlab", 0, 0, `${d.text(300, 372, "Scanners' queue", { size: 18, fill: "#fff" })}`)}${Array.from({ length: 13 }, (_, k) => d.g("m" + k, 232 + k * 29, 330, mail(0, 0, k ? "#fffdf6" : "#ffd54a"), { s: 1.25 })).join("")}${d.g("readers", 548, 214, `${[-36, 0, 36].map((x) => `<g transform="translate(${x} 0)"><circle cy="-8" r="9" fill="#ffd98a"/><path d="M-14 18Q0 -6 14 18Z" fill="#7df0a8"/></g>`).join("")}`, { c: "h" })}${d.g("out", 548, 268, `<rect x="-46" y="-42" width="92" height="30" rx="7" fill="#8793a0"/><rect x="-30" y="-20" width="60" height="6" fill="#1d252e"/><rect x="-34" y="-20" width="68" height="44" rx="4" fill="#fff"/><path d="M-22 -8h44M-22 2h28M-22 12h36" stroke="#39434f" stroke-width="3"/>`, { c: "h" })}${gate(d, "g1", 298, 100)}${gate(d, "g2", 294, 158)}${gate(d, "g3", 298, 216)}${d.g("no", 298, 270, `<rect x="-30" y="-18" width="60" height="36" rx="9" fill="#ffd54a"/>${d.text(0, 7, "No", { size: 22, w: 800 })}`, { c: "h" })}${d.then("Before: all senders stop", "Now: only one", 370)}${d.g("save", 206, 300, `<rect x="-44" y="-24" width="88" height="48" rx="8" fill="#c48d4c"/>${mail(-16, 0)}${mail(14, 0)}`, { c: "h" })}${d.sign("price", 420, 362, "The price: save and try later", { fill: "#ffd54a", size: 19 })}${d.g("bell", 450, 56, `<path d="M-18 8Q-14 -24 0 -24Q14 -24 18 8Z" fill="#f1cf6a"/><path d="M-22 8H22" stroke="#c99a3a" stroke-width="6" stroke-linecap="round"/><circle cy="17" r="6" fill="#c99a3a"/>`, { c: "h" })}${d.sign("alarm", 552, 56, "Sender stopped", { size: 16 })}`),
        lines: [
          { by: "chitralekha", say: "The readers are back. Look, the queue gets shorter, and the printer prints!", gap: 0.4, do: (s) => { s.show("readers"); s.hide("m12", "m11", "m10", "m9", "m8", "m7", "m6", "m5", "m4", "m3"); s.show("out"); } },
          { say: "Then every queue gets its own limit. When it's full, it says no.", gap: 0.4, do: (s) => { s.hide("m0", "m1", "m2", "qlab", "out", "readers"); s.show("g1", "g2", "g3"); s.send([[206, 246], [292, 218]], { t: "scan", stop: true }); s.show("no"); } },
          { say: "Before, one full queue stopped everybody. Now it stops only its own sender.", gap: 0.4, do: (s) => { s.hide("no"); s.show("before", "after"); s.on("scan-msg", "dead"); } },
          { say: "The price: this sender must hear the no, save its message, and try later.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("save", "price"); } },
          { say: "And a new alarm tells her when a sender is stopped.", gap: 0.4, do: (s) => { s.hide("price"); s.show("bell", "alarm"); s.on("bell", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Healthy isn't the same as working.", "Watch the work!"], "Empty the full queue. Then limit each one.", "One sink, one tap", `${tap(130, 190, 2)}${d.g("water", 86, 214, `<path d="M0 0V80" stroke="#5fb4e0" stroke-width="12" stroke-linecap="round"/>`, { c: "h" })}${basin(100, 284, false)}`),
        lines: [
          { by: "tanay", say: "Healthy doesn't mean that the work is moving. Watch the work!", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Empty the full queue first. Then give every queue its own limit.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And in the house, everybody has water again. Only one tap waits.", gap: 0.8, do: (s) => { s.show("l3", "water"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.03); } },
        ] },
    ] };
})();
