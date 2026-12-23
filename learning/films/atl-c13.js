/* The film of Chapter 13 of The Architecture Atlas: the price that came after seven crows */
(() => {
  const T = window.LabFilm.team;
  const gate = (x, y) => `<g stroke="#8a5a33" stroke-width="9" stroke-linecap="round"><path d="M${x - 64} ${y}V${y + 130}M${x + 64} ${y}V${y + 130}M${x - 64} ${y + 14}H${x + 64}M${x - 64} ${y + 58}H${x + 64}M${x - 64} ${y + 58}L${x + 64} ${y + 14}"/></g>`;
  const sky = () => `<rect width="640" height="400" fill="#c9c6cf"/><path d="M0 110H640V400H0Z" fill="#e6c4a8"/><path d="M0 190H640V400H0Z" fill="#f4cd9c"/><circle cx="96" cy="190" r="38" fill="#ffe2a6"/><path d="M0 250Q160 224 320 252T640 244V400H0Z" fill="#c8a273"/><path d="M0 330H640V400H0Z" fill="#b48a5e"/>`;
  const tractor = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M-44 -26H8V-62H38V-26H48V-4H-44Z" fill="${c}"/><rect x="13" y="-56" width="19" height="22" fill="#dfeaf0"/><path d="M-30 -26v-22" stroke="#555" stroke-width="5"/><circle cx="26" cy="0" r="22" fill="#3d3a39"/><circle cx="26" cy="0" r="8" fill="#e8c56a"/><circle cx="-32" cy="8" r="13" fill="#3d3a39"/><circle cx="-32" cy="8" r="5" fill="#e8c56a"/></g>`;
  const sack = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-32 0C-42 -30 -24 -50 -12 -52L-18 -66H18L12 -52C24 -50 42 -30 32 0Z" fill="#c9a36a"/><path d="M-12 -52H12" stroke="#7a5a30" stroke-width="4"/><g fill="#b05a78"><circle cx="-10" cy="-68" r="8"/><circle cx="7" cy="-70" r="9"/></g></g>`;
  const note = (d, id, x, y) => d.g(id, x, y, `<ellipse cy="10" rx="8" ry="6" fill="#7a4b2a"/><path d="M7 10V-16q10 2 12 10" stroke="#7a4b2a" stroke-width="3.5" fill="none"/>`, { c: "h slow" });
  const spinner = `<circle cy="18" r="17" fill="none" stroke="#ffffff70" stroke-width="7"/><path d="M0 1a17 17 0 0 1 17 17" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  const field = `<rect x="-46" y="-80" width="92" height="160" rx="6" fill="#7fbf7a"/><path d="M-46 36Q0 16 46 40V80H-46Z" fill="#5fa465"/>${spinner}`;
  const cal = (d, id, x, y) => d.g(id, x, y, `<rect x="-30" y="-30" width="60" height="62" rx="6" fill="#fffaf0"/><rect x="-30" y="-30" width="60" height="18" rx="6" fill="#d9735c"/><path d="M-18 0h36M-18 12h36M-18 22h24" stroke="#8895a5" stroke-width="4"/>`, { c: "h slow" });
  const box = (d, x, y, t, c) => `<rect x="${x}" y="${y}" width="124" height="60" rx="6" fill="${c}" stroke="#7a4b2a" stroke-width="4"/>${d.text(x + 62, y + 37, t, { size: 20, w: 800 })}`;

  window.LabFilm.films["atl-c13"] = { title: "The price that came after seven crows", cast: { ...T, farmer: { name: "A farmer", color: "#f2c99a", voice: "am_michael", like: /rishi|daniel/i, pitch: 0.85, face: { style: "old", hair: "#eeeeee", moustache: "#f4f4f4", cloth: "#efe3c4", shawl: "#e8862e", skin: "#a8673f" } } },
    scenes: [
      { name: "The market", draw: (d) => `${sky()}
          ${tractor(80, 316, "#4f8a6e")}${tractor(176, 340, "#c96a4a")}${sack(292, 344)}${sack(352, 356)}${sack(322, 320)}
          ${gate(510, 230)}${d.rooster("cock", 510, 230, { s: 1.15 })}
          ${note(d, "n1", 470, 140)}${note(d, "n2", 500, 116)}${note(d, "n3", 484, 84)}
          ${d.g("tt", 0, 0, d.text(280, 62, "The price that came", { size: 38, w: 800, fill: "#3b2c3a" }) + d.text(280, 108, "after seven crows", { size: 38, w: 800, fill: "#a5452f" }), { c: "h" })}`,
        lines: [
          { say: "It's early morning at the market. On the gate sits a rooster.", gap: 0.4 },
          { say: "He crows every three seconds. Today, he's the clock.", gap: 0.8, do: (s) => { s.on("cock", "hop"); s.show("tt", "n1", "n2", "n3"); s.move("n1", 8, -26); s.move("n2", 14, -30); s.move("n3", 10, -26); } },
        ] },
      { name: "Seven crows", draw: (d) => `${sky()}
          <path d="M16 96H196L176 132H36Z" fill="#c96a4a"/><path d="M36 132V300M176 132V300" stroke="#7a4b2a" stroke-width="7"/>
          ${gate(386, 190)}${d.rooster("cock", 386, 190, { s: 1.0 })}
          ${d.who("chitrangada", 96, 270, 1.2)}${d.who("farmer", 556, 270, 1.2)}${d.table(330)}
          <g transform="translate(34 340)"><path d="M0 0h26l-3 22h-20z" fill="#fff"/></g><g transform="translate(596 340)"><path d="M0 0h26l-3 22h-20z" fill="#fff"/></g>
          ${d.g("cup", 100, 362, `<path d="M-20 -30H20Q18 0 0 2Q-18 0 -20 -30ZM-4 0h8v14h-8zM-16 14h32v8h-32z" fill="#e8b93a"/><path d="M-20 -26q-14 2 -2 16M20 -26q14 2 2 16" stroke="#e8b93a" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.phone("phone", 240, 262, `${d.g("field", 0, 0, field)}${d.g("price", 0, 0, `<rect x="-46" y="-80" width="92" height="160" rx="6" fill="#fffdf6"/>${d.text(0, -12, "Soybean", { size: 18, w: 800 })}${d.text(0, 14, "price", { size: 18, w: 800 })}`, { c: "h" })}`, { s: 1.15, c: "h" })}
          ${d.g("count", 476, 74, `<circle r="34" fill="#fffdf6"/>${d.text(0, 13, "1", { size: 36, w: 800, id: "num" })}`, { c: "h" })}
          ${d.g("crows", 476, 74, `<rect x="-66" y="-27" width="132" height="54" rx="14" fill="#fffdf6"/>${d.text(0, 9, "7 crows", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.phone("own", 470, 296, `<rect x="-30" y="-52" width="60" height="30" rx="4" fill="#9fd3a8"/><g fill="#66727f"><circle cx="-20" cy="6" r="7"/><circle cy="6" r="7"/><circle cx="20" cy="6" r="7"/><circle cx="-20" cy="30" r="7"/><circle cy="30" r="7"/><circle cx="20" cy="30" r="7"/></g>`, { s: 0.7, c: "h" })}`,
        lines: [
          { say: "Chitrangada's website shows prices to two million farmers. She opens it on a cheap phone.", cap: "Chitrangada's website shows prices to 2.1 million farmers. She opens it on a cheap phone.", gap: 0.4, do: (s) => { s.show("phone"); s.cam(190, 250, 1.3); } },
          { say: "A lovely green field. A circle that turns. The rooster crows. And again.", gap: 0.5, do: (s) => { s.cam(); s.show("count"); s.on("cock", "hop"); setTimeout(() => s.set("num", "2"), 1500); setTimeout(() => s.set("num", "3"), 3000); } },
          { by: "chitrangada", say: "Seven crows! And our new page won a prize.", gap: 0.8, do: (s) => { s.off("cock", "hop"); s.hide("count", "field"); s.show("crows", "price", "cup"); } },
          { by: "farmer", say: "I ring your helpline. The woman there is quicker than the field!", gap: 0.8, do: (s) => { s.hide("crows"); s.show("own"); s.cam(470, 250, 1.35); } },
        ] },
      { name: "Too many calls", draw: (d) => `${d.room("#f3e2c4", "#dcc095")}
          <rect x="24" y="30" width="112" height="96" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/>
          <rect x="160" y="28" width="320" height="186" rx="12" fill="#fffdf6" stroke="#7a4b2a" stroke-width="5"/>
          ${d.table(300)}${[110, 320, 530].map((x) => `<g transform="translate(${x} 318)"><path d="M-38 24L-28 -4H28L38 24Z" fill="#46586a"/><path d="M-36 -8Q-36 -26 0 -26T36 -8L24 -6Q20 -16 0 -16T-24 -6Z" fill="#2c3947"/><circle cy="10" r="9" fill="#dfe8f5"/></g>`).join("")}
          ${d.bars("calls", 186, 68, 230, [["Before: 1,900 calls", 1900, "1,900", "#8fc1ff"], ["Now: 11,400 calls", 11400, "11,400", "#f0a97c"]], { ink: "#22303c" })}
          ${d.g("srv", 250, 120, `<rect x="-70" y="-70" width="140" height="140" rx="12" fill="#46586a"/><path d="M-50 -30H50M-50 4H50" stroke="#2c3947" stroke-width="8"/><circle cx="38" cy="-50" r="10" fill="#35c46a" class="fl-lamp"/>${d.text(0, 46, "Answer: 180 ms", { size: 16, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.phone("ph", 410, 122, field, { s: 0.85, c: "h" })}`,
        lines: [
          { say: "Now the helpline gets six times more calls than before.", gap: 0.5, do: (s) => s.show("calls") },
          { say: "But the servers are quick, and every light is green. So what takes so long?", gap: 1, do: (s) => { s.hide("calls"); s.show("srv", "ph"); } },
        ] },
      { name: "How the page works", draw: (d) => d.system({ pr: [1, 1, "Prices", "🌾"], we: [1, 2, "Weather", "🌦️"], tr: [1, 3, "Transport", "🚚"], sh: [1, 4, "Shop", "🛒"], pg: [2.6, 2.5, "Page", "📄", { c: "h" }], ph: [4, 2.5, "Phone", "📱", { c: "h" }] }, ["pr>pg", "we>pg", "tr>pg", "sh>pg", "pg>ph"]).replace(/data-id="(pr|we|tr|sh)" class=""/g, 'data-id="$1" class="h"'),
        lines: [
          { say: "Four teams build this one page. Prices, weather, transport and a shop.", gap: 0.4, do: (s) => s.show("pr", "we", "tr", "sh") },
          { say: "Each team sends its own program, with its own box of tools.", gap: 0.4, do: (s) => { s.show("pg"); ["pr", "we", "tr", "sh"].forEach((a, k) => s.go(a, "pg", { t: "📦", wait: 300 + k * 350 })); } },
          { say: "The phone gets all of it. Only then can it ask for the price.", gap: 0.6, do: (s) => { s.show("ph"); s.go("pg", "ph", { t: "📦📦📦📦", ms: 1600 }); s.go("ph", "pr", { t: "price?", fill: "#ffd54a", wait: 2300, ms: 1800 }); } },
        ] },
      { name: "The team asks", draw: (d) => d.talk(d.naksha(), ["nachiket", "dhananjay", "maitreyi", "gargi", "chitrangada"], { tea: false, extra: `
          ${d.bubble("bad", 90, 132, "Bad network?")}
          ${d.sign("wifi", 250, 130, "Fast Wi-Fi: 6.9 seconds", { size: 19 })}
          ${d.bubble("one", 530, 132, "One number")}
          ${d.phone("big", 320, 305, field, { s: 0.95, c: "h" })}` }),
        lines: [
          { by: "nachiket", say: "It's the village network! We can't repair that.", gap: 0.4, do: (s) => { s.cam(140, 215, 1.45); s.show("bad"); } },
          { by: "dhananjay", say: "I tried it on fast office Wi-Fi. It still needs seven seconds.", cap: "I tried it on fast office Wi-Fi. It still needs 6.9 seconds.", gap: 0.6, do: (s) => { s.hide("bad"); s.cam(230, 215, 1.45); s.show("wifi"); } },
          { by: "maitreyi", say: "What does the farmer want in the first three seconds?", cap: "What does the farmer want in the first 3 seconds?", gap: 0.8, do: (s) => { s.hide("wifi"); s.look("maitreyi", 1.5); } },
          { by: "chitrangada", say: "One number.", gap: 0.6, do: (s) => { s.look("chitrangada", 1.5); s.show("one"); } },
          { by: "gargi", say: "And what do we send him first?", gap: 0.8, do: (s) => { s.hide("one"); s.cam(); s.show("big"); } },
          { by: "chitrangada", say: "A green field. Oh!", gap: 0.8, do: (s) => { s.hide("big"); s.look("chitrangada", 1.5); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(6, 10, "06:10, and the tractors are moving"),
        lines: [
          { say: "Now you. The farmer waits twenty-one seconds for one number. What do you do first?", cap: "Now you. The farmer waits 21 seconds for one number. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Put a plain page in front, made by the server, with the price first" },
            { l: "B", t: "Keep the page, make the files smaller, and pay for a bigger network" },
            { l: "C", t: "Ask the farmers to install an app" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! It's a day's work, and nothing is thrown away. Weather and shop are one touch away.",
            B: "The files are already small. And the phone must still run the same program. A is better: send the price first.",
            C: { say: "The app needs nearly four minutes to load. That's a lot for one number. A is better: send the price first.", cap: "The app needs nearly 4 minutes to load. That's a lot for 1 number. A is better: send the price first." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9dcc3"/><path d="M0 330V150Q110 120 240 330Z" fill="#b9c49a"/><path d="M0 330H640V400H0Z" fill="#b98a5c"/>
          ${d.g("cart", 0, 0, `${box(d, 40, 196, "Prices", "#e8b56a")}${box(d, 168, 196, "Weather", "#d9a066")}${box(d, 40, 260, "Transport", "#d9a066")}${box(d, 168, 260, "Shop", "#e8b56a")}<path d="M30 326H302" stroke="#7a4b2a" stroke-width="10"/><g fill="#5a3a22" stroke="#3d2716" stroke-width="5"><circle cx="90" cy="346" r="24"/><circle cx="244" cy="346" r="24"/></g><path d="M302 326L372 290" stroke="#7a4b2a" stroke-width="6"/>
            <g transform="translate(396 292)"><path d="M-12 46l-14 28M12 46l14 28" stroke="#23282f" stroke-width="9" stroke-linecap="round"/><rect x="-34" y="-56" width="68" height="108" rx="12" fill="#23282f"/><rect x="-27" y="-45" width="54" height="84" rx="4" fill="#dfeaf0"/><circle cx="-10" cy="-18" r="4" fill="#23282f"/><circle cx="12" cy="-18" r="4" fill="#23282f"/><path d="M-10 4q11 -8 22 0" stroke="#23282f" stroke-width="3.5" fill="none"/><path d="M36 -30q8 10 0 15q-8 -5 0 -15" fill="#6fb3dd"/></g>`, { c: "slow" })}
          ${d.bars("run", 150, 38, 320, [["New phone: 0.6 seconds", 6, "0.6 s", "#9fd3a8"], ["Farmer's phone: 5.1 seconds", 51, "5.1 s", "#f0a97c"]], { ink: "#22303c" })}
          ${cal(d, "c1", 190, 240)}${cal(d, "c2", 270, 240)}${cal(d, "c3", 350, 240)}
          ${d.g("lop", 0, 0, d.who("lopamudra", 590, 290, 1.05), { c: "h" })}
          ${d.rule("The teams were free.", "And the farmer paid with his time.")}`,
        lines: [
          { say: "Here's the cause. The phone must load and run four programs, all at once.", gap: 0.5, do: (s) => s.move("cart", 60, 0) },
          { say: "A new office phone does that quickly. This one needs eight times as long.", cap: "A new office phone does that quickly. This one needs 8 times as long.", gap: 0.6, do: (s) => s.show("run") },
          { by: "lopamudra", say: "The same date tool is in here three times!", cap: "The same date tool is in here 3 times!", gap: 0.8, do: (s) => { s.hide("run"); s.show("lop", "c1", "c2", "c3"); s.move("c1", 0, -130); s.move("c2", 30, -150); s.move("c3", 60, -130); } },
          { say: "Each team knew its own box. Nobody knew the whole weight.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ data: [1, 1, "Prices data", "🌾"], srv: [2.5, 1, "Server", "🖥️"], ph: [4, 1, "Phone", "📱"], we: [1, 3, "Weather", "🌦️", { c: "h" }], tr: [2.5, 3, "Transport", "🚚", { c: "h" }], sh: [4, 3, "Shop", "🛒", { c: "h" }] }, ["data>srv", "srv>ph", "we>ph", "tr>ph", "sh>ph"], `
          ${[[200, 205], [382, 180], [548, 175]].map(([x, y], k) => d.g("lk" + k, x, y, `<rect x="-28" y="-15" width="56" height="30" rx="8" fill="#ffd54a"/>${d.text(0, 6, "link", { size: 18, w: 800 })}`, { c: "h" })).join("")}
          ${d.then("Before: 21 seconds", "Now: 1.4 seconds", 340)}
          ${d.sign("cost", 320, 340, "The price: less freedom for teams", { size: 20 })}`),
        lines: [
          { say: "Now the server makes the page ready. The price comes first.", gap: 0.4, do: (s) => { s.go("data", "srv", { t: "price", fill: "#ffd54a" }); s.go("srv", "ph", { t: "📄 price", wait: 1400 }); } },
          { say: "The other teams get their own pages, behind a link.", gap: 0.4, do: (s) => s.show("we", "tr", "sh", "lk0", "lk1", "lk2") },
          { say: "Twenty-one seconds before. One point four seconds now.", cap: "21 seconds before. 1.4 seconds now.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: two teams gave up their favourite tools. And the shop has fewer visitors.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("cost"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["Send first what", "people came for."], "Test on their phone, not on yours.", "Price first, before the first crow ends.", `
          ${gate(92, 190)}${d.rooster("cock", 92, 190, { s: 1.0 })}
          ${d.phone("ph", 130, 290, `${d.text(0, -14, "Price", { size: 18, w: 700 })}${d.text(0, 20, "₹4,620", { size: 25, w: 800 })}`, { s: 0.85 })}`),
        lines: [
          { by: "gargi", say: "Send first what people came for.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And test on their phone, not on yours.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "The price is there before the first crow ends. The rooster looks a little hurt.", gap: 0.8, do: (s) => { s.show("l3"); s.on("cock", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => { s.off("cock", "shake"); } },
        ] },
    ] };
})();
