/* The film of a war story: the NAT Gateway that paid twice */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, wall = "", extra = "") => d.talk(d.stall(wall), WHO, { extra });
  const coin = (x, y, r = 8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd54a" stroke="#b8862a" stroke-width="2.5"/>`;
  const bucket = (fill, x = 0, y = 0, w = 40, h = 34) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2 + 3} -34Q0 ${-h - 24} ${w / 2 - 3} -34" transform="translate(0 ${34 - h})" fill="none" stroke="#5a4634" stroke-width="3"/><path d="M${-w / 2} ${-h}H${w / 2}L${w / 2 - 6} 0H${-w / 2 + 6}Z" fill="${fill}"/><ellipse cy="${-h}" rx="${w / 2}" ry="5" fill="#bfe0f2"/></g>`;
  const pockets = (n) => [-1, 1].map((k) => `<g transform="translate(${k * 66} 0)"><path d="M-30 -22Q0 -34 30 -22Q48 34 0 40Q-48 34 -30 -22Z" fill="#8a6a46"/><path d="M-30 -22Q0 -10 30 -22" fill="none" stroke="#5a4026" stroke-width="4"/>${[...Array(n)].map((_, i) => coin(-18 + (i % 4) * 12, -24 + (i % 2) * 5)).join("")}</g>`).join("");
  const man = (d, x, y, s, extra = "") => d.g("man", x, y, `${d.person("gateman", 0, 0, { style: "cap", cloth: "#6a7f5a", skin: "#a96b3d", moustache: "#2a211d", s })}${extra}`, { c: "slow" });
  const gate = (x, y, w = 150, h = 120) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2} 0V${-h}M${w / 2} 0V${-h}" stroke="#6b4329" stroke-width="14"/><path d="M${-w / 2} ${-h * 0.7}H${w / 2}M${-w / 2} ${-h * 0.25}H${w / 2}" stroke="#a5642f" stroke-width="11"/>${[-2, -1, 0, 1, 2].map((k) => `<path d="M${k * w / 6} ${-h * 0.82}V${-h * 0.1}" stroke="#c48d4c" stroke-width="9"/>`).join("")}</g>`;
  const pump = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-22" y="-110" width="44" height="110" rx="9" fill="#3f79b8"/><path d="M-22 -90H-58V-72" stroke="#3f79b8" stroke-width="14" fill="none"/><path d="M0 -110V-134L50 -146" stroke="#2c4b6e" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-58 -62q-7 14 0 19q7 -5 0 -19" fill="#8fc1ff"/></g>`;
  const houses = (x, y) => [0, 1, 2].map((k) => `<g transform="translate(${x + k * 62} ${y - (k % 2) * 14})"><path d="M-36 -44L0 -74L36 -44Z" fill="#c8614a"/><rect x="-30" y="-44" width="60" height="44" fill="#f4e2c0"/><rect x="-8" y="-26" width="16" height="26" fill="#7a4b2a"/></g>`).join("");
  const village = `<rect width="640" height="400" fill="#f7cf94"/><circle cx="420" cy="180" r="50" fill="#ffe08a"/><path d="M0 232Q160 196 320 226T640 214V400H0Z" fill="#8fae66"/><path d="M0 300H640V372H0Z" fill="#d9b98a"/>`;
  const walker = (d, id, x, cloth, style) => d.g(id, x, 0, `${d.person(id + "p", 0, 318, { style, cloth, skin: "#b97a4b", s: 0.62 })}${bucket("#8a8f98", 34, 368, 34)}`, { c: "slow" });
  const pour = (d) => d.g("pour", 462, 292, `<g transform="rotate(-38)"><path d="M-22 0Q-28 -30 0 -32Q28 -30 22 0Z" fill="#cfd4da"/><path d="M-21 -12L-40 -26l6 -4L-18 -21Z" fill="#a5acb4"/><path d="M-14 -31Q0 -52 14 -31" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-36 -2Q-44 12 -42 46" stroke="#b9773a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-54 46h24l-3 26h-18z" fill="#ffffffcc"/><path d="M-51 56h18l-2 14h-14z" fill="#a85f2c"/>`, { c: "h" });
  const pot = `<ellipse cy="2" rx="38" ry="7" fill="#0003"/><path d="M-20 -86H20L16 -72Q40 -58 38 -32Q34 0 0 0Q-34 0 -38 -32Q-40 -58 -16 -72Z" fill="#b8603c"/><ellipse cy="-86" rx="22" ry="7" fill="#8f4528"/><path d="M-34 -42Q0 -30 34 -42" stroke="#e0a06a" stroke-width="5" fill="none"/>`;
  const bill = (d, x, y) => `<g transform="translate(${x} ${y})"><path d="M-56 0H56V188l-14 -9l-14 9l-14 -9l-14 9l-14 -9l-14 9l-14 -9l-14 9Z" fill="#fffdf6" stroke="#0003" stroke-width="2"/>${d.text(0, 28, "Bill", { size: 24, w: 800 })}${[...Array(10)].map((_, k) => `<path d="M-40 ${48 + k * 12}h${40 + (k % 3) * 14}M26 ${48 + k * 12}h16" stroke="#9fb3c4" stroke-width="4"/>`).join("")}</g>`;
  const office = (d, wall, floor, extra) => d.room(wall, floor, { sky: "#ffd9a8", extra: `<g transform="translate(46 254)"><path d="M0 -40C-34 -56 -36 -92 -18 -98C-2 -80 2 -62 0 -40ZM0 -40C32 -54 36 -86 22 -94C6 -80 -2 -64 0 -40Z" fill="#5c9460"/><path d="M-22 -40H22L16 8H-16Z" fill="#c4764a"/></g>${extra}` });

  const two = (d, id, y, a, b) => d.g(id, 408, y, d.text(0, -5, a, { size: 20, w: 700, fill: "#46586a" }) + d.text(0, 21, b, { size: 20, w: 700, fill: "#46586a" }), { c: "h" });
  window.LabFilm.films["az-cost-war1"] = { title: "A coin for every bucket", cast: { ...T },
    scenes: [
      { name: "The water gate", draw: (d) => `${village}${pump(84, 300)}${houses(470, 270)}${gate(316, 344, 190, 140)}
          ${man(d, 316, 260, 1.05)}${d.g("pk", 316, 318, pockets(3))}${d.g("coins", 316, 318, [-1, 1].map((k) => [0, 1, 2, 3, 4].map((i) => coin(k * 66 - 20 + i * 10, -30 - (i % 2) * 6, 9)).join("")).join(""), { c: "h" })}
          ${walker(d, "w1", 70, "#a6583c", "plait")}${walker(d, "w2", 156, "#5c6f9e", "short")}
          <rect x="140" y="8" width="360" height="110" rx="16" fill="#2a2350ee"/>${d.title("A coin for", "every bucket", 56)}`,
        lines: [
          { say: "The water is free. But at this gate, every bucket costs one coin.", gap: 0.9, do: (s) => { s.move("w1", 30, 0); s.move("w2", 20, 0); s.send([[200, 350], [250, 300]], { t: "1", fill: "#ffd54a", ms: 1300 }); s.send([[130, 350], [390, 300]], { t: "1", fill: "#ffd54a", ms: 1600, wait: 900 }); s.show("coins"); } },
        ] },
      { name: "The tea stall", draw: (d) => stall(d, "", `${d.kettle()}${d.g("gate", 225, 328, gate(0, 0, 70, 58), { c: "h" })}${pour(d)}`),
        lines: [
          { by: "raghunandan", say: "A team moved its machines into a private network. That was exactly right.", do: (s) => { s.cam(200, 210, 1.3); } },
          { by: "raghunandan", say: "For the way out, they built one shared gate to the internet.", gap: 0.7, do: (s) => { s.cam(); s.show("gate", "pour"); } },
        ] },
      { name: "The bill", draw: (d) => `${office(d, "#e9e2d4", "#cbb796", `<g transform="translate(574 190)"><rect x="-40" y="-44" width="80" height="84" rx="7" fill="#fff" stroke="#8a5a35" stroke-width="4"/><rect x="-40" y="-44" width="80" height="20" fill="#c8614a"/>${[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${-31 + c * 17}" y="${-14 + r * 16}" width="10" height="9" fill="#cdbfa8"/>`).join("")).join("")}</g>`)}
          ${d.person("boss", 120, 260, { style: "side", cloth: "#5c6f9e", skin: "#c58a5a", glasses: true, s: 1.05 })}${d.table(300)}${d.g("bill", 320, 190, bill(d, 0, 0), { c: "h" })}
          ${d.g("bars", 0, 0, `<rect x="188" y="24" width="270" height="146" rx="12" fill="#fffdf6" stroke="#0002"/>${d.bars("b", 208, 50, 228, [["Machines", 90, "", "#8fc1ff"], ["Gate", 230, "", "#ff9f6b"]], { c: "", ink: "#22303c" })}`, { c: "h" })}
          ${d.g("lamps", 500, 254, [0, 1, 2].map((k) => `<rect x="${k * 38 - 15}" y="-24" width="30" height="48" rx="5" fill="#46586a"/><circle cx="${k * 38}" cy="-10" r="7" fill="#35c46a"/>`).join(""), { c: "h" })}
          ${d.sign("where", 442, 196, "Where?", { size: 30, fill: "#ffd54a" })}`,
        lines: [
          { say: "One month later, the bill came. The gate cost more than all the machines behind it!", gap: 0.8, do: (s) => { s.show("bill", "bars"); } },
          { say: "The machines worked well. So where did the money go?", gap: 0.8, do: (s) => { s.show("lamps", "where"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ m: [1, 2, "Machines", "🖥️"], gate: [2.5, 2, "The gate", "🚪"], net: [4, 2, "Internet", "🌐"], m2: [1, 3, "Machines", "🖥️", { c: "h" }], m3: [1, 4, "Machines", "🖥️", { c: "h" }] }, ["m>gate", "gate>net", "m2>gate", "m3>gate"],
          `${d.sign("nat", 320, 222, "NAT Gateway", { c: "", size: 18 })}
          ${d.g("count", 320, 84, `<rect x="-86" y="-28" width="172" height="56" rx="10" fill="#0f1d30" stroke="#8fc1ff" stroke-width="3"/>${d.g("ticks", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7].map((k) => d.g("t" + k, -66 + k * 19, 0, `<rect x="-6" y="-16" width="12" height="32" rx="3" fill="#7df0a8"/>`, { c: "h" })).join(""))}`, { c: "h" })}
          ${d.sign("who", 320, 320, "Who?", { size: 30, fill: "#ffd54a" })}`),
        lines: [
          { say: "When there's a lot of work, new machines start. The gate lets them reach the internet.", do: (s) => { s.show("m2", "m3"); s.go("m", "gate", { t: "hello" }); s.go("gate", "net", { t: "hello", wait: 1500 }); s.go("m3", "gate", { t: "hello", wait: 700 }); } },
          { say: "The gate counts all the data that goes through it. But who needs so much?", gap: 0.8, do: (s) => { s.show("count", "t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7", "who"); s.on("gate", "hot"); } },
        ] },
      { name: "The big pot", draw: (d) => stall(d, "", `${d.kettle("kettle", 62, 322)}${d.g("pot", 582, 330, `${pot}${d.g("water", 0, -86, `<ellipse rx="17" ry="5" fill="#8fc1ff"/>`, { c: "h" })}`)}
          ${d.g("bub", 456, 100, `<path d="M-110 -40Q-120 -52 -98 -52H98Q120 -52 112 -34V22Q114 40 94 40H44L54 58L20 40H-96Q-118 40 -112 20Z" fill="#fffdf6" stroke="#0002"/><g transform="translate(-68 -6)"><path d="M-18 -24h36l-5 46h-26z" fill="#cfe8ef" stroke="#7a8a96" stroke-width="3"/></g><path d="M-34 -4h50" stroke="#7a4b2a" stroke-width="5" stroke-dasharray="9 7"/>${pump(66, 32, 0.5)}`, { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Too many machines! We should use smaller ones.", gap: 0.8, do: (s) => { s.look("jyotsna", 1.35); } },
          { by: "phoolchand", say: "I need water for every glass. Do I walk to the pump for every glass?", gap: 0.8, do: (s) => { s.show("bub"); s.cam(440, 180, 1.3); } },
          { by: "phoolchand", say: "No. I fill my big pot once.", gap: 0.8, do: (s) => { s.hide("bub"); s.show("water"); s.cam(520, 260, 1.55); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "#7d7391", "#5f5573", "")}${d.table(312)}${bill(d, 320, 196)}<rect width="640" height="400" fill="#1d243844"/>${d.sign("cost", 320, 108, "The gate costs more", { size: 34, fill: "#fff1cf", c: "" })}`,
        lines: [
          { say: "Now you. The gate costs more than the machines. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Look what goes through the gate" }, { l: "B", t: "Buy smaller machines" }, { l: "C", t: "Take the gate away" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Yes! Then you see two big streams. One can stay near, like water in the pot. The other can be much smaller.",
            B: "That saves a little. But the machines aren't the big part of the bill. A is better: look what goes through the gate.",
            C: "Then the machines need another way out, or they can't work. The private network was a good idea. A is better: look what goes through the gate." } },
        ] },
      { name: "The cause", draw: (d) => `${village}${houses(478, 200)}${pump(66, 196, 0.8)}
          <path d="M240 352V150M360 352V150" stroke="#6b4329" stroke-width="13"/><path d="M232 154H368" stroke="#a5642f" stroke-width="13" stroke-linecap="round"/>${man(d, 300, 222, 0.9)}<rect x="252" y="226" width="96" height="126" rx="8" fill="#a5642f"/><path d="M244 226H356" stroke="#6b4329" stroke-width="14" stroke-linecap="round"/><path d="M276 240V346M300 240V346M324 240V346" stroke="#c48d4c" stroke-width="9"/>${d.g("pk", 300, 224, `<g transform="scale(.62)">${pockets(4)}</g>`, { c: "slow" })}
          ${d.g("blue", 0, 0, [130, 400, 520].map((x) => `${bucket("#4a86c5", x, 272, 96, 46)}${d.text(x, 255, "Same files", { size: 16, w: 800, fill: "#fff" })}`).join(""), { c: "h slow" })}
          ${d.g("brown", 0, 0, [190, 410, 530].map((x) => `${bucket("#8a5b3f", x, 366, 96, 46)}${d.text(x, 349, "All logs", { size: 16, w: 800, fill: "#fff" })}`).join("") + `<path d="M150 384H70l14 -9M70 384l14 9" stroke="#5a3820" stroke-width="6" fill="none"/>`, { c: "h slow" })}
          ${d.g("toll", 66, 340, `<path d="M0 36V-30" stroke="#6b4329" stroke-width="9"/><rect x="-36" y="-50" width="72" height="32" rx="7" fill="#fff1cf"/>${d.text(0, -28, "Road", { size: 18, w: 800 })}`, { c: "h" })}
          ${d.g("c1", 300, 306, coin(0, 0, 15), { c: "h" })}${d.g("c2", 116, 322, coin(0, 0, 15), { c: "h" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -34, "Every gate has a counter.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 22, "Ask what goes through, before the bill does.", { size: 25, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "First stream: every new machine fetched the same big files from the internet. Several gigabytes, again and again.", do: (s) => { s.show("blue"); s.move("blue", 14, 0); } },
          { say: "Second stream: a helper sent all logs, the diaries of the machines, to another company.", do: (s) => { s.show("brown"); s.move("brown", -12, 0); } },
          { say: "The logs paid twice: at the gate, and again for the road outside.", gap: 0.8, do: (s) => { s.show("toll", "c1", "c2"); s.move("pk", 0, 0, 1.25); } },
          { say: "Every gate has a counter. Ask what goes through, before the bill does.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ m: [1, 2, "Machines", "🖥️"], gate: [2.5, 2, "The gate", "🚪"], net: [4, 2, "Internet", "🌐"], near: [1, 3.3, "Near copy", "📁", { c: "h", fill: "#d6f5e0" }] }, ["m>gate", "gate>net", "near>m"],
          `${d.g("sieve", 206, 90, `<path d="M-30 -10H30Q26 24 0 24Q-26 24 -30 -10Z" fill="#c9ced6"/><ellipse cy="-10" rx="30" ry="8" fill="#eef1f5"/><g fill="#5b626c">${[[-14, 3], [0, 3], [14, 3], [-7, 13], [7, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join("")}</g><path d="M30 -10h26" stroke="#c9ced6" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("thin", 0, 0, `<path d="M116 132L190 112M222 112L296 132" stroke="#e2b489" stroke-width="3" stroke-dasharray="6 6" fill="none"/>${d.text(206, 56, "Fewer logs", { size: 18, w: 800, fill: "#f1d3b0" })}`, { c: "h" })}
          ${d.g("files", 190, 246, [0, 1, 2].map((k) => `<rect x="${k * 26 - 10}" y="${-18 - k * 4}" width="20" height="26" rx="3" fill="#fffdf6" stroke="#0003"/>`).join(""), { c: "h" })}`),
        lines: [
          { say: "So keep a copy of the files near the machines. And send only the logs that you need.", gap: 0.9, do: (s) => { s.show("near", "files", "sieve", "thin"); s.go("near", "m", { t: "files" }); s.send([[92, 158], [206, 100], [320, 158], [548, 158]], { t: "logs", fill: "#e2b489", wait: 1800, ms: 800 }); } },
        ] },
      { name: "Told at the tea stall", draw: (d) => d.lesson("Told at the tea stall", ["The gate was right.", "The traffic was too much."], "", "Now the gate man can walk again.", `${d.g("pot", 158, 316, pot)}${man(d, 70, 260, 0.82, `${[-1, 1].map((k) => `<path d="M${k * 30} 30q${k * 12} -5 ${k * 24} 0l${k * -3} 18q${k * -9} 4 ${k * -18} 0Z" fill="#e2c99c" stroke="#8a6a46" stroke-width="2.5"/>`).join("")}`)}`) + two(d, "l2b", 206, "Fetch big things once,", "and keep them near."),
        lines: [
          { by: "raghunandan", say: "The gate was right. The traffic was too much.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "Fetch big things once, and keep them near.", gap: 0.6, do: (s) => s.show("l2b") },
          { by: "phoolchand", say: "Now the gate man can walk again.", gap: 0.8, do: (s) => { s.show("l3"); s.move("man", 14, -3); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.move("man", 26, 0); } },
        ] },
    ] };
})();
