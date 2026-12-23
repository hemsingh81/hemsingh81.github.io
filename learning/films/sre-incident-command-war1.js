/* War story film: the leader who took the keyboard */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const LEAD = { style: "knot", hair: "#8d8681", cloth: "#2f5a43", skin: "#b97a4b", bindi: true };
  const E1 = { style: "curly", cloth: "#3d6f8e", skin: "#a96b3d" }, E2 = { style: "plait", cloth: "#a6583c", skin: "#bd8050", bindi: true };
  const violin = (s = 1) => `<g transform="scale(${s})"><path d="M-6 -24C-22 -30 -30 -8 -16 -2C-22 6 -20 26 0 24C20 26 22 6 16 -2C30 -8 22 -30 6 -24Z" fill="#a8562a" stroke="#5c2c12" stroke-width="2.5"/><rect x="-4" y="-62" width="8" height="42" rx="3" fill="#3a1d0e"/><circle cy="-66" r="7" fill="#5c2c12"/><path d="M-2 -60V16M2 -60V16" stroke="#f3e6cf" stroke-width="1.2"/></g>`;
  // The leader playing: violin under her chin, the bow across it
  const player = (d, id, x, y, s, shut = false) => d.g(id, x, y, `${d.person("", 0, 0, LEAD)}${shut ? `<g stroke="#3a1408" stroke-width="3" fill="none" stroke-linecap="round"><rect x="-21" y="-76" width="42" height="11" fill="#b97a4b" stroke="none"/><path d="M-19 -69q7 6 14 0M5 -69q7 6 14 0"/></g>` : ""}
    <g transform="translate(26 -12) rotate(64)">${violin(0.95)}</g><path d="M-52 30L76 -30" stroke="#f3e6cf" stroke-width="4" stroke-linecap="round"/><path d="M-52 36Q-42 58 -22 30M54 40Q70 24 62 0" stroke="#2f5a43" stroke-width="16" fill="none" stroke-linecap="round"/><circle cx="-24" cy="24" r="10" fill="#b97a4b"/><circle cx="62" cy="-4" r="10" fill="#b97a4b"/>`, { s });
  const stand = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 20V96M-22 100L0 88L22 100" stroke="#2b2b33" stroke-width="6" fill="none"/><path d="M-44 -18H44L38 24H-38Z" fill="#3a3a46"/><rect x="-34" y="-28" width="68" height="44" rx="4" fill="#fffdf6"/><path d="M-24 -16h48M-24 -6h48M-24 4h36" stroke="#9aa5b1" stroke-width="3"/></g>`;
  const stage = () => `<rect width="640" height="400" fill="#6e2f3c"/><path d="M0 0H70Q40 160 74 330H0ZM640 0H570Q600 160 566 330H640Z" fill="#8f3b48"/><path d="M0 330H640V400H0Z" fill="#a8743f"/><path d="M0 330H640V338H0Z" fill="#fff3"/>${[130, 510].map((x) => `<circle cx="${x}" cy="30" r="46" fill="#ffd98a" opacity=".18"/><circle cx="${x}" cy="30" r="13" fill="#ffd98a"/>`).join("")}`;
  const stick = (s = 1) => `<g transform="scale(${s})"><path d="M-30 0H40" stroke="#fff4dc" stroke-width="6" stroke-linecap="round"/><ellipse cx="-32" rx="9" ry="6" fill="#c48d4c"/></g>`;
  const pot = (d, id, x, y, over = true) => d.g(id, x, y, `<path d="M-24 -34H24L20 0H-20Z" fill="#b9bfc6"/><path d="M-24 -34H-8L-10 0H-20Z" fill="#dfe4e8"/><path d="M24 -30h18" stroke="#5a4030" stroke-width="7" stroke-linecap="round"/><ellipse cy="-34" rx="24" ry="6" fill="#fffdf3" stroke="#8d949c" stroke-width="3"/>${over ? d.g(id + "up", 0, 0, `<path d="M-24 -34Q-22 -56 -8 -48Q0 -62 12 -48Q24 -54 24 -34Q18 -30 16 -8Q10 -2 9 -30Q-6 -28 -12 -30Q-14 -10 -20 -14Q-18 -30 -24 -34Z" fill="#fffdf3" stroke="#e8dfc4" stroke-width="2"/>`, { c: "h" }) : ""}`);
  const fire = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-30" y="12" width="60" height="14" rx="4" fill="#4a3a36"/><path d="M-18 12q0 -16 6 -12q2 -8 6 0q6 -14 10 -2q8 -6 4 6q10 -6 8 8z" fill="#ff9f43"/></g>`;
  const office = (d, extra) => `${d.room("#3f4468", "#2d3150", { sky: "#1c2140" })}${extra}`;
  const keyboard = `<rect x="-44" y="-14" width="88" height="28" rx="5" fill="#dfe4ea" stroke="#5b6b7c" stroke-width="2"/>${[0, 1].map((r) => Array.from({ length: 7 }, (_, k) => `<rect x="${-38 + k * 11}" y="${-9 + r * 10}" width="8" height="7" rx="1.5" fill="#5b6b7c"/>`).join("")).join("")}`;
  const sys = (d, boxes, extra) => d.system({ lead: [1, 2, "Leader", "🎼"], e1: [3.3, 1, "Engineer 1", "🔧"], e2: [3.3, 2, "Engineer 2", "🔧"], st: [3.3, 3, "Status page", "📣"], ...boxes }, ["lead>e1", "lead>e2", "lead>st"], extra);

  window.LabFilm.films["sre-incident-command-war1"] = { title: "The conductor who took the violin", cast: { ...T },
    scenes: [
      { name: "The concert", draw: (d) => `${stage()}
          ${d.person("m1", 118, 286, { ...E1, s: 1.05 })}${d.person("m2", 522, 286, { ...E2, s: 1.05 })}
          <g transform="translate(60 234) rotate(-30)">${violin(0.8)}</g><path d="M556 260l52 -40" stroke="#d9b45a" stroke-width="10" stroke-linecap="round"/><circle cx="612" cy="216" r="15" fill="#d9b45a"/>
          ${stand(196, 310)}${stand(444, 310)}
          ${player(d, "con", 320, 284, 1.3)}<path d="M236 366H404L394 396H246Z" fill="#7a4b2a"/>
          ${d.g("baton", 478, 378, stick(1.3))}
          ${d.g("note", 392, 190, d.text(0, 0, "♫", { size: 40, fill: "#ffd54a" }))}
          ${d.title("The conductor", "who took the violin", 50)}`,
        lines: [ { say: "One violin played a wrong note. So the conductor took it herself. Just for a minute.", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), WHO, { extra: fire(590, 300) + pot(d, "pot", 590, 310, false) + d.g("who", 320, 68, `<circle r="58" fill="#fffdf6"/>${d.person("", -6, 34, { ...LEAD, s: 0.6 })}<g transform="translate(34 2) rotate(-55)">${stick(0.8)}</g><circle r="58" fill="none" stroke="#ffd54a" stroke-width="6"/>`, { c: "h" }) + d.g("spoon", 556, 236, `<path d="M0 30L-4 -16" stroke="#e8eef4" stroke-width="7" stroke-linecap="round"/><ellipse cx="-5" cy="-24" rx="9" ry="12" fill="#e8eef4"/><circle cy="30" r="11" fill="#9c6238"/>`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "A company had an incident. Something important didn't work.", gap: 0.4, do: (s) => s.cam(160, 210, 1.35) },
          { by: "raghunandan", say: "One woman led the team. She's called the incident commander, and she had a lot of experience.", cap: "One woman led the team. She's called the incident commander, IC, and she had a lot of experience.", gap: 0.4, do: (s) => { s.cam(); s.show("who"); } },
          { by: "phoolchand", say: "Ah, the conductor! She has no violin, only a stick.", gap: 0.8, do: (s) => { s.cam(480, 200, 1.25); s.show("spoon"); s.move("spoon", -10, -26); } },
        ] },
      { name: "Just for a minute", draw: (d) => office(d, `${d.wallClock(60, 70, 2, 10)}
          ${d.g("screen", 392, 90, `<rect x="-112" y="-52" width="224" height="104" rx="9" fill="#20303f" stroke="#8793a0" stroke-width="4"/>${d.text(0, -18, "Status page", { size: 22, w: 800, fill: "#fff" })}${d.g("oldnews", 0, 24, d.text(0, 0, "old news", { size: 24, w: 800, fill: "#ffb08a" }), { c: "h" })}`)}
          ${d.person("lead", 110, 262, { ...LEAD, s: 1.2 })}${d.person("a", 392, 262, { ...E1, s: 1.15 })}${d.person("b", 540, 262, { ...E2, s: 1.15 })}${d.table(326, "#7a5a44")}
          ${d.laptop("lap", 268, 282, `<path d="M-82 -36h120M-82 -16h90M-82 24h104" stroke="#9fd0ff" stroke-width="7" stroke-linecap="round"/><rect x="-90" y="-4" width="178" height="18" rx="5" fill="#ffb13d55"/><path d="M-82 5h140" stroke="#ffb13d" stroke-width="7" stroke-linecap="round"/>`, { s: 0.78 })}
          ${d.g("kb", 310, 362, keyboard)}${d.bubble("min", 210, 90, "Just for a minute", { fill: "#fff1cf" })}`),
        lines: [
          { say: "She sees a query, a question to the database. She knows that it's wrong.", gap: 0.4, do: (s) => s.cam(250, 270, 1.6) },
          { say: "\"Just for a minute,\" she says. And she takes the keyboard.", gap: 0.5, do: (s) => { s.cam(220, 220, 1.2); s.show("min"); s.move("kb", -194, -20); } },
          { say: "Then something strange happens. The status page doesn't change any more.", gap: 0.8, do: (s) => { s.hide("min"); s.cam(392, 120, 1.6); s.show("oldnews"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, {}, ""),
        lines: [
          { say: "The engineers search and repair. The status page tells the users what's going on.", gap: 0.4, do: (s) => { s.on("e1", "hot"); s.on("e2", "hot"); s.go("lead", "st", { t: "news", fill: "#c9f2d6", wait: 2400 }); } },
          { say: "All of them are good, and all work hard. So why does nothing fit together?", gap: 1, do: (s) => { s.off("e1", "hot"); s.off("e2", "hot"); ["lead-e1", "lead-e2", "lead-st"].forEach((w) => s.on(w, "dead")); } },
        ] },
      { name: "The question", draw: (d) => d.talk(d.stall(), WHO, { extra: fire(590, 300) + pot(d, "pot", 590, 310) }),
        lines: [
          { by: "jyotsna", say: "But she knew the answer! Why shouldn't she do it?", gap: 0.6, do: (s) => s.cam(320, 190, 1.35) },
          { by: "phoolchand", say: "When I wash the glasses, who watches my milk?", gap: 0.8, do: (s) => { s.cam(500, 230, 1.5); s.show("potup"); } },
          { by: "jyotsna", say: "Nobody. And then it runs over.", gap: 0.6, do: (s) => { s.cam(440, 220, 1.3); s.move("pot", -34, -38); } },
        ] },
      { name: "You decide", draw: (d) => office(d, `${d.person("lead", 320, 262, { ...LEAD, s: 1.3 })}${d.table(326, "#7a5a44")}${d.g("kb", 320, 362, keyboard)}${d.sign("q", 320, 66, ["You lead.", "You see the mistake."], { size: 28, c: "" })}`),
        lines: [
          { say: "Now you. You lead the team, and you see what's wrong. What do you do?", gap: 0.2, ask: [ { l: "A", t: "Repair it quickly myself" }, { l: "B", t: "Ask: who's checking that?" }, { l: "C", t: "Say nothing, and wait" } ] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It feels quick. But meanwhile nobody leads, and a minute is often much longer. B is better: ask who's checking it, and keep the lead.",
            B: "Good choice! An engineer gets your idea. And your eyes stay on the whole team.",
            C: "Then you keep the lead. But your good idea helps nobody. B is better: ask who's checking it." } },
        ] },
      { name: "The cause", draw: (d) => `${stage()}
          ${d.wallClock(320, 56, 2, 10, 1.1).replace("<g ", '<g data-id="c1" ')}<g data-id="c2" class="h">${d.wallClock(320, 56, 2, 35, 1.1)}</g>
          ${d.person("a", 318, 262, { ...E1, s: 1.05 })}${d.person("b", 544, 262, { ...E2, s: 1.05 })}
          ${d.g("sheet", 431, 272, `<path d="M-56 -30L-6 -26L0 -34L6 -26L56 -30L52 30L4 24L0 34L-4 24L-52 30Z" fill="#fffdf6" stroke="#8a6a42" stroke-width="2.5"/><path d="M-42 -14h30M-42 0h28M14 -14h30M14 0h28M0 -30l-5 14l9 12l-8 14l4 22" stroke="#8793a0" stroke-width="3" fill="none"/><circle cx="-56" cy="4" r="12" fill="#a96b3d"/><circle cx="56" cy="4" r="12" fill="#bd8050"/>`)}
          ${player(d, "con", 116, 262, 1.15, true)}<path d="M46 344H190L182 384H54Z" fill="#7a4b2a"/>
          ${d.g("baton", 252, 374, stick(1.2))}${d.num("late", 460, 90, "25", "minutes")}
          ${d.rule("To lead is work too.", "If the leader plays, nobody leads.")}`,
        lines: [
          { say: "Her minute was twenty-five minutes long.", cap: "Her minute was 25 minutes long.", gap: 0.6, do: (s) => { s.hide("c1"); s.show("c2", "late"); } },
          { say: "Nobody watched the time. Nobody told the users anything. And two engineers made changes that didn't fit together.", gap: 0.5, do: (s) => { s.hide("late"); s.cam(390, 260, 1.35); s.move("sheet", 0, -8); s.move("a", -14, 0); s.move("b", 14, 0); } },
          { say: "To lead is work too. If the leader plays, nobody leads.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, { nl: [1, 4, "New leader", "🎼", { c: "h" }] }, `${d.g("baton", 92, 122, stick(1.1))}${d.sign("now", 262, 304, "You lead now!", { fill: "#fff1cf", size: 22 })}${d.sign("price", 320, 378, "The price: quiet hands", { fill: "#ffe0c2", size: 21 })}`),
        lines: [
          { say: "Now the leader asks aloud: who's checking that?", gap: 0.5, do: (s) => { s.go("lead", "e1", { t: "Who's checking?", ms: 1800 }); s.on("e1", "hot"); } },
          { say: "Must she do it herself? Then she first gives the lead to somebody else, so that all can hear it.", gap: 0.5, do: (s) => { s.off("e1", "hot"); s.show("nl"); s.move("baton", 0, 176); s.show("now"); } },
          { say: "The price: you know the answer, and your hands must wait.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["The leader asks.", "The others check."], "And if you want the violin,", "first give away the stick. Aloud!", `
          <g stroke="#6b4626" stroke-width="9" fill="none"><path d="M24 210V316M24 270H76V316"/></g><g transform="translate(52 248) rotate(20)">${violin(0.85)}</g>
          ${d.person("", 128, 254, { ...LEAD, s: 0.85 })}<path d="M164 262Q184 250 178 226" stroke="#2f5a43" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="178" cy="222" r="8" fill="#b97a4b"/><path d="M176 226L190 180" stroke="#7a4b2a" stroke-width="5" stroke-linecap="round"/>
          ${fire(164, 352)}${pot(d, "pot", 164, 362)}`),
        lines: [
          { by: "raghunandan", say: "The leader asks. The others check.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And if you want the violin, first give away the stick. Aloud!", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "A very good story. Oh no, my milk!", gap: 0.8, do: (s) => { s.show("potup"); s.on("pot", "shake"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("pot", "shake"); s.cam(); } },
        ] },
    ] };
})();
