/* War story film: the wedding guest without a name, who seemed to buy everything */
(() => {
  const T = window.LabFilm.people({});
  const THREE = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), THREE, { extra: d.kettle() + extra });
  const HELP = { cloth: "#f4ead5", trim: "#e8862e" };
  const helper = (d, id, x, y, s, k) => d.person(id, x, y, { ...HELP, skin: ["#b97a4b", "#a96b3d", "#c58a5a", "#94592f"][k], moustache: k % 2 ? "" : "#2a211d", style: "short", s })
    + d.g(id + "t", x, y, `<path d="M-36 -86C-42 -128 42 -128 36 -86C16 -98 -16 -98 -36 -86Z" fill="#f08c2e"/><path d="M-32 -94Q0 -122 30 -100" stroke="#ffd54a" stroke-width="5" fill="none"/>`, { s });
  const card = (w = 40, h = 24) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="#fff" stroke="#33495c" stroke-width="2.5"/>`;
  const guest = (d, k, x, y, s) => d.person("gu" + k, x, y, { style: ["long", "side", "bob", "curly", "bun"][k % 5], cloth: ["#a0567a", "#3d6f8e", "#4f7a55", "#7d5a94", "#b0812f"][k % 5], skin: ["#bd8050", "#b97a4b", "#94592f"][k % 3], hair: "#241a18", s }) + d.g("gc" + k, x, y + 14 * s, card(46, 28), { s });
  const tent = (d, evening) => `<rect width="640" height="400" fill="${evening ? "#5a3f66" : "#fbe3c0"}"/><path d="M0 270H640V400H0Z" fill="${evening ? "#7a4a52" : "#d9a56a"}"/>
    <path d="M0 0H640V26H0Z" fill="#b9543f"/>${Array.from({ length: 8 }, (_, k) => `<path d="M${k * 80} 26h80q-40 34 -80 0z" fill="${k % 2 ? "#c8614a" : "#f08c2e"}"/>`).join("")}
    <path d="M0 52Q160 96 320 52Q480 96 640 52" stroke="#7a4b2a" stroke-width="2" fill="none"/>${Array.from({ length: 15 }, (_, k) => `<circle cx="${20 + k * 43}" cy="${[60, 68, 73, 75, 72, 66, 57, 53, 62, 70, 74, 75, 70, 63, 55][k]}" r="7" fill="#ffd54a" class="fl-lamp" style="--d:${k * 0.3}s"/>`).join("")}`;
  const wtable = (d, id, x, y, w = 130) => d.g(id, x, y, `<rect x="${-w / 2}" y="0" width="${w}" height="44" rx="6" fill="#c8405a"/><rect x="${-w / 2}" y="0" width="${w}" height="10" fill="#ffd54a"/><rect x="-28" y="-14" width="56" height="34" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/><path d="M-18 -4h36M-18 4h30M-18 12h34" stroke="#9fb3c4" stroke-width="3"/>`);
  const sheet = (x, y, a = 0, w = 34, h = 44) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/><path d="M${-w / 2 + 6} ${-h / 4}h${w - 12}M${-w / 2 + 6} 2h${w - 16}M${-w / 2 + 6} ${h / 4}h${w - 14}" stroke="#9fb3c4" stroke-width="3"/></g>`;
  const heap = (d, id, x, y, c = "h") => d.g(id + "w", 0, 0, d.g(id, x, y, Array.from({ length: 11 }, (_, k) => sheet((k % 2) * 14 - 7 + (k % 3) * 4, -k * 9, (k * 37) % 23 - 11, 76, 24)).join("")), { c: "slow " + c });
  const sys = (d, extra = "", more = {}) => d.system({ ord: [1, 1.6, "Orders", "📦", { c: "h" }], cus: [1, 3, "Customers", "👥", { c: "h" }], h1: [3.4, 1.6, "Helper 1", "", { c: "h" }], h2: [3.4, 3, "Helper 2", "", { c: "h" }], ...more }, ["ord>h1", "ord>h2", "cus>h1", "cus>h2"], extra);

  window.LabFilm.films["de-spark-internals-war1"] = { title: "The wedding guest without a name", cast: { ...T },
    scenes: [
      { name: "The tables", draw: (d) => tent(d) + `<rect y="78" width="640" height="88" fill="#6b2f4a"/>` + d.title("The wedding guest", "without a name", 112)
          + [0, 1, 2, 3].map((k) => helper(d, "he" + k, 80 + k * 160, 262, 0.68, k) + wtable(d, "wt" + k, 80 + k * 160, 258)).join("")
          + [0, 1].map((n) => guest(d, n, 80 + n * 160, 352, 0.68)).join("") + guest(d, 6, 572, 360, 0.72)
          + d.g("more", 0, 0, [2, 3, 4, 5, 7].map((n, i) => guest(d, n, 536 - i * 36, 362 + (i % 2) * 10, 0.72)).join(""), { c: "h slow" }),
        lines: [ { say: "At this wedding, every guest goes to the table for his name. One table has a problem.", gap: 0.8, do: (s) => { s.show("more"); s.on("he3", "shake"); } } ] },
      { name: "At the stall", auto: true, draw: (d) => stall(d, d.sign("q", 320, 40, "How much does each customer buy?", { size: 22, fill: "#ffd54a" })
          + d.g("big", 320, 362, sheet(0, 0, 0, 62, 60), { c: "h" }) + d.g("small", 0, 0, [250, 285, 320, 355, 390].map((x) => sheet(x, 366, 0, 30, 40)).join(""), { c: "h" })),
        lines: [
          { by: "raghunandan", say: "It was at a shop company. A job worked out how much each customer buys over time.", do: (s) => { s.show("q"); s.look("raghunandan", 1.05); } },
          { by: "raghunandan", say: "It used Spark, a tool that shares one big job between many helpers.", do: (s) => { s.hide("q"); s.cam(); s.show("small"); } },
          { by: "phoolchand", say: "Many helpers! I have only one, and he's asleep.", gap: 0.8, do: (s) => s.look("phoolchand", 1.35) } ] },
      { name: "The long hour", draw: (d) => d.room("#3a3f66", "#2b2f4e", { sky: "", extra: `<rect x="24" y="44" width="92" height="96" rx="6" fill="#141a3a" stroke="#7a4b2a" stroke-width="7"/><circle cx="72" cy="82" r="22" fill="#ffe9b0"/><circle cx="63" cy="76" r="20" fill="#141a3a"/>` })
          + d.table(346, "#5a4a44") + d.g("scr", 370, 190, `<rect x="-224" y="-156" width="448" height="300" rx="14" fill="#23282f"/><rect x="-210" y="-142" width="420" height="272" rx="6" fill="#162436"/><path d="M-20 144v14M-70 160H70" stroke="#23282f" stroke-width="12"/>`)
          + d.g("green", 370, 190, [0, 1, 2, 3, 4, 5].map((k) => `<rect x="-184" y="${-120 + k * 32}" width="${60 + (k * 23) % 34}" height="20" rx="6" fill="#35c46a"/>`).join(""), { c: "h" })
          + d.g("long", 370, 190, `<rect x="-184" y="80" width="368" height="30" rx="8" fill="#f08c2e"/>`, { c: "h" })
          + d.sign("hour", 450, 244, "1 hour", { fill: "#ffd54a", size: 28 }),
        lines: [
          { say: "One night, the job failed. Most helpers were finished.", do: (s) => s.show("green") },
          { say: "But one single task ran for an hour. One customer seemed to buy everything!", cap: "One task ran for 1 hour. One customer seemed to buy everything!", gap: 0.8, do: (s) => { s.show("long", "hour"); s.on("long", "hop"); } } ] },
      { name: "How it works", draw: (d) => sys(d, heap(d, "hp", 586, 300) + d.sign("who", 320, 346, "Who is it?", { fill: "#ffd54a", size: 26 })),
        lines: [
          { say: "The job puts each order together with its customer. That's called a join.", do: (s) => s.show("ord", "cus") },
          { say: "All orders with the same customer number go to the same helper.", do: (s) => { s.show("h1", "h2"); s.go("ord", "h1", { t: "No. 12", wait: 500 }); } },
          { say: "So who is this customer with millions of orders?", gap: 0.8, do: (s) => { s.show("hpw", "who"); s.on("h2", "hot"); s.on("h2", "shake"); } } ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, d.g("ecard", 506, 292, card(80, 50), { c: "h" })),
        lines: [
          { by: "jyotsna", say: "A very good customer? Then let's share his orders between more helpers." },
          { by: "raghunandan", say: "That's often a good idea. But he wasn't a person." },
          { by: "phoolchand", say: "At my niece's wedding, some cards had no name. Where did those guests go? All to the same table!", gap: 0.8, do: (s) => { s.show("ecard"); s.cam(440, 230, 1.35); } } ] },
      { name: "You decide", draw: (d) => tent(d, true) + helper(d, "he", 320, 268, 1, 0) + wtable(d, "wt", 320, 270, 220) + [0, 1].map((k) => guest(d, k, 80 + k * 76, 372, 0.72) + guest(d, k + 2, 484 + k * 76, 372, 0.72)).join("")
          + d.sign("cards", 320, 112, "Cards without a name", { c: "", size: 28, fill: "#ffd54a" }),
        lines: [
          { say: "Now you. Millions of orders have no customer number. What do you do?", gap: 0.8, ask: [{ l: "A", t: "Take them out before the join" }, { l: "B", t: "Give the job bigger machines" }, { l: "C", t: "Copy all customers to every helper" }] },
          { best: "A", say: "", gap: 0.7, answers: { A: "Good choice! Without a number, they can't find a customer anyway. So no helper has to carry them.", B: "One helper gets a stronger back. But he still carries the whole heap alone. A is better: take these orders out first.", C: "That's called a broadcast, and it's good for a small table. This customer table was large. A is better: take these orders out first." } } ] },
      { name: "The cause", draw: (d) => d.room("#e8ddd0", "#b9a890", { sky: "" }) + d.table(332)
          + d.g("till", 200, 214, `<rect x="-120" y="-118" width="240" height="180" rx="12" fill="#33495c"/><rect x="-106" y="-104" width="212" height="152" rx="6" fill="#eef4fa"/><path d="M-20 62h40l14 56h-68z" fill="#4d5661"/>${d.text(0, -58, "Customer:", { size: 28, w: 800 })}<rect x="-84" y="-34" width="168" height="48" rx="6" fill="#fff" stroke="#c0392b" stroke-width="4" stroke-dasharray="9 6"/>`)
          + d.g("empty", 200, 214, d.text(0, -1, "empty", { size: 26, w: 700, fill: "#c0392b" }), { c: "h" })
          + d.g("o1", 372, 340, sheet(0, 0, -8, 60, 40), { c: "h" }) + heap(d, "pile", 390, 318)
          + d.g("tb", 0, 0, wtable(d, "wt", 540, 280, 160) + d.sign("null", 540, 112, "NULL", { c: "", size: 34, fill: "#fff" }), { c: "h" })
          + d.rule("An empty number finds nobody.", "Don't send it to look."),
        lines: [
          { say: "Some people buy as guests, without an account. After a change, these orders had no customer number.", do: (s) => { s.show("empty", "o1", "pilew"); } },
          { say: "An empty number is called null. All the nulls went to one helper.", do: (s) => { s.hide("o1"); s.show("tb"); s.move("pile", 150, -48); } },
          { by: "raghunandan", say: "Nobody can't be found in a list. Don't send him to look.", gap: 1.1, do: (s) => s.show("rule") } ] },
      { name: "The repair", draw: (d) => sys(d, heap(d, "hp", 586, 300, "") + d.sign("back", 430, 336, "added back", { fill: "#dff5e3", size: 22 }), { go: [2.2, 4, "Guest orders", "", { c: "h" }] })
          .replace(/class="h node /g, 'class="node ').replace(/class="node h"/g, 'class="node"').replace(/(data-id="go" class=")node"/, '$1node h"').replace(/class="wire h"/g, 'class="wire"'),
        lines: [
          { say: "Now these orders are taken out before the join.", do: (s) => { s.move("hp", -440, 84); s.go("ord", "h1", { t: "No. 12", wait: 700 }); s.go("ord", "h2", { t: "No. 31", wait: 700 }); } },
          { say: "Does the report need them too? Then they take their own way, and come back at the end.", do: (s) => { s.show("go"); s.show("back"); } } ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["If one helper is slow,", "look at what he carries."], "And count the empty numbers first.", "Mister Nobody eats well!",
          wtable(d, "wt", 105, 260, 160) + d.g("ec", 70, 238, card(58, 36)) + d.g("fl", 160, 236, `<g fill="#e5707a">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-13" rx="8" ry="13" transform="rotate(${a})"/>`).join("")}</g><circle r="7" fill="#ffd54a"/>`)
          + d.g("plw", 0, 0, d.g("pl", 130, 140, `<ellipse cy="8" rx="34" ry="10" fill="#fff" stroke="#9fb3c4" stroke-width="3"/><g fill="#f2a93b" stroke="#c97a12"><circle cx="-14" r="10"/><circle cx="6" cy="-3" r="10"/><circle cx="18" cy="2" r="9"/></g>`), { c: "slow h" })),
        lines: [
          { by: "raghunandan", say: "If one helper is slow, look at what he carries.", do: (s) => s.show("l1") },
          { by: "jyotsna", say: "And count the empty numbers first.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "Mister Nobody eats well at every wedding!", gap: 0.8, do: (s) => { s.show("l3", "plw"); s.move("pl", -58, 62); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.on("ec", "hop") } ] }
    ] };
})();
