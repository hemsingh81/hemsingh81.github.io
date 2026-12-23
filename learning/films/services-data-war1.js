/* War story: the cache with yesterday's prices */
(() => {
  window.LabFilm.films["services-data-war1"] = (() => {
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  // A folded newspaper, drawn from its middle: 260 x 170
  const paper = (d, head = "DAILY NEWS", tone = "#f4efdf") => `<path d="M-130 -80L120 -88L132 78L-122 88Z" fill="#0002" transform="translate(7 9)"/><path d="M-130 -80L120 -88L132 78L-122 88Z" fill="${tone}" stroke="#8a7a58" stroke-width="3"/>${d.text(-2, -50, head, { size: 26, w: 800, fill: "#3a3226" })}<path d="M-112 -36L112 -42" stroke="#3a3226" stroke-width="3"/><rect x="-108" y="-24" width="84" height="62" fill="#c2b694"/><path d="M-96 28l24 -34l18 22l12 -12l12 24Z" fill="#8a7a58"/><path d="M-6 -20H108M-6 -2H108M-6 16H108M-6 34H108M-108 56H108M-108 70H80" stroke="#8a7a58" stroke-width="4"/>`;
  const samosa = (s = 1) => `<g transform="scale(${s})"><path d="M-44 26Q-52 24 -44 12L-6 -38Q0 -46 6 -38L44 14Q52 26 40 28Q0 36 -44 26Z" fill="#d8913a" stroke="#8a5320" stroke-width="3"/><path d="M-40 24q10 -10 20 0t20 0t20 0t20 0" stroke="#8a5320" stroke-width="3" fill="none"/><circle cx="-6" cy="-12" r="3" fill="#a8641f"/><circle cx="12" cy="4" r="3" fill="#a8641f"/></g>`;
  const steam = `<g stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"><path d="M-14 0q-10 -14 0 -28t0 -26M14 0q-10 -14 0 -28t0 -26"/></g>`;
  const card = (d, id, x, y, t, o = {}) => d.g(id, x, y, `<rect x="-78" y="-52" width="156" height="104" rx="9" fill="${o.fill || "#fffdf6"}" stroke="#c9a46a" stroke-width="4"/>${d.text(0, -18, t, { size: 23, w: 800 })}<path d="M-52 2H52M-52 18H52M-52 34H20" stroke="#b9a88a" stroke-width="4"/>`, { c: o.c ?? "h" });
  const cook = (d) => `${d.person("owner", 110, 250, { style: "short", hair: "#2a201c", moustache: "#2a201c", cloth: "#e9e4da", skin: "#a96b3d", s: 1.25 })}<g transform="translate(110 250) scale(1.25)"><path d="M-30 -96Q-48 -126 -20 -130Q-10 -150 10 -138Q42 -140 30 -96Z" fill="#fff" stroke="#c9bda8" stroke-width="2"/><rect x="-30" y="-102" width="60" height="14" rx="3" fill="#fff" stroke="#c9bda8" stroke-width="2"/><path d="M-20 20H20L28 90H-28Z" fill="#c8605a"/></g>`;
  const board = (d) => `<rect x="214" y="84" width="212" height="180" rx="8" fill="#8a5a35"/><rect x="226" y="96" width="188" height="156" fill="#2f4a40"/>${d.text(320, 130, "Menu", { size: 34, w: 800, fill: "#fff" })}<path d="M248 146H392" stroke="#fff8" stroke-width="3"/>`;
  const restaurant = (d) => `${d.room("#efe0c8", "#c49a70")}${board(d)}
    ${d.g("old", 320, 196, d.text(0, 0, "Old prices", { size: 27, fill: "#fff" }) + `<path d="M-50 22h100M-50 40h100" stroke="#fff9" stroke-width="4"/>`)}
    ${d.g("new", 320, 196, d.text(0, 0, "New prices", { size: 27, fill: "#ffd54a" }) + `<path d="M-50 22h100M-50 40h100" stroke="#ffd54a" stroke-width="4"/>`, { c: "h" })}
    ${d.wallClock(520, 100, 18, 0, 1.4)}${cook(d)}
    <path d="M148 250L206 196" stroke="#a96b3d" stroke-width="18" stroke-linecap="round"/><path d="M204 198l18 -16" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`;
  const boxes = (d, extra = "") => d.system({ phone: [1, 2, "Phone", "📱"], menu: [2, 2, "Menu", "📋"], pay: [3, 3, "Checkout", "🧾"], data: [4, 2, "Main data", "", { drum: true }] }, ["phone>menu", "pay>data"], extra);
  const fix = (d) => d.system({ phone: [1, 2, "Phone", "📱"], menu: [2, 2, "Menu", "📋"], pay: [3, 3, "Checkout", "🧾"], data: [4, 2, "Main data", "", { drum: true }] }, ["phone>menu", "pay>data", "data>menu"],
    `${card(d, "yellow", 244, 300, "Old copy", { fill: "#e8cf85", c: "slow" })}${card(d, "white", 244, 300, "New copy")}${d.sign("price", 470, 74, ["The price:", "a little more work"], { size: 21 })}`);

  return { title: "Yesterday's newspaper", cast: window.LabFilm.people({ raghunandan: ["m92"], jyotsna: ["w93"], phoolchand: ["m94"] }),
    scenes: [
      { name: "The newspaper", draw: (d) => `${d.room("#f3e3c2", "#d9b98a", { sky: "" })}
          <rect x="30" y="34" width="130" height="140" rx="6" fill="#cfe8f4" stroke="#8a5a35" stroke-width="8"/><path d="M95 34V174M30 104H160" stroke="#8a5a35" stroke-width="5"/><circle cx="66" cy="70" r="20" fill="#ffd978"/><path d="M160 40L330 330H190L40 174Z" fill="#ffe9a8" opacity=".3"/>
          <rect y="300" width="640" height="100" fill="#a8743f"/><rect y="300" width="640" height="12" fill="#c08c55"/>
          ${d.g("news", 262, 282, paper(d), { s: 1.35 })}
          <ellipse cx="510" cy="344" rx="82" ry="16" fill="#fff"/>${d.g("sam", 510, 312, samosa(1.35))}${d.g("steam", 510, 248, steam)}
          ${d.text(412, 66, "Yesterday's newspaper", { size: 34, w: 800, fill: "#6b3f1d", id: "t1" })}${d.text(412, 112, "is very quick to read", { size: 34, w: 800, fill: "#a8521f", id: "t2" })}`,
        lines: [{ say: "Yesterday's newspaper is always ready. It has only one small problem.", gap: 0.8, do: (s) => s.on("sam", "hop") }] },
      { name: "The tea stall", draw: (d) => stall(d, `
          ${card(d, "menu", 130, 76, "Menu")}${card(d, "copy", 510, 76, "Copy", { fill: "#e3f0ff" })}${d.sign("cache", 320, 76, "Cache: a copy", { size: 22 })}
          ${d.g("wrap", 430, 284, `<path d="M-52 -6L0 52L52 -10L20 2Z" fill="#f4efdf" stroke="#8a7a58" stroke-width="3"/><g transform="translate(0 -10)">${samosa(0.9)}</g><path d="M-40 8L0 52L40 6Q0 30 -40 8Z" fill="#f4efdf" stroke="#8a7a58" stroke-width="3"/><path d="M-22 26L18 24M-12 36L10 35" stroke="#8a7a58" stroke-width="3"/><circle cx="4" cy="54" r="12" fill="#9c6238"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a food app. It showed the menus of many restaurants.", gap: 0.4 },
          { by: "raghunandan", say: "To be fast, it kept a copy of each menu close by. We call that a cache.", gap: 0.5, do: (s) => { s.cam(320, 200, 1.02); s.show("menu", "copy", "cache"); } },
          { by: "phoolchand", say: "I keep something too. Yesterday's newspaper, for my samosas!", gap: 0.8, do: (s) => { s.cam(350, 225, 1.1); s.hide("menu", "copy", "cache"); s.show("wrap"); } },
        ] },
      { name: "Six in the evening", draw: (d) => `${restaurant(d)}
          ${d.g("p1", 250, 272, `<rect x="-72" y="-92" width="144" height="184" rx="16" fill="#23282f"/><rect x="-64" y="-80" width="128" height="162" rx="6" fill="#eef4fa"/>${d.text(0, -44, "Menu:", { size: 22 })}${d.text(0, -14, "old price", { size: 22, w: 800, fill: "#2f5d8c" })}<path d="M-40 14h80M-40 34h80" stroke="#b9c8dd" stroke-width="5"/>`, { c: "h" })}
          ${d.g("p2", 430, 272, `<rect x="-72" y="-92" width="144" height="184" rx="16" fill="#23282f"/><rect x="-64" y="-80" width="128" height="162" rx="6" fill="#fff6e6"/>${d.text(0, -44, "Checkout:", { size: 22 })}${d.text(0, -14, "new price", { size: 22, w: 800, fill: "#a8521f" })}<path d="M-40 14h80M-40 34h80" stroke="#e6d3b0" stroke-width="5"/>`, { c: "h" })}
          ${d.g("chats", 0, 0, [[70, 60], [186, 42], [318, 58], [452, 40], [566, 70], [76, 146], [560, 156], [92, 232], [548, 240], [130, 320], [508, 326], [318, 344]].map(([x, y], k) => d.g("c" + k, x, y, `<rect x="-40" y="-22" width="80" height="44" rx="14" fill="${["#ffdcd2", "#fff1c4", "#dcebff"][k % 3]}" stroke="#0003" stroke-width="2"/><path d="M-18 20l-6 14l20 -13Z" fill="${["#ffdcd2", "#fff1c4", "#dcebff"][k % 3]}"/><circle cx="-13" cy="-4" r="3.5" fill="#444"/><circle cx="13" cy="-4" r="3.5" fill="#444"/><path d="M-12 12Q0 2 12 12" stroke="#444" stroke-width="3" fill="none"/>`)).join(""), { c: "h" })}
          ${d.num("num", 320, 200, "600", "angry chats")}`,
        lines: [
          { say: "One evening at six, a restaurant raises its prices.", cap: "One evening at 18:00, a restaurant raises its prices.", gap: 0.5, do: (s) => { s.hide("old"); s.show("new"); } },
          { say: "Customers see the old price in the menu. But at checkout, they pay the new one.", gap: 0.5, do: (s) => s.show("p1", "p2") },
          { say: "Support gets six hundred angry chats.", cap: "Support gets 600 angry chats.", gap: 0.8, do: (s) => { s.hide("p1", "p2", "new"); s.show("chats", "num"); } },
        ] },
      { name: "How it works", draw: (d) => boxes(d, d.sign("two", 320, 344, "One dish, two prices?", { size: 28, fill: "#ffd54a" })),
        lines: [
          { say: "The phone gets the menu from here. It comes very quickly.", gap: 0.5, do: (s) => s.go("menu", "phone", { t: "menu" }) },
          { say: "Checkout takes the price from the main data. That price is right. So why are there two prices?", gap: 0.8, do: (s) => { s.go("data", "pay", { t: "new price" }); s.show("two"); } },
        ] },
      { name: "The question", draw: (d) => stall(d, `
          ${d.g("tea", 560, 84, `<rect x="-58" y="-46" width="116" height="92" rx="6" fill="#8a5a35"/><rect x="-49" y="-37" width="98" height="74" fill="#2f4a40"/>${d.text(0, -8, "Tea", { size: 30, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.g("old", 560, 108, d.text(0, 0, "old price", { size: 17, fill: "#fff9" }))}${d.g("wipe", 560, 104, `<path d="M-42 -6Q0 -18 42 -6L38 12Q0 2 -38 12Z" fill="#e7d9b8"/>`, { c: "h slow" })}
          ${d.bubble("nb", 320, 120, "Nobody!")}`),
        lines: [
          { by: "jyotsna", say: "Then the copy is bad. Throw it away!", gap: 0.5, do: (s) => { s.hide("tea", "old"); s.cam(320, 220, 1.08); } },
          { by: "raghunandan", say: "Then every menu is slow again.", gap: 0.5, do: (s) => s.cam(290, 225, 1.12) },
          { by: "phoolchand", say: "When milk costs more, I clean my board and write the new price. Who tells your copy?", gap: 0.8, do: (s) => { s.cam(330, 205, 1.04); s.show("tea", "old", "wipe"); s.hide("old"); s.move("wipe", 0, -10); } },
          { by: "jyotsna", say: "Oh! Nobody does!", gap: 0.8, do: (s) => { s.cam(320, 205, 1.08); s.hide("wipe"); s.show("nb"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#3d4566", "#59486a", { sky: "" })}
          <circle cx="560" cy="70" r="26" fill="#ffe9a8"/><circle cx="572" cy="62" r="24" fill="#3d4566"/>
          <g fill="#8a5a35"><rect x="80" y="300" width="130" height="14"/><path d="M92 314v60M198 314v60" stroke="#8a5a35" stroke-width="9"/><rect x="430" y="300" width="130" height="14"/><path d="M442 314v60M548 314v60" stroke="#8a5a35" stroke-width="9"/></g>
          ${d.g("sg", 320, 180, `<rect x="-220" y="-76" width="440" height="152" rx="16" fill="#fffdf6" stroke="#c9a46a" stroke-width="5"/>${d.text(0, -18, "Menu: old price.", { size: 34, w: 800, fill: "#2f5d8c" })}${d.text(0, 36, "Checkout: new price.", { size: 34, w: 800, fill: "#a8521f" })}`)}`,
        lines: [
          { say: "Now you. The menus must be quick, and the prices must be right. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Work without any copies" }, { l: "B", t: "Charge the old menu price" }, { l: "C", t: "Clear the copy at each change" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then the prices are right. But every look at a menu goes to the main data, and that's slower. C is better: keep the copy, and clear it when the menu changes.",
            B: "Then both prices are the same. But both are old, and the restaurant loses money. C is better: clear the copy when the menu changes.",
            C: "Good choice! The copy stays quick, and an old price goes away at once." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe0c8", "#c49a70", { sky: "" })}
          <rect x="60" y="296" width="380" height="18" rx="4" fill="#8a5a35"/><path d="M90 314v28l34 -28M410 314v28l-34 -28" stroke="#6b4329" stroke-width="8" fill="none"/>
          ${d.g("copy", 250, 208, paper(d, "Menu copy", "#fffdf6"))}${d.g("yest", 250, 208, paper(d, "Yesterday", "#e8cf85"), { c: "h slow" })}
          ${d.g("cal", 526, 160, `<rect x="-64" y="-74" width="128" height="148" rx="10" fill="#fffdf6" stroke="#b9a88a" stroke-width="3"/><rect x="-64" y="-74" width="128" height="36" rx="10" fill="#c8605a"/>${d.text(0, -49, "Day", { size: 19, w: 800, fill: "#fff" })}${d.text(0, 40, "1", { size: 66, w: 800 })}`)}
          ${d.sign("keep", 250, 88, "Good for 24 hours", { size: 26, fill: "#ffd54a" })}
          ${d.rule("A copy is quick, but it gets old.", "Somebody must tell it about changes.")}`,
        lines: [
          { say: "Here's the cause. Each copy could stay for twenty-four hours. That was for speed.", cap: "Here's the cause. Each copy could stay for 24 hours. That was for speed.", gap: 0.6, do: (s) => s.show("keep") },
          { say: "So the menu was yesterday's newspaper.", gap: 0.8, do: (s) => { s.cam(320, 200, 1.05); s.hide("keep", "copy"); s.show("yest"); } },
          { say: "A copy is quick, but it gets old. Somebody must tell it about changes.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => fix(d),
        lines: [
          { say: "Now each change sends a small message: menu updated. The old copy goes away.", cap: "Now each change sends a small message: \"Menu updated\". The old copy goes away.", gap: 0.6, do: (s) => { s.go("data", "menu", { t: "menu updated", ms: 1800 }); s.hide("yellow"); s.show("white"); } },
          { say: "And every copy has a short life. The price: the main data has a little more work.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Keep a copy for", "a short time only."], "Clear it when something changes.", "At checkout, ask the price's owner.", `
          ${d.g("news", 108, 266, paper(d), { s: 0.62 })}${d.g("sam", 108, 292, samosa(0.9))}
          ${d.g("cone", 108, 262, `<path d="M-72 -20L0 66L72 -26L36 -10L0 -2L-34 -8Z" fill="#f4efdf" stroke="#8a7a58" stroke-width="3"/><path d="M-32 12L30 8M-20 28L18 26M-8 42L8 41" stroke="#8a7a58" stroke-width="4"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "Keep a copy for a short time only.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Clear it when something changes. And at checkout, always ask the owner of the price.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "And yesterday's newspaper? Only for samosas!", gap: 0.8, do: (s) => { s.hide("news"); s.show("cone"); s.on("sam", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
  })();
})();
