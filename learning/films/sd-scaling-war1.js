/* War story film: The window that never slept */
(() => {
  const T = window.LabFilm.team;
  const NAMES = ["raghunandan", "jyotsna", "phoolchand"];
  // Phoolchand pours: tilted kettle, his arm and a thin stream into the glass
  const pour = (d) => d.g("pour", 0, 0, `<path d="M492 306Q478 270 440 272" stroke="#8c4a52" stroke-width="17" fill="none" stroke-linecap="round"/><g transform="translate(462 316) rotate(-30)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-44 -30l6 -4L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><circle cx="438" cy="272" r="9" fill="#9c6238"/><path d="M409 315Q414 326 415 345" stroke="#c98a4a" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const stall = (d, o = {}) => d.talk(d.stall(), NAMES, { tea: o.tea !== false, extra: d.kettle() + (o.extra || "") + pour(d) });
  const doPour = (s) => { s.cam(420, 250, 1.3); s.hide("kettle"); s.show("pour"); };
  // The cause in short lines over everything
  const rule = (d, a) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${a.map((t, k) => d.text(0, (k - (a.length - 1) / 2) * 52 + 10, t, { size: 29, w: 800, fill: k === a.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });

  const pj = { style: "short", hair: "#2a211d", cloth: "#6f8fc4", skin: "#b97a4b", moustache: "#2a211d", tired: true };
  const man = (d, x, y, s) => `<path d="M${x - 24 * s} ${y + 60 * s}V388M${x + 24 * s} ${y + 60 * s}V388" stroke="#6f8fc4" stroke-width="${30 * s}"/>${d.person("man", x, y, { ...pj, s })}<g transform="translate(${x} ${y}) scale(${s})" stroke="#fff" stroke-width="5" opacity=".65" fill="none"><path d="M-48 18V68M-28 -4V68M28 -4V68M48 18V68M-9 20V68M10 20V68"/></g>`;
  // The window: two panes on hinges that open and close all night
  const pane = (x, dir, anim) => `<g transform="translate(${x} 142)"><g>${anim ? `<animateTransform attributeName="transform" type="scale" values="1 1;0.2 1;0.2 1;1 1;1 1" dur="6s" repeatCount="indefinite"/>` : ""}<rect x="${dir > 0 ? 0 : -80}" width="80" height="170" fill="#9cc4e855" stroke="#c99b6a" stroke-width="7"/><path d="M${dir > 0 ? 0 : -80} 85h80" stroke="#c99b6a" stroke-width="5"/></g></g>`;
  const windowAt = (anim = true) => `<rect x="240" y="142" width="160" height="170" fill="#131a38"/><circle cx="362" cy="182" r="22" fill="#ffe9b0"/><circle cx="353" cy="176" r="19" fill="#131a38"/><g fill="#fff"><circle cx="268" cy="170" r="2"/><circle cx="296" cy="214" r="1.6"/><circle cx="330" cy="164" r="1.6"/><circle cx="376" cy="262" r="2"/></g>${pane(240, 1, anim)}${pane(400, -1, anim)}<rect x="236" y="138" width="168" height="178" fill="none" stroke="#8a5a35" stroke-width="10"/>`;
  const curtain = (x, dir) => `<g transform="translate(${x} 132)"><path fill="#a5668f" d="M0 0H${dir * 34}Q${dir * 20} 90 ${dir * 36} 190H0Z"><animate attributeName="d" values="M0 0H${dir * 34}Q${dir * 20} 90 ${dir * 36} 190H0Z;M0 0H${dir * 34}Q${dir * 52} 90 ${dir * 22} 190H0Z;M0 0H${dir * 34}Q${dir * 20} 90 ${dir * 36} 190H0Z" dur="5s" repeatCount="indefinite"/></path></g>`;
  const bed = () => `<rect x="596" y="246" width="30" height="130" rx="8" fill="#7a4b2a"/><rect x="452" y="318" width="150" height="50" rx="10" fill="#e8e4f4"/><rect x="540" y="300" width="56" height="28" rx="12" fill="#fff"/><path d="M448 326Q500 306 546 330V368H448Z" fill="#8f7bc0"/><path d="M462 368v18M590 368v18" stroke="#7a4b2a" stroke-width="10"/>`;
  const bedroom = () => `<rect width="640" height="400" fill="#2f3560"/><path d="M0 340H640V400H0Z" fill="#4a3f63"/><path d="M240 312L200 400H470L400 312Z" fill="#ffe9b0" opacity=".12"/>${windowAt()}${curtain(232, 1)}${curtain(408, -1)}<path d="M214 132H426" stroke="#c99b6a" stroke-width="7" stroke-linecap="round"/>${bed()}`;
  const server = (d, x, y, w = 52) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-30" width="${w}" height="60" rx="8" fill="#dfe8f5" stroke="#1f2f45" stroke-width="3"/><path d="M${-w / 2 + 9} -14h${w - 18}M${-w / 2 + 9} 0h${w - 18}" stroke="#5b6b82" stroke-width="5"/><circle cx="${w / 2 - 12}" cy="17" r="5" fill="#35c46a"/></g>`;
  const chair = (x) => `<g transform="translate(${x} 300)"><rect x="-34" y="-60" width="68" height="76" rx="16" fill="#56657a"/><rect x="-42" y="14" width="84" height="18" rx="8" fill="#6b7c94"/><path d="M0 32v40M-30 76h60" stroke="#2c3440" stroke-width="8"/></g>`;
  const gauge = (d, lo, hi, a, b) => `<rect x="226" y="112" width="340" height="30" rx="15" fill="#fff2"/>${d.g("fill", 0, 0, `<rect x="226" y="112" width="166" height="30" rx="15" fill="#8fc1ff"/>`, { c: "h" })}${d.text(186, 135, "CPU", { size: 24, w: 800, fill: "#fff" })}
    ${d.g("lo", 0, 0, `<path d="M${lo} 100v54" stroke="#a9ecc4" stroke-width="6" stroke-linecap="round"/>${d.text(lo - 4, 76, a, { size: 19, w: 800, fill: "#a9ecc4", a: "end" })}`, { c: "h slow" })}
    ${d.g("hi", 0, 0, `<path d="M${hi} 100v54" stroke="#ffd54a" stroke-width="6" stroke-linecap="round"/>${d.text(hi + 4, 76, b, { size: 19, w: 800, fill: "#ffd54a", a: "start" })}`, { c: "h slow" })}`;
  const flameShape = `<path d="M-20 0Q-24 -16 -10 -22Q-10 -10 -4 -12Q-8 -26 4 -34Q4 -18 14 -20Q24 -10 18 0Z" fill="#f08c2e"/><path d="M-9 0Q-10 -12 2 -18Q12 -8 8 0Z" fill="#ffd54a"/>`;
  const stove = (d) => `<path d="M394 356h72v12h-72z" fill="#3c4450"/><path d="M400 356v-10M460 356v-10" stroke="#3c4450" stroke-width="7"/>${d.g("f1", 430, 355, `<g transform="scale(.75)">${flameShape}</g>`)}${d.g("f2", 430, 355, `<g><animateTransform attributeName="transform" type="scale" values=".5;1.35;.5" dur="3s" repeatCount="indefinite"/>${flameShape}</g>`, { c: "h" })}<path d="M398 302h64l-6 36h-52z" fill="#b9bfc6"/><path d="M400 302q10 -12 20 -5q10 -12 22 -3q12 -8 20 8z" fill="#fffdf6"/><path d="M462 310h16" stroke="#8a93a0" stroke-width="7" stroke-linecap="round"/>`;
  const glasses = () => [50, 92, 134, 176, 218, 260].map((x) => `<path d="M${x} 340h24l-4 30h-16z" fill="#ffffffcc" stroke="#fff" stroke-width="2"/>`).join("");
  const therm = (d) => `<rect x="70" y="40" width="200" height="0" fill="none"/><rect x="92" y="70" width="34" height="240" rx="17" fill="#fffdf6"/><circle cx="109" cy="320" r="30" fill="#fffdf6"/><circle cx="109" cy="320" r="21" fill="#e5484d"/>${d.g("merc", 0, 0, `<rect x="101" y="191" width="16" height="125" fill="#e5484d"/>`)}${d.g("low", 0, 0, `<rect x="101" y="228" width="16" height="88" fill="#e5484d"/>`, { c: "h" })}${d.g("high", 0, 0, `<rect x="101" y="130" width="16" height="186" fill="#e5484d"/>`, { c: "h" })}<path d="M86 180h46" stroke="#ffd54a" stroke-width="5"/><path d="M86 204h46" stroke="#a9ecc4" stroke-width="5"/>${d.text(166, 180, "50%", { size: 24, w: 800, fill: "#ffd54a" })}${d.text(166, 222, "45%", { size: 24, w: 800, fill: "#a9ecc4" })}`;
  const sleepWindow = (d) => `<rect x="34" y="84" width="142" height="124" rx="4" fill="#27315c" stroke="#8a5a35" stroke-width="9"/><circle cx="140" cy="116" r="15" fill="#ffe9b0"/><rect x="34" y="84" width="58" height="124" fill="#9cc4e8aa" stroke="#c99b6a" stroke-width="5"/><rect x="112" y="84" width="64" height="124" fill="#9cc4e8aa" stroke="#c99b6a" stroke-width="5"/>
    <rect x="18" y="232" width="14" height="86" rx="5" fill="#7a4b2a"/><rect x="18" y="304" width="178" height="14" rx="5" fill="#7a4b2a"/><rect x="22" y="282" width="168" height="36" rx="10" fill="#e8e4f4"/><rect x="28" y="264" width="66" height="30" rx="13" fill="#fff"/><g transform="translate(62 298) rotate(-12)">${d.person("sleeper", 0, 0, { ...pj, s: 0.62 })}<path d="M-13 -43.500h9M4 -43.500h9" stroke="#24140d" stroke-width="2"/><rect x="-14" y="-46.500" width="11" height="5" fill="#b97a4b"/><rect x="3" y="-46.500" width="11" height="5" fill="#b97a4b"/><path d="M-13 -42.500q5 3 9 0M4 -42.500q5 3 9 0" stroke="#24140d" stroke-width="1.6" fill="none"/></g><path d="M48 296Q110 270 192 292V326H48Z" fill="#8f7bc0"/>`;

  window.LabFilm.films["sd-scaling-war1"] = { title: "The window that never slept", cast: { ...T },
    scenes: [
      { name: "The window", draw: (d) => `${bedroom()}${man(d, 150, 248, 1.1)}<path d="M186 290Q212 262 236 236" stroke="#6f8fc4" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="240" cy="231" r="11" fill="#b97a4b"/>${d.title("The window", "that never slept", 56)}`,
        lines: [ { say: "Too warm: he opens the window. Too cold: he closes it. And so it goes all night.", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, { extra: d.sign("auto", 190, 102, "autoscale", { fill: "#ffd54a", size: 24 }) + [1, 2, 3].map((k) => d.g("s" + k, 0, 0, server(d, 304 + k * 66, 105), { c: "h" })).join("") + d.g("moon", 582, 178, `<circle r="24" fill="#ffe9b0"/><circle cx="-10" cy="-6" r="21" fill="#6a5a7c"/>`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "A team had a clever helper, called autoscale. It adds servers when there's much work.", do: (s) => { s.cam(260, 225, 1.1); s.show("auto", "s1", "s2", "s3"); } },
          { by: "raghunandan", say: "And it takes servers away when there's little work. The team went to sleep.", do: (s) => { s.cam(); s.hide("s3"); s.show("moon"); } },
          { by: "phoolchand", say: "And the helper? Did it sleep too?", gap: 0.8, do: (s) => { s.hide("auto", "s1", "s2", "moon"); doPour(s); } },
        ] },
      { name: "The night", draw: (d) => `<rect width="640" height="400" fill="#252b48"/><path d="M0 300H640V400H0Z" fill="#343a58"/><rect x="24" y="30" width="96" height="100" rx="5" fill="#131a38" stroke="#6b7c94" stroke-width="7"/><circle cx="76" cy="72" r="19" fill="#ffe9b0"/><circle cx="68" cy="66" r="16" fill="#131a38"/>
          <rect x="170" y="86" width="300" height="140" rx="12" fill="#39434f"/><rect x="180" y="96" width="280" height="120" rx="6" fill="#14253a"/>${server(d, 218, 156, 46)}${server(d, 276, 156, 46)}${server(d, 334, 156, 46)}<g>${server(d, 392, 156, 46)}<animate attributeName="opacity" values="1;1;0;0;1" dur="5s" repeatCount="indefinite"/></g>
          ${chair(230)}${chair(400)}<rect y="300" width="640" height="16" fill="#8a6440"/>
          ${d.phone("ph", 82, 232, `${d.text(0, -4, "Connecting", { size: 15.5, w: 800 })}${d.text(0, 20, "again...", { size: 15.5, w: 800 })}`, { c: "h" })}
          ${d.g("bill", 556, 300, `<path d="M-46 0V-204l11 8 12 -8 11 8 12 -8 11 8 12 -8 11 8 12 -8V0Z" fill="#fffdf6"/>${d.text(0, -166, "Bill", { size: 24, w: 800 })}${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M-32 ${-140 + k * 20}h40M20 ${-140 + k * 20}h12" stroke="#8793a0" stroke-width="5"/>`).join("")}`, { c: "h" })}
          ${d.sign("min", 320, 46, "Not one full minute", { fill: "#ffd54a", size: 28 })}`,
        lines: [
          { by: "raghunandan", say: "No. All night, servers started and stopped.", do: (s) => s.cam(320, 185, 1.08) },
          { by: "raghunandan", say: "Users lost their live connections. And the bill had servers that never worked one full minute.", gap: 0.8, do: (s) => { s.cam(); s.show("ph", "bill", "min"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ users: [1, 3, "Users", "👥"], servers: [3, 3, "Servers", "🖥️"] }, ["users>servers"], gauge(d, 370, 406, "Below 45%: remove", "Above 50%: add") + d.sign("last", 396, 326, "Last 1 minute", { fill: "#fff1cf" }) + d.g("q", 396, 210, d.text(0, 0, "?", { size: 56, w: 800, fill: "#ffd54a" }), { c: "h" })),
        lines: [
          { say: "The helper looked at the CPU. That's how busy a server is.", do: (s) => s.show("fill") },
          { say: "Above fifty percent, add one server. Below forty-five, remove one.", cap: "Above 50%, add one server. Below 45%, remove one.", gap: 0.8, do: (s) => s.show("lo", "hi") },
          { say: "It looked at only one minute. Both rules sound right. So why was there no rest?", gap: 0.8, do: (s) => s.show("last", "q") },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, { tea: false, extra: stove(d) + d.g("hand", 0, 0, `<path d="M498 312Q488 350 474 356" stroke="#8c4a52" stroke-width="16" fill="none" stroke-linecap="round"/><circle cx="470" cy="359" r="9" fill="#9c6238"/>`, { c: "h" }) + d.g("queue", 0, 0, glasses(), { c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "The servers are too small! Take bigger ones.", do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "Hm. When my milk rises, I make the flame small. When it sinks, I make it big.", gap: 0.6, do: (s) => { s.cam(420, 270, 1.35); s.hide("f1"); s.show("f2", "hand"); } },
          { by: "phoolchand", say: "If I do that at nearly the same point, do I ever sell tea?", gap: 0.8, do: (s) => { s.cam(); s.show("queue"); } },
          { by: "jyotsna", say: "No! You only turn the flame.", gap: 0.8, do: (s) => s.cam(360, 240, 1.35) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(22, 0, "Before the next night"),
        lines: [
          { say: "Now you. The next night must be calm. What do you do?", ask: [{ l: "A", t: "Take bigger servers" }, { l: "B", t: "Switch the helper off" }, { l: "C", t: "Limits far apart, and more patience" }] },
          { best: "C", say: "", gap: 0.7, answers: { A: "The numbers move, but the two limits are still neighbours. The game can start again. C is better: put the limits far apart, and look for longer.", B: "The night is calm. But in the morning many users come, and nobody adds a server. C is better: put the limits far apart, and look for longer.", C: "Good choice! One new server no longer reaches the lower limit. And a short moment decides nothing." } },
        ] },
      { name: "The cause", draw: (d) => `${bedroom()}${therm(d)}${d.g("srv", 510, 210, server(d, 0, 0, 74) + d.text(0, 58, "new server", { size: 19, w: 800, fill: "#fff" }), { c: "h slow" })}${rule(d, ["The helper saw its own work,", "and corrected it.", "Leave space between yes and no."])}`,
        lines: [
          { say: "Here's the cause. A new server shared the work, and the CPU fell below forty-five.", cap: "Here's the cause. A new server shared the work, and the CPU fell below 45%.", do: (s) => { s.show("srv", "low"); s.hide("merc"); s.send([[320, 220], [510, 210]], { t: "server", ms: 1100 }); } },
          { say: "So the helper took it away. And the CPU rose above fifty again.", cap: "So the helper took it away. And the CPU rose above 50% again.", gap: 0.8, do: (s) => { s.hide("srv", "low"); s.show("high"); s.send([[510, 210], [320, 220]], { t: "server", ms: 1100 }); } },
          { say: "The helper saw its own work, and corrected it. Leave space between yes and no.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ users: [1, 3, "Users", "👥"], servers: [3, 3, "Servers", "🖥️"] }, ["users>servers"], d.g("calm", 0, 0, `<rect x="266" y="112" width="260" height="30" fill="#35c46a88"/>${d.text(396, 134, "Do nothing", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" }) + gauge(d, 370, 406, "remove", "add").replace('class="h"><rect x="226"', 'class=""><rect x="226"').replace(/<rect x="226" y="112" width="166"[^>]*>/, "") + d.sign("look", 396, 318, "Look longer", { fill: "#dff5e3", size: 24 }) + d.g("one", 556, 318, server(d, 0, 0, 60) + `<path d="M36 6h22l-4 24h-14z" fill="#fff"/><path d="M38 11h18l-2 16h-14z" fill="#a85f2c"/>`, { c: "h" }) + d.sign("price", 300, 368, "The price: one waits", { fill: "#fff1cf" })).replace(/class="h slow"/g, 'class="slow"'),
        lines: [
          { by: "raghunandan", say: "So put the limits far apart, and look at more than one minute.", do: (s) => { s.move("lo", -106, 0); s.move("hi", 120, 0); s.show("calm", "look"); } },
          { by: "raghunandan", say: "The price: sometimes one server stays a little longer than needed.", gap: 0.8, do: (s) => s.show("one", "price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Don't turn the flame", "for every bubble."], "Leave space between adding and removing.", "Open a little, and sleep", sleepWindow(d) + d.g("zz", 0, 0, d.text(122, 250, "z z z", { size: 26, w: 800, fill: "#5b4aa0" }), { c: "h" })),
        lines: [
          { by: "phoolchand", say: "Don't turn the flame for every bubble.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "Leave space between adding and removing.", do: (s) => s.show("l2") },
          { say: "And the window? It's open a little. He finally sleeps.", gap: 0.8, do: (s) => s.show("l3", "zz") },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam(320, 200, 1.03) },
        ] },
    ] };
})();
