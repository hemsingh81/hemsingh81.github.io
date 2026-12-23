/* The interview film llmops-interview-tier3-q53: the taxi meter that ran all weekend */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  // The taxi, centre of the car body at 0,0; the meter stands on the roof
  const cab = (inner = "") => `<path d="M-92 -20L-64 -72H58L96 -20Z" fill="#f2c33f"/><path d="M-72 -24L-54 -62H-6V-24ZM6 -24V-62H48L74 -24Z" fill="#cfe4ee"/><rect x="-160" y="-24" width="320" height="62" rx="24" fill="#f2c33f"/><path d="M-150 8H150" stroke="#3b3a36" stroke-width="7" stroke-dasharray="12 12"/>${[-98, 98].map((x) => `<circle cx="${x}" cy="40" r="30" fill="#2b2d33"/><circle cx="${x}" cy="40" r="13" fill="#aab4bf"/>`).join("")}${inner}`;
  const meter = (d, n, id = "", c = "") => d.g(id, 0, -100, `<rect x="-66" y="-28" width="132" height="54" rx="10" fill="#2b2d33"/><path d="M0 28v4" stroke="#2b2d33" stroke-width="12"/>${d.text(0, 9, n, { size: 28, w: 800, fill: "#ffd54a" })}`, { c });
  const toy = (d, id, x, y, s = 0.3) => d.g(id, x, y, `<g transform="scale(${s})">${cab(`<rect x="-30" y="-100" width="60" height="28" rx="6" fill="#2b2d33"/>`)}</g>`);
  const house = `<rect x="110" y="182" width="420" height="142" fill="#e6c9a8"/><path d="M88 186L150 138H490L552 186Z" fill="#a0584a"/>${[134, 430].map((x) => `<rect x="${x}" y="208" width="70" height="62" rx="4" fill="#6b4a36"/><path d="M${x + 6} 214h29v50h-29zM${x + 37} 214h27v50h-27z" fill="#94607a"/>`).join("")}`;
  const bill = (d, h) => `<rect x="-62" y="0" width="124" height="${h}" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${Array.from({ length: Math.floor((h - 16) / 20) }, (_, k) => `<path d="M-46 ${20 + k * 20}h${k % 3 ? 74 : 92}" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`).join("")}`;
  const sys = { cu: [1, 2, "Customers"], as: [2, 2, "Assistant"], ga: [3, 2, "Gateway"], ai: [4, 2, "AI model"] };
  const wires = ["cu>as", "as>ga", "ga>ai"];
  const qm = (d, id, x, y) => d.g(id, x, y, `<circle r="28" fill="#ffd54a"/>${d.text(0, 13, "?", { size: 34, w: 800 })}`, { c: "h" });
  const piece = (d, id, x, y, w, t, fill, c = "") => d.g(id, x, y, `<rect x="0" y="-25" width="${w}" height="50" rx="5" fill="${fill}" stroke="#8a5a35" stroke-width="3"/>${t ? d.text(w / 2, 7, t, { size: 21, w: 800 }) : ""}`, { c });
  const loop = (d, id, x, clock = "") => d.g(id, x, 222, `<path d="M16 -8A18 18 0 1 0 18 6" fill="none" stroke="#ffd54a" stroke-width="6" stroke-linecap="round"/><path d="M7 -12L24 -2L22 -22Z" fill="#ffd54a"/>${clock}`, { c: "h" });
  const card2 = (d, id, x, y, a, b, col) => d.g(id, x, y, `<rect x="-112" y="-40" width="224" height="80" rx="14" fill="#fffdf6"/>${d.text(0, -8, a, { size: 22, w: 800, fill: col })}${d.text(0, 22, b, { size: 22, w: 800, fill: col })}`, { c: "h" });

  window.LabFilm.films["llmops-interview-tier3-q53"] = { title: "The taxi meter that ran all weekend", cast: { ...T },
    scenes: [
      { name: "The taxi", draw: (d) => `<rect width="640" height="400" fill="#4d4a7c"/><path d="M0 180H640V400H0Z" fill="#e39a6a" fill-opacity=".3"/>${house}<path d="M0 324H640V400H0Z" fill="#5a5560"/><path d="M0 382H640" stroke="#d9d2c0" stroke-width="5" stroke-dasharray="34 26"/><g transform="translate(320 318)">${cab(`${meter(d, "0417", "m1")}${meter(d, "0952", "m2", "h")}`)}</g>${d.title("The taxi meter", "that ran all weekend", 50)}`,
        lines: [
          { say: "The taxi stands in front of the house all weekend. And its meter is running.", gap: 0.8, do: (s) => { s.hide("m1"); s.show("m2"); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${toy(d, "toy", 442, 338)}${d.g("bill", 318, 34, `${bill(d, 190)}<rect x="-72" y="52" width="144" height="80" rx="10" fill="#ffd54a"/>${d.text(0, 82, "One weekend:", { size: 17, w: 700 })}${d.text(0, 116, "120,000", { size: 30, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "madhavi", say: "One weekend, one bill for AI: a hundred and twenty thousand dollars.", cap: "One weekend, one bill for AI: 120,000 dollars.", gap: 0.4, do: (s) => { s.show("bill"); } },
          { by: "madhavi", say: "How do you find out why? And how do you stop the next one?", gap: 0.8, do: (s) => { s.hide("bill"); s.look("madhavi", 1.25); } },
          { by: "tanay", say: "Did somebody forget the taxi?", gap: 0.8, do: (s) => { s.cam(450, 260, 1.4); s.move("toy", -34, 0); } },
        ] },
      { name: "Monday morning", draw: (d) => `${d.room("#e6ecef", "#c3ced4", { sky: "#cfe8f5" })}${d.person("ro", 112, 190, { style: "bob", hair: "#a7a4a0", cloth: "#3b6ea5", skin: "#b97a4b", glasses: true, s: 1.1 })}${d.who("chitralekha", 530, 252, 1.15)}${d.table(312)}${d.g("short", 180, 228, bill(d, 70))}${d.g("long", 180, 228, bill(d, 168), { c: "h" })}${d.laptop("lap", 466, 300, [-60, -20, 20, 60].map((x) => `<circle cx="${x}" cy="0" r="13" fill="#35c46a"/>`).join(""), { s: 0.8 })}${d.g("cmp", 0, 0, `<rect x="208" y="34" width="264" height="150" rx="16" fill="#1d3550"/>${d.bars("bb", 226, 62, 230, [["Normal", 11, "11,000", "#8fc1ff"], ["This one", 120, "120,000", "#ffd166"]], { c: "" })}`, { c: "h" })}`,
        lines: [
          { say: "Rohini looks after the money. This morning, her bill reaches the floor.", gap: 0.4, do: (s) => { s.cam(260, 240, 1.08); s.hide("short"); s.show("long"); } },
          { by: "chitralekha", say: "But nobody called me! All weekend, every light was green.", gap: 0.4, do: (s) => { s.cam(420, 240, 1.1); } },
          { say: "A normal weekend costs eleven thousand.", cap: "A normal weekend costs 11,000.", gap: 0.4, do: (s) => { s.cam(); s.show("cmp"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ cu: [1, 2, "Customers", "", { c: "h" }], as: [2, 2, "Assistant", "", { c: "h" }], ga: [3, 2, "Gateway", "", { c: "h" }], ai: [4, 2, "AI model", "", { c: "h" }] }, wires, `${d.g("mm", 548, 296, `<g transform="translate(0 4)"><rect x="-58" y="-30" width="116" height="56" rx="10" fill="#2b2d33" stroke="#aab4bf" stroke-width="3"/>${d.g("d1", 0, 0, d.text(0, 8, "0417", { size: 27, w: 800, fill: "#ffd54a" }))}${d.g("d2", 0, 0, `<rect x="-40" y="-18" width="80" height="34" fill="#2b2d33"/>${d.text(0, 8, "0952", { size: 27, w: 800, fill: "#ffd54a" })}`, { c: "h" })}</g>`, { c: "h" })}${qm(d, "q", 548, 232)}`),
        lines: [
          { say: "Customers ask an assistant. It sends every question through a gateway to the AI model.", gap: 0.4, do: (s) => { s.show("cu", "as", "ga", "ai"); s.go("cu", "as", { t: "question" }); s.go("as", "ga", { t: "question", wait: 1500 }); s.go("ga", "ai", { t: "question", wait: 3000 }); } },
          { say: "The company pays for every small piece of text. Like a taxi pays by distance.", gap: 0.4, do: (s) => { s.show("mm"); s.hide("d1"); s.show("d2"); } },
          { say: "Every question got its answer. So where did the money go?", gap: 0.8, do: (s) => { s.show("q"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => interview(d, `${toy(d, "toy", 440, 338)}${d.g("cal", 320, 84, `<rect x="-92" y="-52" width="184" height="104" rx="24" fill="#fff"/><rect x="-70" y="-32" width="66" height="62" rx="6" fill="#eef4fa" stroke="#3b6ea5" stroke-width="3"/><rect x="-70" y="-32" width="66" height="18" fill="#3b6ea5"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${-60 + (k % 3) * 18}" y="${-6 + Math.floor(k / 3) * 17}" width="10" height="10" fill="#9fb3c4"/>`).join("")}<path d="M18 18C24 10 22 -24 44 -24C66 -24 64 10 70 18Z" fill="#f2bb3f"/><circle cx="44" cy="23" r="7" fill="#f2bb3f"/>`, { c: "h" })}${d.g("look", 318, 130, `<circle r="76" fill="#fff" stroke="#8a5a35" stroke-width="6"/><g transform="translate(0 26) scale(.4)">${cab()}</g>${d.text(0, -32, "Who? When?", { size: 18, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd set an alarm for the budget of the month!", gap: 0.4, do: (s) => { s.cam(390, 210, 1.15); s.show("cal"); } },
          { by: "madhavi", say: "And when does it ring?", gap: 0.8, do: (s) => { s.hide("cal"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "When the money is gone. So first I ask: who was in the taxi, and when?", gap: 0.8, do: (s) => { s.cam(390, 230, 1.15); s.show("look"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 0, "8:00 on Monday, and Rohini waits for an answer"),
        lines: [
          { say: "Now you. The bill is on the table. What do you do first?", gap: 0.8, ask: [
            { l: "A", t: "Split the bill by customer, by program and by hour" },
            { l: "B", t: "Set an alarm for the budget of the month" },
            { l: "C", t: "Set one limit for all customers together" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! Now you see every cause with its price. And each cause gets its own repair.",
            B: "It rings after the money is gone. A is better: split the bill, and look at each cause.",
            C: "Then one loud customer blocks all the others. A is better: split the bill, and look at each cause." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#dfe3e8", "#c3ccd4", { sky: "" })}${d.g("cut", 0, 0, `${piece(d, "p1", 60, 100, 380, "", "#fffdf6")}${piece(d, "p2", 60, 150, 276, "", "#fffdf6")}${piece(d, "p3", 60, 200, 90, "", "#fffdf6")}${piece(d, "p4", 60, 250, 90, "", "#fffdf6")}${piece(d, "p5", 60, 300, 70, "", "#fffdf6")}${d.g("t1", 250, 100, d.text(0, 7, "Trying again: 51,000", { size: 22, w: 800 }), { c: "h" })}${d.g("t2", 198, 150, d.text(0, 7, "One customer: 37,000", { size: 21, w: 800 }), { c: "h" })}`)}${d.g("whole", 320, 80, `${bill(d, 250)}`)}${d.sign("sec", 542, 100, ["120 → 20", "seconds"], { size: 21, fill: "#ffd54a" })}${[0, 1, 2].map((k) => d.g("x" + k, 130 + k * 190, 300, `${Array.from({ length: 7 }, (_, j) => `<rect x="${-34 + (j % 2) * 6}" y="${-49 - j * 13}" width="62" height="12" rx="2" fill="#fffdf6" stroke="#8a5a35" stroke-width="1.5"/>`).join("")}<g transform="scale(.48)">${cab()}</g>`, { c: "h" })).join("")}${d.rule("Green lights say that it works.", "They don't say what it costs.")}`,
        lines: [
          { say: "The biggest piece in our example: on Friday, a waiting time became too short. The assistant gave up early.", cap: "The biggest piece in our example: on Friday, a waiting time became too short. The assistant gave up early.", gap: 0.4, do: (s) => { s.hide("whole"); s.show("t1", "sec"); } },
          { say: "Three layers tried again, and again. Each time, they sent the whole conversation.", gap: 0.4, do: (s) => { s.hide("cut", "sec"); s.show("x0", "x1", "x2"); } },
          { say: "And one customer's website asked forty-one thousand questions. Nothing stopped it.", cap: "And one customer's website asked 41,000 questions. Nothing stopped it.", gap: 0.4, do: (s) => { s.hide("x0", "x1", "x2"); s.show("cut", "t2"); s.cam(260, 200, 1.1); } },
          { say: "Green lights say that it works. They don't say what it costs.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(sys, wires, `${d.who("chitralekha", 56, 322, 0.75)}${loop(d, "r1", 190)}${loop(d, "r2", 244, `<g transform="translate(0 46) scale(.55)">${d.wallClock(0, 0, 3, 0)}</g>`)}${loop(d, "r3", 298)}${card2(d, "bef", 232, 334, "Before:", "up to 36 calls", "#a03a2a")}${card2(d, "aft", 476, 334, "Now:", "a few calls", "#1f7a4a")}${d.g("gates", 396, 226, [-36, 0, 36].map((x) => `<g transform="translate(${x} 0)"><path d="M-12 -18V22M12 -18V22" stroke="#e8eef7" stroke-width="5"/><path d="M-12 -8H12M-12 6H12" stroke="#ffd54a" stroke-width="6"/></g>`).join(""), { c: "h" })}${d.sign("bell", 548, 236, ["🔔", "Every hour"], { size: 20 })}${d.sign("price", 352, 318, ["The price: a limit", "on busy days"], { size: 23, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "Now only one place tries again, and it waits a little longer each time.", gap: 0.4, do: (s) => { s.show("r1", "r2", "r3"); s.hide("r1", "r3"); } },
          { say: "At worst, one question made thirty-six calls. Now it's only a few.", cap: "Before: up to 36 calls. Now: a few calls.", gap: 0.4, do: (s) => { s.show("bef", "aft"); } },
          { say: "Every customer gets its own limit. And an alarm looks at every hour.", gap: 0.4, do: (s) => { s.hide("bef", "aft"); s.show("gates", "bell"); } },
          { say: "The price: a good customer can hit the limit on a busy day.", gap: 0.4, do: (s) => { s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Split the bill: who, what, when."], "A limit for each cause. Look hourly.", "Look at the meter", `${d.g("away", 104, 272, `<g transform="scale(.55)">${cab(`${meter(d, "0952", "met")}${d.g("done", 0, -100, `<rect x="-66" y="-28" width="132" height="54" rx="10" fill="#35c46a"/>${d.text(0, 9, "STOP", { size: 28, w: 800, fill: "#fff" })}`, { c: "h" })}`)}</g>`, { c: "slow" })}`),
        lines: [
          { by: "tanay", say: "First split the bill: who, what, and when.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Then give each cause its own limit, and look every hour.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And please, tell the taxi that it can go home!", gap: 0.8, do: (s) => { s.hide("met"); s.show("l3", "done"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); s.move("away", -250, 0); } },
        ] },
    ] };
})();
