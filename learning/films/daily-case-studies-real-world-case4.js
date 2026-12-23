/* Daily case film: eight lamps, one forgotten (the release that missed one server) */
(() => {
  const T = window.LabFilm.people({
    architect: ["w83", "The architect", { style: "long", hair: "#211a18", bindi: 1, cloth: "#2f7f7c", skin: "#b97a4b" }],
    engineer: ["m88", "The engineer", { style: "curly", hair: "#221b19", glasses: 1, cloth: "#b0812f", skin: "#a96b3d" }],
    manager: ["w87", "The delivery manager", { style: "bob", hair: "#4a413d", glasses: 1, cloth: "#94485f", skin: "#c58a5a" }] });
  const room = (d, o) => d.room("#efe8d8", "#c9b48f", o);
  // one hanging lamp: the shade at (0,0); on = warm, else old and dusty
  const bulb = (on) => on
    ? `<circle cy="20" r="36" fill="#ffd66b" opacity=".3"/><circle cy="18" r="16" fill="#ffe08a"/><path d="M-24 10C-24 -22 24 -22 24 10Z" fill="#2f7f7c"/>`
    : `<circle cy="18" r="16" fill="#77716a"/><path d="M-24 10C-24 -22 24 -22 24 10Z" fill="#8b857b"/><g fill="#c9c2b4"><circle cx="-10" cy="-4" r="3"/><circle cx="7" cy="-9" r="2.5"/><circle cx="13" cy="2" r="2"/></g><path d="M14 8q14 8 10 22M14 8q2 14 12 18" stroke="#d8d3c8" stroke-width="1.5" fill="none"/>`;
  const hang = (d, id, x, y, on, s = 1, cord = 80) => d.g(id, x, y, `<path d="M0 ${-cord}V-12" stroke="#2c2a28" stroke-width="3"/>${bulb(on)}`, { s });
  const paper = (d, id, x, y, rot, c = "h") => d.g(id, x, y, `<g transform="rotate(${rot})"><rect x="-27" y="-15" width="54" height="30" rx="3" fill="#fffdf6" stroke="#0004" stroke-width="1.5"/>${d.text(0, 6, "Order", { size: 16, w: 700 })}</g>`, { c });
  // a small server with its own lamp; p = [x, y] of server k
  const AT = (k) => [182 + (k % 4) * 54, k < 4 ? 160 : 250];
  const green = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="9" fill="#35c46a" stroke="#0f2138" stroke-width="2"/>`, { c });
  const server = (d, k) => { const [x, y] = AT(k); return d.g("s" + k, x, y, `<rect x="-22" y="-32" width="44" height="64" rx="7" fill="#e6edf6"/><path d="M-12 2h24M-12 12h24" stroke="#8793a0" stroke-width="4" stroke-linecap="round"/>${d.text(0, 28, String(k + 1), { size: 16, w: 800 })}<circle cy="-16" r="9" fill="#8793a0" stroke="#0f2138" stroke-width="2"/>`, { c: "h" }) + green(d, "g" + k, x, y - 16); };
  const servers = (d, hidden) => Array.from({ length: 8 }, (_, k) => hidden ? server(d, k) : server(d, k).replace('class="h"', 'class=""')).join("");
  const wires = (d) => `${d.wire("w1", 118, 205, 154, 205)}${d.wire("w2", 372, 205, 396, 205)}${d.wire("w3", 486, 205, 500, 205)}`;
  const dotted = `<rect x="396" y="170" width="90" height="70" rx="12" fill="#ffffff0d" stroke="#e8eef7" stroke-width="3" stroke-dasharray="8 8"/>`;
  const sys = (d, hidden) => `${d.grid()}${wires(d)}${d.node("release", 66, 205, "Release", { w: 108 })}${d.node("market", 562, 205, "Market", { w: 124, icon: "📈" })}${dotted}${servers(d, hidden)}`;
  const mini = (d, id, x, style, cloth, skin) => d.g(id, 0, 0, `${d.person(id + "-face", x, 325, { style, hair: "#2a211d", cloth, skin, s: 0.6 })}<rect x="${x - 44}" y="365" width="88" height="10" rx="3" fill="#a8743f"/>`, { c: "h" });
  const ladder = (x, y, h, w = 76) => `<path d="M${x - w / 2} ${y + h}L${x - w / 4} ${y}M${x + w / 2} ${y + h}L${x + w / 4} ${y}" stroke="#8a5a35" stroke-width="9" stroke-linecap="round"/>${Array.from({ length: Math.floor(h / 36) }, (_, k) => { const t = (k + 0.6) * 36, half = w / 4 + (t / h) * (w / 4); return `<path d="M${x - half} ${y + t}H${x + half}" stroke="#a8743f" stroke-width="8"/>`; }).join("")}`;

  window.LabFilm.films["daily-case-studies-real-world-case4"] = { title: "Eight lamps, one forgotten", cast: { ...T },
    scenes: [
      { name: "The lamps", draw: (d) => `<rect width="640" height="400" fill="#3b3550"/><path d="M0 330L170 262H470L640 330V400H0Z" fill="#6a5347"/><path d="M0 330L170 262V60L0 0ZM640 330L470 262V60L640 0Z" fill="#484063"/><rect x="286" y="170" width="68" height="92" fill="#f0a96a" opacity=".55"/>
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => hang(d, "a" + k, 54 + k * 76, 214, k < 7, 1.1, 40)).join("")}
          <path d="M20 170H620" stroke="#2c2a28" stroke-width="5"/>
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => d.g("n" + k, 54 + k * 76, 292, `<circle r="19" fill="#fffdf6"/>${d.text(0, 8, String(k + 1), { size: 22, w: 800 })}`, { c: "h" })).join("")}
          ${d.title("Eight lamps,", "one forgotten", 58)}`,
        lines: [ { say: "Eight lamps get a new light. Count with me. One, two, three... seven.", cap: "Eight lamps get a new light. Count with me. 1, 2, 3 … 7.", gap: 0.8, do: (s) => s.show("n0", "n1", "n2", "n3", "n4", "n5", "n6") } ] },
      { name: "Monday", draw: (d) => `${room(d)}
          ${d.g("eng", 0, 0, `<path d="M112 228L108 296M150 228L154 296" stroke="#3c4a63" stroke-width="22" stroke-linecap="round"/><path d="M100 302h20M146 302h20" stroke="#2a211d" stroke-width="10" stroke-linecap="round"/>`)}
          ${ladder(132, 150, 250, 132)}
          ${d.g("eng2", 0, 0, `<path d="M112 228L108 296M150 228L154 296" stroke="#3c4a63" stroke-width="22" stroke-linecap="round"/><path d="M100 302h20M146 302h20" stroke="#2a211d" stroke-width="10" stroke-linecap="round"/>${d.who("engineer", 130, 162, 1.05)}<g transform="translate(196 196)"><rect x="-34" y="-20" width="68" height="46" rx="5" fill="#c48d4c"/><circle cx="-18" cy="-24" r="11" fill="#ffe08a"/><circle cx="3" cy="-27" r="11" fill="#ffe08a"/><circle cx="22" cy="-23" r="11" fill="#ffe08a"/><path d="M-34 -20h68" stroke="#8a5a35" stroke-width="5"/><circle cx="-28" cy="20" r="12" fill="#a96b3d"/></g><g data-id="heart" class="h"><path d="M96 216Q94 196 122 196" stroke="#b0812f" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="128" cy="194" r="13" fill="#a96b3d"/></g>`)}
          ${d.who("manager", 356, 262, 1.2)}${d.who("architect", 530, 262, 1.2)}
          <path d="M258 326H640V400H258Z" fill="#a8743f"/><path d="M258 326H640V336H258Z" fill="#fff3"/>${d.cups(566)}`,
        lines: [
          { by: "manager", say: "Did you change all the lamps?", gap: 0.5, do: (s) => s.cam(330, 205, 1.12) },
          { by: "engineer", say: "Yes, all of them!", gap: 0.5, do: (s) => s.cam(200, 180, 1.3) },
          { by: "architect", say: "Did you count them?", gap: 0.8, do: (s) => s.cam(510, 220, 1.4) },
          { by: "engineer", say: "No. But I have a very good feeling.", gap: 0.8, do: (s) => { s.cam(170, 180, 1.5); s.show("heart"); } },
          { by: "architect", say: "Then please sit down. I know a true story about eight.", gap: 0.6, do: (s) => { s.cam(); s.hide("heart", "eng"); s.move("eng2", 0, 34); } },
        ] },
      { name: "A morning in August", draw: (d) => `${sys(d, true)}
          ${d.sign("date", 130, 56, "1 August 2012", { c: "", size: 22 })}${d.sign("eight", 262, 340, "8 servers", { size: 22 })}
          ${d.g("q", 441, 205, d.text(0, 16, "?", { size: 46, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "It's August, twenty twelve. A large trading company puts new software on eight servers.", cap: "It's August 2012. A large trading company puts new software on 8 servers.", gap: 0.4, do: (s) => { s.show("s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "eight"); } },
          { say: "Seven servers get it. One is missed.", gap: 0.8, do: (s) => { [0, 4].forEach((k, i) => s.send([[66, 205], AT(k)], { t: "new", fill: "#c9f2d6", wait: i * 500 })); s.show("g0", "g1", "g2", "g3", "g4", "g5", "g6"); } },
          { say: "Here a check should stand. But this place is empty.", gap: 0.8, do: (s) => { s.cam(440, 205, 1.8); s.show("q"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.grid()}
          <g transform="translate(-118 8)">${servers(d, false).replace(/<g data-id="g([0-6])" class="h">/g, '<g data-id="g$1" class="">')}</g>
          <rect x="330" y="108" width="280" height="200" rx="14" fill="#0f1d30" stroke="#e8eef7" stroke-width="4"/>${d.text(470, 140, "Market", { size: 24, w: 800, fill: "#fff" })}<path d="M352 262l34 -30l30 14l34 -52l32 36l36 -60l34 40l36 -28" stroke="#7df0a8" stroke-width="5" fill="none" stroke-linejoin="round"/><path d="M352 284H590" stroke="#ffffff40" stroke-width="3"/>
          ${d.wallClock(300, 56, 9, 30)}
          ${Array.from({ length: 10 }, (_, k) => paper(d, "o" + k, 368 + (k % 4) * 68 + (k > 7 ? 68 : 0), 168 + Math.floor(k / 4) * 48 + (k % 2) * 8, ((k * 37) % 24) - 12)).join("")}
          ${d.num("lost", 470, 205, "45 minutes", "more than $460 million")}
          ${d.g("q", 160, 104, d.text(0, 16, "?", { size: 56, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "Then trading opens. A huge number of orders goes out. And nobody wants them.", gap: 0.5, do: (s) => { [0, 1, 2, 3, 4, 5].forEach((k) => s.send([[118, 213], [460, 210]], { t: "Order", fill: "#fffdf6", wait: k * 500 })); s.show("o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7", "o8", "o9"); } },
          { say: "Forty-five minutes later, more than four hundred and sixty million dollars are lost.", cap: "45 minutes later, more than $460 million are lost.", gap: 0.8, do: (s) => { s.hide("o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7", "o8", "o9"); s.show("lost"); } },
          { say: "Seven of eight servers have the new software. So where do these orders come from?", gap: 0.8, do: (s) => { s.hide("lost"); s.cam(170, 190, 1.6); s.show("q"); } },
        ] },
      { name: "The team talks", draw: (d) => `${d.talk(room(d), ["manager", "engineer", "architect"])}
          <g transform="translate(316 356) rotate(96) scale(1.15)">${bulb(false)}</g>
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => d.g("m" + k, 466 + ((k * 29) % 46) - 20, 370 - k * 8, `<g transform="rotate(${((k * 41) % 30) - 15})"><rect x="-30" y="-17" width="60" height="34" rx="3" fill="#fffdf6" stroke="#8a6a3a" stroke-width="1.5"/><path d="M-28 -15L0 4L28 -15" stroke="#8a6a3a" stroke-width="2" fill="none"/></g>`, { c: "h" })).join("")}
          ${d.sign("mails", 494, 78, "97 emails", { size: 24 })}`,
        lines: [
          { by: "manager", say: "Somebody wasn't careful enough! That's all.", gap: 0.4, do: (s) => s.cam(200, 240, 1.35) },
          { by: "engineer", say: "Or the computer should send an email.", gap: 0.5, do: (s) => s.cam(320, 240, 1.4) },
          { by: "architect", say: "It did. Ninety-seven emails, before trading opened. But they had no owner.", cap: "It did. 97 emails before trading opened. But they had no owner.", gap: 0.8, do: (s) => { s.cam(440, 200, 1.2); s.show("m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "mails"); } },
          { by: "engineer", say: "Oh. So whose job was the check?", gap: 0.8, do: (s) => s.cam(320, 270, 1.5) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 0, "16:00, and your own release is nearly done"),
        lines: [
          { say: "Now you. Your own team puts new software on eight servers today. How do you know that it's done?", cap: "Now you. Your own team puts new software on 8 servers today. How do you know that it's done?", gap: 0.2, ask: [
            { l: "A", t: "There's a tick beside \"Deploy to all servers\"" },
            { l: "B", t: "The release tool says \"success\"" },
            { l: "C", t: "Ask every server for its version. A second person confirms" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The tick only shows that somebody wanted to do it. C is better: ask every server, and a second person confirms.",
            B: "One server can fail, and the tool doesn't see it. C is better: ask every server, and a second person confirms.",
            C: { say: "Good choice! Now you don't believe it. You see it, eight times.", cap: "Good choice! Now you don't believe it. You see it, 8 times." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#3b3550"/><path d="M0 330H640V400H0Z" fill="#6a5347"/><path d="M14 90H490" stroke="#2c2a28" stroke-width="5"/>
          <g data-id="glow" class="h"><circle cx="458" cy="190" r="54" fill="#9dff9a" opacity=".45"/></g>
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => hang(d, "a" + k, 46 + k * 58.8, 172, k < 7, 1, 82) + d.g("n" + k, 46 + k * 58.8, 232, `<rect x="-17" y="-16" width="34" height="32" rx="6" fill="#fffdf6"/>${d.text(0, 8, String(k + 1), { size: 21, w: 800 })}`)).join("")}
          ${[[424, 268, -14], [480, 286, 10], [410, 306, 8], [470, 334, -8]].map(([x, y, r], k) => paper(d, "o" + k, x, y, r)).join("")}
          ${d.g("steps", 566, 190, `<rect x="-58" y="-90" width="116" height="180" rx="8" fill="#fffdf6"/><rect x="-58" y="-90" width="116" height="34" rx="8" fill="#b5533c"/>${d.text(0, -66, "Steps", { size: 21, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.rule('"Done" is only a word.', "Look at every server.")}`,
        lines: [
          { say: "Look at server number eight. Very old code still sleeps there. That day, it wakes up by accident.", gap: 0.6, do: (s) => { s.cam(440, 230, 1.5); s.show("glow", "o0", "o1", "o2", "o3"); } },
          { say: "Don't look for one guilty person. There were no good written steps, and no strong check.", gap: 0.5, do: (s) => { s.cam(); s.show("steps"); } },
          { say: "\"Done\" is only a word. Look at every server.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${sys(d, false)}
          ${d.g("check", 441, 205, `<rect x="-46" y="-36" width="92" height="72" rx="12" fill="#ffd54a"/>${d.text(0, 8, "Check", { size: 22, w: 800 })}`, { c: "h" })}
          ${mini(d, "p1", 420, "bun", "#7d5a94", "#bd8050")}${mini(d, "p2", 502, "short", "#4f7a55", "#94592f")}
          ${d.g("list", 392, 345, `<rect x="-15" y="-20" width="30" height="40" rx="3" fill="#fff"/><path d="M-8 -10h16M-8 0h16M-8 10h16" stroke="#8793a0" stroke-width="3"/>`, { c: "h" })}
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => d.g("k" + k, AT(k)[0] + 19, AT(k)[1] - 30, `<circle r="10" fill="#35c46a" stroke="#fff" stroke-width="1.5"/><path d="M-5 0l3 4l7 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`, { c: "h" })).join("")}
          ${green(d, "new8", AT(7)[0], AT(7)[1] - 16)}
          ${d.sign("old", 344, 304, "Old!", { fill: "#e5484d", ink: "#fff", size: 19 })}
          ${d.sign("stop", 470, 78, "Stop: one name", { size: 22 })}
          ${d.g("oldcode", 262, 328, `<rect x="-58" y="-26" width="116" height="52" rx="6" fill="#8b857b"/><path d="M-58 -26h116" stroke="#c9c2b4" stroke-width="7"/>${d.text(0, 8, "Old code", { size: 19, w: 800 })}`, { c: "h" })}
          <g data-id="lists" class="h"><rect width="640" height="400" fill="#efe8d8"/>
            <g transform="translate(160 200)"><rect x="-80" y="-170" width="160" height="330" rx="8" fill="#fffdf6" stroke="#0003" stroke-width="2"/>${Array.from({ length: 16 }, (_, k) => `<path d="M-58 ${-146 + k * 18}h${116 - ((k * 23) % 40)}" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`).join("")}<ellipse cy="162" rx="86" ry="15" fill="#e2cfa8"/></g>
            <path d="M270 200h70m-18 -16l18 16l-18 16" stroke="#8a5a35" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            <g transform="translate(476 200)"><rect x="-98" y="-112" width="196" height="224" rx="10" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${[0, 1, 2, 3].map((k) => `<rect x="-72" y="${-84 + k * 50}" width="26" height="26" rx="5" fill="#35c46a"/><path d="M-66 ${-71 + k * 50}l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/><path d="M-28 ${-71 + k * 50}h96" stroke="#46586a" stroke-width="8" stroke-linecap="round"/>`).join("")}</g></g>
          ${d.then("No check: 7 of 8", "With a check: 8 of 8", 372)}`,
        lines: [
          { say: "So what helps? A short written list. And a second person who confirms each step, like in an operating room.", gap: 0.5, do: (s) => { s.show("check", "p1", "p2", "list"); s.on("p2", "talk"); } },
          { say: "A script asks every server: which version do you have? Then the missed one is found in time.", gap: 0.5, do: (s) => { s.off("p2", "talk"); [1, 7].forEach((k, i) => s.send([[441, 205], AT(k)], { t: "version?", fill: "#cfe3ff", wait: i * 600 })); s.show("k0", "k1", "k2", "k3", "k4", "k5", "k6", "old", "new8"); } },
          { say: "One person has the right to say stop. And old code goes away.", gap: 0.5, do: (s) => { s.hide("old"); s.show("stop", "oldcode"); s.move("oldcode", -196, 40); } },
          { say: "The price: you must keep the list short. Nobody really reads a long one.", gap: 0.6, do: (s) => s.show("lists") },
          { say: "The trading company needed emergency money. Later, another company bought it. A small check is much cheaper.", gap: 0.8, do: (s) => { s.hide("lists", "oldcode", "p1", "p2", "list"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Try it on Monday", ["Look at each one.", "Don't trust a feeling."], "Every check has an owner.", "Count to eight.", `${ladder(105, 180, 140, 110)}
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => d.g("e" + k, 44 + (k % 4) * 41, k < 4 ? 98 : 156, `<path d="M0 -20V-8" stroke="#2c2a28" stroke-width="3"/><g transform="scale(.7)">${bulb(k < 7)}</g>`)).join("")}
          ${d.g("lit", 167, 156, `<g transform="scale(.7)">${bulb(true)}</g>`, { c: "h" })}`),
        lines: [
          { by: "architect", say: "Look at each one. Don't trust a feeling.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "manager", say: "Give every check a name.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "engineer", say: "I counted the lamps. Seven! I'm going up again.", gap: 0.8, do: (s) => { s.show("l3", "lit"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.on("lit", "hop") },
        ] },
    ] };
})();
