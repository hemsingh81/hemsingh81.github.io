/* One interview question as a film: the rickshaw driver and the new map (a saved query plan made for one unusual customer) */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const iv = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const map = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-40 -28L-13 -36L13 -28L40 -36V28L13 36L-13 28L-40 36Z" fill="#fff6da" stroke="#a8843f" stroke-width="2.5"/><path d="M-13 -36V28M13 -28V36" stroke="#a8843f" stroke-width="1.5"/><path d="M-30 18Q-12 -12 4 4T28 -18" stroke="#d2452f" stroke-width="4" stroke-dasharray="7 5" fill="none"/><circle cx="28" cy="-18" r="5" fill="#d2452f"/>`, { s, c });
  const cap = (x, y) => `<path d="M${x - 24} ${y}Q${x} ${y - 26} ${x + 24} ${y}Z" fill="#6d6a4a"/><path d="M${x - 26} ${y}h60" stroke="#55523a" stroke-width="6" stroke-linecap="round"/>`;
  const face = { style: "short", hair: "#8d8a87", moustache: "#8d8a87", cloth: "#a39566", skin: "#a9713f" };
  const driver = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-30 66L-34 134M30 66L34 134" stroke="#5b5446" stroke-width="20" stroke-linecap="round"/>${d.person(id + "-p", 0, 0, { ...face, s: 1 })}${cap(0, -92)}`, { s, c });
  // Green and yellow rickshaw, origin on the road under its middle
  const auto = (d, id, x, y, s = 1, c = "", inner = "", withDriver = true) => d.g(id, x, y, `<ellipse cy="2" rx="88" ry="8" fill="#0002"/><path d="M-78 -20V-84Q-76 -122 -30 -124H24Q52 -122 62 -84L80 -52V-20Z" fill="#2f8f5b"/><path d="M-78 -92Q-72 -124 -30 -126H24Q54 -124 64 -88Z" fill="#f2c230"/><rect x="-64" y="-86" width="56" height="40" rx="8" fill="#eaf6fb"/><path d="M4 -86H48L60 -54V-46H4Z" fill="#eaf6fb"/>${withDriver ? `<circle cx="28" cy="-62" r="13" fill="#a9713f"/><path d="M19 -56q9 7 18 0" stroke="#8d8a87" stroke-width="4" fill="none" stroke-linecap="round"/>${cap(28, -72)}<circle cx="24" cy="-64" r="2" fill="#222"/><circle cx="34" cy="-64" r="2" fill="#222"/>` : ""}${inner}<path d="M-78 -34H80" stroke="#f2c230" stroke-width="10"/><g fill="#333"><circle cx="-46" cy="-12" r="18"/><circle cx="52" cy="-12" r="18"/></g><g fill="#bbb"><circle cx="-46" cy="-12" r="7"/><circle cx="52" cy="-12" r="7"/></g><circle cx="76" cy="-44" r="6" fill="#fff3b0"/>`, { s, c });
  const stall = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-66 0V-120M66 0V-120" stroke="#7a4b2a" stroke-width="7"/><path d="M-80 -120L-66 -150H66L80 -120Z" fill="#d2654a"/><path d="M-80 -120q16 16 32 0q16 16 32 0q16 16 32 0q16 16 32 0q16 16 32 0" fill="#d2654a"/><rect x="-72" y="-56" width="144" height="56" rx="4" fill="#a8743f"/><path d="M-34 -56v-18q0 -12 20 -12t20 12v18Z" fill="#9aa7b4"/><path d="M6 -74l20 -10" stroke="#9aa7b4" stroke-width="6"/><g fill="#fff"><path d="M30 -74h12l-2 18h-8zM48 -74h12l-2 18h-8z"/></g></g>`;
  const street = (d) => `<rect width="640" height="400" fill="#f7dfc0"/><circle cx="360" cy="86" r="34" fill="#ffd98a"/><path d="M0 250V190H60V160H130V200H200V178H270V210H640V250Z" fill="#d8b394"/><rect y="250" width="640" height="150" fill="#cdb08a"/><path d="M0 312H640V400H0Z" fill="#a8988a"/><path d="M20 362h60M140 362h60M260 362h60M380 362h60M500 362h60" stroke="#fff8" stroke-width="7"/>`;
  const post = (d, id, x, y, label, c = "") => d.g(id, x, y, `<path d="M0 0V-108" stroke="#7a4b2a" stroke-width="9"/><rect x="-92" y="-144" width="184" height="44" rx="8" fill="#fffdf6" stroke="#7a4b2a" stroke-width="4"/>${d.text(0, -115, label, { size: 19, w: 800 })}`, { c });
  const clock = (d, id, x, y, h, m, label, c = "h") => d.g(id, x, y, `${d.wallClock(0, 0, h, m, 1.1)}<rect x="-38" y="40" width="76" height="30" rx="8" fill="#fffdf6"/>${d.text(0, 61, label, { size: 18, w: 800 })}`, { c });
  const laptop = (d, inner) => d.laptop("lap", 458, 250, inner, { s: 1.15 });
  const sys = (d, extra) => d.system({ shops: [1, 2, "Shops", "🏪", { c: "h" }], search: [2, 2, "Search", "🔎", { c: "h" }], planner: [3, 2, "Planner", "🧭", { c: "h" }], orders: [4, 2, "Orders", "", { drum: true, c: "h" }] }, ["shops>search", "search>planner", "planner>orders"], extra);
  const paper = (d, id, x, y, t, c = "h") => d.sign(id, x, y, t, { fill: "#fff6da", size: 20, c });
  const pin = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M0 0V24" stroke="#8a96a3" stroke-width="4"/><circle r="12" fill="#e5484d"/><circle cx="-4" cy="-4" r="4" fill="#fff8"/>`, { c });
  const keeper = (d, id, x, hair, cloth) => d.person(id, x, 92, { style: "short", hair, cloth, s: 0.42 }) + d.text(x, 30, "?", { size: 26, w: 800, fill: "#5a3d8c" });
  const granny = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-16" r="6" fill="#eee"/><circle r="14" fill="#b57748"/><path d="M-15 -2Q-12 -20 0 -16Q12 -20 15 -2Q8 -11 0 -11Q-8 -11 -15 -2Z" fill="#eee"/><circle cx="-5" cy="0" r="2" fill="#222"/><circle cx="5" cy="0" r="2" fill="#222"/><path d="M-5 6q5 4 10 0" stroke="#222" stroke-width="2" fill="none"/></g>`;
  const town = (d) => `<rect width="640" height="400" fill="#dcebc4"/><ellipse cx="270" cy="236" rx="226" ry="118" fill="none" stroke="#a8988a" stroke-width="30"/><ellipse cx="270" cy="236" rx="226" ry="118" fill="none" stroke="#fff9" stroke-width="3" stroke-dasharray="14 14"/>${[[170, 220, "#d2654a"], [230, 196, "#c98a3f"], [296, 226, "#7b8fc0"], [356, 200, "#d2654a"], [252, 264, "#8a6fa8"], [330, 272, "#c98a3f"]].map(([x, y, c]) => `<path d="M${x - 22} ${y}L${x} ${y - 24}L${x + 22} ${y}Z" fill="${c}"/><rect x="${x - 17}" y="${y}" width="34" height="26" fill="#fff6e4"/><rect x="${x - 5}" y="${y + 9}" width="11" height="17" fill="#7a4b2a"/>`).join("")}`;
  const parcels = (d) => [[520, 318], [558, 318], [596, 318], [538, 286], [576, 286], [556, 254]].map(([x, y]) => `<rect x="${x - 18}" y="${y}" width="36" height="31" rx="3" fill="#c48d4c" stroke="#8a5a2b" stroke-width="2"/><path d="M${x} ${y}v31" stroke="#f1cf6a" stroke-width="5"/>`).join("");

  window.LabFilm.films["db-interview-tier3-q45"] = { title: "The rickshaw driver and the new map", cast: { ...T },
    scenes: [
      { name: "The good route", draw: (d) => `${street(d)}${stall(96, 330)}${auto(d, "auto", 326, 350, 1.15, "", "", false)}${post(d, "post", 546, 330, "Market, 5 minutes")}${driver(d, "drv", 420, 254, 0.78)}
          ${d.g("head", 0, 0, `<rect x="90" y="18" width="460" height="108" rx="18" fill="#2a2350d9"/>${d.title("The rickshaw driver", "and the new map", 62)}`)}
          ${d.g("give", 760, 270, `<path d="M20 0H190" stroke="#3c8a78" stroke-width="30" stroke-linecap="round"/><circle cx="20" r="15" fill="#b97a4b"/>${map(d, "gm", -22, -4, 0.9)}`, { c: "slow h" })}`,
        lines: [
          { say: "This driver knows the best way to the market. Until somebody gives him a new map.", gap: 0.8, do: (s) => { s.show("give"); s.move("give", -280, 0); } },
        ] },
      { name: "The question", draw: (d) => iv(d, `${map(d, "small", 514, 348, 0.6)}${d.sign("slow", 320, 84, "Slow, and nothing changed", { size: 21 })}
          ${d.g("open", 462, 300, `<g transform="rotate(180) scale(1.6)">${map(d, "om", 0, 0)}<path d="M0 -10v-20M-8 -22l8 -10l8 10" stroke="#22303c" stroke-width="4" fill="none"/></g>`, { c: "h" })}`),
        lines: [
          { by: "madhavi", say: "At night, a shop's search becomes very slow. Nobody changed the program. What do you do?", gap: 0.8, do: (s) => { s.look("madhavi", 1.2); s.show("slow"); } },
          { by: "tanay", say: "Nothing changed? That's what my rickshaw driver says, too.", gap: 0.8, do: (s) => { s.hide("slow", "small"); s.look("tanay", 1.3); s.show("open"); } },
        ] },
      { name: "Tuesday night", draw: (d) => `<rect width="640" height="400" fill="#4a4470"/><path d="M0 250H640V400H0Z" fill="#38335a"/>
          <rect x="30" y="40" width="112" height="96" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><path d="M86 40v96M30 88h112" stroke="#7a4b2a" stroke-width="4"/><g fill="#fff"><circle cx="52" cy="62" r="2.5"/><circle cx="112" cy="72" r="2"/><circle cx="64" cy="112" r="2"/><circle cx="124" cy="116" r="2.5"/></g>
          <path d="M236 0V40" stroke="#2c2948" stroke-width="4"/><path d="M206 66Q210 38 236 38T266 66Z" fill="#e8a33d"/><ellipse cx="236" cy="190" rx="150" ry="140" fill="#ffd98a" opacity=".13"/>
          ${d.who("chitralekha", 200, 262, 1.3)}${d.table()}<g transform="translate(286 340)"><path d="M0 0h24l-3 26h-18z" fill="#fff"/><path d="M24 6q12 2 0 14" stroke="#fff" stroke-width="4" fill="none"/></g>
          ${clock(d, "clk", 370, 86, 3, 20, "03:20", "h")}
          ${d.g("ph", 92, 352, `<g transform="rotate(-72)">${d.phone("phx", 0, 0, "", { s: 0.42, glass: "#39434f" })}</g>${d.g("glow", 0, 0, `<ellipse rx="56" ry="32" fill="#bfe6ff" opacity=".55"/><ellipse rx="34" ry="17" fill="#eef9ff"/>`, { c: "h" })}`)}
          ${laptop(d, d.g("load", 0, 0, `${d.text(0, -28, "100% busy", { size: 22, w: 800, fill: "#fff" })}<rect x="-80" y="-14" width="160" height="22" rx="6" fill="#ff8f8f"/>${d.text(0, 38, "Search: 30 seconds", { size: 17, w: 700, fill: "#ffd54a" })}`, { c: "h" }))}`,
        lines: [
          { say: "Tuesday, twenty past three. Chitralekha's phone hums.", cap: "Tuesday, 03:20. Chitralekha's phone hums.", gap: 0.4, do: (s) => { s.show("clk"); s.show("glow"); s.cam(240, 230, 1.1); } },
          { by: "chitralekha", say: "The database is at a hundred percent. One search takes thirty seconds!", cap: "The database is at 100%. One search takes 30 seconds!", gap: 0.8, do: (s) => { s.hide("glow"); s.show("load"); s.cam(340, 230, 1.2); } },
        ] },
      { name: "The puzzle", draw: (d) => sys(d, `${paper(d, "saved", 396, 262, "Saved route")}${clock(d, "clk", 76, 268, 3, 10, "03:10")}${paper(d, "new", 660, 316, "New numbers")}${d.g("q", 396, 350, d.text(0, 0, "?", { size: 56, w: 800, fill: "#ffd54a" }), { c: "h" })}`),
        lines: [
          { say: "Shops ask for their orders. A planner in the database chooses the way to them.", gap: 0.4, do: (s) => { s.show("shops", "search", "planner", "orders"); s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "my orders?", wait: 1200 }); } },
          { say: "It keeps a good way, and uses it again for the next shop.", gap: 0.4, do: (s) => { s.show("saved"); s.on("saved", "hop"); s.send([[92, 158], [396, 158], [548, 158]], { t: "me too", fill: "#c9f2d6" }); s.send([[92, 158], [396, 158], [548, 158]], { t: "me too", fill: "#c9f2d6", wait: 1400 }); } },
          { say: "At ten past three, it got new numbers about the orders. A new map! Isn't that good?", cap: "At 03:10, it got new numbers about the orders. A new map! Isn't that good?", gap: 0.8, do: (s) => { s.off("saved", "hop"); s.show("clk", "new", "q"); s.move("new", -114, 0); } },
        ] },
      { name: "The first idea", draw: (d) => iv(d, `${map(d, "m1", 462, 350, 0.9)}${map(d, "m2", 462, 350, 0.9, "h").replace('fill="#fff6da"', 'fill="#d7f2dc"')}
          ${d.g("pen", 222, 348, `<rect x="-26" y="-20" width="44" height="40" rx="3" fill="#fff"/><path d="M-18 -8h28M-18 2h28" stroke="#9fb3c4" stroke-width="3"/><path d="M4 14L34 -18" stroke="#e8a33d" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("shopq", 0, 0, `<rect x="232" y="6" width="236" height="120" rx="16" fill="#fffdf6"/>${keeper(d, "p1", 270, "#222", "#b0663f")}${keeper(d, "p2", 324, "#8d8a87", "#5c6f9e")}${keeper(d, "p3", 378, "#332a26", "#4f7a55")}${keeper(d, "p4", 432, "#1d1716", "#8a5f9e")}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Then I'd find the slow query, and write it better.", gap: 0.4, do: (s) => { s.look("tanay", 1.3); s.show("pen"); } },
          { by: "madhavi", say: "At three in the morning? And who waits meanwhile?", gap: 0.8, do: (s) => { s.cam(280, 160, 1.1); s.hide("pen"); s.show("shopq"); } },
          { by: "tanay", say: "All the shops. Hm. Yesterday's way was good. Can we take that one?", gap: 0.8, do: (s) => { s.hide("shopq", "m1"); s.show("m2"); s.on("m2", "hop"); s.look("tanay", 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(3, 20, "Tuesday, 03:20. Every search takes 30 seconds"),
        lines: [
          { say: "Now you. All shops are waiting. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Throw away all saved routes, and start fresh" },
            { l: "B", t: "Go back to yesterday's good route, and study the cause later" },
            { l: "C", t: "Never give the planner new numbers again" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then every query needs a new way, all at once. And the next one can be bad, too. B is better.",
            B: "Good choice! It's quick, and you can undo it. Then you have time to think.",
            C: "Then the map gets older each day, and every route gets slowly worse. B is better: take back the one good route." } },
        ] },
      { name: "The cause", draw: (d) => `${town(d)}${post(d, "post", 110, 172, "Market, 5 minutes")}
          ${d.person("merchant", 468, 268, { style: "old", hair: "#2a211d", moustache: "#2a211d", cloth: "#8a4b6b", skin: "#b97a4b", s: 0.8 })}${parcels(d)}
          ${d.sign("big", 500, 70, "600,000 open orders", { size: 21 })}
          ${auto(d, "auto", 150, 372, 0.72, "slow", d.g("lady", -36, -58, granny(0, 0, 1.15) + `<rect x="14" y="6" width="17" height="18" rx="4" fill="#8a5a2b"/>`, { c: "h" }))}
          ${map(d, "plan", 168, 292, 0.95, "h")}
          ${d.rule("The map wasn't wrong.", "The route was made for one unusual customer.").replace('font-size="30" font-weight="800" fill="#ffd54a"', 'font-size="25" font-weight="800" fill="#ffd54a"')}`,
        lines: [
          { say: "With a new map, the driver plans again, for the first customer who comes.", gap: 0.4, do: (s) => { s.hide("post"); s.show("plan"); s.cam(330, 260, 1.12); } },
          { say: "That was a giant shop, with six hundred thousand open orders. For him, the long road was right.", cap: "That was a giant shop, with 600,000 open orders. For him, the long road was right.", gap: 0.4, do: (s) => { s.cam(); s.hide("plan"); s.show("big"); s.move("auto", 130, -255, 0.9); } },
          { say: "Then every small shop had to go the long way, too.", gap: 0.8, do: (s) => { s.move("auto", 130, -255, 0.9); s.show("lady"); s.move("auto", -84, -112, 1); } },
          { say: "The map wasn't wrong. The route was made for one unusual customer.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ shops: [1, 2, "Shops", "🏪"], search: [2, 2, "Search", "🔎"], planner: [3, 2, "Planner", "🧭"], orders: [4, 2, "Orders", "", { drum: true }] }, ["shops>search", "search>planner", "planner>orders"], `
          ${d.who("chitralekha", 82, 340, 0.8)}
          ${clock(d, "c1", 76, 54, 3, 26, "03:26", "h")}${clock(d, "c2", 76, 54, 9, 0, "09:00")}${clock(d, "c3", 76, 54, 6, 0, "06:00")}
          ${paper(d, "yest", 320, 256, "Yesterday", "slow")}${paper(d, "tonight", 480, 256, "Tonight", "slow")}${pin(d, "pin", 320, 222)}
          ${d.g("busy", 388, 54, `<rect x="-86" y="-34" width="172" height="68" rx="12" fill="#fffdf6"/>${d.text(0, -8, "100% busy", { size: 20, w: 800 })}<rect x="-70" y="4" width="140" height="18" rx="6" fill="#ff8f8f"/>`)}
          ${d.g("calm", 388, 54, `<rect x="-86" y="-34" width="172" height="68" rx="12" fill="#fffdf6"/>${d.text(0, -8, "Quiet", { size: 20, w: 800 })}<rect x="-70" y="4" width="140" height="18" rx="6" fill="#dfe6ee"/><rect x="-70" y="4" width="28" height="18" rx="6" fill="#35c46a"/>`, { c: "h" })}
          ${d.sign("old", 548, 244, "Old Road", { fill: "#2f7d57", ink: "#fff" })}${d.sign("newroad", 548, 244, "New Road", { fill: "#2f7d57", ink: "#fff" })}
          ${d.g("book", 230, 340, `<rect x="-42" y="-48" width="84" height="96" rx="7" fill="#7d5a94"/><rect x="-32" y="-38" width="64" height="76" rx="3" fill="#fffdf6"/>${d.text(0, -12, "Pins", { size: 22, w: 800 })}<path d="M-22 6h44M-22 20h44" stroke="#9fb3c4" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("small", 440, 340, "For small shops, too", { fill: "#d7f2dc", size: 21 })}`),
        lines: [
          { by: "chitralekha", say: "I pin yesterday's route. Look, within a minute it gets quiet.", cap: "I pin yesterday's route. Look, within a minute it gets quiet.", gap: 0.4, do: (s) => { s.show("c1", "pin"); s.move("tonight", 260, 0); s.hide("tonight", "busy"); s.show("calm"); } },
          { say: "The price: a pinned route gets old. And at nine, it's slow again!", cap: "The price: a pinned route gets old. And at 09:00, it's slow again!", gap: 0.4, do: (s) => { s.hide("c1", "calm"); s.show("c2", "busy"); s.move("pin", 44, 138); s.move("yest", 0, 90); } },
          { say: "A job at six had renamed a road on it. So the pin fell off, quietly.", cap: "A job at 06:00 had renamed a road on it. So the pin fell off, quietly.", gap: 0.4, do: (s) => { s.hide("c2", "busy"); s.show("c3", "old"); s.move("yest", 0, 0); s.move("pin", 90, 120); s.hide("old"); s.show("newroad"); s.on("newroad", "hop"); } },
          { by: "chitralekha", say: "So I write each pin down, and build a lasting repair.", gap: 0.8, do: (s) => { s.off("newroad", "hop"); s.hide("newroad", "yest", "pin"); s.cam(); s.show("book", "small"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "First: the good route back", "Then: why did it change?", "A pin isn't a repair", `
          ${stall(100, 318).replace('<g transform', '<g opacity=".95" transform')}${auto(d, "auto", 104, 372, 0.9, "", "", false)}${map(d, "roof", 100, 254, 0.7)}
          ${d.g("tea", 0, 0, `<rect x="22" y="84" width="172" height="110" rx="18" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${granny(70, 140, 1.7)}<g transform="translate(132 140) scale(1.5)"><circle r="14" fill="#a9713f"/><path d="M-9 6q9 7 18 0" stroke="#8d8a87" stroke-width="4" fill="none"/><circle cx="-5" cy="-2" r="2" fill="#222"/><circle cx="5" cy="-2" r="2" fill="#222"/>${cap(0, -10)}</g><g fill="#a85f2c" stroke="#fff" stroke-width="3"><path d="M90 162h13l-2 20h-9zM114 162h13l-2 20h-9z"/></g>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "First take back the good way.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Then find out why the plan changed.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And look after your pin, until the real repair is there.", gap: 0.8, do: (s) => { s.show("l3"); } },
          { say: "Five minutes to the market. The old lady even has time for tea.", gap: 0.8, do: (s) => { s.show("tea"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
