/* The interview film dp-interview-principal-q58: the guest who wears all the jewellery */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const panel = (d, a, b) => `<rect x="70" y="10" width="500" height="104" rx="18" fill="#fff8ea"/>${d.title(a, b, 54).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}`;
  const kling = (d, id, x, y) => d.g(id, x, y, d.text(0, 0, "kling", { size: 26, w: 800, fill: "#8a5a10" }), { c: "h" });
  const chain = (ry, w = 30) => `<path d="M${-w} -14Q0 ${ry} ${w} -14" fill="none" stroke="#f1c24a" stroke-width="5"/><circle cy="${(ry - 14) / 2}" r="5" fill="#e0567a" stroke="#f1c24a" stroke-width="2"/>`;
  const aunt = (d, id, x, y, s, many = true) => d.person(id, x, y, { style: "bun", hair: "#c9c6c2", cloth: "#7b2d62", shawl: "#d9b45a", skin: "#b97a4b", bindi: true, s }) + `<g transform="translate(${x} ${y}) scale(${s})">${many ? [4, 22, 40, 58, 76].map((r, k) => chain(r, 22 + k * 5)).join("") : chain(22, 24)}</g>`;
  const arm = (x, y, d0, hx, hy, bangles) => `<path d="${d0}" stroke="#7b2d62" stroke-width="24" fill="none" stroke-linecap="round"/><circle cx="${hx}" cy="${hy}" r="13" fill="#b97a4b"/>${bangles.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="13" fill="none" stroke="#f1c24a" stroke-width="4"/>`).join("")}`;
  const jbox = (d, id, x, y, open, c = "") => d.g(id, x, y, `${open ? `<path d="M-38 -8L-32 -46H32L38 -8Z" fill="#8a2f4a" stroke="#f1c24a" stroke-width="3"/><circle cx="-14" cy="-8" r="8" fill="none" stroke="#f1c24a" stroke-width="4"/><circle cx="12" cy="-10" r="7" fill="#e0567a"/>` : ""}<rect x="-40" y="-8" width="80" height="38" rx="6" fill="#8a2f4a" stroke="#f1c24a" stroke-width="3"/><rect x="-8" y="-4" width="16" height="12" rx="3" fill="#f1c24a"/>`, { c });
  const waiting = (d, id, x, y, c = "h", happy = false) => d.g(id, x, y, `<rect x="-42" y="-44" width="84" height="88" rx="6" fill="#ffe9a8" stroke="#7a4b2a" stroke-width="6"/><circle cy="-8" r="17" fill="#b97a4b"/><path d="M-18 -14Q0 -36 18 -14Q0 -22 -18 -14Z" fill="#241a18"/><circle cx="-6" cy="-9" r="2.5" fill="#1d1a19"/><circle cx="6" cy="-9" r="2.5" fill="#1d1a19"/><path d="${happy ? "M-8 0q8 8 16 0" : "M-6 2h12"}" stroke="#1d1a19" stroke-width="2.5" fill="none"/><path d="M-28 40Q-26 12 0 12Q26 12 28 40Z" fill="#46698a"/>`, { c });
  const parcel = (d, id, x, y, t, dashed, c = "h") => d.g(id, x, y, `<rect x="-52" y="-30" width="104" height="60" rx="6" fill="${dashed ? "#fffdf6" : "#c48d4c"}" stroke="#8a5a35" stroke-width="4"${dashed ? ' stroke-dasharray="8 6"' : ""}/>${d.text(0, 8, t, { size: 19, w: 800 })}`, { c });
  const squares = (d, id, c = "h") => d.g(id, 250, 222, `<rect x="-62" y="-62" width="124" height="124" rx="10" fill="#ffffff22"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<rect x="${-54 + (k % 3) * 38}" y="${-54 + Math.floor(k / 3) * 38}" width="32" height="32" rx="6" fill="#f4f7fb"/>`).join("")}${d.text(0, 88, "9 services", { size: 20, w: 800, fill: "#fff" })}`, { c });
  const screens = (d, id, x, t, c = "h") => d.g(id, x, 312, `<rect x="-20" y="-24" width="40" height="34" rx="4" fill="#eef4fa" stroke="#39434f" stroke-width="4"/><path d="M-10 -14h20M-10 -4h14" stroke="#8fc1ff" stroke-width="4"/>${t ? d.text(0, 32, t, { size: 18, w: 800, fill: "#fff" }) : ""}`, { c });
  const pen = (d, id, x, c = "h") => d.g(id, x, 120, d.text(0, 12, "✍️", { size: 34 }), { c });

  window.LabFilm.films["dp-interview-principal-q58"] = { title: "The guest who wears all the jewellery", cast: { ...T },
    scenes: [
      { name: "The wedding", draw: (d) => `<rect width="640" height="400" fill="#f3c9a0"/><path d="M0 270H640V400H0Z" fill="#a8583c"/><path d="M0 0H640V40Q560 90 480 40Q400 90 320 40Q240 90 160 40Q80 90 0 40Z" fill="#c24f4a"/><path d="M26 40V300M614 40V300" stroke="#8a5a35" stroke-width="12"/>
          ${[70, 150, 230, 410, 490, 570].map((x, k) => `<circle cx="${x}" cy="${150 + (k % 2) * 14}" r="14" fill="#ffd98a" opacity=".35"/><circle cx="${x}" cy="${150 + (k % 2) * 14}" r="6" fill="#ffe9a8"/>`).join("")}
          ${d.person("g1", 100, 290, { style: "curly", hair: "#241c1a", cloth: "#3b6ea5", skin: "#c58a5a", s: 0.95 })}${d.person("g2", 540, 290, { style: "plait", hair: "#1d1716", cloth: "#2f8f6b", bindi: true, skin: "#a96b3d", s: 0.95 })}
          ${aunt(d, "aunt", 320, 270, 1.3)}
          ${d.g("armd", 0, 0, arm(0, 0, "M366 280Q404 320 396 362", 396, 364, [[399, 340], [397, 351], [402, 329]]))}
          ${d.g("armu", 0, 0, arm(0, 0, "M366 280Q424 286 428 214", 428, 212, [[429, 234], [428, 246], [428, 258]]), { c: "h" })}
          ${kling(d, "k", 464, 232)}${panel(d, "The guest who wears", "all the jewellery")}`,
        lines: [
          { say: "One guest wears all the jewellery of the family. It's beautiful. But can she still dance?", gap: 0.8, do: (s) => { s.hide("armd"); s.show("armu", "k"); } },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${jbox(d, "box", 522, 318, false)}${jbox(d, "open", 522, 318, true, "h")}${kling(d, "k", 570, 250)}${d.sign("q", 310, 60, "45 minutes", { size: 28 })}`),
        lines: [
          { by: "madhavi", say: "A team shows you a plan with every modern pattern at once. You have forty-five minutes. How do you review it?", cap: "A team shows you a plan with every modern pattern. You have 45 minutes. How do you review it?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.12); s.show("q"); } },
          { by: "tanay", say: "That's like my aunt at a wedding. You hear her before you see her!", gap: 0.8, do: (s) => { s.hide("q", "box"); s.cam(450, 240, 1.3); s.show("open", "k"); } },
        ] },
      { name: "The parcel nobody finds", draw: (d) => `${d.room("#e8e2d4", "#c3b598", { sky: "" })}
          ${[66, 132].map((y) => `<path d="M20 ${y}H250" stroke="#8a5a35" stroke-width="7"/>${[0, 1, 2, 3, 4].map((k) => `<rect x="${28 + k * 44}" y="${y - 36 + (k % 2) * 6}" width="34" height="${32 - (k % 2) * 6}" fill="#c48d4c"/>`).join("")}`).join("")}
          <rect x="340" y="28" width="276" height="220" rx="10" fill="#bfe0f2" stroke="#8a5a35" stroke-width="7"/><path d="M360 70Q420 40 480 60Q540 40 596 66L590 130Q560 140 566 180Q540 210 520 170Q500 160 488 200Q470 230 452 180Q430 150 396 164Q356 130 360 70Z" fill="#b9d39a"/>${d.text(400, 232, "Asia", { size: 24, w: 800, fill: "#3f5a2a" })}
          ${waiting(d, "win", 516, 140)}
          ${d.g("late", 516, 62, `<rect x="-76" y="-20" width="152" height="40" rx="9" fill="#ffd54a"/>${d.text(0, 8, "20 min late", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.who("chitralekha", 150, 254, 1.2)}<path d="M0 314H640V400H0Z" fill="#a8743f"/>
          ${d.g("sag", 0, 0, `<path d="M0 314Q320 352 640 314V330H0Z" fill="#c3b598"/><path d="M0 314Q320 352 640 314" stroke="#fff5" stroke-width="7" fill="none"/>`, { c: "h" })}
          ${d.g("ph", 222, 290, `<rect x="-15" y="-28" width="30" height="56" rx="7" fill="#23282f"/><rect x="-11" y="-21" width="22" height="40" fill="#eef4fa"/>`)}
          ${parcel(d, "p", 310, 208, "4471?", true)}
          ${d.g("plan", 420, 350, `<rect x="-128" y="-34" width="256" height="74" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><circle cx="-132" cy="3" r="14" fill="#e2cfa8"/><circle cx="132" cy="3" r="14" fill="#e2cfa8"/>${[-92, -46, 0, 46, 92].map((x) => `<path d="M${x} -16l14 16l-14 16l-14 -16z" fill="#f1c24a" stroke="#a87a1e" stroke-width="2"/><path d="M${x + 14} -24l3 -8M${x + 18} -18l9 -3" stroke="#e8a33d" stroke-width="3"/>`).join("")}`, { c: "h" })}`,
        lines: [
          { say: "This team sends parcels. In Asia, buyers wait at the window for news.", do: (s) => { s.show("win"); s.cam(440, 160, 1.2); } },
          { say: "But the news comes twenty minutes late.", cap: "But the news comes 20 minutes late.", gap: 0.6, do: (s) => { s.show("late"); } },
          { by: "chitralekha", say: "And where's shipment forty-four seventy-one? I've asked everybody. Nobody knows.", cap: "And where's shipment 4471? I've asked everybody. Nobody knows.", gap: 0.8, do: (s) => { s.hide("late"); s.cam(230, 230, 1.25); s.show("p"); } },
          { say: "So the team has a big new plan. Every piece shines. Why does it feel so heavy?", gap: 0.8, do: (s) => { s.cam(); s.hide("p"); s.show("sag", "plan"); s.move("plan", 0, -6); } },
        ] },
      { name: "What the plan says", draw: (d) => `${d.grid()}
          ${d.wire("w1", 146, 222, 186, 222, "h")}${d.wire("w2", 314, 222, 362, 222, "h")}${d.wire("w3", 458, 222, 490, 222, "h")}
          ${d.node("orders", 92, 222, "Orders", { w: 108, c: "h" })}${squares(d, "nine")}${d.node("diary", 410, 222, "Diary", { w: 96, c: "h", icon: "📔" })}${d.node("copies", 546, 222, "Copies", { w: 112, c: "h" })}
          ${screens(d, "s1", 500, "")}${screens(d, "s2", 548, "")}${screens(d, "s3", 596, "")}
          ${d.node("r1", 250, 68, "Region 1", { c: "h" })}${d.node("r2", 410, 68, "Region 2", { c: "h" })}${pen(d, "pen1", 250)}${pen(d, "pen2", 410)}`,
        lines: [
          { say: "Nine new services pass each order on. Nobody leads. They listen to each other.", gap: 0.4, do: (s) => { s.show("orders", "nine", "w1"); s.send([[92, 222], [212, 184], [288, 222], [212, 260], [250, 184], [288, 260]], { t: "order", wait: 500, ms: 550 }); } },
          { say: "Every little change goes into a diary, for all the data.", gap: 0.4, do: (s) => { s.show("diary", "w2"); [0, 1, 2].forEach((k) => s.send([[280, 222], [410, 222]], { t: "", fill: "#fff", wait: k * 500 })); } },
          { say: "Every screen gets its own copy for reading.", gap: 0.4, do: (s) => { s.show("copies", "w3", "s1", "s2", "s3"); } },
          { say: "And every region may write, at the same time.", gap: 0.6, do: (s) => { s.show("r1", "r2", "pen1", "pen2"); } },
        ] },
      { name: "Rohan's idea", draw: (d) => interview(d, `${jbox(d, "open", 522, 318, true)}${jbox(d, "box", 522, 318, false, "h")}${kling(d, "k", 570, 260)}
          ${d.g("yes", 320, 100, `<rect x="-56" y="-70" width="112" height="140" rx="8" fill="#fff" stroke="#b9a888" stroke-width="3"/><path d="M-32 6l22 26l42 -58" stroke="#2f9a5b" stroke-width="14" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("no", 320, 100, `<rect x="-56" y="-70" width="112" height="140" rx="8" fill="#fff" stroke="#b9a888" stroke-width="3"/><path d="M-28 -28L28 28M28 -28L-28 28" stroke="#c4553a" stroke-width="14" stroke-linecap="round"/>`, { c: "h" })}
          ${waiting(d, "win", 320, 90)}${d.g("wave", 376, 82, `<path d="M-14 24Q14 14 10 -18" stroke="#46698a" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="10" cy="-24" r="10" fill="#b97a4b"/>`, { c: "h" })}
          ${d.sign("hurts", 320, 60, "What hurts today?", { size: 26, fill: "#ffd54a" })}`),
        lines: [
          { by: "tanay", say: "The team is very good. So I'd just say yes!", gap: 0.4, do: (s) => { s.show("yes"); s.cam(370, 190, 1.12); } },
          { by: "madhavi", say: "And which of these pieces helps the buyer at the window?", gap: 0.8, do: (s) => { s.hide("yes"); s.show("win"); s.cam(270, 190, 1.12); } },
          { by: "tanay", say: "Hmm. Then I say no to everything. That's quick!", gap: 0.8, do: (s) => { s.hide("win"); s.show("no"); s.cam(380, 200, 1.12); } },
          { by: "madhavi", say: "And the buyer?", gap: 0.8, do: (s) => { s.hide("no"); s.show("win", "wave"); s.cam(320, 180, 1.12); } },
          { by: "tanay", say: "Still waits. So first I ask: what hurts today?", gap: 0.8, do: (s) => { s.cam(); s.hide("win", "wave", "open"); s.show("box", "k", "hurts"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(0, 10, "Minute 10 of 45"),
        lines: [
          { say: "Now you. You know what hurts. Five shiny pieces lie on the table. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Say yes, because the team has much experience" },
            { l: "B", t: "Test every piece: what does it help, and what does it cost?" },
            { l: "C", t: "Say no to the whole plan, because it's too big" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Kind, but you didn't look. The team would pay for pieces that don't help. B is better: test every piece against the problem.",
            B: "Good choice! Some pieces stay, some get smaller, and some go back into the box. And everybody knows why.",
            C: "Then nothing gets better, and the team has no way forward. B is better: test every piece against the problem." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e6e0d2", "#c3b598", { sky: "" })}
          ${d.who("tanay", 84, 236, 1.05)}${d.who("chitralekha", 556, 236, 1.05)}
          <path d="M0 290H640V400H0Z" fill="#5b2f62"/><path d="M0 290H640V300H0Z" fill="#fff3"/>
          ${[["9 services"], ["No leader"], ["Diary"], ["Copies"], ["Write", "everywhere"]].map((t, k) => d.g("j" + k, 80 + k * 120, 320, `<path d="M0 -20l20 20l-20 20l-20 -20z" fill="${["#f1c24a", "#e0567a", "#5ab4c4", "#8fd14f", "#ff9a4a"][k]}" stroke="#fff8" stroke-width="3"/><rect x="-55" y="24" width="110" height="${t.length > 1 ? 48 : 30}" rx="6" fill="#fffdf6"/>${t.map((l, i) => d.text(0, 45 + i * 19, l, { size: 17, w: 800 })).join("")}`)).join("")}
          ${jbox(d, "box", 320, 252, true, "h")}${kling(d, "k", 392, 230)}
          ${d.g("bus", 270, 110, `<rect x="-80" y="-40" width="160" height="70" rx="14" fill="#e8a33d"/>${[-58, -16, 26].map((x) => `<rect x="${x}" y="-30" width="32" height="24" rx="4" fill="#dff0fb"/>`).join("")}${d.text(0, 18, "News", { size: 22, w: 800 })}<circle cx="-46" cy="32" r="13" fill="#2b2f36"/><circle cx="46" cy="32" r="13" fill="#2b2f36"/>`, { c: "h" })}
          ${d.g("stop", 430, 110, `<path d="M0 -20V60" stroke="#7a4b2a" stroke-width="7"/><rect x="-64" y="-56" width="128" height="36" rx="8" fill="#fff"/>${d.text(0, -32, "every 20 min", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("doors", 320, 122, `${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => `<g transform="translate(${-140 + k * 35} ${(k % 2) * 12})"><rect x="-14" y="-90" width="28" height="48" rx="3" fill="#8a5f45"/><circle cx="7" cy="-64" r="3" fill="#f1c24a"/></g>`).join("")}`, { c: "h" })}
          ${parcel(d, "p", 320, 164, "4471?", true)}
          ${d.rule("Start with the problem.", "Every piece needs a reason.")}`,
        lines: [
          { say: "Why is the news late? It leaves only every twenty minutes, like a bus.", cap: "Why is the news late? It leaves only every 20 minutes, like a bus.", gap: 0.6, do: (s) => { s.show("bus", "stop"); } },
          { say: "So writing in every region doesn't help. Writing was never slow.", gap: 0.8, do: (s) => { s.hide("bus", "stop"); s.show("box", "k"); s.move("j4", -240, -84, 0.6); s.hide("j4"); } },
          { by: "chitralekha", say: "And with nine services and no leader, I'd search even longer.", gap: 0.8, do: (s) => { s.hide("box", "k"); s.show("doors", "p"); } },
          { say: "Start with the problem, not with the patterns. Every piece needs a reason.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 146, 222, 186, 222)}${d.wire("w2", 314, 222, 346, 222)}${d.wire("w3", 474, 222, 490, 222)}
          ${d.node("orders", 92, 222, "Orders", { w: 108 })}${squares(d, "nine", "")}${d.node("diary", 410, 222, "Diary", { w: 96, icon: "📔" })}${d.node("tl", 410, 222, "Timeline", { w: 126, icon: "🕒", c: "h" })}${d.node("copies", 546, 222, "Copies", { w: 112 })}
          ${d.g("one", 250, 222, `<rect x="-64" y="-40" width="128" height="80" rx="12" fill="#f4f7fb"/><path d="M-44 6H44" stroke="#3b6ea5" stroke-width="6"/>${[-44, -15, 15, 44].map((x) => `<circle cx="${x}" cy="6" r="9" fill="#ffd54a" stroke="#3b6ea5" stroke-width="3"/>`).join("")}${d.text(0, -16, "1 service", { size: 19, w: 800 })}`, { c: "h" })}
          ${screens(d, "s1", 500, "", "")}${screens(d, "s2", 548, "Asia", "")}${screens(d, "s3", 596, "", "")}
          ${d.node("r1", 250, 68, "Region 1")}${d.node("r2", 410, 68, "Region 2")}${pen(d, "pen1", 250, "")}${pen(d, "pen2", 410, "")}
          ${d.who("chitralekha", 66, 334, 0.8)}
          ${parcel(d, "d4471", 410, 310, "4471?", true)}${parcel(d, "h4471", 410, 310, "4471: here", false)}
          ${waiting(d, "win", 558, 86, "h", true)}
          ${d.sign("dec", 320, 332, ["Decision", "Look again: over 60 s"], { size: 21, fill: "#ffd54a" })}
          ${d.then("Before: 9 services", "Now: 1 service", 150)}`,
        lines: [
          { by: "chitralekha", say: "We build one service, not nine. And one clear plan leads each order.", gap: 0.6, do: (s) => { s.hide("nine", "pen1", "pen2"); s.show("one", "before", "after"); } },
          { say: "The big diary becomes a short timeline for each parcel. There it is!", gap: 0.8, do: (s) => { s.hide("before", "after", "diary"); s.show("pen1", "pen2", "tl", "d4471"); s.hide("d4471"); s.show("h4471"); } },
          { say: "Only one screen gets its own copy: the parcel page for Asia.", gap: 0.6, do: (s) => { s.hide("h4471", "s1", "s3"); s.move("s2", -6, -8, 1.25); } },
          { say: "Each order has one home where it's written. Asia reads from a copy nearby.", gap: 0.8, do: (s) => { s.cam(); s.hide("pen2"); s.send([[250, 68], [410, 68]], { t: "news", wait: 300 }); s.show("win"); } },
          { say: "The price: a copy is always a little late. Over sixty seconds for two weeks? Then they look again.", cap: "The price: a copy is always a little late. Over 60 seconds for 2 weeks? Then they look again.", gap: 0.8, do: (s) => { s.show("dec"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "First ask what hurts.", "No reason? Back into the box.", "Be strict with the plan, kind to people.", `
          ${d.g("pieces", 100, 276, `${jbox(d, "lb", 0, 8, true)}${[["#f1c24a", -58, 24], ["#e0567a", 58, 22], ["#5ab4c4", -34, -56], ["#8fd14f", 34, -58]].map(([f, x, y]) => `<path d="M${x} ${y - 14}l14 14l-14 14l-14 -14z" fill="${f}" stroke="#8a5a35" stroke-width="2"/>`).join("")}`)}
          ${d.g("dance", 0, 0, aunt(d, "au", 102, 244, 1.1, false) + `<path d="M62 260Q30 244 34 204M142 260Q176 244 170 204" stroke="#7b2d62" stroke-width="20" fill="none" stroke-linecap="round"/><circle cx="34" cy="202" r="11" fill="#b97a4b"/><circle cx="170" cy="202" r="11" fill="#b97a4b"/>`, { c: "h slow" })}${kling(d, "k", 36, 122)}`),
        lines: [
          { by: "tanay", say: "First ask what hurts.", do: (s) => s.show("l1") },
          { by: "tanay", say: "Every pattern needs a reason, or it stays in the box.", do: (s) => s.show("l2") },
          { by: "madhavi", say: "And be strict with the plan, but kind to the people.", gap: 0.8, do: (s) => s.show("l3") },
          { say: "Tonight, Rohan's aunt wears one necklace. And how she dances!", gap: 0.8, do: (s) => { s.hide("pieces"); s.show("dance", "k"); s.move("dance", 10, -8); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => { s.move("dance", 0, 0); } },
        ] },
    ] };
})();
