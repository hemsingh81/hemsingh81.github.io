/* War story 1 of the chapter on gateways and BFFs: one tap, twenty-seven calls */
(() => {
  const T = window.LabFilm.people({});
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "", tea = true) => d.talk(d.stall(), WHO, { tea, extra: d.kettle() + extra });
  // Phoolchand pours: a tilted kettle, a thin stream and a glass
  const pour = (d) => d.g("pour", 466, 292, `<g transform="rotate(-28)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -28l6 -5L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-41 -12Q-50 8 -48 56" stroke="#c07a3c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-61 46h26l-4 30h-18z" fill="#fff"/><path d="M-58 55h20l-2 17h-16z" fill="#a85f2c"/>`, { c: "h" });
  // The quiet office of the shop in the evening, with one big sign
  const office = (d, sign) => `<rect width="640" height="400" fill="#4a4a6c"/><rect y="300" width="640" height="100" fill="#35324e"/>
      <rect x="40" y="40" width="150" height="130" rx="8" fill="#e8a06a"/><circle cx="140" cy="128" r="24" fill="#ffd98a"/><path d="M40 134h34v-26h30v34h40v-18h46v46H40z" fill="#3b3560"/><path d="M115 40v130M40 105h150" stroke="#8a6a55" stroke-width="6"/>
      <path d="M0 318H640V336H0Z" fill="#8a5f3a"/><path d="M60 336v64M580 336v64" stroke="#6b4329" stroke-width="14"/>
      <rect x="250" y="208" width="140" height="92" rx="8" fill="#23282f"/><rect x="258" y="216" width="124" height="76" rx="4" fill="#59627a"/><path d="M308 300h24l6 18h-36z" fill="#23282f"/>
      <path d="M520 318l-8 -56h44l-8 56z" fill="#b9543f"/><path d="M534 262q-30 -30 -24 -54q26 14 24 54M536 262q4 -46 28 -52q4 30 -28 52" fill="#4f7a55"/>
      ${d.sign("big", 404, 100, sign, { size: 28, c: "" })}`;
  // The page of the lesson: three short lines; the second one is yellow
  const card = (d, a, b, c, thing) => {
    const row = (id, y, t, size, fill, box) => { const L = [].concat(t); return d.g(id, 418, y, `${box ? `<rect x="-188" y="${-18 - L.length * 13}" width="376" height="${L.length * 26 + 28}" rx="10" fill="#ffd54a"/>` : ""}${L.map((l, k) => d.text(0, (k - (L.length - 1) / 2) * 26 + 2, l, { size, w: 800, fill })).join("")}`, { c: "h" }); };
    return `<rect width="640" height="400" fill="#f6e7cf"/>${d.table(318)}<rect x="212" y="34" width="412" height="262" rx="12" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${d.text(418, 76, "Told at the tea stall", { size: 22, w: 700, fill: "#8a6a3a" })}<path d="M248 92H588" stroke="#e2cfa8" stroke-width="2"/>${row("l1", 128, a, 21, "#22303c")}${row("l2", 199, b, 20, "#22303c", true)}${row("l3", 265, c, 20, "#46586a")}${thing}`;
  };
  const AUNT = [["bun", "#8d8681", "#7d3c98", "#f0c75e"], ["long", "#2a211d", "#2f8f6b", ""], ["knot", "#3a302b", "#c2572b", "#dcc48c"], ["plait", "#1d1716", "#a5366f", ""], ["bun", "#6b6460", "#3d6f8e", "#e6d6ae"], ["bob", "#2a211d", "#b0812f", ""]];
  const aunty = (d, id, x, y, k, s = 0.74, flip = false) => d.g(id, x, y, `${d.person(id + "p", 0, 0, { style: AUNT[k][0], hair: AUNT[k][1], cloth: AUNT[k][2], shawl: AUNT[k][3], bindi: true, glasses: k % 3 === 0, skin: ["#b97a4b", "#a96b3d", "#c58a5a"][k % 3] })}<g transform="scale(${flip ? -1 : 1} 1)"><rect x="29" y="-86" width="15" height="36" rx="6" fill="#23282f" transform="rotate(-14 36 -68)"/><circle cx="40" cy="-52" r="9" fill="${["#b97a4b", "#a96b3d", "#c58a5a"][k % 3]}"/></g>`, { s });
  const redPhone = (d, id, x, y, s = 1) => d.g(id, x, y, `<ellipse cy="4" rx="84" ry="10" fill="#0003"/><path d="M-72 0L-52 -62H52L72 0Z" fill="#d2452f"/><path d="M-72 0L-52 -62H-30L-46 0Z" fill="#e8685a"/><circle cy="-30" r="27" fill="#fff3e0"/><g fill="#8a2a1c">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle cx="${(Math.cos(k * Math.PI / 4) * 18).toFixed(1)}" cy="${(-30 + Math.sin(k * Math.PI / 4) * 18).toFixed(1)}" r="4.5"/>`).join("")}</g><path d="M-30 -62v-12M30 -62v-12" stroke="#8a2a1c" stroke-width="10"/><path d="M-78 -74Q-78 -108 -46 -104Q0 -118 46 -104Q78 -108 78 -74Q62 -66 50 -80Q48 -90 30 -90Q0 -96 -30 -90Q-48 -90 -50 -80Q-62 -66 -78 -74Z" fill="#b83524"/>`, { s });
  const street = `<rect width="640" height="400" fill="#cfe6f2"/><path d="M0 250V150h90v40h70v-60h80v120zM420 250V130h80v50h60v-30h80v100z" fill="#e3c9a8"/><g fill="#8fb0c4">${[[20, 172], [54, 172], [180, 152], [210, 152], [440, 152], [470, 152], [580, 172], [610, 172]].map(([x, y]) => `<rect x="${x}" y="${y}" width="18" height="22" rx="2"/>`).join("")}</g><rect y="250" width="640" height="150" fill="#cbb89c"/><path d="M0 352H640V400H0Z" fill="#8b8f98"/>`;
  const boxes = (d, row, extra, more = "") => d.system({ app: [1, row, "App", "📱"], gw: [2, row, "Gateway", "🚪"], help: [3, row, "Helper", "🤝"], price: [4, row, "Prices", "🏷️"] }, ["app>gw", "gw>help", "help>price"], extra);
  const x3 = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-36" y="-24" width="72" height="48" rx="10" fill="#ffd54a"/>${d.text(0, 10, "x 3", { size: 28, w: 800 })}`, { c });
  const tiny = (d, id, x, y) => d.g(id, x, y, Array.from({ length: 9 }, (_, k) => `<g transform="translate(${(k % 3) * 30} ${Math.floor(k / 3) * 36})"><rect x="-9" y="-14" width="18" height="29" rx="4" fill="#eef4fa"/><rect x="-6" y="-9" width="12" height="17" rx="1" fill="#5c8fd6"/></g>`).join(""), { c: "h" });

  window.LabFilm.films["dp-gateway-bff-war1"] = { title: "One small sneeze, and all the aunties call", cast: { ...T },
    scenes: [
      { name: "One small sneeze", draw: (d) => `<rect width="640" height="400" fill="#f3dfc8"/><path d="M0 300H640V400H0Z" fill="#b98a66"/><rect x="266" y="112" width="108" height="66" rx="6" fill="#bfe0f2" stroke="#a8743f" stroke-width="6"/><path d="M320 112v66M266 145h108" stroke="#a8743f" stroke-width="4"/>
          ${aunty(d, "a1", 56, 238, 0)}${aunty(d, "a2", 190, 250, 1)}${aunty(d, "a3", 118, 340, 2)}${aunty(d, "a4", 450, 250, 3, 0.74, true)}${aunty(d, "a5", 584, 238, 4, 0.74, true)}${aunty(d, "a6", 522, 340, 5, 0.74, true)}
          <path d="M244 326H396V342H244ZM262 342L254 400H268L278 342ZM378 342L372 400H386L394 342Z" fill="#7a4b2a"/>
          ${redPhone(d, "tel", 320, 322)}
          ${d.g("ring", 320, 236, `<path d="M-100 -4q-14 16 0 34M-118 -14q-24 28 0 56M100 -4q14 16 0 34M118 -14q24 28 0 56" stroke="#d2452f" stroke-width="5" fill="none" stroke-linecap="round"/>${d.text(0, -34, "Tring, tring!", { size: 24, w: 800, fill: "#a32c1c" })}`)}
          ${d.text(320, 56, "One small sneeze", { size: 40, w: 800, fill: "#4a2c1c", id: "t1" })}${d.text(320, 102, "and all the aunties call", { size: 36, w: 800, fill: "#c0392b", id: "t2" })}`,
        lines: [ { say: "One man sneezes, and his phone rings all day. Tonight, a shop does the same.", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, pour(d)),
        lines: [
          { by: "raghunandan", say: "It was at a shop with a mobile app. One afternoon, its prices were slow.", gap: 0.4, do: (s) => s.cam(210, 230, 1.3) },
          { by: "phoolchand", say: "Slow is no problem. Slow tea is good tea.", gap: 0.8, do: (s) => { s.cam(420, 230, 1.12); s.hide("kettle"); s.show("pour"); } },
        ] },
      { name: "The Reorder button", draw: (d) => `${street}
          <path d="M40 300h260v16H40zM56 316v40M284 316v40" fill="#8a5b3f" stroke="#6b4329" stroke-width="9"/>
          ${d.person("buyer", 170, 262, { style: "plait", hair: "#1f1b1a", cloth: "#2f7f7c", shawl: "#e8c07a", bindi: true, skin: "#bd8050", s: 1.2 })}
          <path d="M214 310Q270 330 330 280" stroke="#2f7f7c" stroke-width="24" fill="none" stroke-linecap="round"/><circle cx="336" cy="276" r="15" fill="#bd8050"/>
          ${d.phone("ph", 420, 204, "", { s: 1.65 })}
          ${d.g("btn", 420, 250, `<rect x="-62" y="-24" width="124" height="48" rx="14" fill="#2e9e58"/>${d.text(0, 8, "Reorder", { size: 24, w: 800, fill: "#fff" })}`)}
          ${d.g("list", 420, 146, `<g fill="#c5d3e0"><rect x="-58" y="-50" width="116" height="20" rx="5"/><rect x="-58" y="-20" width="116" height="20" rx="5"/><rect x="-58" y="10" width="86" height="20" rx="5"/></g>`)}
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => d.g("d" + k, 420 + Math.round(Math.sin(k * Math.PI / 4) * 34), 150 - Math.round(Math.cos(k * Math.PI / 4) * 34), `<circle r="${3 + k * 0.8}" fill="#3b6ea5" opacity="${0.3 + k * 0.1}"/>`, { c: "h" })).join("")}
          ${d.g("grey", 420, 250, `<rect x="-62" y="-24" width="124" height="48" rx="14" fill="#b4bcc4"/>`, { c: "h" })}
          ${d.g("finger", 500, 330, `<path d="M-52 -58q-8 -10 2 -16q8 -4 14 4l26 34q26 -4 36 16l20 40l-46 24l-26 -40q-10 -18 2 -28z" fill="#bd8050" stroke="#8f5630" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("four", 170, 68, "Slow to down: 4 minutes", { fill: "#22303c", ink: "#ffd54a" })}`,
        lines: [
          { say: "A buyer taps Reorder, just once. The screen waits, and waits.", gap: 0.5, do: (s) => { s.show("finger"); s.hide("list"); s.show("d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7"); } },
          { by: "raghunandan", say: "In four minutes, the price service went from slow to down.", cap: "In 4 minutes, the price service went from slow to down.", gap: 0.4, do: (s) => { s.hide("finger"); s.show("four"); } },
          { by: "raghunandan", say: "And the whole Reorder screen went down with it.", gap: 0.8, do: (s) => { s.hide("btn", "d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7"); s.show("grey"); } },
        ] },
      { name: "How it works", draw: (d) => boxes(d, 2, `${d.sign("door", 244, 232, "front door", { c: "h" })}${d.sign("forapp", 396, 232, "for the app", { c: "h" })}${d.sign("tap", 92, 232, "1 tap", { fill: "#ffd54a", size: 26 })}${d.sign("busy", 525, 80, "So busy!", { fill: "#e5786a", ink: "#fff", size: 24 })}`),
        lines: [
          { say: "The app asks a gateway, the front door for all calls.", gap: 0.4, do: (s) => { s.show("door"); s.go("app", "gw", { t: "price?" }); } },
          { say: "Behind it, a helper server for the app asks the price service.", gap: 0.4, do: (s) => { s.show("forapp"); s.send([[244, 158], [396, 158], [548, 158]], { t: "price?" }); } },
          { say: "The buyer tapped once. So why is the price service so busy?", gap: 1, do: (s) => { s.hide("door", "forapp"); s.show("tap", "busy"); s.on("price", "hot"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.bubble("three", 484, 84, "Three, and three more", { fill: "#fff1cf" })}${d.bubble("who", 250, 84, "Who calls again?")}`),
        lines: [
          { by: "jyotsna", say: "Maybe too many buyers? Or each part should just try again, to be safe.", gap: 0.5, do: (s) => s.cam(320, 210, 1.35) },
          { by: "phoolchand", say: "When I sneeze, three aunties call. Each one tells three more to call. Who answers me then?", gap: 0.8, do: (s) => { s.cam(); s.show("three"); } },
          { by: "jyotsna", say: "Oh! How many of our parts call again?", gap: 0.8, do: (s) => { s.hide("three"); s.show("who"); s.cam(260, 180, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => office(d, "Prices: down"),
        lines: [
          { say: "Now you. The app, the gateway and the helper all try again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Give the prices bigger machines" },
            { l: "B", t: "Let only the helper try again" },
            { l: "C", t: "Try more often, with more patience" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That helps for a while. But one tap still becomes a crowd of calls. B is better: only one part may try again.",
            B: "Good choice! It stands next to the price service. It knows if a second call is safe.",
            C: "It sounds kind. But a tired service gets even more calls. B is better: only one part may try again." } },
        ] },
      { name: "The cause", draw: (d) => boxes(d, 1.4, `${x3(d, "c1", 92, 172)}${x3(d, "c2", 244, 172)}${x3(d, "c3", 396, 172)}${tiny(d, "p0", 62, 248)}${tiny(d, "p1", 192, 248)}${tiny(d, "p2", 322, 248)}${d.num("n", 522, 285, "27", "calls for one tap")}${d.rule("Trying again is good.", "Trying again everywhere is a storm.")}`),
        lines: [
          { say: "Here's the cause. The app tries three times. So does the gateway, and so does the helper.", cap: "Here's the cause. The app tries 3 times. So do the gateway and the helper.", gap: 0.5, do: (s) => { s.show("c1", "c2", "c3"); } },
          { say: "Three times three times three. One tap can become twenty-seven calls.", cap: "3 × 3 × 3: one tap can become 27 calls.", gap: 0.8, do: (s) => { s.show("p0", "p1", "p2", "n"); s.on("price", "hot"); [0, 300, 600, 900, 1200, 1500].forEach((w) => s.send([[92, 290], [548, 105]], { t: "call", fill: "#c9e2ff", wait: w, ms: 1200 })); } },
          { say: "Trying again is good. Trying again everywhere is a storm.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair and the lesson", draw: (d) => `${boxes(d, 1.6, `${x3(d, "c1", 92, 188, "")}${x3(d, "c2", 244, 188, "")}${x3(d, "c3", 396, 188, "")}${d.sign("again", 92, 188, "Try again?", { fill: "#dff5e3" })}${d.sign("safe", 396, 262, "only here", { fill: "#dff5e3" })}`)}
          <g data-id="les" class="h">${card(d, "Try again in one place only.", ["Choose the one that", "knows if it's safe."], ["So one auntie calls,", "and she tells the others."],
            `${aunty(d, "one", 92, 196, 0, 1.15)}<path d="M30 300h150v14H30z" fill="#7a4b2a"/>${redPhone(d, "tel2", 104, 298, 0.72)}${d.g("wave", 170, 176, `<path d="M-14 46Q0 30 4 6" stroke="#7d3c98" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="5" cy="-2" r="11" fill="#b97a4b"/><path d="M20 -14q8 8 6 20M30 -22q14 14 9 36" stroke="#8a6a3a" stroke-width="3.5" fill="none" stroke-linecap="round"/>`, { c: "h" })}`)}</g>`,
        lines: [
          { say: "Now only the helper tries again. The gateway doesn't, and the app shows a button.", gap: 0.6, do: (s) => { s.hide("c1", "c2"); s.show("again", "safe"); s.on("help", "hot"); } },
          { by: "raghunandan", say: "Try again in one place only.", gap: 0.5, do: (s) => { s.hide("app", "gw", "help", "price", "c3", "again", "safe"); s.show("les", "l1"); } },
          { by: "jyotsna", say: "Choose the one that knows if it's safe.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "So one auntie calls, and she tells the others.", gap: 0.8, do: (s) => { s.show("l3", "wave"); s.on("tel2", "shake"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("tel2", "shake"); s.hide("wave"); s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
