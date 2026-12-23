/* The film of sa-m12-q584: After you, please */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<path d="M50 326l-8 -52h52l-8 52z" fill="#a8603f"/><path d="M68 276C40 250 30 212 42 190C66 208 72 244 68 276ZM68 276C62 232 74 192 96 176C108 208 94 252 68 276ZM68 276C84 244 108 232 124 236C116 262 94 276 68 276Z" fill="#5d8a5a"/>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(236, 384)}${extra}`;
  const arm = (d, id, sx, sy, hx, hy, held = "", c = "h") => d.g(id, 0, 0, `<path d="M${sx} ${sy}Q${(sx + hx) / 2 + (hx > sx ? 26 : -26)} ${Math.max(sy, hy) + 24} ${hx} ${hy}" stroke="#3c8a78" stroke-width="22" fill="none" stroke-linecap="round"/>${held}<circle cx="${hx}" cy="${hy}" r="12" fill="#b67a4c"/>`, { c });
  const cause = (d, ...l) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${l.map((t, k) => d.text(0, (k - (l.length - 1) / 2) * 52 + 10, t, { size: 30, w: 800, fill: k === l.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });
  const pair = (d, a, b) => `${d.who("madhavi", 62, 272, 0.66)}${d.who("tanay", 160, 272, 0.66)}${d.table(318)}${a || ""}${b || ""}`;
  const handle = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-16" r="12" fill="#d9a92f" stroke="#8a6a1e" stroke-width="3"/><circle cx="-16" r="4" fill="#8a6a1e"/><path d="M-12 0H26Q34 0 32 10" stroke="#d9a92f" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-4 -2H22" stroke="#f7dc8a" stroke-width="3" stroke-linecap="round"/></g>`;
  const door = (d, x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-58" y="-8" width="116" height="220" rx="6" fill="#5f3820"/><rect x="-50" y="0" width="100" height="212" fill="${col}"/><rect x="-36" y="14" width="72" height="72" rx="4" fill="#0002"/><rect x="-36" y="110" width="72" height="84" rx="4" fill="#0002"/></g>`;
  const corridor = (d) => `<rect width="640" height="400" fill="#d9c3a5"/><rect y="328" width="640" height="72" fill="#8a5b3f"/><path d="M90 340H550L590 400H50Z" fill="#9c4a3c"/><path d="M110 350H530M80 388H560" stroke="#e8c27a" stroke-width="4"/>
    ${door(d, 100, 116, "#a8743f")}${door(d, 540, 116, "#a8743f")}${handle(140, 232, 0.9)}<g transform="translate(500 232) scale(-1 1)">${handle(0, 0, 0.9)}</g>
    <path d="M320 0V150" stroke="#5f3820" stroke-width="3"/><path d="M296 178Q300 148 320 148Q340 148 344 178Z" fill="#e0a63a"/><ellipse cx="320" cy="184" rx="14" ry="8" fill="#fff1b8"/>`;
  const man = (d, id) => d.g(id, 200, 234, `<path d="M-30 126V8Q-30 -20 0 -20Q30 -20 30 8V126Z" fill="#7a5236"/><path d="M0 -16V126" stroke="#0003" stroke-width="3"/><path d="M-22 12Q-48 30 -54 4" stroke="#7a5236" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="-55" cy="0" r="9" fill="#b97a4b"/><circle cy="-44" r="23" fill="#b97a4b"/><path d="M-23 -48Q-20 -74 4 -69Q26 -68 23 -46Q4 -60 -23 -48Z" fill="#2a211d"/><g data-id="${id}e"><circle cx="-8" cy="-44" r="3" fill="#2a1a10"/><circle cx="8" cy="-44" r="3" fill="#2a1a10"/></g><path d="M-9 -31Q0 -25 9 -31" stroke="#5a2a20" stroke-width="3" fill="none"/>`);
  const woman = (d, id) => d.g(id, 440, 268, `<path d="M-32 92L-20 -4Q-16 -16 0 -16Q16 -16 20 -4L32 92Z" fill="#6a5a8a"/><path d="M20 10Q46 8 56 -26" stroke="#6a5a8a" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="58" cy="-34" r="9" fill="#bd8050"/><circle cy="-36" r="21" fill="#bd8050"/><path d="M-22 -34Q-28 -60 0 -58Q28 -60 22 -34Q14 -48 0 -48Q-14 -48 -22 -34Z" fill="#8d8681"/><path d="M-32 -52H32M-18 -54Q-18 -80 0 -80Q18 -80 18 -54Z" stroke="#4f7a55" stroke-width="7" fill="#4f7a55" stroke-linejoin="round"/><g data-id="${id}e"><circle cx="-7" cy="-37" r="3" fill="#2a1a10"/><circle cx="7" cy="-37" r="3" fill="#2a1a10"/></g><path d="M-8 -25Q0 -19 8 -25" stroke="#5a2a20" stroke-width="3" fill="none"/>`);
  const badge = (d, x, y, t) => `<rect x="${x - 40}" y="${y - 15}" width="80" height="30" rx="6" fill="#fff"/>${d.text(x, y + 6, t, { size: 17, w: 800 })}`;
  const handInt = (d, c = "") => arm(d, "hold", 494, 268, 418, 292, handle(408, 280, 1.2), c);
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#35c46a"/><path d="M-7 0l5 6l9 -11" stroke="#fff" stroke-width="3.500" fill="none"/>`, { c: "h" });
  const index = (d, x, y) => d.g("list", x, y, `<rect x="-52" y="-30" width="104" height="60" rx="6" fill="#fffdf6"/>${d.text(0, -8, "A  B  C", { size: 17, w: 800 })}<path d="M-36 6h72M-36 18h72" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" });

  window.LabFilm.films["sa-m12-q584"] = { title: "After you, please", cast: { ...T },
    scenes: [
      { name: "The narrow corridor", draw: (d) => `${corridor(d)}${man(d, "man")}${woman(d, "wom")}
          <rect x="206" y="14" width="228" height="108" rx="16" fill="#3a2b52"/>${d.title("After you,", "please", 62)}
          ${d.bubble("b1", 222, 140, "After you!", { fill: "#fff1cf" })}${d.bubble("b2", 420, 160, "No, after you!", { fill: "#dff5e3" })}`,
        lines: [
          { say: "Two very polite people. Two doors. And nobody moves.", gap: 0.8, do: (s) => { s.move("man", 6, 10); s.move("wom", -6, 8); s.show("b1", "b2"); } },
        ] },
      { name: "The question", draw: (d) => interview(d, `${handInt(d)}${d.sign("q", 320, 64, "Faster, and 300 an hour", { size: 24 })}`),
        lines: [
          { by: "tanay", say: "Good morning. I'm sorry. Your door gave me this.", gap: 0.7, do: (s) => { s.cam(430, 235, 1.5); s.show("hold"); } },
          { by: "madhavi", say: "Thank you. A new index makes reading fast. Why does it also bring three hundred deadlocks an hour?", cap: "Thank you. A new index makes reading fast. Why does it also bring 300 deadlocks an hour?", gap: 0.8, do: (s) => { s.cam(); s.show("q"); } },
        ] },
      { name: "The pharmacy", draw: (d) => `${d.room("#e3efe9", "#bcd0c6", { extra: `${[90, 150, 210].map((y, r) => `<rect x="22" y="${y}" width="178" height="8" fill="#8a5a35"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="${30 + k * 34}" y="${y - 30 - ((k + r) % 3) * 6}" width="26" height="${30 + ((k + r) % 3) * 6}" rx="3" fill="${["#d2694a", "#4f7a9a", "#e0a63a", "#5a8f6a", "#8a6aa8"][(k + r) % 5]}"/>`).join("")}`).join("")}<path d="M470 164h30v12h12v30h-12v12h-30v-12h-12v-30h12z" fill="#35a46a" transform="translate(70 -40)"/>` })}
          ${d.who("chitralekha", 320, 252, 1.15)}${d.table(300, "#9a6b45")}${d.laptop("lap", 452, 296, "", { s: 0.66 })}
          ${d.g("book", 180, 300, `<rect x="-40" y="-52" width="80" height="54" rx="5" fill="#8c3b2e"/>${d.text(0, -18, "Index", { size: 20, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("log", 566, 262, `<rect x="-52" y="-72" width="104" height="160" rx="6" fill="#fff" stroke="#0003" stroke-width="2"/>${d.text(0, -48, "Log", { size: 20, w: 800 })}${Array.from({ length: 6 }, (_, k) => `<path d="M-36 ${-28 + k * 18}h72" stroke="${k % 2 ? "#d2694a" : "#9fb3c4"}" stroke-width="6"/>`).join("")}`, { c: "h" })}
          ${d.num("n", 320, 64, "300", "deadlocks an hour")}`,
        lines: [
          { by: "chitralekha", say: "Our pharmacies look up their stock all day. That was slow. So we added an index.", gap: 0.4, do: (s) => { s.cam(230, 210, 1.3); s.show("book"); } },
          { by: "chitralekha", say: "Now it's fast! Everybody was happy, until I opened the log.", gap: 0.6, do: (s) => { s.cam(); s.show("log"); } },
          { by: "chitralekha", say: "Three hundred times an hour, two tasks stop each other. One must give up.", cap: "300 times an hour, two tasks stop each other. One must give up.", gap: 0.8, do: (s) => s.show("n") },
        ] },
      { name: "How the stock works", draw: (d) => `${d.grid()}
          ${d.wire("it", 440, 118, 440, 222, "h")}${d.wire("li", 176, 90, 372, 90, "h")}${d.wire("ut", 176, 270, 374, 270, "h")}
          ${d.node("look", 100, 90, "Lookup", { icon: "🔍", w: 146, c: "h" })}${d.node("upd", 100, 270, "Update", { icon: "✏️", w: 146, c: "h" })}${d.node("idx", 440, 90, "Index", { w: 130, c: "h" })}
          ${d.drum("tab", 440, 270, "Table", { c: "h" })}
          ${index(d, 570, 90)}
          ${d.sign("row", 440, 356, "Cough syrup: 12", { size: 20, fill: "#ffd54a" })}
          ${tick(d, "t1", 100, 146)}${tick(d, "t2", 100, 326)}
          ${d.g("why", 260, 180, d.text(0, 22, "?", { size: 66, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "The table holds every product, and how many are left.", gap: 0.4, do: (s) => s.show("tab", "row") },
          { say: "The index is a small sorted list. You find a product there quickly.", gap: 0.4, do: (s) => s.show("idx", "list", "it") },
          { say: "One task looks up the stock. Another one changes the number after a sale.", gap: 0.4, do: (s) => { s.show("look", "li", "upd", "ut"); s.send([[100, 270], [440, 270]], { t: "-1", wait: 1800, ms: 1300 }); } },
          { say: "Both are quick, and both are correct. So why do they stop each other?", gap: 0.8, do: (s) => s.show("t1", "t2", "why") },
        ] },
      { name: "First ideas", draw: (d) => interview(d, `${d.g("lying", 318, 316, handle(0, 0, 1.1))}${handInt(d, "h")}${d.sign("which", 320, 62, "Which door first?", { size: 26 })}`),
        lines: [
          { by: "tanay", say: "Then the index is bad. Throw it away!", gap: 0.6, do: (s) => s.cam(440, 220, 1.45) },
          { by: "madhavi", say: "And the slow lookup comes back. Did the index do anything wrong?", gap: 0.8, do: (s) => s.cam(195, 210, 1.5) },
          { by: "tanay", say: "No. It's only a second place. Like a second door.", gap: 0.6, do: (s) => { s.cam(430, 240, 1.45); s.hide("lying"); s.show("hold"); } },
          { by: "madhavi", say: "So who goes through which door first?", gap: 0.8, do: (s) => { s.cam(); s.show("which"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 40, "9:40, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. The lookup must stay fast, and the deadlocks must go. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Put everything the lookup needs into the index" },
            { l: "B", t: "Let the lookup read without any locks" },
            { l: "C", t: "Always let the update win" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The lookup needs only one door now.",
            B: "But it can read numbers that were never saved. A is better: the lookup needs only the index.",
            C: "But the deadlocks still happen. You only choose who loses. A is better: the lookup needs only the index." } },
        ] },
      { name: "The cause", draw: (d) => `${corridor(d)}${man(d, "man")}${woman(d, "wom")}
          ${d.sign("di", 100, 90, "Index", { size: 26, fill: "#ffd54a", c: "" })}${d.sign("dt", 540, 90, "Table", { size: 26, fill: "#ffd54a", c: "" })}
          ${d.g("bm", 0, 0, badge(d, 200, 270, "Lookup"))}${d.g("bw", 0, 0, badge(d, 440, 316, "Update"))}
          ${d.g("ar1", 0, 0, `<path d="M236 134Q320 92 414 140" stroke="#c0392b" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M420 144l-22 -1l11 -18z" fill="#c0392b"/>`, { c: "h" })}
          ${d.g("ar2", 0, 0, `<path d="M406 370Q320 408 228 372" stroke="#c0392b" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M222 369l23 0l-10 18z" fill="#c0392b"/>`, { c: "h" })}
          ${cause(d, "Two locks in opposite order", "can make a circle.", "Look at the order.")}`,
        lines: [
          { say: "The lookup holds the index, and wants the table.", gap: 0.5, do: (s) => { s.cam(200, 200, 1.3); s.move("mane", 4, 0); } },
          { say: "The update holds the table, and wants the index.", gap: 0.5, do: (s) => { s.cam(440, 200, 1.3); s.move("wome", -4, 0); } },
          { say: "Each one waits for the other. So the database stops one of them.", gap: 0.8, do: (s) => { s.cam(); s.show("ar1", "ar2"); s.move("man", -4, 14); s.move("bm", -4, 14); } },
          { say: "Two locks in opposite order can make a circle. Look at the order.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("it", 440, 108, 440, 192)}${d.wire("li", 176, 80, 370, 80)}${d.wire("ut", 176, 220, 374, 232)}
          ${d.node("look", 100, 80, "Lookup", { icon: "🔍", w: 146 })}${d.node("upd", 100, 220, "Update", { icon: "✏️", w: 146 })}${d.node("idx", 440, 80, "Index", { w: 130 })}${d.node("wide", 440, 80, "Index + columns", { w: 224, fill: "#ffd54a", c: "h" })}
          ${d.drum("tab", 440, 232, "Table")}
          ${d.who("chitralekha", 66, 342, 0.82)}
          ${d.sign("again", 252, 138, "Try again", { size: 21, fill: "#ffd54a" })}
          ${d.g("before", 250, 374, `<rect x="-100" y="-21" width="200" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "300 an hour", { size: 21, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}
          ${d.g("after", 478, 374, `<rect x="-100" y="-21" width="200" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 7, "No circle", { size: 21, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("saved", 140, 27, "Last saved version", { size: 19 })}
          ${d.sign("price", 300, 326, ["The price:", "more work per change"], { size: 21, fill: "#ffd54a" })}`,
        lines: [
          { by: "chitralekha", say: "First, whoever was stopped waits a moment, and tries again.", gap: 0.5, do: (s) => { s.show("again"); s.on("look", "hop"); } },
          { by: "chitralekha", say: "Then I add the missing columns to the index. The lookup never goes to the table.", gap: 0.5, do: (s) => { s.off("look", "hop"); s.hide("again", "idx", "it"); s.show("wide"); s.send([[100, 80], [440, 80]], { t: "find", wait: 600, ms: 1400 }); } },
          { say: "Before, three hundred an hour. Now this circle can't form.", cap: "Before, 300 an hour. Now this circle can't form.", gap: 0.6, do: (s) => s.show("before", "after") },
          { say: "Later, readers get the last saved version, and take no locks at all.", gap: 0.6, do: (s) => s.show("saved") },
          { say: "The price: a wider index, and a little more work with every change.", gap: 0.7, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["A new index is also", "a new order of locks."], "Give the lookup one door. Test both.", "Somebody must go first", pair(d,
          `${door(d, 64, 76, "#a8743f", 0.5)}${door(d, 154, 76, "#a8743f", 0.5)}`,
          d.g("lift", 160, 312, `${handle(0, 0, 1.1)}<circle cx="4" cy="4" r="9" fill="#b67a4c"/>`, { c: "h" }))),
        lines: [
          { by: "tanay", say: "A new index is also a new order of locks.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So give the lookup one door. And test reading and writing together.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "madhavi", say: "Well done, Tanay. After you.", gap: 0.6, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "No, after you. I still have the handle!", gap: 0.8, do: (s) => { s.cam(); s.show("lift"); s.move("lift", 0, -30, 1.2); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.move("lift", 0, 0, 1) },
        ] },
    ] };
})();
