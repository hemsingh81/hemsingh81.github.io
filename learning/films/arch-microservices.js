/* The film of the microservices talk: one wrong letter waits until Tuesday */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "", o = {}) => d.room("#f0e3dc", "#cfae9f", { ...o, extra });
  const board = `<rect x="126" y="14" width="346" height="100" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;
  const fig = (x, y, c, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 30Q-13 2 0 2Q13 2 13 30Z" fill="${c}"/><circle cy="-8" r="9" fill="#b97a4b"/><path d="M-9 -11Q0 -23 9 -11Z" fill="#1f1b1a"/></g>`;
  const COL = ["#c2572b", "#2a6f97", "#7a3fa0", "#2f8f6b", "#b0812f", "#94485f"];
  const letterS = (d, size = 30) => d.text(0, 0, "s", { size, w: 800, fill: "#d9731f" });
  const stall = (d, k, name) => { const x = 66 + k * 127; return `<rect x="${x - 58}" y="96" width="116" height="176" rx="6" fill="#fffaf0" stroke="#8a5a35" stroke-width="4"/>
    <path d="M${x - 62} 96L${x - 50} 70H${x + 50}L${x + 62} 96Z" fill="${COL[k]}"/>
    <rect x="${x - 46}" y="194" width="50" height="62" rx="4" fill="#6b7d8f"/><rect x="${x - 38}" y="186" width="34" height="9" rx="3" fill="#39434f"/><rect x="${x + 14}" y="172" width="32" height="84" rx="5" fill="#cfe0ea" stroke="#8a9aa8" stroke-width="2"/><path d="M${x + 20} 184v18" stroke="#6b7d8f" stroke-width="4"/>
    <g data-id="fire${k}" class="h"><path d="M${x - 32} 186q-6 -14 6 -24q10 12 4 24ZM${x - 18} 186q-4 -10 4 -18q8 8 3 18Z" fill="#f08c2e"/></g>
    ${d.g("st" + k, x - 20, 152, `<path d="M-8 6q-8 -10 0 -20M8 6q-8 -10 0 -20" stroke="#b9c2cc" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" })}
    ${d.text(x, 120, name, { size: 20, w: 800 })}`; };
  const mini = (d, x, y, c) => `<g transform="translate(${x} ${y})"><path d="M-10 -7V7C-10 12 10 12 10 7V-7Z" fill="#dfe8f5"/><ellipse cy="-7" rx="10" ry="4" fill="#fff"/></g>`;

  window.LabFilm.films["arch-microservices"] = { title: "One wrong letter waits until Tuesday", cast: { ...T },
    scenes: [
      { name: "The letter", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 320H640V400H0Z" fill="#cfae9f"/>
          <path d="M80 190L320 60L560 190V350H80Z" fill="#c9a57c"/><rect x="104" y="96" width="432" height="180" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>
          ${d.text(446, 190, "Diwali on the Common", { size: 31, w: 800, a: "end" })}${d.g("s", 466, 190, letterS(d, 52))}
          <path d="M130 224h340M130 250h260" stroke="#c9c2b8" stroke-width="5" stroke-linecap="round"/>
          <path d="M80 190L320 350L560 190V356H80Z" fill="#dcb98a" opacity="0"/><path d="M80 262L320 340L560 262V356H80Z" fill="#dcb98a"/>`,
        lines: [{ say: "One letter is wrong. To take it out, a whole company has to wait.", gap: 0.8 }] },
      { name: "Thursday afternoon", draw: (d) => `${room(d, `<rect x="300" y="24" width="170" height="150" rx="8" fill="#fffdf6" stroke="#8a6a5a" stroke-width="4"/><rect x="300" y="24" width="170" height="34" rx="8" fill="#c2572b"/>${d.text(385, 49, "Release", { size: 20, w: 800, fill: "#fff" })}${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => r === 2 && c === 1 ? "" : `<rect x="${316 + c * 29}" y="${70 + r * 22}" width="20" height="14" rx="3" fill="#e6ddd4"/>`).join("")).join("")}
          ${d.text(385, 164, "Tuesday", { size: 22, w: 800 })}${d.g("ring", 385, 156, `<ellipse rx="56" ry="17" fill="none" stroke="#c23b3b" stroke-width="4"/>`, { c: "h" })}`, { sky: "#ffd9a0" })}
          ${d.who("pournima", 96, 262, 1.15)}${d.who("ganesh", 560, 262, 1.15)}${d.table()}
          ${d.laptop("lap", 240, 292, `${d.text(30, 8, "Common", { size: 26, w: 800, fill: "#fff", a: "end" })}`, { s: 0.85 })}
          ${d.g("s", 280, 299, `<circle cy="-8" r="15" fill="#ffd54a55"/>${d.text(0, 0, "s", { size: 28, w: 800, fill: "#ffb347" })}`)}
          ${d.sign("min", 200, 56, "45 minutes", { size: 24 })}
          ${d.g("counter", 200, 142, `<rect x="-44" y="-44" width="88" height="80" rx="6" fill="#a6583c"/><rect x="-32" y="-30" width="64" height="46" fill="#ffe2a0"/>${fig(0, -8, "#46698a", 0.8)}<g data-id="shut" class="h"><rect x="-32" y="-30" width="64" height="46" fill="#8793a0"/><path d="M-32 -18h64M-32 -6h64M-32 6h64" stroke="#5d6776" stroke-width="3"/></g>`, { c: "h" })}`,
        lines: [
          { by: "pournima", say: "I've found it! It's only one letter, in the ticket email.", do: (s) => { s.cam(280, 200, 1.1); } },
          { by: "ganesh", say: "Lovely. The next release is on Tuesday.", gap: 0.8, do: (s) => { s.show("ring"); s.cam(360, 200, 1.1); } },
          { by: "pournima", say: "For one letter?", gap: 0.8, do: (s) => { s.cam(280, 200, 1.1); s.move("s", 110, 60, 1.2); } },
          { by: "ganesh", say: "We build for forty-five minutes. We test everything. Then checkout restarts too.", cap: "We build for 45 minutes. We test everything. Then checkout restarts too.", do: (s) => { s.cam(); s.show("min", "counter", "shut"); setTimeout(() => s.hide("shut"), 3500); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#ddd0d6", "#b79c9b", { sky: "#5c5a8a" })}
          <rect x="250" y="92" width="140" height="234" rx="6" fill="#8a5a35"/><circle cx="372" cy="214" r="5" fill="#ffd54a"/>${d.sign("q", 320, 56, "One release queue", { c: "", size: 22 })}
          ${d.who("rajendra", 320, 268, 1.15)}${d.table()}${d.g("ph", 414, 290, `<circle r="44" fill="#cfe6ff33" data-id="glow" class="h"/><rect x="-18" y="-30" width="36" height="60" rx="7" fill="#23282f"/><rect x="-13" y="-22" width="26" height="42" rx="3" fill="#cfe6ff"/>`)}
          ${d.g("line", 0, 0, Array.from({ length: 12 }, (_, k) => fig(54 + k * 48, 362, COL[k % 6], 1)).join(""), { c: "h" })}`,
        lines: [
          { say: "Nobody works badly here. The app sells tickets every day.", do: (s) => { s.show("glow"); s.cam(320, 190, 1.08); } },
          { say: "So why does an email stop checkout? And why do twelve people wait for each other?", cap: "So why does an email stop checkout? And why do 12 people wait for each other?", gap: 0.9, do: (s) => { s.cam(); s.show("line"); } },
        ] },
      { name: "One big app", draw: (d) => `${d.grid()}
          ${d.g("all", 0, 0, `<rect x="14" y="56" width="612" height="330" rx="20" fill="none" stroke="#ffd54a" stroke-width="3" stroke-dasharray="10 8"/>`, { c: "h" })}
          ${d.wire("w1", 138, 170, 180, 170, "h")}${d.wire("w2", 460, 170, 498, 170, "h")}${d.node("fans", 86, 170, "Fans", { icon: "👥", w: 104, c: "h" })}
          ${d.g("big", 320, 170, `<rect x="-140" y="-100" width="280" height="200" rx="18" fill="#f4f7fb"/>${d.text(0, -66, "One app", { size: 26, w: 800 })}`, { c: "h" })}
          ${["Events", "Booking", "Payments", "Tickets", "Email"].map((t, k) => d.g("p" + k, [254, 386, 254, 386, 320][k], [140, 140, 190, 190, 240][k], `<rect x="-60" y="-19" width="120" height="38" rx="9" fill="#cfe0f5"/>${d.text(0, 6, t, { size: 18, w: 700 })}`, { c: "h" })).join("")}
          ${d.g("tick", 434, 98, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l9 -11" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.drum("db", 560, 170, "Database", { w: 120, c: "h" })}
          ${d.sign("rel", 320, 28, "One release for all", { size: 21 })}
          ${d.g("four", 0, 0, Array.from({ length: 4 }, (_, k) => fig(236 + k * 56, 318, COL[k], 1.1)).join(""), { c: "h" })}
          ${d.g("eight", 0, 0, Array.from({ length: 8 }, (_, k) => fig((k < 4 ? 152 : 236) + k * 28 + (k < 4 ? 0 : 84), 318, COL[(k + 2) % 6], 1.1)).join(""), { c: "h" })}`,
        lines: [
          { say: "Everything lives in one app. Events, booking, payments, tickets and email.", do: (s) => s.show("fans", "w1", "big", "p0", "p1", "p2", "p3", "p4") },
          { say: "That's easy to build and easy to understand.", do: (s) => { s.show("tick"); s.on("tick", "hop"); } },
          { say: "They share one memory, one database and one release.", gap: 0.7, do: (s) => { s.off("tick", "hop"); s.show("w2", "db", "all", "rel"); } },
          { say: "That was right for four people. Now there are twelve.", cap: "That was right for four people. Now there are 12.", gap: 0.8, do: (s) => { s.hide("rel"); s.show("four"); setTimeout(() => s.show("eight"), 1800); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board}<path d="M160 40l60 10l50 -6l60 34l70 12l40 4" fill="none" stroke="#c2572b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`), ["ujwala", "pournima", "ganesh", "sudhir"], { tea: false, extra: `
          ${d.g("stack", 396, 300, `${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${-40 + (k % 2) * 4}" y="${20 - k * 9}" width="80" height="8" rx="2" fill="#fffdf6" stroke="#0003"/>`).join("")}`, { c: "h" })}
          ${[104, 191, 273, 355, 437].map((x, k) => d.g("junk" + k, x, 388, `<rect x="-15" y="-11" width="30" height="22" rx="5" fill="#b9c2cc" stroke="#6b7d8f" stroke-width="2"/>`, { c: "h" })).join("")}
          ${[150, 232, 314, 396, 478].map((x, k) => d.g("five" + k, x, 356, `<rect x="-36" y="-18" width="72" height="36" rx="8" fill="#cfe0f5" stroke="#3b6ea5" stroke-width="2"/>${k === 2 ? d.text(0, 6, "Tickets", { size: 17, w: 800 }) : ""}`, { c: "h" })).join("")}
          ${d.g("lit", 314, 356, `<rect x="-36" y="-18" width="72" height="36" rx="8" fill="#ffd54a"/>${d.text(0, 6, "Tickets", { size: 17, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "ujwala", say: "Fans don't come back after a bad sale. What do we do?", do: (s) => s.cam(290, 200, 1.08) },
          { by: "ganesh", say: "We could write everything new, properly this time.", do: (s) => { s.show("stack"); s.move("stack", 0, -10); s.cam(380, 230, 1.25); } },
          { by: "pournima", say: "Or one tiny service for every feature?", gap: 0.7, do: (s) => { s.hide("stack"); s.cam(300, 250, 1.1); s.show("five0", "five1", "five2", "five3", "five4", "junk0", "junk1", "junk2", "junk3", "junk4"); } },
          { by: "sudhir", say: "Each service must be watched, and paid for. As small as needed, not as small as possible.", gap: 0.8, do: (s) => { s.hide("junk0", "junk1", "junk2", "junk3", "junk4"); s.cam(340, 250, 1.15); } },
          { by: "sudhir", say: "Which part hurts most, and can leave first?", gap: 0.9, do: (s) => { s.show("lit"); s.hide("five2"); s.cam(314, 270, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 40, "Thursday 16:40. The next release: Tuesday"),
        lines: [
          { say: "Now you. The next season has twice as many events. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Write the whole app new, and switch on one day" },
            { l: "B", t: "Make a service for every single feature" },
            { l: "C", t: "Move five parts out, one after the other" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then nothing new comes for months, and one day decides everything. C is better: it moves one piece at a time.",
            B: "Then you look after fifty small things, and each call can fail. C is better: five services are enough.",
            C: "Good choice! The part that hurts goes first. The old app works on, and each step can go back." } },
        ] },
      { name: "The food court", draw: (d) => `<rect width="640" height="400" fill="#fbeccd"/><path d="M0 272H640V400H0Z" fill="#d9b98c"/><path d="M0 24Q320 66 640 24" stroke="#8a5a35" stroke-width="2" fill="none"/>${Array.from({ length: 15 }, (_, k) => `<circle cx="${20 + k * 43}" cy="${26 + Math.round(21 * Math.sin((k / 14) * Math.PI))}" r="6" fill="${["#ffd54a", "#f08c2e", "#e2703a"][k % 3]}"/>`).join("")}
          ${["Dosa", "Pizza", "Noodles", "Tea", "Sweets"].map((n, k) => stall(d, k, n)).join("")}
          ${[220, 360, 500].map((x, k) => `${fig(x - 38, 318, COL[k], 1.3)}${fig(x + 38, 318, COL[k + 3], 1.3)}<ellipse cx="${x}" cy="356" rx="52" ry="12" fill="#a8743f"/><path d="M${x} 362v30" stroke="#8a5a35" stroke-width="8"/>`).join("")}
          ${d.g("old", 66, 340, `<path d="M-52 -22L0 -48L52 -22Z" fill="#8a929c"/><rect x="-44" y="-22" width="88" height="66" fill="#b9bfc7"/><rect x="-13" y="2" width="26" height="42" fill="#6b737d"/><path d="M-13 2l26 42M13 2l-26 42" stroke="#454b53" stroke-width="3"/>`)}
          ${d.g("dim", 66, 214, `<rect x="-54" y="-80" width="108" height="134" fill="#2a2350" fill-opacity=".45"/>`, { c: "h" })}
          ${d.sign("back", 66, 152, "Back soon", { size: 17 })}
          ${d.rule("One job for each service.", "And each has its own data.")}`,
        lines: [
          { say: "Before, they had one restaurant. When the oven burned, everything closed.", do: (s) => { s.cam(130, 300, 1.5); setTimeout(() => s.hide("old"), 3200); } },
          { by: "sudhir", say: "Now think of a food court. Each stall has its own kitchen and its own fridge.", do: (s) => { s.hide("old"); s.cam(320, 180, 1.05); s.show("fire0", "fire1", "fire2", "fire3", "fire4"); } },
          { say: "The dosa plate breaks. That stall closes, and the others go on cooking.", gap: 0.8, do: (s) => { s.cam(); s.hide("fire0"); s.show("dim", "back", "st1", "st2", "st3", "st4"); } },
          { say: "One job for each service. And each has its own data.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "Five services", draw: (d) => `${d.grid()}
          ${d.wire("fb", 122, 200, 168, 200, "h")}${d.wire("bm", 292, 200, 332, 200, "h")}${d.wire("mt", 430, 173, 530, 147, "h")}${d.wire("me", 430, 227, 530, 253, "h")}${d.wire("be", 230, 173, 230, 97, "h")}${d.wire("bp", 230, 227, 230, 303, "h")}
          ${[["fans", 70, 200, "Fans", 104], ["tik", 550, 120, "Tickets", 124], ["mail", 550, 280, "Email", 124], ["pay", 230, 330, "Payments", 124], ["ev", 230, 70, "Events", 124], ["book", 230, 200, "Booking", 124], ["msg", 394, 200, "Messages", 124]].map(([id, x, y, t, w]) => d.node(id, x, y, t, { w, c: "h" })).join("")}
          ${[["dt", 590, 157], ["dm", 590, 317], ["dp", 270, 367], ["de", 270, 107], ["db", 270, 237]].map(([id, x, y]) => d.g(id, x, y, mini(d, 0, 0), { c: "h" })).join("")}
          ${d.g("orange", 611, 254, `<circle r="10" fill="#f08c2e"/>`, { c: "h" })}
          ${d.sign("soon", 530, 364, "Back soon", { size: 20 })}
          ${d.g("wait", 466, 258, `${[0, 1, 2].map((k) => `<g transform="translate(${k * -9} ${k * -15})"><rect x="-13" y="-8" width="26" height="17" rx="2" fill="#ffd54a"/><path d="M-13 -8l13 9l13 -9" stroke="#8a6a2a" stroke-width="2" fill="none"/></g>`).join("")}`, { c: "h" })}
          ${d.who("rajendra", 70, 376, 0.8, { c: "h" })}<g data-id="cup" class="h"><path d="M122 344h24l-4 28h-16z" fill="#fff"/></g>
          ${d.sign("b4", 500, 26, "Before: 1 a week", { size: 20, fill: "#ffc4b8" })}${d.sign("now", 500, 70, "Now: 30 a week", { size: 20, fill: "#c9f2d6" })}
          ${d.sign("price", 470, 30, "Higher bill, more to watch", { size: 20 })}`,
        lines: [
          { say: "The tickets move out first, then email. Booking goes last, because everything hangs on it.", do: (s) => { s.show("fans", "msg", "tik", "dt", "mt"); [["mail", "dm", "me"], ["pay", "dp"], ["ev", "de"], ["book", "db", "fb", "bm", "be", "bp"]].forEach((g, k) => setTimeout(() => s.show(...g), 800 + k * 800)); } },
          { say: "Then comes a big sale. At twenty past ten, the email service breaks.", cap: "Then comes a big sale. At 10:20, the email service breaks.", gap: 0.7, do: (s) => { s.show("fans", "msg", "tik", "dt", "mt", "mail", "dm", "me", "pay", "dp", "ev", "de", "book", "db", "fb", "bm", "be", "bp"); s.send([[70, 200], [394, 200], [550, 120]], { t: "ticket", ms: 1500 }); s.show("orange", "soon", "wait"); } },
          { by: "rajendra", say: "And checkout doesn't even notice. I can drink my tea.", gap: 0.8, do: (s) => { s.show("rajendra", "cup"); s.send([[70, 200], [230, 200], [230, 330]], { t: "order", fill: "#c9f2d6", wait: 600, ms: 1800 }); } },
          { say: "One release a week became thirty.", cap: "1 release a week became 30.", gap: 0.8, do: (s) => s.show("b4", "now") },
          { say: "The price: a higher bill, five months of moving, and more to watch.", do: (s) => { s.hide("b4", "now"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Teams wait for each other:", "split"], "One piece at a time", "Small team: stay together", `
          <rect x="40" y="140" width="136" height="178" rx="6" fill="#fffaf0" stroke="#8a5a35" stroke-width="4"/><path d="M34 140L48 108H168L182 140Z" fill="#c2572b"/>${d.text(108, 170, "Dosa", { size: 24, w: 800 })}
          <rect x="62" y="248" width="58" height="70" rx="4" fill="#6b7d8f"/><rect x="132" y="220" width="32" height="98" rx="5" fill="#cfe0ea"/>
          ${d.sign("b", 108, 208, "Back soon", { c: "", size: 19, fill: "#fff1cf" })}
          ${d.g("s", 148, 292, letterS(d, 44), { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "Several teams wait for each other? Then split, one piece at a time.", do: (s) => s.show("l1", "l2") },
          { by: "ganesh", say: "But a team of four doesn't need this.", gap: 0.7, do: (s) => s.show("l3") },
          { say: "And the wrong letter? Today it's gone in one afternoon, without Tuesday.", gap: 0.9, do: (s) => { s.show("s"); s.on("s", "hop"); setTimeout(() => s.move("s", -130, 0), 2000); } },
          { say: "On the page, the card partner isn't broken, only slow. And that's much worse.", do: (s) => { s.hide("s"); s.cam(); } },
        ] },
    ] };
})();
