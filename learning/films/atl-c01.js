/* The film of Chapter 1 of The Architecture Atlas: the paper clock that was always right */
(() => {
  const T = window.LabFilm.team;
  // the cardboard clock; two sets of hands, so that they can be turned
  const clock = (d, id, x, y, s, c = "") => {
    const hands = (k, a, b, cl) => d.g(id + k, 0, 0, `<path d="M0 0L${a}" stroke="#3b2a1a" stroke-width="7" stroke-linecap="round"/><path d="M0 0L${b}" stroke="#a4432f" stroke-width="4" stroke-linecap="round"/><circle r="5" fill="#3b2a1a"/>`, { c: cl });
    return d.g(id, x, y, `<rect x="-66" y="-78" width="132" height="156" rx="10" fill="#d9ad6f" stroke="#9c7440" stroke-width="4"/><circle cy="-16" r="50" fill="#fdf3dc" stroke="#9c7440" stroke-width="3"/><path d="M0 -62v8M46 -16h-8M0 30v-8M-46 -16h8" stroke="#6b5030" stroke-width="4"/><g transform="translate(0 -16)">${hands("a", "24 -14", "0 -38", "")}${hands("b", "-22 -12", "0 -38", "h")}</g>${d.text(0, 52, "We open again", { size: 17, w: 800 })}${d.text(0, 72, "at ...", { size: 17, w: 800 })}`, { s, c });
  };
  const turn = (s, id) => { s.hide(id + "a"); s.show(id + "b"); };
  const books = `<g stroke="#0003"><rect x="-26" y="-8" width="52" height="11" fill="#c0564b"/><rect x="-24" y="-19" width="48" height="11" fill="#4c86b8"/><rect x="-26" y="-30" width="50" height="11" fill="#6f9e52"/></g>`;
  const door = (x, w) => `<rect x="${x - w / 2 - 14}" y="40" width="${w + 28}" height="300" rx="${w / 2}" fill="#b9ab97"/><path d="M${x - w / 2} 340V140Q${x} 30 ${x + w / 2} 140V340Z" fill="#7a4b2a"/><path d="M${x} 85V340" stroke="#5a3620" stroke-width="4"/><circle cx="${x - 12}" cy="262" r="6" fill="#e0b95a"/><circle cx="${x + 12}" cy="262" r="6" fill="#e0b95a"/>`;
  const street = `<rect width="640" height="400" fill="#cfe4ee"/><rect y="20" width="640" height="320" fill="#e8d9bd"/><path d="M0 340H640V400H0Z" fill="#b7ada0"/><path d="M0 340H640V352H0Z" fill="#cfc6ba"/>`;
  const chain = (d) => d.system({ t: [1, 1, "Ticket"], m: [2, 1, "Meeting"], s: [3, 1, "14 services"], b: [3, 2, "Big test"], n: [2, 2, "Release night"], w: [1, 2, "Website", "", { fill: "#97a3b3" }] }, ["t>m", "m>s", "s>b", "b>n", "n>w"],
    d.bars("bars", 90, 260, 440, [["Work", 11, "11 hours", "#7df0a8"], ["All", 504, "21 days", "#ffc4a0"]]));
  const drum = (d, k, x) => d.g("dr" + k, x, 362, `<path d="M-30 -20V20C-30 34 30 34 30 20V-20Z" fill="#dfe8f5"/><ellipse cy="-20" rx="30" ry="10" fill="#f7faff" stroke="#8fa3c0" stroke-width="2"/><rect x="-14" y="-4" width="28" height="28" rx="5" fill="#ffd54a"/>${d.text(0, 17, "?", { size: 22, w: 800 })}`, { c: "h" });

  window.LabFilm.films["atl-c01"] = { title: "The paper clock that was always right", cast: { ...T },
    scenes: [
      { name: "The locked door", draw: (d) => `${street}${door(320, 190)}${clock(d, "ck", 320, 205, 1)}
          ${d.phone("ph", 110, 210, `${d.text(0, -8, "Library", { size: 20, w: 800 })}${d.text(0, 22, "Open today", { size: 16, w: 800, fill: "#1e7a45" })}`, { c: "h" })}
          ${d.person("opa", 558, 232, { style: "old", hair: "#e8e4de", moustache: "#e8e4de", glasses: true, cloth: "#7c6a4a", skin: "#a96b3d", s: 1 })}
          ${d.person("boy", 478, 278, { style: "curly", cloth: "#3d7ea6", skin: "#b97a4b", s: 0.72 })}<g transform="translate(478 340)">${books}</g>`,
        lines: [
          { say: "It's Friday morning. The website says that the library is open.", gap: 0.4, do: (s) => s.show("ph") },
          { say: "The door is locked. Only an old paper clock knows the truth.", gap: 0.8, do: (s) => { s.cam(320, 200, 1.15); s.hide("ph"); turn(s, "ck"); } },
        ] },
      { name: "Three weeks", draw: (d) => `${d.naksha()}${d.who("yashoda", 150, 262, 1.3)}${d.who("gargi", 492, 262, 1.3)}${d.table()}${clock(d, "ck", 320, 296, 0.88)}
          ${d.sign("site", 320, 160, "Website: 21 days", { size: 26 })}${d.sign("w1", 190, 66, "Fast")}${d.sign("w2", 305, 66, "Secure")}${d.sign("w3", 430, 66, "Scalable")}
          ${d.sign("lib", 190, 82, "62 city libraries", { size: 22, fill: "#ffd54a" })}`,
        lines: [
          { say: "Four days earlier, Yashoda visits the architects. She leads sixty-two city libraries.", cap: "Four days earlier, Yashoda visits the architects. She leads 62 city libraries.", gap: 0.4, do: (s) => { s.cam(230, 200, 1.2); s.show("lib"); } },
          { by: "yashoda", say: "When our hours change, somebody turns these hands. That takes five seconds.", gap: 0.4, do: (s) => { s.hide("lib"); s.cam(320, 250, 1.25); turn(s, "ck"); } },
          { by: "yashoda", say: "On our website, the same change takes three weeks.", gap: 0.5, do: (s) => { s.cam(); s.show("site"); } },
          { by: "gargi", say: "What did you ask the last supplier for?", gap: 0.7, do: (s) => { s.hide("site"); s.cam(440, 210, 1.3); } },
          { by: "yashoda", say: "A fast, secure and scalable system. And we got one!", gap: 0.8, do: (s) => { s.cam(); s.show("w1", "w2", "w3"); } },
        ] },
      { name: "All green", draw: (d) => `${street}${door(92, 120)}
          ${[0, 1, 2, 3, 4, 5].map((k) => d.person("q" + k, 188 + k * 40, 268 + (k % 2) * 10, { style: ["short", "bun", "old", "long", "cap", "plait"][k], cloth: ["#7a5a94", "#3f7f6d", "#a6583c", "#4c6f9e", "#8a7a3a", "#94506a"][k], skin: k % 2 ? "#b97a4b" : "#94592f", hair: k === 2 ? "#cfc8bf" : "#2a211d", s: 0.68 })).join("")}
          ${d.laptop("lp", 508, 170, `${d.g("fri", 0, 0, d.text(0, 6, "Friday: open", { size: 22, w: 800, fill: "#9ff0bd" }))}${d.g("green", 0, 0, [-60, -20, 20, 60].map((x) => `<circle cx="${x}" r="13" fill="#35c46a"/>`).join(""), { c: "h" })}`)}
          ${d.num("n412", 280, 110, "412", "people at closed doors")}`,
        lines: [
          { say: "Now it's Friday. The city moved a holiday, but the website doesn't know it.", gap: 0.4, do: (s) => s.cam(400, 200, 1.15) },
          { say: "Four hundred and twelve people stand in front of closed libraries.", cap: "412 people stand in front of closed libraries.", gap: 0.5, do: (s) => { s.cam(); s.show("n412"); } },
          { say: "And the system? Every light is green. So why is it wrong?", gap: 1, do: (s) => { s.hide("n412", "fri"); s.show("green"); s.cam(480, 180, 1.4); } },
        ] },
      { name: "One small change", draw: chain,
        lines: [
          { say: "Yashoda's change starts as a ticket. It waits for a meeting.", gap: 0.4, do: (s) => s.go("t", "m", { t: "Friday" }) },
          { say: "Then it goes through four of fourteen services.", cap: "Then it goes through 4 of 14 services.", gap: 0.4, do: (s) => { s.go("m", "s", { t: "Friday" }); s.on("s", "hot"); } },
          { say: "Next comes a test for one million users. Then it waits for the release night.", cap: "Next comes a test for 1 million users. Then it waits for the release night.", gap: 0.5, do: (s) => { s.off("s", "hot"); s.go("s", "b", { t: "Friday" }); s.go("b", "n", { t: "Friday", wait: 1800 }); s.on("n", "hot"); } },
          { say: "Eleven hours of work, in twenty-one days.", cap: "11 hours of work, in 21 days.", gap: 0.8, do: (s) => { s.off("n", "hot"); s.show("bars"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.naksha(), ["nachiket", "lopamudra", "maitreyi", "gargi"], { tea: false, extra: [0, 1, 2, 3].map((k) => drum(d, k, 120 + k * 132)).join("") }),
        lines: [
          { by: "nachiket", say: "Let's just change it in the database!", gap: 0.4, do: (s) => s.cam(130, 230, 1.45) },
          { by: "lopamudra", say: "Which one? I count four places that know the hours.", gap: 0.4, do: (s) => { s.cam(320, 250, 1.1); s.show("dr0", "dr1", "dr2", "dr3"); } },
          { by: "maitreyi", say: "The servers answer. They answer wrongly, very quickly.", gap: 0.8, do: (s) => { s.hide("dr0", "dr1", "dr2", "dr3"); s.cam(400, 230, 1.45); } },
          { by: "gargi", say: "So what did we ask this system to be good at?", gap: 1, do: (s) => s.cam(520, 225, 1.5) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 45, "10:45, and three more holidays are coming"),
        lines: [
          { say: "Now you. More holidays come before summer. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Change the hours by hand in all four databases, now and each time" },
            { l: "B", t: "Pay for faster releases, so that all 14 services can go live every day" },
            { l: "C", t: "Put one small hours file in front of the site today, and rank all wishes before building" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It feels quick. But at night, the search brings the old hours back. C is better: one small file, and then the wishes in order.",
            B: "That's five months of work. And a librarian still needs a developer. C is better: one small file, and then the wishes in order.",
            C: "Good choice! The file is ready this afternoon. And you don't build a second system from the same three words." } },
        ] },
      { name: "The cause", draw: (d) => `${d.naksha()}
          <rect x="70" y="70" width="330" height="270" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><g data-id="wish">${d.text(235, 112, "Our wishes", { size: 28, w: 800 })}
          ${["Fast", "Secure", "Scalable"].map((t, k) => d.text(100, 164 + k * 44, t, { size: 26, w: 700, a: "start" })).join("")}
          <path d="M100 300H370" stroke="#8a7a62" stroke-width="3" stroke-dasharray="3 9"/></g>
          ${d.g("who", 0, 0, d.text(388, 252, "1,000,000 people?", { size: 19, w: 700, fill: "#a4432f", a: "end" }), { c: "h" })}
          ${d.g("easy", 0, 0, d.text(235, 292, "Easy to change?", { size: 28, w: 800, fill: "#a4432f" }), { c: "h" })}
          ${d.g("cmp", 0, 0, `<rect x="30" y="100" width="580" height="200" rx="14" fill="#22303c"/>${d.bars("b2", 80, 140, 480, [["Built for", 1000000, "1,000,000 a day", "#8fc1ff"], ["Come", 900, "900", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.rule("Give each wish a number.", "Then put the wishes in a line.")}`,
        lines: [
          { say: "Here's the cause. The wishes had no numbers. So somebody guessed.", gap: 0.5, do: (s) => { s.cam(240, 220, 1.3); s.show("who"); } },
          { by: "dhananjay", say: "Built for one million people a day. About nine hundred come.", cap: "Built for 1,000,000 people a day. About 900 come.", gap: 0.8, do: (s) => { s.cam(); s.hide("wish", "who"); s.show("cmp"); } },
          { say: "And nobody wrote down \"easy to change\".", gap: 0.8, do: (s) => { s.hide("cmp"); s.show("wish", "who", "easy"); s.hide("who"); s.cam(260, 250, 1.12); } },
          { say: "Give each wish a number. Then put the wishes in a line.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.system({ l: [1, 2.5, "Librarian"], h: [2.5, 2.5, "Opening hours"], w: [4, 2.5, "Website"] }, ["l>h", "h>w"])}
          ${d.g("old", 0, 0, `<g opacity=".45">${["Ticket", "Meeting", "14 services", "Big test", "Release", "Website"].map((t, k) => `<rect x="${14 + k * 104}" y="60" width="96" height="36" rx="8" fill="#c7d0dc"/>${d.text(62 + k * 104, 83, t, { size: 15, w: 700 })}`).join("")}</g>`)}
          ${d.num("srv", 200, 90, "1", "server")}
          ${d.then("Before: 21 days", "Now: 9 minutes", 340)}
          ${d.g("dh", 0, 0, `${d.room("#e3ebe6", "#b9c9bf")}${d.who("dhananjay", 460, 262, 1.4)}${d.table()}${d.sign("tag", 210, 180, "₹58,000 a month", { size: 28, fill: "#ffd54a", c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 362, "The price: 22 minutes away", { size: 22, fill: "#ffe1cf" })}`,
        lines: [
          { say: "Now opening hours are simple data. A librarian changes them herself.", gap: 0.4, do: (s) => { s.hide("old"); s.go("l", "h", { t: "Friday: closed" }); s.go("h", "w", { t: "Friday: closed", wait: 1700 }); } },
          { say: "Before, it took twenty-one days. Now it takes nine minutes.", cap: "Before: 21 days. Now: 9 minutes.", gap: 0.6, do: (s) => s.show("before", "after") },
          { by: "dhananjay", say: "And each month, it costs about one eighth of the old price. I like it!", cap: "₹58,000 a month, not ₹4,60,000. I like it!", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("dh"); } },
          { say: "The price: one server. In September, the site was away for twenty-two minutes.", cap: "The price: one server. In September, the site was away for 22 minutes.", gap: 0.6, do: (s) => { s.hide("dh"); s.show("srv", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", "What changes most often?", "Make that the easiest change.", "Give each wish a number.", `
          ${clock(d, "ck", 104, 214, 1.15)}<rect x="14" y="306" width="180" height="14" rx="4" fill="#7a4b2a"/>
          ${d.g("specs", 104, 122, `<g fill="#e8f4fb88" stroke="#2b2b33" stroke-width="5"><circle cx="-20" r="16"/><circle cx="20" r="16"/></g><path d="M-4 0Q0 -6 4 0M-36 -2l-14 -10M36 -2l14 -10" stroke="#2b2b33" stroke-width="5" fill="none"/>`, { c: "h" })}`),
        lines: [
          { by: "gargi", say: "First ask what changes most often, and who changes it.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "yashoda", say: "Nine minutes! Six of them were for finding my glasses.", cap: "9 minutes! 6 of them were for finding my glasses.", gap: 0.9, do: (s) => s.show("l2", "specs") },
          { say: "The paper clock was right all the time.", gap: 0.6, do: (s) => { s.show("l3"); turn(s, "ck"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
