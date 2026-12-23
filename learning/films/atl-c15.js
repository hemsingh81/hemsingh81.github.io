/* The film of Chapter 15 of The Architecture Atlas: the buffalo called Cloud */
(() => {
  const T = window.LabFilm.team;
  // Badal: origin at her feet, head to the left
  const badal = (d, id, x, y, s = 1, c = "slow") => d.g(id, x, y, `
    <path d="M78 -96q34 14 22 62" stroke="#3f434c" stroke-width="7" fill="none" stroke-linecap="round"/><ellipse cx="100" cy="-30" rx="8" ry="13" fill="#2b2e35"/>
    <g stroke="#43474f" stroke-width="22" stroke-linecap="round"><path d="M-40 -50V-10M-4 -46V-10M40 -46V-10M68 -54V-10"/></g>
    <ellipse cx="18" cy="-82" rx="84" ry="52" fill="#555a64"/>
    <path d="M-30 -110L-80 -118L-72 -62L-28 -54Z" fill="#555a64"/>
    <path d="M-96 -132C-138 -142 -144 -176 -118 -188C-128 -168 -116 -154 -84 -150ZM-58 -132C-16 -142 -10 -176 -36 -188C-26 -168 -38 -154 -70 -150Z" fill="#d8cdb6"/>
    <path d="M-106 -136Q-77 -164 -48 -136L-56 -86Q-77 -68 -98 -86Z" fill="#4b4f59"/>
    <ellipse cx="-108" cy="-130" rx="16" ry="9" fill="#4b4f59"/><ellipse cx="-46" cy="-130" rx="16" ry="9" fill="#4b4f59"/>
    <ellipse cx="-77" cy="-88" rx="26" ry="17" fill="#7a7f89"/><circle cx="-87" cy="-88" r="4" fill="#2b2e35"/><circle cx="-67" cy="-88" r="4" fill="#2b2e35"/>
    <path d="M-97 -119q7 -6 14 0M-71 -119q7 -6 14 0" stroke="#17181c" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M-100 -68Q-77 -52 -54 -68" stroke="#a8483a" stroke-width="6" fill="none"/>
    <g data-id="${id}-bell"><path d="M-90 -40Q-90 -62 -77 -62T-64 -40Z" fill="#e3ae3c"/><circle cx="-77" cy="-38" r="4" fill="#a97b1f"/></g>`, { s, c });
  const can = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-24 0V-42L-14 -54V-64H14V-54L24 -42V0Z" fill="#cfd8df" stroke="#8b99a6" stroke-width="3"/><path d="M-24 -30H24" stroke="#8b99a6" stroke-width="3"/>`, { s, c });
  const tank = (x, y, w = 150, h = 130) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2 + 14} 0v16M${w / 2 - 14} 0v16" stroke="#8b99a6" stroke-width="9"/><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="26" fill="#cfd8df" stroke="#8b99a6" stroke-width="4"/><path d="M${-w / 2 + 20} ${-h + 18}v${h - 40}" stroke="#ffffffaa" stroke-width="10" stroke-linecap="round"/></g>`;
  const cloud = (x, y, s = 1, f = "#fff") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-60 20a26 26 0 0 1 6 -50a36 36 0 0 1 66 -10a30 30 0 0 1 46 26a19 19 0 0 1 -6 34Z" fill="${f}"/></g>`;
  const evening = () => `<rect width="640" height="400" fill="#f1cfa9"/><path d="M0 230Q120 150 250 230T520 220Q590 180 640 212V400H0Z" fill="#b9a98a"/><path d="M0 270Q200 232 380 272T640 262V400H0Z" fill="#a3ab79"/><path d="M0 340H640V400H0Z" fill="#b9935f"/>`;
  const house = (d) => `<rect x="40" y="186" width="230" height="160" fill="#f7ead2"/><path d="M24 190L155 126L286 190Z" fill="#b5664a"/><rect x="72" y="212" width="166" height="134" rx="8" fill="#6d5a4c"/>${d.g("tk", 0, 0, tank(155, 322, 130, 92))}`;
  const chiller = (d, x, y, t = "") => `<g transform="translate(${x} ${y})"><rect x="-66" y="-116" width="132" height="132" rx="10" fill="#59707e"/><circle cy="-62" r="36" fill="#3b4c57"/><path d="M0 -62L0 -94M0 -62L28 -46M0 -62L-28 -46" stroke="#8ea3b0" stroke-width="10" stroke-linecap="round"/><circle cy="-62" r="8" fill="#cfd8df"/></g>`;
  const note = (d, id, x, y, W, t, fill = "#ffd54a", c = "h", size = 19) => d.g(id, x, y, `<rect x="${-W / 2}" y="-20" width="${W}" height="40" rx="10" fill="${fill}"/>${d.text(0, 7, t, { size, w: 800 })}`, { c });
  const WHO = ["nachiket", "lopamudra", "tukaram", "gargi"];
  const boxes = (d, repair) => d.system({ sen: [1, 1.6, "Sensor", "🌡️"], box: [2, 1.6, "Box", "📦", repair ? { fill: "#ffd54a" } : {}], net: [3, 1.6, "Network", "📡"], cld: [4, 1.6, "Cloud", "☁️"], cool: [2, 3.4, "Cooling", "❄️"] }, ["sen>box", "box>net", "net>cld", "box>cool"]);

  window.LabFilm.films["atl-c15"] = { title: "The buffalo called Cloud", cast: { ...T },
    scenes: [
      { name: "The village", draw: (d) => `${evening()}${house(d)}${badal(d, "b", 470, 366, 1.05)}
          ${d.g("tt", 0, 0, d.text(320, 66, "The buffalo called Cloud", { size: 36, w: 800, fill: "#4a2f2a" }))}
          ${d.g("glow", 155, 276, `<ellipse rx="86" ry="62" fill="#bfe6ff" opacity=".45"/>`, { c: "h" })}${d.bubble("ask", 196, 170, "Cool now?", { fill: "#fff" })}`,
        lines: [
          { say: "This is Badal. Her name means cloud. She always comes home, but nobody knows when.", gap: 0.5, do: (s) => { s.cam(450, 270, 1.3); s.on("b-bell", "shake"); } },
          { say: "And this is a milk chiller. It asks a cloud, too.", gap: 0.8, do: (s) => { s.off("b-bell", "shake"); s.hide("tt"); s.cam(190, 250, 1.35); s.show("glow", "ask"); } },
        ] },
      { name: "The sour milk", draw: (d) => d.talk(d.naksha(), ["ambalika", "tukaram"], { tea: false, extra: `
          ${can(d, "can", 320, 368, 1.5)}${d.g("lid", 320, 270, `<rect x="-28" y="-6" width="56" height="12" rx="6" fill="#aab7c2"/><circle cy="-10" r="6" fill="#8b99a6"/>`, { c: "slow" })}
          ${d.g("smell", 320, 252, `<g stroke="#7fae6a" stroke-width="6" fill="none" stroke-linecap="round"><path d="M-24 0q-14 -18 0 -34t0 -34"/><path d="M0 -8q-14 -18 0 -34t0 -34"/><path d="M24 0q-14 -18 0 -34t0 -34"/></g>`, { c: "h" })}
          ${d.num("big", 320, 52, "31,000 litres", "sour in one evening")}` }),
        lines: [
          { say: "Friday morning in Bhopal. Ambalika puts a milk can on the table, and opens the lid.", gap: 0.4, do: (s) => { s.move("lid", 62, -34); s.show("smell"); } },
          { by: "ambalika", say: "Yesterday this was the best milk in the district.", gap: 0.5, do: (s) => s.look("ambalika", 1.35) },
          { by: "tukaram", say: "And today it could walk home alone.", gap: 0.8, do: (s) => s.look("tukaram", 1.35) },
          { by: "ambalika", say: "Sixty-two villages lost their milk. Thirty-one thousand litres, in one evening!", cap: "62 villages lost their milk. 31,000 litres, in one evening!", gap: 0.8, do: (s) => { s.cam(); s.hide("smell"); s.show("big"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<rect x="0" y="330" width="640" height="70" fill="#a9b7ac"/>
          ${tank(250, 320, 200, 170)}
          <g transform="translate(250 236)"><rect x="-12" y="-66" width="24" height="112" rx="12" fill="#fff" stroke="#59707e" stroke-width="3"/><circle cy="52" r="19" fill="#d9735c"/>${d.g("merc", 0, 40, `<rect x="-5" y="-30" width="10" height="34" fill="#d9735c"/>`)}${d.g("merc2", 0, 40, `<rect x="-5" y="-92" width="10" height="96" rx="5" fill="#d9735c"/>`, { c: "h" })}</g>
          ${note(d, "t1", 250, 128, 110, "3.5 °C", "#fff", "")}${note(d, "t2", 250, 128, 110, "19.7 °C", "#ffd0bd")}
          ${chiller(d, 420, 320)}${note(d, "nb", 420, 184, 130, "Not broken", "#fff")}
          ${can(d, "m1", 58, 344, 1, "h")}${can(d, "m2", 112, 356, 1, "h")}${can(d, "m3", 76, 384, 1, "h")}
          ${d.laptop("lap", 556, 300, `<rect x="-100" y="-60" width="200" height="118" rx="4" fill="#8fd6a3"/>${d.text(0, 12, "3.5 °C", { size: 40, w: 800 })}`, { s: 0.7, c: "h" })}`,
        lines: [
          { say: "On Thursday evening, families bring their warm milk, as always.", gap: 0.4, do: (s) => s.show("m1", "m2", "m3") },
          { say: "The cooling machine isn't broken. The thermometer works. But the machine is silent.", gap: 0.6, do: (s) => { s.hide("t1", "merc"); s.show("t2", "merc2", "nb"); } },
          { say: "And far away, a screen shows three and a half degrees, in friendly green. Why?", cap: "And far away, a screen shows 3.5 degrees, in friendly green. Why?", gap: 1, do: (s) => s.show("lap") },
        ] },
      { name: "How it works", draw: (d) => `${boxes(d)}
          ${note(d, "km", 472, 62, 130, "1,400 km", "#fff")}
          ${d.g("dig", 396, 268, `<rect x="-44" y="-12" width="88" height="26" rx="13" fill="#3d3a39"/><path d="M-32 -12V-48H6V-12ZM6 -30H36V-12H6Z" fill="#e8b93a"/><rect x="-26" y="-42" width="24" height="20" fill="#dfeaf0"/><path d="M34 -30L66 -68L84 -38" stroke="#e8b93a" stroke-width="9" fill="none"/><path d="M72 -40h24l-6 18h-14z" fill="#e8b93a"/>`, { c: "h" })}
          ${d.g("cut", 472, 123, `<rect x="-22" y="-6" width="44" height="12" fill="#1d3550"/><path d="M-14 -12l8 24M6 -12l8 24" stroke="#9aa5b4" stroke-width="4"/>`, { c: "h" })}`,
        lines: [
          { say: "The chiller has a sensor and a small box. Every ten seconds, the box asks the cloud.", cap: "The chiller has a sensor and a small box. Every 10 seconds, the box asks the cloud.", gap: 0.4, do: (s) => { s.go("sen", "box", { t: "3.5 °C" }); s.go("box", "net", { t: "3.5 °C", wait: 1300 }); s.go("net", "cld", { t: "3.5 °C", wait: 2600 }); } },
          { say: "The cloud is fourteen hundred kilometres away. It answers: cool, or stop.", cap: "The cloud is 1,400 kilometres away. It answers: cool, or stop.", gap: 0.5, do: (s) => { s.show("km"); s.go("cld", "net", { t: "cool", fill: "#bfe6ff" }); s.go("net", "box", { t: "cool", fill: "#bfe6ff", wait: 1300 }); s.go("box", "cool", { t: "cool", fill: "#bfe6ff", wait: 2600 }); } },
          { say: "Then a road machine cuts a cable.", gap: 0.8, do: (s) => { s.hide("km"); s.show("dig", "cut"); s.on("net-cld", "dead"); s.go("box", "net", { t: "3.5 °C", stop: true, wait: 600 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.naksha(), WHO, { extra: `
          ${d.g("sat", 84, 108, `<rect x="-14" y="-14" width="28" height="28" rx="4" fill="#59707e"/><path d="M-50 -8h30v16h-30zM20 -8h30v16h-30z" fill="#4a78b5"/><path d="M0 14l-8 12h16z" fill="#59707e"/>`, { c: "h slow" })}
          ${note(d, "g1", 280, 100, 250, "3.5 °C, from 17:10", "#8fd6a3")}${note(d, "g2", 280, 100, 250, "3.5 °C, from 17:10", "#c3c8cd")}
          ${d.g("old", 0, 0, `${d.person("oldman", 320, 262, { style: "old", hair: "#eeeeee", moustache: "#f4f4f4", cloth: "#e9e2cf", skin: "#a8673f", s: 1.25 })}<path d="M278 142Q276 104 320 104T362 142Q320 124 278 142Z" fill="#fdfaf2" stroke="#d8d0bd" stroke-width="3"/>${tank(150, 310, 130, 130)}<rect x="430" y="196" width="92" height="120" rx="10" fill="#dfe3e6"/><path d="M476 280L444 232" stroke="#c4483a" stroke-width="16" stroke-linecap="round"/><circle cx="476" cy="280" r="14" fill="#59707e"/><path d="M356 282Q410 250 444 234" stroke="#e9e2cf" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="446" cy="232" r="11" fill="#a8673f"/>${d.table()}`, { c: "h" })}` }),
        lines: [
          { by: "nachiket", say: "We need a second network. Satellites!", gap: 0.6, do: (s) => { s.look("nachiket", 1.3); s.show("sat"); s.move("sat", 60, -6); } },
          { by: "lopamudra", say: "The green number was old. It wasn't a temperature. It was a memory.", gap: 0.8, do: (s) => { s.hide("sat"); s.cam(); s.show("g1"); setTimeout(() => { s.hide("g1"); s.show("g2"); }, 1800); } },
          { by: "tukaram", say: "Twelve villages are fine. In one of them, an old man turned a red switch by hand.", cap: "12 villages are fine. In one of them, an old man turned a red switch by hand.", gap: 0.8, do: (s) => { s.hide("g1", "g2", ...WHO); s.show("old"); } },
          { by: "gargi", say: "What does the box do when it hears nothing?", gap: 0.8, do: (s) => { s.hide("old"); s.show(...WHO); s.look("gargi", 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "10:00, and the network can fail again tonight"),
        lines: [
          { say: "Now you. The next warm milk comes this evening. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Put a second SIM card, from another phone company, into all 1,900 chillers" },
            { l: "B", t: "Write a cooling rule today, and send it to all 1,900 chillers tonight" },
            { l: "C", t: "Give every village a paper card about the red switch, and test the rule on 19 chillers" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Both companies use the same cable here. And the chiller would still wait for permission. C is better: the card helps tonight, even without a network.",
            B: "The rule is right, but the hurry isn't. One mistake would reach every tank at once. C is better: help by hand tonight, and test the rule on a few.",
            C: { say: "Good choice! The card works tonight, without any software. And nineteen chillers show if the rule cools real milk.", cap: "Good choice! The card works tonight, without any software. And 19 chillers show if the rule cools real milk." } } },
        ] },
      { name: "The cause", draw: (d) => `${evening()}${cloud(510, 130, 1.3)}
          ${tank(120, 320, 150, 140)}<rect x="196" y="236" width="56" height="50" rx="8" fill="#59707e"/><circle cx="212" cy="252" r="5" fill="#f0c75e"/>
          <path d="M252 258Q310 250 340 220" stroke="#4a3f38" stroke-width="5" fill="none"/><path d="M392 184Q430 160 470 150" stroke="#4a3f38" stroke-width="5" fill="none"/><path d="M340 204l12 26M376 172l12 26" stroke="#c4483a" stroke-width="4"/>
          ${d.bubble("may", 250, 192, "May I cool?", { fill: "#fff" })}
          ${note(d, "off", 120, 118, 90, "OFF", "#fff", "h", 24)}
          ${note(d, "safe", 190, 74, 270, "Safe for the machine", "#fff")}
          ${note(d, "dec", 510, 122, 110, "Decision", "#ffd54a")}
          ${d.g("garg", 0, 0, d.who("gargi", 560, 356, 0.85), { c: "h" })}
          ${d.rule("The milk was here.", "The decision was far away.")}`,
        lines: [
          { say: "Here's the cause. The box hears nothing for one minute, and switches the cooling off.", gap: 0.5, do: (s) => { s.show("may"); setTimeout(() => s.show("off"), 2500); s.show("off"); } },
          { by: "gargi", say: "Off is safe. But safe for whom?", gap: 0.8, do: (s) => { s.hide("may"); s.show("garg", "safe"); } },
          { say: "The milk was here. The decision was far away.", gap: 1.1, do: (s) => { s.hide("garg", "safe"); s.show("dec"); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${boxes(d)}
          ${d.g("cut", 472, 123, `<rect x="-22" y="-6" width="44" height="12" fill="#1d3550"/><path d="M-14 -12l8 24M6 -12l8 24" stroke="#9aa5b4" stroke-width="4"/>`)}
          ${d.g("ybox", 244, 123, `<rect x="-60" y="-27" width="120" height="54" rx="12" fill="#ffd54a" opacity=".3"/>`, { c: "h" })}
          ${note(d, "dec", 548, 68, 110, "Decision", "#ffd54a", "slow")}
          ${d.g("diary", 120, 250, `<rect x="-38" y="-32" width="76" height="64" rx="6" fill="#fffdf6"/><path d="M-26 -32v64" stroke="#c4483a" stroke-width="4"/>${d.text(8, 6, "Diary", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.then("Before: 31,000 litres sour", "Now: 0 litres", 344)}
          ${d.sign("cost", 320, 344, "The price: 19 days for an update", { size: 20 })}`,
        lines: [
          { say: "Now the box decides alone. Too warm? Cool. Cold enough? Stop.", gap: 0.5, do: (s) => { s.move("dec", -304, 0); s.show("ybox"); s.go("box", "cool", { t: "cool", fill: "#bfe6ff", wait: 1800 }); } },
          { say: "The cloud sends only wishes. The box keeps a diary, and sends it later.", gap: 0.5, do: (s) => { s.hide("dec", "cut"); s.show("diary"); s.go("cld", "box", { t: "4 °C, please", ms: 1800 }); s.go("box", "cld", { t: "diary", wait: 2300, ms: 1800 }); } },
          { say: "Weeks later, they cut the network again, on purpose. Not one litre is lost.", gap: 0.8, do: (s) => { s.show("cut", "before", "after"); s.on("net-cld", "dead"); } },
          { say: "The price: a new program needs nineteen days to reach every village.", cap: "The price: a new program needs 19 days to reach every village.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("cost"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["If it can't wait for", "the worst day, decide it here."], "The box decides, and tells the truth later.", "Badal is home. She's still not a clock.", `
          <rect x="18" y="156" width="112" height="160" fill="#f7ead2"/><path d="M10 160L74 112L138 160Z" fill="#b5664a"/><rect x="34" y="204" width="80" height="112" rx="6" fill="#6d5a4c"/><circle cx="74" cy="184" r="9" fill="#ffd54a" class="fl-lamp"/>
          ${badal(d, "b", 140, 366, 0.62)}`),
        lines: [
          { by: "gargi", say: "If it can't wait for the worst day, decide it here.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "The cloud may wish. The box decides, and tells the truth later.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "ambalika", say: "And Badal always comes home. She's just not a clock.", gap: 0.8, do: (s) => { s.show("l3"); s.move("b", -30, 0); s.on("b-bell", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.off("b-bell", "shake") },
        ] },
    ] };
})();
