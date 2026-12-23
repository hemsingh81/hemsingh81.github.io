/* War story: the bill nobody saw coming. The taxi meter counts everything */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const meter = (d, id, x, y, n, s = 1, dig = "dg", c = "") => d.g(id, x, y, `<rect x="-52" y="-30" width="104" height="60" rx="10" fill="#2b3038"/><rect x="-42" y="-21" width="84" height="42" rx="5" fill="#12301f"/>${d.text(0, 11, n, { size: 32, w: 800, fill: "#8ff0b0", id: dig })}`, { s, c });
  const taxi = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="46" rx="200" ry="10" fill="#0004"/><path d="M-190 30V-22L-128 -34L-94 -96H86L130 -36L188 -22V30Z" fill="#f2bc33"/><path d="M-84 -86H-8V-36H-114ZM4 -86H78L112 -36H4Z" fill="#cfe6f4"/><path d="M-190 -4H188V12H-190Z" fill="#23282f"/><g fill="#f2bc33">${Array.from({ length: 12 }, (_, k) => `<rect x="${-184 + k * 31}" y="-4" width="15" height="8"/>`).join("")}</g><circle cx="-118" cy="30" r="30" fill="#23282f"/><circle cx="118" cy="30" r="30" fill="#23282f"/><circle cx="-118" cy="30" r="12" fill="#c9d0d8"/><circle cx="118" cy="30" r="12" fill="#c9d0d8"/><path d="M180 -16h10v14h-10z" fill="#fff3c9"/></g>`;
  const street = () => `<rect width="640" height="400" fill="#38356a"/><path d="M0 180H640V400H0Z" fill="#a8667a"/><g fill="#2c2b52"><path d="M0 330V220H60V190H120V240H170V330ZM470 330V206H540V232H590V200H640V330Z"/></g><path d="M0 330H640V400H0Z" fill="#54505c"/>${[40, 600].map((x) => `<circle cx="${x}" cy="150" r="42" fill="#ffd98a" opacity=".22"/><path d="M${x} 340V150" stroke="#23222e" stroke-width="8"/><circle cx="${x}" cy="150" r="13" fill="#ffe3a0"/>`).join("")}`;
  const env = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-21" y="-13" width="42" height="26" rx="4" fill="#fff6e4"/><path d="M-18 -10L0 3L18 -10" fill="none" stroke="#9a7a4a" stroke-width="2.500"/></g>`;
  const chip = (d, id, x, y, t, c = "h") => d.g(id, x, y, `<rect x="-27" y="-14" width="54" height="28" rx="7" fill="#ffd54a"/>${d.text(0, 6, t, { size: 16, w: 700 })}`, { c });
  const biscuits = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="36" ry="9" fill="#e8eef4"/>${[-18, 0, 18, -9, 9].map((dx, k) => `<circle cx="${x + dx}" cy="${y - 6 - (k > 2 ? 9 : 0)}" r="10" fill="#d8a05a" stroke="#a8743f" stroke-width="2"/>`).join("")}`;
  const coin = (d, id, x, y) => d.g(id, x, y, `<circle r="12" fill="#e8c04a" stroke="#a8842a" stroke-width="3"/><circle r="5" fill="none" stroke="#a8842a" stroke-width="2"/>`, { c: "h" });

  window.LabFilm.films["messaging-choosing-war1"] = { title: "The taxi meter counts everything", cast: { ...T }, scenes: [
    { name: "The taxi", draw: (d) => street() + taxi(320, 306) + `<path d="M290 212v-16M350 212v-16" stroke="#23282f" stroke-width="8"/>` + meter(d, "m", 320, 172, "017", 1.15) + d.bubble("click", 448, 156, "Click!", { fill: "#fff" }) + d.title("The taxi meter", "counts everything", 56),
      lines: [ { say: "You sit in a taxi. Click, says the meter. What did it count?", gap: 0.8, do: (s) => { s.set("dg", "018"); s.show("click"); } } ] },
    { name: "At the stall", draw: (d) => stall(d, d.g("envs", 120, 0, [[90, 80], [170, 104], [250, 72], [390, 96], [470, 74], [550, 102], [120, 112], [430, 118], [210, 90], [510, 90]].map(([x, y]) => env(x, y)).join(""), { c: "h slow" }) + d.g("bis", 450, 372, biscuits(0, 0)) + d.g("pour", 438, 300, `<path d="M-14 8Q-26 22 -24 42" stroke="#a85f2c" stroke-width="5" fill="none" stroke-linecap="round"/><g transform="rotate(-32)"><path d="M-6 14Q-12 -18 18 -20Q48 -18 42 14Z" fill="#b9bfc6"/><path d="M-5 4L-24 -6l6 -5L-2 -6Z" fill="#a5acb4"/><path d="M2 -20Q18 -44 34 -20" fill="none" stroke="#4a3020" stroke-width="5"/></g>`, { c: "h" })),
      lines: [
        { by: "raghunandan", say: "A team wanted to know which products people look at.", do: (s) => { s.look("raghunandan", 1.2); } },
        { by: "raghunandan", say: "Every look became a small message. That's a very big river.", do: (s) => { s.cam(); s.show("envs"); s.move("envs", -120, 0); } },
        { by: "phoolchand", say: "Many look at my biscuits too. I don't write letters about it.", gap: 0.8, do: (s) => { s.hide("envs"); s.look("phoolchand", 1.25); s.show("pour"); } } ] },
    { name: "The letter from finance", draw: (d) => d.room("#e6e2d6", "#c2b199", { sky: "" }) + d.person("fin", 140, 236, { style: "knot", hair: "#3a302b", cloth: "#7b2d52", glasses: true, bindi: true, skin: "#b87a4a", s: 1.2 }) + `<path d="M20 290H330V310H20Z" fill="#a8743f"/><path d="M44 310V392M306 310V392" stroke="#8a5a35" stroke-width="14"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${42 + (k % 2) * 5}" y="${282 - k * 9}" width="62" height="8" rx="2" fill="#fffdf6" stroke="#c9bfae"/>`).join("")}`
        + `<g transform="translate(520 178)"><rect x="-66" y="-84" width="132" height="160" rx="8" fill="#fffdf6"/><rect x="-66" y="-84" width="132" height="34" rx="8" fill="#c0564b"/>${d.text(0, -61, "Calendar", { size: 18, w: 800, fill: "#fff" })}${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => `<rect x="${-55 + c * 23}" y="${-38 + r * 25}" width="16" height="17" rx="3" fill="#d9dee6"/>`).join("")).join("")}</g>`
        + [0, 1, 2].map((k) => d.g("cp" + k, 520, 190 + k * 8, `<rect x="-60" y="-60" width="120" height="112" rx="5" fill="#fff" stroke="#c9bfae" stroke-width="2"/><path d="M-42 -30h84M-42 -6h84M-42 18h60" stroke="#c9d0d8" stroke-width="7"/>`, { c: "slow" })).join("")
        + d.sign("ours", 360, 70, "Our messaging service", { size: 22 })
        + d.g("bill", 300, 250, `<g transform="scale(1.25)"><path d="M-42 0H42V100Q52 112 70 108V112Q40 122 30 112H-42Z" fill="#fffdf6" stroke="#b8ad98" stroke-width="2"/>${d.text(0, 30, "Bill", { size: 26, w: 800, fill: "#8c3b2e" })}<path d="M-28 46h56M-28 60h56M-28 74h40M-28 88h56M-28 102h34" stroke="#c9bfae" stroke-width="5"/></g>`, { c: "h" })
        + d.bubble("count", 270, 110, "But we counted!", { fill: "#fff" }),
      lines: [
        { say: "They used Service Bus Standard, because \"it's our messaging service\".", do: (s) => { s.show("ours"); [0, 1, 2].forEach((k) => { s.move("cp" + k, 70 + k * 20, -240 - k * 20); s.hide("cp" + k); }); } },
        { say: "Months later, finance looked at the costs. One monthly bill was very big.", gap: 0.8, do: (s) => { s.hide("ours"); s.show("bill"); } },
        { say: "The team was surprised. They had counted all their messages.", gap: 0.8, do: (s) => { s.cam(); s.show("count"); } } ] },
    { name: "How a message travels", draw: (d) => d.system({ shop: [1, 2, "Shop"], top: [2, 2, "Topic"], four: [4, 2, "Four readers"] }, ["shop>top", "top>four"], meter(d, "m", 244, 268, "017") + [0, 1, 2, 3].map((k) => chip(d, "c" + k, 548, 214 + k * 36, "look")).join("") + d.sign("q", 334, 268, "?", { size: 36, fill: "#ffd54a" })),
      lines: [
        { say: "Each look goes to a topic, a board with news for many readers.", do: (s) => { s.go("shop", "top", { t: "look" }); } },
        { say: "Four subscriptions hang on it. Each one gets its own copy.", do: (s) => { s.cam(); [0, 1, 2, 3].forEach((k) => s.go("top", "four", { t: "look", wait: k * 500 })); s.show("c0", "c1", "c2", "c3"); s.set("dg", "022"); } },
        { say: "So why was the bill so much bigger than expected?", gap: 0.8, do: (s) => { s.show("q"); s.cam(230, 240, 1.45); } } ] },
    { name: "A question about change money", draw: (d) => stall(d, d.parcel("par", 328, 386, { s: 0.62, label: "", c: "h" }) + [0, 1, 2, 3].map((k) => coin(d, "co" + k, 404 + k * 30, 380)).join("") + meter(d, "m", 420, 82, "1", 0.95, "dg", "h")),
      lines: [
        { by: "jyotsna", say: "Too many people look at products! Can we save only half of the looks?", gap: 0.8, do: (s) => { s.look("jyotsna", 1.25); } },
        { by: "phoolchand", say: "Once I took a taxi for one parcel. I paid for the waiting too.", do: (s) => { s.cam(420, 250, 1.2); s.show("par", "co0", "co1", "co2", "co3"); } },
        { by: "phoolchand", say: "So tell me: when does your meter click?", gap: 0.8, do: (s) => { s.cam(); [0, 1, 2, 3].forEach((k) => s.move("co" + k, 0, -20 - k * 5)); s.show("m"); } } ] },
    { name: "You decide", draw: (d) => d.room("#4d4a6e", "#383452", { sky: "#27305a" }) + d.table(318, "#6d4d38") + meter(d, "m", 320, 250, "???", 1.5) + d.sign("big", 320, 116, ["What does the", "meter count?"], { size: 34, c: "" }) + d.g("river", 0, 0, [70, 130, 190, 450, 510, 570].map((x, k) => env(x, 260 + (k % 2) * 30)).join(""), { c: "h" }),
      lines: [
        { say: "Now you. The big river is on this service. What do you do?", ask: [{ l: "A", t: "Save only half of the looks" }, { l: "B", t: "Ask for a lower price" }, { l: "C", t: "Move the river to Event Hubs" }] },
        { best: "C", say: "", gap: 0.7, do: (s) => { s.show("river"); }, answers: { A: "The bill gets smaller, but the meter still counts every action. And you lose half of the picture. C is better: move the river.", B: "A nice try. But the river grows, and the bill grows with it. C is better: move the river.", C: "Yes! It's made for very large streams." } } ] },
    { name: "The cause", draw: (d) => street() + taxi(330, 300, 1.15) + meter(d, "m", 374, 230, "017", 0.95)
        + d.g("door", 224, 190, `<path d="M0 0L40 8V140L0 128Z" fill="#d9a526" stroke="#8a6a1a" stroke-width="3"/><path d="M8 14L32 19V60L8 55Z" fill="#cfe6f4"/>`, { c: "slow" })
        + [[78, 300], [128, 306], [180, 300], [228, 310]].map(([x, y], k) => d.person("rd" + k, x, y, { style: ["short", "bob", "curly", "side"][k], cloth: ["#4cc3b0", "#a5366f", "#5c8fd1", "#e2703a"][k], skin: "#b97a4b", s: 0.55 }) + `<path d="M${x - 14} ${y + 38}v34M${x + 14} ${y + 38}v34" stroke="#23222e" stroke-width="10" stroke-linecap="round"/>`).join("")
        + d.sign("every", 320, 76, "Every action: click", { size: 28, fill: "#ffd54a" }) + d.bubble("any", 130, 164, "Anything new?", { fill: "#fff" }) + d.bubble("no", 500, 164, "No!", { fill: "#fff", w: 70 })
        + d.rule("Don't count only the messages.", "Count what the meter counts."),
      lines: [
        { say: "Here's the cause. The service counts operations: every single action.", do: (s) => { s.show("every"); s.move("door", -16, 0); s.set("dg", "018"); } },
        { say: "Each copy counted. Readers asked \"anything new?\" all the time. Even an empty answer counted.", gap: 0.8, do: (s) => { s.move("door", 0, 0); s.show("any", "no"); s.set("dg", "026"); } },
        { say: "Don't count only the messages. Count what the meter counts.", gap: 1.1, do: (s) => { s.show("rule"); } } ] },
    { name: "The repair", draw: (d) => d.system({ shop: [1, 1, "Shop"], hub: [3, 1, "Event Hubs", "", { fill: "#c9efd5" }], ord: [1, 3, "Orders"], bus: [3, 3, "Service Bus"] }, ["shop>hub", "ord>bus"], [0, 1, 2, 3, 4].map((k) => chip(d, "c" + k, 150 + k * 44 + k * 14, 120, "look")).join("") + meter(d, "m", 540, 246, "000") + chip(d, "do", 396, 300, "do this") .replace('x="-27"', 'x="-38"').replace('width="54"', 'width="76"')),
      lines: [
        { say: "In one week, the river moved to Event Hubs, a bus for the big crowd.", do: (s) => { [0, 1, 2, 3, 4, 5].forEach((k) => s.go("shop", "hub", { t: "look", wait: k * 350 })); s.show("c0", "c1", "c2", "c3", "c4"); } },
        { say: "Service Bus went back to commands, clear orders like \"do this\".", gap: 0.8, do: (s) => { s.go("ord", "bus", { t: "do this" }); s.show("do"); s.set("dg", "001"); } } ] },
    { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "It was the design, not the price.", "Before you choose, ask how it counts.", "Know when the meter clicks.",
        `<path d="M36 320V150" stroke="#8a5a35" stroke-width="14"/><g fill="#6f9a5c"><circle cx="50" cy="120" r="46"/><circle cx="104" cy="104" r="50"/><circle cx="148" cy="134" r="36"/></g><ellipse cx="104" cy="326" rx="100" ry="16" fill="#0003"/>` + taxi(104, 290, 0.45) + meter(d, "m", 132, 222, "001", 0.65) + d.g("plate", 72, 245, `<g transform="scale(.75)">${biscuits(0, 0)}</g>`, { c: "h" })),
      lines: [
        { by: "raghunandan", say: "It was the design, not the price.", do: (s) => { s.show("l1"); } },
        { say: "Before you choose a service, ask how it counts.", do: (s) => { s.show("l2"); } },
        { by: "phoolchand", say: "My tea has no meter. You may look at the biscuits for free.", gap: 0.8, do: (s) => { s.show("l3", "plate"); } },
        { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } } ] },
  ] };
})();
