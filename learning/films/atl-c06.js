/* The film of Chapter 6 of The Architecture Atlas: the film that stopped ten machines */
(() => {
  const T = window.LabFilm.team;
  // The wooden camel, feet at 0 0, in five parts that can stand apart
  const RED = "#b5503c", GOLD = "#e0b04a", DARK = "#7a3428";
  const PARTS = [
    `<path d="M-62 -84L-78 0M-44 -84L-42 0" stroke="${DARK}" stroke-width="15" stroke-linecap="round"/>`,
    `<path d="M40 -84L40 0M60 -84L74 0" stroke="${RED}" stroke-width="15" stroke-linecap="round"/>`,
    `<rect x="-82" y="-124" width="160" height="56" rx="28" fill="${RED}"/><path d="M-84 -106q-18 14 -10 42" stroke="${DARK}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    `<path d="M-46 -118Q-6 -180 40 -118Z" fill="${RED}"/><path d="M-40 -122Q-4 -158 34 -122L28 -88H-34Z" fill="${GOLD}"/><path d="M-34 -96l10 14l10 -14l10 14l10 -14l10 14l10 -14" stroke="${DARK}" stroke-width="3" fill="none"/>`,
    `<path d="M58 -104Q100 -100 98 -168" stroke="${RED}" stroke-width="24" fill="none" stroke-linecap="round"/><ellipse cx="110" cy="-174" rx="27" ry="17" fill="${RED}"/><path d="M94 -188l-3 -16l14 12z" fill="${DARK}"/><circle cx="111" cy="-178" r="4" fill="#fff"/><path d="M76 -122l22 8M84 -146l20 6" stroke="${GOLD}" stroke-width="6"/>`,
  ];
  const camel = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, PARTS.map((p, k) => `<g data-id="${id}${k}">${p}</g>`).join(""), { s, c });
  const carrier = (d, id, x, y, o) => d.g(id, x, y, `<path d="M-15 56V92M15 56V92" stroke="#46586a" stroke-width="20" stroke-linecap="round"/><path d="M-38 46H38L30 72H-30Z" fill="#46586a"/>${d.person(id + "p", 0, 0, { ...o, s: 0.9 })}`, { c: "slow" });
  const APART = [[-24, 16], [22, 16], [0, -6], [-6, -66], [40, -40]];
  const lampStand = (x) => `<path d="M${x} 326V190" stroke="#7a5a3c" stroke-width="6"/><path d="M${x - 30} 192L${x - 18} 148H${x + 18}L${x + 30} 192Z" fill="#f0cf6a"/><circle cx="${x}" cy="196" r="60" fill="#ffe9a822"/>`;
  const tin = (d, id, x, y, r, c = "", pct = "") => d.g(id, x, y, `<circle r="${r}" fill="#c9d2dc" stroke="#6f7d8d" stroke-width="3"/><circle r="${r * 0.28}" fill="#6f7d8d"/>${[0, 72, 144, 216, 288].map((a) => `<circle transform="rotate(${a})" cy="${-r * 0.6}" r="${r * 0.16}" fill="#8b99a8"/>`).join("")}${pct ? `<rect x="-34" y="${r + 8}" width="68" height="14" rx="7" fill="#fff"/>${d.text(0, r + 44, pct, { size: 20, w: 800, fill: "#fff" })}` : ""}`, { c });
  const worker = (d, id, x, y, label) => d.g(id, x, y, `<rect x="-62" y="-70" width="124" height="140" rx="14" fill="#46586a"/><circle cx="40" cy="-50" r="8" fill="#35c46a"/><g stroke="#2c3947" stroke-width="5"><path d="M-40 34h80M-40 50h80"/></g>${d.text(0, 92, label, { size: 19, w: 800, fill: "#fff" })}`);
  const two = (d) => `${d.wire("q1", 140, 200, 196, 116)}${d.wire("q2", 140, 200, 196, 284)}${d.wire("q3", 340, 116, 390, 200)}${d.wire("q4", 340, 284, 390, 200)}${d.wire("q5", 490, 200, 520, 200)}
    ${d.node("web", 80, 200, "Web app", { w: 120 })}${d.node("short", 268, 116, "Short films", { w: 148 })}${d.node("long", 268, 284, "Long films", { w: 148 })}${d.node("work", 440, 200, "Workers", { w: 108 })}${d.node("films", 572, 200, "Films", { w: 98 })}`;

  window.LabFilm.films["atl-c06"] = { title: "The film that stopped ten machines", cast: { ...T },
    scenes: [
      { name: "The camel", draw: (d) => `<rect width="640" height="400" fill="#eed9b5"/>
          <rect x="40" y="44" width="110" height="120" rx="8" fill="#fdefc0" stroke="#a8743f" stroke-width="8"/><path d="M95 44v120M40 104h110" stroke="#a8743f" stroke-width="5"/><path d="M150 60L330 330H150L40 164Z" fill="#fff3c933"/>
          <rect x="488" y="92" width="108" height="208" fill="#7a5a3c"/><rect x="498" y="102" width="88" height="198" fill="#4a3a33"/>
          <path d="M0 400V360H120V340H240V320H360V300H640V400Z" fill="#b98a5c"/><path d="M0 360H120M120 340H240M240 320H360M360 300H640" stroke="#8a5a35" stroke-width="5"/>
          ${camel(d, "camel", 260, 326, 1, "slow")}
          ${carrier(d, "man1", 108, 264, { style: "short", cloth: "#8a5570", moustache: true })}${carrier(d, "man2", 412, 224, { style: "curly", cloth: "#7d6650", beard: true })}
          <g data-id="jamb"><rect x="578" y="92" width="18" height="208" fill="#7a5a3c"/></g>
          ${d.g("tt", 380, 46, `${d.text(0, 0, "The film that", { size: 34, w: 800 })}${d.text(0, 42, "stopped ten machines", { size: 34, w: 800, fill: "#a5432f" })}`, { c: "h" })}`,
        lines: [
          { say: "Two men carry a wooden camel up the stairs. It doesn't fit through the door.", gap: 0.6 },
          { say: "Soon, a film will have the same problem.", gap: 0.8, do: (s) => { s.move("camel", 210, -26); s.move("man1", 120, -20); s.move("man2", 40, -6); s.show("tt"); } },
        ] },
      { name: "Nine hundred films", draw: (d) => `${d.naksha()}
          <rect x="262" y="96" width="116" height="232" fill="#7a5a3c"/><rect x="272" y="106" width="96" height="222" fill="#4a3a33"/>
          <g transform="translate(235 322) scale(.9)">${PARTS[4]}</g>
          ${d.who("devdutt", 120, 262, 1.25)}${d.who("gargi", 520, 262, 1.25)}${d.table()}
          ${d.sign("ask", 320, 62, ["900 films", "Friday, 18:00"], { size: 27 })}
          ${d.laptop("lap", 320, 270, `${d.g("btn", 0, 0, `<rect x="-78" y="-26" width="156" height="50" rx="12" fill="#ffd54a"/>${d.text(0, 7, "Make film", { size: 24, w: 800 })}`)}${d.g("err", 0, 8, d.text(0, 0, "Error", { size: 36, w: 800, fill: "#ffab9c" }), { c: "h" })}`, { s: 0.9, c: "h" })}
          ${d.g("clock", 320, 150, `<rect x="-96" y="-30" width="196" height="60" rx="14" fill="#fffdf6"/><circle cx="-56" r="18" fill="none" stroke="#c98a5a" stroke-width="5"/><path d="M-56 -10V0L-48 6" stroke="#22303c" stroke-width="3" fill="none"/>${d.text(29, 9, "56 minutes", { size: 23, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "Devdutt makes puppet films. He talks to the architects through the camel.", gap: 0.6, do: (s) => s.look("devdutt", 1.25) },
          { by: "devdutt", say: "A school channel wants nine hundred films. By Friday, six in the evening!", cap: "A school channel wants 900 films by Friday, 18:00!", gap: 0.6, do: (s) => { s.cam(); s.show("ask"); } },
          { by: "devdutt", say: "My people press \"Make film\". It thinks for four minutes. Then it says \"Error\".", cap: "My people press “Make film”. It thinks for 4 minutes. Then it says “Error”.", gap: 0.6, do: (s) => { s.hide("ask"); s.show("lap"); s.cam(320, 250, 1.35); setTimeout(() => { s.hide("btn"); s.show("err"); }, 3200); } },
          { by: "gargi", say: "One film needs almost an hour of work. Your app isn't slow. It's polite.", gap: 0.8, do: (s) => { s.hide("btn"); s.show("err", "clock"); s.cam(400, 220, 1.3); } },
        ] },
      { name: "The waiting line", draw: (d) => `${d.grid()}
          ${d.wire("w1", 140, 160, 188, 160)}${d.wire("w2", 292, 160, 338, 160)}${d.wire("w3", 482, 160, 522, 160)}
          ${d.node("web", 80, 160, "Web app", { w: 120 })}${d.node("queue", 240, 160, "Queue", { w: 104 })}${d.node("work", 410, 160, "10 workers", { w: 144 })}${d.node("films", 572, 160, "Films", { w: 98 })}
          ${d.sign("hold", 410, 246, "Hold a film: 1 hour", { size: 21 })}
          ${d.num("jobs", 90, 264, "901", "jobs accepted")}`,
        lines: [
          { say: "So the team builds a waiting line, a queue. The web app only takes the order.", gap: 0.4, do: (s) => s.send([[80, 160], [240, 160]], { t: "film", fill: "#fffdf6", wait: 1500, ms: 1600 }) },
          { say: "Ten machines, the workers, take one film each. Each may hold it for one hour.", gap: 0.5, do: (s) => { s.send([[240, 160], [410, 160]], { t: "film", fill: "#fffdf6", wait: 400, ms: 1600 }); s.show("hold"); } },
          { say: "The screen says: nine hundred and one jobs. One more than ordered. Nobody worries.", cap: "The screen says: 901 jobs. One more than ordered. Nobody worries.", gap: 0.8, do: (s) => { s.hide("hold"); s.show("jobs"); } },
        ] },
      { name: "The quiet counter", draw: (d) => `<rect width="640" height="400" fill="#3d3560"/><path d="M0 326H640V400H0Z" fill="#6b5140"/>${lampStand(64)}
          <rect x="196" y="70" width="28" height="256" fill="#8a5a35"/>${camel(d, "camel", 196, 326, 0.85)}<path d="M278 182Q250 220 220 196" stroke="#f3e2c4" stroke-width="4" fill="none"/>
          <rect x="360" y="58" width="256" height="150" rx="14" fill="#1b2733" stroke="#7a5a3c" stroke-width="7"/>
          ${d.g("count", 488, 134, `${d.text(0, 0, "420", { size: 64, w: 800, fill: "#7df0a8" })}${d.text(0, 44, "films ready", { size: 22, w: 700, fill: "#fff" })}`, { c: "h" })}
          ${d.g("clk", 390, 262, `<circle r="30" fill="#fffaf0" stroke="#c98a5a" stroke-width="6"/><path d="M0 0V-20" stroke="#22303c" stroke-width="4" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("hour", 500, 270, d.text(0, 0, "1 hour later", { size: 22, w: 800, fill: "#fff" }), { c: "h" })}
          ${d.g("busy", 488, 262, `${Array.from({ length: 10 }, (_, k) => `<circle cx="${-104 + k * 23}" r="9" fill="#35c46a"/>`).join("")}${d.text(0, 40, "All busy: 100%", { size: 23, w: 800, fill: "#fff" })}`, { c: "h" })}`,
        lines: [
          { say: "On Wednesday evening, the wall counter shows four hundred and twenty films.", cap: "On Wednesday evening, the wall counter shows 420 films.", gap: 0.6, do: (s) => { s.show("count"); s.cam(440, 180, 1.2); } },
          { say: "An hour later, it still shows four hundred and twenty.", cap: "An hour later, it still shows 420.", gap: 0.8, do: (s) => { s.show("clk", "hour"); s.cam(470, 210, 1.3); } },
          { say: "But all ten machines are fully busy. So why do no films come out?", gap: 1, do: (s) => { s.hide("clk", "hour"); s.cam(); s.show("busy"); } },
        ] },
      { name: "The team asks", draw: (d) => `${d.naksha("#8d86b8")}
          ${d.who("nachiket", 92, 262, 1.1)}${d.who("dhananjay", 244, 262, 1.1)}${d.who("lopamudra", 396, 262, 1.1)}${d.who("devdutt", 548, 262, 1.1)}${d.table()}${d.cups(158, 462)}
          ${d.sign("aa", 92, 100, "Aa", { size: 40 })}
          ${d.sign("zero", 244, 100, ["10 machines,", "0 films"], { size: 23, fill: "#ffd54a" })}
          ${d.g("board", 320, 82, `<rect x="-170" y="-72" width="340" height="140" rx="12" fill="#1b2733"/>${Array.from({ length: 10 }, (_, k) => d.text(k < 5 ? -82 : 82, -44 + (k % 5) * 25, "Job 376", { size: 20, w: 700, fill: "#ffd54a" })).join("")}`, { c: "h" })}
          ${d.sign("king", 320, 376, "The king's whole night: 3 hours", { size: 22 })}`,
        lines: [
          { by: "nachiket", say: "We changed the subtitle font this morning. It must be the font!", gap: 0.6, do: (s) => { s.show("aa"); s.cam(170, 210, 1.3); } },
          { by: "dhananjay", say: "So we pay for ten machines, and get zero films.", gap: 0.6, do: (s) => { s.hide("aa"); s.show("zero"); s.look("dhananjay", 1.25); } },
          { by: "lopamudra", say: "What are the ten machines working on? Names, please.", gap: 0.8, do: (s) => { s.hide("zero"); s.cam(); s.show("board"); } },
          { by: "devdutt", say: "Oh. That's my father's film. It's three hours long.", cap: "Oh. That's my father's film. It's 3 hours long.", gap: 1, do: (s) => { s.show("king"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 0, "20:00, and 46 hours are left"),
        lines: [
          { say: "Now you. Four hundred and eighty short films are missing. What do you do?", cap: "Now you. 480 short films are missing. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Start 20 more machines on the same line" },
            { l: "B", t: "Let one machine keep a film for 90 hours" },
            { l: "C", t: "Take the long film out, and use 12 machines for the short films" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It looks good for one evening. But the long film still catches one more machine every hour. C is better: take it out of the line.",
            B: { say: "Then nine machines do the rest, and about thirty-six films are late. C is better: take the long film out.", cap: "9 machines do the rest, and about 36 films are late. C is better: take the long film out." },
            C: "Good choice! The last short film is ready on Friday morning. The long film waits, because the channel didn't order it." } },
        ] },
      { name: "The cause", draw: (d) => `${d.grid()}
          <path d="M24 196H296" stroke="#a8743f" stroke-width="12" stroke-linecap="round"/>${[0, 1, 2, 3, 4].map((k) => tin(d, "s" + k, 48 + k * 34, 172, 16)).join("")}
          ${d.text(130, 232, "Queue", { size: 22, w: 800, fill: "#fff" })}
          ${worker(d, "w1", 408, 150, "Worker 1")}${worker(d, "w2", 556, 150, "Worker 2")}
          ${tin(d, "big", 250, 140, 48, "slow2")}
          ${tin(d, "big2", 250, 140, 42, "h slow2")}
          ${d.g("zero", 556, 280, `<rect x="-44" y="-14" width="88" height="14" rx="7" fill="#fff"/>${d.text(0, 26, "0%", { size: 24, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.bars("b", 40, 292, 420, [["Allowed: 1 hour", 1, "1 hour", "#7df0a8"], ["Needed: 84 hours", 84, "84 hours", "#ffb13d"]])}
          ${d.rule("One giant job stops the small ones.", "Ask how big the biggest job is.")}`,
        lines: [
          { say: "Here's the cause. The long film needs eighty-four hours. A worker has only one.", cap: "Here's the cause. The long film needs 84 hours. A worker has only 1 hour.", gap: 0.6, do: (s) => { s.move("big", 158, 8); s.show("b"); } },
          { say: "After an hour, the queue gives the same film to the next worker. It starts from zero.", gap: 0.6, do: (s) => { s.hide("b"); s.show("big2", "zero"); s.move("big2", 306, 8); } },
          { say: "One size of work had stopped all the others.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${two(d)}
          ${d.g("lane", 268, 284, `<rect x="-80" y="-32" width="160" height="64" rx="16" fill="none" stroke="#ffd54a" stroke-width="7"/>`, { c: "h" })}
          ${tin(d, "big", 320, 46, 34, "h")}${[0, 1, 2, 3, 4, 5].map((k) => tin(d, "c" + k, 195 + k * 50, 58, 19, "h slow2")).join("")}
          ${d.then("Before: never finished", "Now: 9 hours", 366)}
          ${d.sign("price", 320, 366, "The price: 21,600 messages", { size: 23 })}`,
        lines: [
          { say: "Now every film is cut into small jobs, six minutes at most.", cap: "Now every film is cut into small jobs, 6 minutes at most.", gap: 0.5, do: (s) => { s.show("big"); setTimeout(() => { s.hide("big"); s.show("c0", "c1", "c2", "c3", "c4", "c5"); }, 1500); } },
          { say: "Each step saves its result. And long films get their own lane.", gap: 0.5, do: (s) => { s.hide("big"); s.show("c0", "c1", "c2", "c3", "c4", "c5", "lane"); [0, 1, 2].forEach((k) => { s.move("c" + k, 43 - k * 20, 6, 0.65); s.move("c" + (k + 3), -107 - k * 20, 282, 0.65); }); } },
          { say: "The king's film never got finished before. Now it takes nine hours.", cap: "The king's film never got finished before. Now it takes 9 hours.", gap: 0.8, do: (s) => { s.hide("c0", "c1", "c2", "c3", "c4", "c5"); s.show("before", "after"); } },
          { say: "The price: nine hundred messages become more than twenty-one thousand. You need a good list.", cap: "The price: 900 messages become 21,600. You need a good list.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Ask for the", "biggest job."], "Cut big work into small steps.", "Then each step can be done again.",
          camel(d, "camel", 94, 312, 0.64)),
        lines: [
          { by: "gargi", say: "Before you choose the door, ask for the biggest job.", gap: 0.6, do: (s) => { s.show("l1"); APART.forEach(([x, y], k) => s.move("camel" + k, x, y)); } },
          { say: "Cut big work into small steps. Then each step can be done again.", gap: 0.6, do: (s) => { APART.forEach(([x, y], k) => s.move("camel" + k, x, y)); s.show("l2", "l3"); } },
          { say: "Even the camel comes in easily now. In five pieces.", cap: "Even the camel comes in easily now. In 5 pieces.", gap: 0.9, do: (s) => [0, 1, 2, 3, 4].forEach((k) => s.move("camel" + k, 0, 0)) },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
