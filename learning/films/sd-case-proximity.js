/* The film of the nearby search case: a map pin that always wants to go to Mumbai */
(() => {
  const T = window.LabFilm.people({});
  const room = (d, extra = "") => d.room("#e4e8f0", "#b6c0d2", { extra });
  // the running joke: a red pin with a small suitcase
  const pin = `<path d="M0 40C-14 16 -34 0 -34 -24A34 34 0 1 1 34 -24C34 0 14 16 0 40Z" fill="#d2452f"/><circle cy="-24" r="12" fill="#fff"/><path d="M28 12v-6h16v6" stroke="#5f3820" stroke-width="4" fill="none"/><rect x="18" y="12" width="36" height="28" rx="5" fill="#8a5a35"/><path d="M28 12v28M44 12v28" stroke="#5f3820" stroke-width="3"/>`;
  const small = (x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-5 -9 -13 -15 -13 -24A13 13 0 1 1 13 -24C13 -15 5 -9 0 0Z" fill="${col}"/><circle cy="-24" r="5" fill="#fff"/></g>`;
  const spinner = `<path d="M0 -26A26 26 0 1 1 -26 0" stroke="#3d6f8e" stroke-width="9" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3s" repeatCount="indefinite"/></path>`;
  const streets = `<rect x="-180" y="-92" width="360" height="184" fill="#eef1e4"/><path d="M-180 -40H180M-180 30H180M-100 -92V92M10 -92V92M110 -92V92" stroke="#fff" stroke-width="12"/><path d="M-180 70L180 -70" stroke="#ffd98a" stroke-width="9"/>`;
  const globe = (r) => `<circle r="${r}" fill="#8fc1ff"/><path d="M${-r * 0.7} ${-r * 0.4}q${r * 0.4} ${-r * 0.4} ${r * 0.7} 0q0 ${r * 0.4} ${-r * 0.3} ${r * 0.5}q${-r * 0.2} ${-r * 0.2} ${-r * 0.4} ${-r * 0.5}M${r * 0.2} ${r * 0.2}q${r * 0.4} 0 ${r * 0.5} ${r * 0.2}q${-r * 0.2} ${r * 0.4} ${-r * 0.4} ${r * 0.3}Z" fill="#6fae7a"/>`;
  const boxes = { ph: [1, 1.5, "Phone", "📱", { c: "h" }], find: [2.5, 1.5, "Search", "🔎", { c: "h" }], places: [4, 1.5, "Places", "", { drum: true, c: "h" }], notes: [2.5, 3, "City notes", "", { c: "h" }] };

  window.LabFilm.films["sd-case-proximity"] = { title: "Three kilometres away, in Mumbai", cast: { ...T },
    scenes: [
      { name: "The pin with the suitcase", draw: (d) => `<rect width="640" height="400" fill="#4a5580"/><circle cx="560" cy="200" r="50" fill="#ffd98a" fill-opacity=".5"/>
          ${[[0, 190, "#c9a68a"], [130, 215, "#b9b0d0"], [420, 205, "#a9c4a8"], [530, 180, "#d8b48a"]].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="110" height="${340 - y}" fill="${c}"/><rect x="${x + 18}" y="${y + 26}" width="24" height="30" fill="#fff1cf"/><rect x="${x + 68}" y="${y + 26}" width="24" height="30" fill="#fff1cf"/>`).join("")}
          <path d="M0 340H640V400H0Z" fill="#8c8478"/><path d="M0 370H640" stroke="#fff6" stroke-width="5" stroke-dasharray="30 24"/>
          ${d.title("Three kilometres away,", "in Mumbai", 54)}
          <path d="M122 340V236" stroke="#59616d" stroke-width="8"/>${d.sign("pune", 122, 220, "Pune", { c: "", size: 24 })}
          ${d.g("pin", 320, 272, pin, { s: 1.6 })}`,
        lines: [{ say: "Kunal is looking for a shop near him. This pin has other plans.", gap: 0.9 }] },
      { name: "On the stage", draw: (d) => `<rect width="640" height="400" fill="#5b4a63"/><path d="M0 310H640V400H0Z" fill="#96643c"/>
          <rect x="236" y="40" width="384" height="220" rx="12" fill="#23282f"/><rect x="248" y="52" width="360" height="196" rx="6" fill="#eef4fa"/>
          <svg x="248" y="52" width="360" height="196" viewBox="-180 -98 360 196">${d.g("map", 0, 0, `${streets}`, { c: "h" })}${d.g("wait", 0, 0, spinner, { c: "h" })}${d.g("mum", 360, 0, `${streets}<path d="M-180 -92H-110Q-90 -20 -130 30Q-100 60 -116 92H-180Z" fill="#8fc1ff"/>${[[-40, -10], [30, 40], [60, -4], [120, 20], [-20, 70], [140, -40]].map(([x, y]) => small(x, y, "#d2452f")).join("")}<rect x="-58" y="-90" width="116" height="38" rx="9" fill="#fff"/>${d.text(0, -63, "Mumbai", { size: 22, w: 800 })}`, { c: "slow" })}</svg>
          ${d.g("near", 428, 150, d.text(0, 0, "Near me", { size: 36, w: 800 }), { c: "h" })}
          ${d.who("ishaan", 100, 262, 1.2)}
          ${d.g("pin", 196, 296, pin, { s: 0.7, c: "h" })}
          ${d.num("six", 120, 72, "6", "long seconds")}
          ${Array.from({ length: 9 }, (_, k) => `<circle cx="${40 + k * 70}" cy="${376 + (k % 2) * 10}" r="24" fill="#2a2233"/><path d="M${4 + k * 70} 400q36 -30 72 0Z" fill="#2a2233"/>`).join("")}`,
        lines: [
          { say: "It's launch day in Pune. Ishaan shows the new map to two hundred creators.", cap: "It's launch day in Pune. Ishaan shows the new map to 200 creators.", do: (s) => { s.cam(330, 190, 1.04); s.show("near"); } },
          { by: "ishaan", say: "Look! All the shops near you, right now!", gap: 0.6, do: (s) => { s.hide("near"); s.show("map", "wait"); } },
          { say: "Nothing, for six long seconds. Then the map jumps to Mumbai.", cap: "Nothing, for 6 long seconds. Then the map jumps to Mumbai.", gap: 0.8, do: (s) => { s.cam(); s.show("six", "mum"); s.hide("wait"); s.move("mum", -360, 0); } },
          { by: "ishaan", say: "Near you, if you like long walks.", gap: 0.9, do: (s) => { s.hide("six"); s.show("pin"); s.cam(220, 240, 1.15); s.hide("mum"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e6ecd8"/><path d="M0 0H130Q170 110 100 210Q170 300 110 400H0Z" fill="#8fc1ff"/>
          <path d="M150 90Q320 40 640 130M120 330Q340 260 640 320M330 0Q300 200 380 400" stroke="#fff" stroke-width="10" fill="none"/>
          ${d.sign("m", 180, 120, "Mumbai", { c: "", size: 24 })}${d.sign("p", 500, 90, "Pune", { c: "", size: 24 })}
          ${d.g("ring", 500, 262, `<circle r="84" fill="#3d6f8e" fill-opacity=".18" stroke="#2a6f97" stroke-width="4"/>`, { c: "h" })}
          ${d.who("kunal", 500, 270, 0.85)}<rect x="514" y="262" width="22" height="38" rx="4" fill="#23282f"/><circle cx="522" cy="300" r="9" fill="#c98d5b"/>
          ${d.g("line", 0, 0, `<path d="M430 262Q300 170 190 180" stroke="#a6303c" stroke-width="4" stroke-dasharray="9 9" fill="none"/>`, { c: "h" })}
          ${d.sign("km", 320, 262, "120 km", { fill: "#fff1cf", size: 22 })}
          ${d.g("pin", 390, 190, pin, { s: 0.75, c: "h slow" })}`,
        lines: [
          { say: "Kunal stands in Pune. His phone knows that.", do: (s) => { s.show("ring"); s.cam(430, 220, 1.04); } },
          { say: "So why does the map look for so long, and then show the wrong city?", gap: 1, do: (s) => { s.cam(); s.show("line", "km", "pin"); s.move("pin", -180, -6); } },
        ] },
      { name: "How the search works", draw: (d) => d.system(boxes, ["ph>find", "find>places", "find>notes"], `
          ${d.sign("c1", 150, 246, "Pune", { fill: "#fff1cf" })}${d.sign("c2", 490, 246, "Mumbai", { fill: "#fff1cf" })}`),
        lines: [
          { say: "The phone sends its place on the map: two numbers.", cap: "The phone sends its place on the map: 2 numbers.", do: (s) => { s.show("ph", "find"); s.go("ph", "find", { t: "18.52, 73.86", wait: 600, ms: 1800 }); } },
          { say: "The search asks the list of places: who's close to these numbers?", do: (s) => { s.show("places"); s.go("find", "places", { t: "who is near?", wait: 500, ms: 1600 }); } },
          { say: "And it keeps old answers in its notes, under the name of the city.", gap: 0.7, do: (s) => s.show("notes", "c1", "c2") },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#e4e8f0", "#b6c0d2", { sky: "#ffd98a" }), ["ishaan", "sid", "ira", "tanvi"], { tea: false, extra: `
          <path d="M180 338H460L486 396H154Z" fill="#eef1e4" stroke="#8a7a5a" stroke-width="3"/><path d="M196 356H470M188 378H478M250 340L232 394M330 340L336 394M400 340L426 394" stroke="#c9bfa0" stroke-width="5"/>
          ${d.g("pin", 220, 336, pin, { s: 0.55 })}
          ${d.g("street", 396, 365, `<path d="M-34 8L30 -6" stroke="#d2452f" stroke-width="9" stroke-linecap="round"/><path d="M36 -30L14 -8" stroke="#bd8050" stroke-width="15" stroke-linecap="round"/><circle cx="40" cy="-36" r="14" fill="#bd8050"/>`, { c: "h" })}
          ${d.sign("trip", 140, 72, "Pune to Mumbai", { fill: "#fff1cf", size: 22 })}
          ${d.g("world", 320, 70, `${globe(54)}<ellipse rx="56" ry="14" fill="none" stroke="#e2703a" stroke-width="8"/>`, { c: "h" })}
          ${d.sign("card", 396, 72, "Mumbai ?", { size: 24 })}` }),
        lines: [
          { by: "ishaan", say: "Maybe we call it a travel app?", gap: 0.8, do: (s) => { s.show("trip"); s.cam(270, 210, 1.08); } },
          { by: "sid", say: "Or a faster database. It only has to read half the planet.", gap: 0.8, do: (s) => { s.hide("trip"); s.cam(); s.show("world"); } },
          { by: "tanvi", say: "And my notes had the wrong city on them. Sorry about Mumbai.", gap: 0.8, do: (s) => { s.hide("world"); s.show("card"); s.cam(390, 210, 1.08); } },
          { by: "ira", say: "When you look for a neighbour, do you start with the whole world?", gap: 0.9, do: (s) => { s.hide("card"); s.show("street"); s.cam(360, 270, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 0, "Launch day, 16:00. The festival is coming"),
        lines: [
          { say: "Now you. How do we find the shops near Kunal, and find them fast?", gap: 0.2, ask: [
            { l: "A", t: "Measure the distance to every shop" },
            { l: "B", t: "Look only in Kunal's own square" },
            { l: "C", t: "Look in his square, and the eight around it" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The answer is right, but it comes much too late. C is better: first a few small squares, then measure.",
            B: "That's fast! But a shop across the road can be in the next square. C is better: it looks next door too.",
            C: { say: "Good choice! Nine small squares, a few shops, and then we measure exactly.", cap: "Good choice! 9 small squares, a few shops, and then we measure exactly." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#1d3550"/>
          ${d.g("earth", 320, 200, globe(140))}
          <path d="M180 200Q320 258 460 200" stroke="#e2703a" stroke-width="10" fill="none" opacity=".45"/>
          ${d.g("belt", 0, 0, `<path d="M180 200Q320 258 460 200" stroke="#ffb03a" stroke-width="16" fill="none" stroke-linecap="round"/>`, { c: "h slow" })}
          <circle cx="182" cy="200" r="9" fill="#d2452f"/><circle cx="458" cy="200" r="9" fill="#d2452f"/>
          ${d.sign("mx", 190, 160, "Mexico", { c: "" })}${d.sign("pn", 450, 160, "Pune", { c: "" })}
          ${d.g("ud", 90, 200, `<path d="M0 -60V60M-16 -40L0 -62L16 -40M-16 40L0 62L16 40" stroke="#ffd54a" stroke-width="9" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("lr", 550, 200, `<path d="M-60 0H60M-40 -16L-62 0L-40 16M40 -16L62 0L40 16" stroke="#ffd54a" stroke-width="9" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("pin", 448, 236, pin, { s: 0.7, c: "h slow" })}
          ${d.rule("Look in small squares.", "And always look next door.")}`,
        lines: [
          { say: "A list can sort in one direction. But a map has two.", cap: "A list can sort in 1 direction. But a map has 2.", gap: 0.7, do: (s) => s.show("ud", "lr") },
          { say: "So the search read a belt around the whole planet, from Pune to Mexico.", gap: 0.9, do: (s) => { s.hide("ud", "lr"); s.show("belt", "pin"); s.move("pin", -236, 0); } },
          { say: "Look in small squares. And always look next door.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => {
          const sq = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [176 + (k % 3) * 96, 30 + Math.floor(k / 3) * 96]);
          return `<rect width="640" height="400" fill="#dfe6d0"/><path d="M0 90L640 130M0 290L640 250M130 0L170 400M520 0L480 400" stroke="#fff" stroke-width="11" fill="none"/>
          ${d.g("light", 0, 0, sq.map(([x, y], k) => k === 4 ? "" : `<rect x="${x}" y="${y}" width="96" height="96" fill="#ffd54a" opacity=".35"/>`).join(""), { c: "h" })}
          ${d.g("grid", 0, 0, sq.map(([x, y]) => `<rect x="${x}" y="${y}" width="96" height="96" fill="none" stroke="#46586a" stroke-width="2.5"/>`).join(""), { c: "h" })}
          <circle cx="320" cy="142" r="11" fill="#2a6f97" stroke="#fff" stroke-width="4"/>
          ${d.g("n1", 320, 206, d.text(0, 0, "tek92e", { size: 18, w: 800 }), { c: "h" })}${d.g("n2", 320, 52, d.text(0, 0, "tek92s", { size: 18, w: 800 }), { c: "h" })}
          ${d.g("shop", 320, 98, `<path d="M0 142" />${small(0, 0, "#2f8f6b")}`, { c: "h" })}
          ${d.g("way", 0, 0, `<path d="M320 130V100" stroke="#2a6f97" stroke-width="4" stroke-dasharray="6 5"/>${d.text(321, 122, "400 m", { size: 17, w: 800, a: "start" })}`, { c: "h" })}
          ${d.g("cart", 224, 282, `<rect x="-24" y="-6" width="48" height="22" rx="4" fill="#c2572b"/><circle cx="-14" cy="20" r="7" fill="#39434f"/><circle cx="14" cy="20" r="7" fill="#39434f"/>${small(0, -8, "#2f8f6b", 0.9)}`, { c: "h slow" })}
          ${d.sign("two", 560, 278, "2 min", { fill: "#fff1cf" })}
          ${d.sign("old", 545, 66, "1 minute old", { fill: "#fff1cf", size: 18 })}
          ${d.g("home", 82, 200, `<circle r="58" fill="#3d6f8e" fill-opacity=".2"/><path d="M-20 -6L0 -24L20 -6Z" fill="#a6583c"/><rect x="-15" y="-6" width="30" height="24" fill="#e9dccb"/>${d.text(0, 44, "100 m", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.then("Before: 6 seconds", "Goal: under 0.1 seconds", 366).replace(/#ffffff1c/g, "#22303c")}`; },
        lines: [
          { say: "Now the world is cut into small squares. Each one has a short name.", do: (s) => s.show("grid", "n1", "n2") },
          { say: "Anushka's shop is four hundred metres away, but in the next square. We find it!", cap: "Anushka's shop is 400 metres away, but in the next square. We find it!", gap: 0.7, do: (s) => s.show("light", "shop", "way") },
          { say: "Sellers who move get their own quick list. If one goes silent, the pin leaves after two minutes.", cap: "Sellers who move get their own quick list. If one goes silent, the pin leaves after 2 minutes.", gap: 0.7, do: (s) => { s.hide("light", "way"); s.show("cart", "two"); s.move("cart", 192, 0); } },
          { say: "From six seconds to less than a tenth of a second.", cap: "From 6 seconds to less than a tenth of a second.", gap: 0.7, do: (s) => { s.hide("cart", "two"); s.show("before", "after"); } },
          { say: "The price: a shop on the map can be a minute old. And homes are never shown exactly.", cap: "The price: a shop on the map can be 1 minute old. And homes are never shown exactly.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("old", "home"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["First small squares,", "then the exact distance."], "Shops stand still, sellers move. Keep two lists.", "Look next door too.", `
          ${d.g("pin", 100, 240, pin, { s: 1.5, c: "slow" })}
          ${d.g("post", 104, 420, `<rect x="-76" y="-52" width="152" height="104" rx="8" fill="#fffdf6" stroke="#46586a" stroke-width="3"/><rect x="-68" y="-44" width="136" height="60" fill="#8fc1ff"/><path d="M-68 16V-2h24v-16h18v10h22v-24h20v20h26v-8h26v36Z" fill="#46586a"/>${d.text(0, 42, "Mumbai", { size: 20, w: 800 })}`, { c: "h slow" })}`),
        lines: [
          { by: "tanvi", say: "First small squares, then the exact distance.", do: (s) => s.show("l1") },
          { by: "sid", say: "Shops stand still, and sellers move. Keep two lists.", cap: "Shops stand still, and sellers move. Keep 2 lists.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "And the pin? It took the train to Mumbai. It sends its love.", gap: 0.9, do: (s) => { s.show("l3", "post"); s.move("pin", -220, 0); s.move("post", 0, -180); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
