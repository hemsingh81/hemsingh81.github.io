/* War story film: Grandfather wakes up and it's yesterday */
(() => {
  const T = window.LabFilm.team;
  const NAMES = ["raghunandan", "jyotsna", "phoolchand"];
  // Phoolchand pours: tilted kettle, his arm and a thin stream into the glass
  const pour = (d) => d.g("pour", 0, 0, `<path d="M492 306Q478 270 440 272" stroke="#8c4a52" stroke-width="17" fill="none" stroke-linecap="round"/><g transform="translate(462 316) rotate(-30)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-44 -30l6 -4L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><circle cx="438" cy="272" r="9" fill="#9c6238"/><path d="M409 315Q414 326 415 345" stroke="#c98a4a" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const stall = (d, o = {}) => d.talk(d.stall(), NAMES, { tea: o.tea !== false, extra: d.kettle() + (o.extra || "") + pour(d) });
  const doPour = (s) => { s.cam(420, 250, 1.3); s.hide("kettle"); s.show("pour"); };
  // The cause in short lines over everything
  const rule = (d, a) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${a.map((t, k) => d.text(0, (k - (a.length - 1) / 2) * 52 + 10, t, { size: 29, w: 800, fill: k === a.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });

  const gp = { style: "old", hair: "#f2f0ec", moustache: "#f6f4f0", cloth: "#7d6a9c", skin: "#b97a4b", glasses: true };
  const chairBack = `<rect x="212" y="150" width="216" height="210" rx="50" fill="#b4553f"/><rect x="236" y="170" width="168" height="150" rx="36" fill="#c66a50"/>`;
  const arms = `<rect x="192" y="262" width="56" height="108" rx="24" fill="#a04a36"/><rect x="392" y="262" width="56" height="108" rx="24" fill="#a04a36"/><path d="M212 370v18M428 370v18" stroke="#4a3020" stroke-width="12"/>`;
  const big = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -54C-8 -62 -28 -60 -34 -44C-22 -48 -10 -44 0 -50C10 -44 22 -48 34 -44C28 -60 8 -62 0 -54Z" fill="#fbfaf7" stroke="#cfc9c0" stroke-width="1.500"/></g>`;
  const grandpa = (d) => `${chairBack}${d.person("gp", 320, 268, { ...gp, s: 1.2 })}${big(320, 268, 1.2)}<path d="M240 318Q320 296 400 318V372H240Z" fill="#4f8a7a"/><path d="M262 312v60M302 306v66M342 306v66M382 312v60M242 342H398" stroke="#ffffff55" stroke-width="4"/>${arms}`;
  const paperNews = (d) => `<g transform="translate(320 332) rotate(-3)"><rect x="-58" y="-28" width="116" height="62" rx="3" fill="#f7f3e6"/>${d.text(0, -8, "NEWS", { size: 18, w: 800 })}<path d="M-46 4h40M-46 14h40M-46 24h40M8 4h38M8 14h38M8 24h38" stroke="#8a857a" stroke-width="3"/></g><circle cx="262" cy="334" r="11" fill="#b97a4b"/><circle cx="378" cy="328" r="11" fill="#b97a4b"/>`;
  const living = () => `<rect width="640" height="400" fill="#7c6a78"/><path d="M0 330H640V400H0Z" fill="#8a6450"/><rect x="490" y="120" width="112" height="120" rx="6" fill="#ffd9a0" stroke="#5a3b28" stroke-width="8"/><path d="M546 120v120M490 180h112" stroke="#5a3b28" stroke-width="5"/><path d="M490 240L440 330H600L602 240Z" fill="#ffd9a0" opacity=".18"/>`;
  const srv = (x, y, plaster = true) => `<g transform="translate(${x} ${y})"><rect x="-30" y="-34" width="60" height="68" rx="8" fill="#dfe8f5" stroke="#1f2f45" stroke-width="3"/><path d="M-20 -18h40M-20 -4h40" stroke="#5b6b82" stroke-width="5"/><circle cx="16" cy="20" r="5" fill="#35c46a"/>${plaster ? `<g transform="translate(-6 12) rotate(-28)"><rect x="-23" y="-8" width="46" height="16" rx="8" fill="#e8b48a" stroke="#a96b3d"/><rect x="-8" y="-6" width="16" height="12" fill="#f6d9bd"/></g>` : ""}</g>`;
  const back = (x, cloth, hair) => `<path d="M${x - 62} 400C${x - 62} 352 ${x - 40} 338 ${x} 338S${x + 62} 352 ${x + 62} 400Z" fill="${cloth}"/><rect x="${x - 11}" y="316" width="22" height="30" fill="#a96b3d"/><ellipse cx="${x}" cy="308" rx="30" ry="33" fill="${hair}"/>`;
  const msg = (d, x, y, t, fill = "#c9cfd8", w = 130) => `<rect x="${x - w / 2}" y="${y - 16}" width="${w}" height="32" rx="12" fill="${fill}"/>${d.text(x, y + 6, t, { size: 18, w: 700 })}`;
  const watch = (d, id, m, c) => d.g(id, 0, 0, `<path d="M190 232V212" stroke="#d9b45a" stroke-width="4"/><circle cx="190" cy="206" r="7" fill="none" stroke="#d9b45a" stroke-width="4"/>${d.wallClock(190, 262, 4, m, 0.95)}`, { c });
  const letter = (d) => `<g transform="translate(320 334) rotate(-3)"><rect x="-60" y="-28" width="120" height="62" rx="3" fill="#fffdf6"/>${d.text(0, -4, "Yesterday", { size: 19, w: 800, fill: "#2f4f7f" })}<path d="M-44 10h88M-44 22h60" stroke="#8793a0" stroke-width="3"/></g><circle cx="262" cy="336" r="11" fill="#b97a4b"/><path d="M372 334l26 -34" stroke="#2f4f7f" stroke-width="6" stroke-linecap="round"/><circle cx="378" cy="330" r="11" fill="#b97a4b"/>`;
  const env = (d, id, x, y) => d.g(id, x, y, `<rect x="-28" y="-18" width="56" height="36" rx="4" fill="#fffdf6" stroke="#8a93a0" stroke-width="2"/><path d="M-26 -16L0 4L26 -16" fill="none" stroke="#8a93a0" stroke-width="2.500"/><path d="M-48 -6h14M-52 8h18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`, { c: "h slow" });
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6 10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" });
  const oldMan = (d) => `<rect x="58" y="82" width="96" height="92" rx="7" fill="#fffdf6" stroke="#c99b6a" stroke-width="3"/><rect x="58" y="82" width="96" height="26" rx="6" fill="#c8614a"/>${d.text(106, 148, "Today", { size: 24, w: 800 })}
    ${d.person("gp2", 105, 262, { ...gp, s: 0.85 })}${big(105, 262, 0.85)}<path d="M52 288L105 297L158 288V336L105 346L52 336Z" fill="#f7f3e6"/><path d="M105 297V346" stroke="#c9c2b0" stroke-width="3"/><path d="M62 304h32M62 314h32M62 324h32M116 304h32M116 314h32M116 324h32" stroke="#8a857a" stroke-width="3"/>${d.g("turn", 0, 0, `<path d="M105 297L134 268L140 320L105 346Z" fill="#fffdf6" stroke="#c9c2b0" stroke-width="2"/>`, { c: "h" })}<circle cx="52" cy="312" r="9" fill="#b97a4b"/><circle cx="158" cy="312" r="9" fill="#b97a4b"/>`;

  window.LabFilm.films["sd-coordination-war1"] = { title: "Grandfather wakes up and it's yesterday", cast: { ...T },
    scenes: [
      { name: "The armchair", draw: (d) => `${living()}${d.wallClock(96, 204, 4, 20, 1.3)}${grandpa(d)}${paperNews(d)}${d.title("Grandfather wakes up", "and it's yesterday", 56)}${d.bubble("th", 488, 150, "Yesterday!", { fill: "#fff1cf", w: 150 })}`,
        lines: [ { say: "Grandfather wakes up from a long sleep. He's sure that it's still yesterday.", gap: 0.8, do: (s) => s.show("th") } ] },
      { name: "The stall", draw: (d) => stall(d, { extra: d.g("broken", 0, 0, srv(452, 102), { c: "h" }) + d.g("photo", 176, 102, `<rect x="-52" y="-46" width="104" height="92" rx="5" fill="#fffdf6" stroke="#8a5a35" stroke-width="6"/><rect x="-42" y="-37" width="84" height="74" fill="#9cc4e8"/>${srv(0, 0, false)}`, { c: "h" }) + d.g("out", 176, 102, srv(0, 0, false), { c: "h slow" }) }),
        lines: [
          { by: "raghunandan", say: "It was at a big chat service. One of its machines had a broken disk.", do: (s) => { s.cam(280, 225, 1.1); s.show("broken"); } },
          { by: "raghunandan", say: "The team brought it back from a snapshot. That's a saved picture of the machine.", do: (s) => { s.cam(); s.hide("broken"); s.show("photo", "out"); s.move("out", 84, 0); } },
          { by: "phoolchand", say: "So it woke up in the past. Like my uncle after lunch.", gap: 0.8, do: (s) => { s.hide("photo", "out"); doPour(s); } },
        ] },
      { name: "The chat", draw: (d) => `<rect width="640" height="400" fill="#e8cdb0"/><path d="M0 310H640V400H0Z" fill="#b98f6e"/><rect x="24" y="50" width="90" height="110" rx="5" fill="#f4a261" stroke="#7a4b2a" stroke-width="7"/><circle cx="69" cy="118" r="18" fill="#ffe29a"/>
          <rect x="148" y="32" width="344" height="274" rx="14" fill="#39434f"/><rect x="158" y="42" width="324" height="254" rx="7" fill="#eef4fa"/>${msg(d, 248, 74, "Lunch?")}${msg(d, 248, 152, "Done!")}${msg(d, 248, 190, "Bye now")}
          ${d.g("hello", 392, 270, msg(d, 0, 0, "Hello!", "#ffd54a"), { c: "h slow" })}
          ${d.num("late", 320, 262, "11 minutes", "earlier", { fill: "#fff1cf" })}
          ${back(196, "#3c8a78", "#1f1b1a")}${back(450, "#94485f", "#3a302b")}`,
        lines: [
          { by: "raghunandan", say: "It worked again! But new messages were gone.", do: (s) => { s.show("hello"); s.move("hello", 0, -158); } },
          { by: "raghunandan", say: "No, not gone. They stood far up, eleven minutes in the past.", cap: "No, not gone. They stood far up, 11 minutes in the past.", gap: 0.8, do: (s) => { s.cam(320, 170, 1.3); s.show("late"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ clock: [1, 2, "Clock", "🕓"], maker: [2.5, 2, "ID maker"], chat: [4, 2, "Chat", "💬"] }, ["clock>maker", "maker>chat"], d.g("m", 320, 260, msg(d, 0, 0, "Hello!", "#dff5e3", 120), { c: "h" }) + d.sign("id", 320, 316, "ID", { fill: "#ffd54a", size: 24 }) + d.sign("tn", 320, 316, "ID = time + number", { fill: "#ffd54a", size: 22 }) + tick(d, "v1", 92, 112) + tick(d, "v2", 320, 112) + tick(d, "v3", 548, 112) + d.g("q", 548, 260, d.text(0, 0, "?", { size: 72, w: 800, fill: "#ffd54a" }), { c: "h" })),
        lines: [
          { say: "Every message gets an ID, its own number.", do: (s) => s.show("m", "id") },
          { say: "The number begins with the time. So the chat can sort by it.", do: (s) => { s.hide("id"); s.show("tn"); s.go("clock", "maker", { t: "time" }); s.go("maker", "chat", { t: "ID", wait: 1700 }); } },
          { say: "The machine was fine again. So why did new messages look old?", gap: 0.8, do: (s) => s.show("v1", "v2", "v3", "q") },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, { tea: false, extra: d.g("slate", 425, 347, `<rect x="-64" y="-27" width="128" height="52" rx="5" fill="#2f3b38" stroke="#a8743f" stroke-width="7"/>${d.text(0, 6, "Tea today", { size: 20, w: 700, fill: "#fff", id: "chalk" })}`) + d.g("glass", 262, 302, `<path d="M-11 0h22l-3 25h-16z" fill="#fff"/><path d="M-9 5h18l-2 18h-14z" fill="#a85f2c"/>`) + d.g("arm", 262, 302, `<path d="M42 30Q34 34 14 14" stroke="#d08a3a" stroke-width="15" fill="none" stroke-linecap="round"/><circle cx="12" cy="13" r="8" fill="#bd8050"/>`) }),
        lines: [
          { by: "jyotsna", say: "The chat sorts badly. Let's repair the sorting!", do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "I write the day on my slate. If I wake up in yesterday, is the slate bad?", gap: 0.8, do: (s) => { s.cam(430, 260, 1.35); s.set("chalk", "Yesterday"); } },
          { by: "jyotsna", say: "No. The slate only believes you. Who told the machine the time?", gap: 0.8, do: (s) => { s.cam(360, 250, 1.3); s.hide("arm"); s.move("glass", 0, 40); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(17, 40, "Before the next machine comes back"),
        lines: [
          { say: "Now you. Another machine comes back from a snapshot. What do you do?", ask: [{ l: "A", t: "First check its clock" }, { l: "B", t: "Start now, correct the clock later" }, { l: "C", t: "Move the messages by hand" }] },
          { best: "A", say: "", gap: 0.7, answers: { A: "Good choice! The machine gives no numbers until its clock is right. The chat stays in order.", B: "That's what happened here. The first minute was enough for wrong numbers. A is better: first the clock, then the numbers.", C: "That helps today's chat. But the next machine makes the same trouble. A is better: first the clock, then the numbers." } },
        ] },
      { name: "The cause", draw: (d) => `${living()}${d.wallClock(96, 204, 4, 20, 1.3)}${grandpa(d)}${letter(d)}${watch(d, "slow", 9, "h")}${watch(d, "right", 20, "h")}${d.sign("behind", 170, 90, "11 minutes behind", { fill: "#ffd54a", size: 24 })}
          ${env(d, "e1", 400, 250)}${env(d, "e2", 400, 250)}${env(d, "e3", 400, 250)}
          ${d.g("book", 530, 320, `<path d="M-84 -36Q-42 -46 0 -36Q42 -46 84 -36V34Q42 24 0 34Q-42 24 -84 34Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><path d="M0 -36V34" stroke="#c9b48f" stroke-width="3"/>${d.text(0, 4, "Last time: ?", { size: 22, w: 800 })}`, { c: "h" })}
          ${rule(d, ["A clock can be wrong.", "Check it before you believe it."])}`,
        lines: [
          { say: "Here's the cause. The machine's clock was eleven minutes behind.", cap: "Here's the cause. The machine's clock was 11 minutes behind.", do: (s) => s.show("slow", "behind") },
          { say: "A minute later, a time service corrected it. But wrong numbers were already out.", do: (s) => { s.hide("slow", "behind"); s.show("right", "e1", "e2", "e3"); s.move("e1", 30, -170); s.move("e2", 110, -200); s.move("e3", 180, -150); } },
          { say: "And the new program knew no earlier time to compare with.", gap: 0.6, do: (s) => s.show("book") },
          { say: "A clock can be wrong. Check it before you believe it.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ clock: [1, 2, "Clock", "🕓"], maker: [2.7, 2, "ID maker"], chat: [4, 2, "Chat", "💬"] }, ["clock>maker", "maker>chat"], d.text(216, 92, "Clock right?", { size: 21, w: 800, fill: "#fff" }) + `<rect x="184" y="134" width="10" height="48" rx="4" fill="#cfd8e6"/>` + d.g("shut", 0, 0, `<rect x="190" y="148" width="62" height="15" rx="7" fill="#ffd54a"/><path d="M204 148l10 15M224 148l10 15" stroke="#7a2b10" stroke-width="4"/>`) + d.g("open", 0, 0, `<rect x="182" y="106" width="15" height="42" rx="7" fill="#ffd54a"/>`, { c: "h" }) + tick(d, "ok", 232, 134) + d.sign("note", 351, 262, ["📓 Not before", "this time"], { fill: "#fffdf6", size: 21 }) + d.sign("price", 320, 352, "The price: a slower start", { fill: "#fff1cf" })),
        lines: [
          { by: "raghunandan", say: "Now the ID maker waits for a checked clock.", do: (s) => { s.hide("shut"); s.show("open", "ok"); } },
          { by: "raghunandan", say: "And a notebook says: never go earlier than this time. The price: the start takes a little longer.", gap: 0.8, do: (s) => s.show("note", "price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Who wakes up should first", "ask what day it is."], "Check the clock first, then give out numbers.", "Ask first, then write", oldMan(d)),
        lines: [
          { by: "phoolchand", say: "Who wakes up should first ask what day it is.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "Check the clock first, then give out numbers.", do: (s) => s.show("l2") },
          { say: "And grandfather? He read yesterday's news again, and enjoyed it.", gap: 0.8, do: (s) => s.show("l3", "turn") },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam(320, 200, 1.03) },
        ] },
    ] };
})();
