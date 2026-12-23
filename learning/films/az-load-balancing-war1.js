/* The film of a war story: the health probe that loved the homepage */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, wall = "", extra = "") => d.talk(d.stall(wall), WHO, { extra: d.kettle() + extra });
  // The plaster cake: about 130 wide, stands on y = 0
  const cake = `<path d="M-74 0H74" stroke="#e8d9b8" stroke-width="9" stroke-linecap="round"/><rect x="-60" y="-52" width="120" height="48" rx="10" fill="#f08bb0"/><rect x="-42" y="-94" width="84" height="44" rx="9" fill="#f7a8c6"/><path d="M-60 -44q10 18 20 0q10 18 20 0q10 18 20 0q10 18 20 0q10 18 20 0q10 18 20 0V-52H-60ZM-42 -86q10 16 21 0q10 16 21 0q10 16 21 0q10 16 21 0V-94H-42Z" fill="#fff3f7"/><circle cy="-108" r="14" fill="#d9303e"/><circle cx="-5" cy="-113" r="4" fill="#fff8"/><path d="M0 -120q4 -16 16 -18" stroke="#4f7a55" stroke-width="3" fill="none"/>`;
  const street = `<rect width="640" height="400" fill="#3b4272"/><rect y="200" width="640" height="200" fill="#5d5478"/><path d="M0 344H640V400H0Z" fill="#776a80"/><circle cx="582" cy="46" r="22" fill="#ffe9b0"/><circle cx="572" cy="40" r="20" fill="#3b4272"/>`;
  const front = (d) => `<rect x="112" y="118" width="416" height="232" fill="#c98f6a"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<path d="M${112 + k * 52} 118h52v18a26 16 0 0 1 -52 0z" fill="${k % 2 ? "#c8614a" : "#f3e2c4"}"/>`).join("")}<rect x="132" y="154" width="236" height="182" rx="8" fill="#ffe3a0" stroke="#7a4b2a" stroke-width="8"/>${d.g("glow", 250, 244, `<ellipse rx="160" ry="126" fill="#ffd27a" opacity=".4"/>`, { c: "h" })}<g transform="translate(250 328) scale(1.3)">${cake}</g><rect x="416" y="166" width="90" height="184" rx="6" fill="#2a2436" stroke="#4a3020" stroke-width="7"/><circle cx="430" cy="264" r="6" fill="#c9a55a"/>`;
  const shop = (d, x, y, label, id) => d.g(id, x, y, `<path d="M-58 -18h116l-10 -22h-96z" fill="#c8614a"/><rect x="-52" y="-18" width="104" height="56" rx="4" fill="#f4e2c0"/>${d.text(0, 18, label, { size: 18, w: 800 })}`, { c: "h" });
  const pour = (d) => d.g("pour", 462, 292, `<g transform="rotate(-38)"><path d="M-22 0Q-28 -30 0 -32Q28 -30 22 0Z" fill="#cfd4da"/><path d="M-21 -12L-40 -26l6 -4L-18 -21Z" fill="#a5acb4"/><path d="M-14 -31Q0 -52 14 -31" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-36 -2Q-44 12 -42 46" stroke="#b9773a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-54 46h24l-3 26h-18z" fill="#ffffffcc"/><path d="M-51 56h18l-2 14h-14z" fill="#a85f2c"/>`, { c: "h" });
  const boxes = { cust: [1, 2, "Customers", "👥"], guide: [2, 2, "Guide", "🧭"], r1: [3.5, 1, "Region 1"], r2: [3.5, 3, "Region 2"] };
  const wires = ["cust>guide", "guide>r1", "guide>r2"];

  const two = (d, id, y, a, b) => d.g(id, 408, y, d.text(0, -5, a, { size: 20, w: 700, fill: "#46586a" }) + d.text(0, 21, b, { size: 20, w: 700, fill: "#46586a" }), { c: "h" });
  window.LabFilm.films["az-load-balancing-war1"] = { title: "The bright window of a closed kitchen", cast: { ...T },
    scenes: [
      { name: "The shop window", draw: (d) => `${street}${front(d)}${d.person("looker", 76, 316, { style: "curly", cloth: "#3d8f8a", skin: "#c58a5a", s: 0.8 })}
          ${d.sign("closed", 461, 214, "Closed", { size: 20, fill: "#fff1cf" })}
          <rect x="80" y="8" width="480" height="104" rx="16" fill="#2a2350ee"/>${d.title("The bright window", "of a closed kitchen", 52)}`,
        lines: [
          { say: "What a beautiful cake! The light is on. But the kitchen is closed.", gap: 0.9, do: (s) => { s.show("glow", "closed"); } },
        ] },
      { name: "The tea stall", draw: (d) => stall(d, `${shop(d, 150, 90, "Region 1", "s1")}${shop(d, 490, 90, "Region 2", "s2")}`, `${d.bubble("plan", 222, 74, "A good plan!", { fill: "#fff1cf" })}${pour(d)}`),
        lines: [
          { by: "raghunandan", say: "It was at an online shop. They had two regions, two homes far away from each other.", do: (s) => { s.show("s1", "s2"); } },
          { by: "raghunandan", say: "If the first one falls, the customers go to the second. A good plan!", gap: 0.8, do: (s) => { s.hide("s1"); s.show("plan", "pour"); s.send([[150, 100], [480, 100]], { t: "go", ms: 1500 }); } },
        ] },
      { name: "Forty minutes", draw: (d) => `${d.room("#4d4668", "#6b5a72", { sky: "#2c3157", extra: `<path d="M70 250V110" stroke="#4a3020" stroke-width="6"/><path d="M44 112L56 68H84L96 112Z" fill="#ffd98a"/><circle cx="70" cy="120" r="56" fill="#ffd98a" opacity=".18"/>` })}
          <rect x="70" y="196" width="220" height="130" rx="28" fill="#8a4a5c"/>${d.person("cust", 180, 276, { style: "long", cloth: "#d9a92f", skin: "#c58a5a", s: 1.1 })}<rect x="54" y="306" width="252" height="70" rx="24" fill="#a85f70"/>
          ${d.g("phone", 474, 210, d.phone("ph", 0, 0, `${d.text(0, -52, "Shop", { size: 18, w: 800 })}<g transform="translate(0 6) scale(.42)">${cake}</g><rect x="-34" y="28" width="68" height="28" rx="8" fill="#35c46a"/>${d.text(0, 48, "Buy", { size: 17, w: 800, fill: "#fff" })}${d.g("no", 0, -2, `<rect x="-44" y="-22" width="88" height="44" rx="8" fill="#fff1cf" stroke="#c0392b" stroke-width="3"/>${d.text(0, 7, "Not now", { size: 17, w: 800, fill: "#a3302a" })}`, { c: "h" })}`, { s: 1.55 }))}
          ${d.g("finger", 540, 300, `<path d="M70 80L8 6Q-2 -8 8 -8L22 0L84 50Z" fill="#c58a5a"/>`, { c: "h slow" })}
          ${d.num("min", 322, 82, "40", "minutes")}${d.g("two", 324, 204, `<path d="M-46 -18h92l-8 -18h-76z" fill="#c8614a"/><rect x="-42" y="-18" width="84" height="46" rx="4" fill="#f4e2c0"/>${d.text(0, 12, "Region 2", { size: 17, w: 800 })}${d.text(18, -46, "Zzz", { size: 24, w: 800, fill: "#cfd8ff" })}`, { c: "h" })}`,
        lines: [
          { say: "One day, customers saw the homepage. But they couldn't do anything.", gap: 0.6, do: (s) => { s.show("finger"); s.move("finger", -36, -26); s.show("no"); } },
          { say: "For forty minutes! And the second region was healthy, and had nothing to do.", cap: "For 40 minutes! And the second region was healthy, and had nothing to do.", gap: 0.9, do: (s) => { s.hide("finger"); s.show("min", "two"); } },
        ] },
      { name: "How it works", draw: (d) => d.system(boxes, wires, `${d.sign("tm", 244, 214, "Traffic Manager", { c: "", size: 18 })}${d.bubble("ask", 300, 62, "Are you well?", { fill: "#fff1cf" })}${d.bubble("yes", 578, 122, "Yes!")}${d.sign("why", 150, 320, "Why no shop?", { size: 24, fill: "#ffd54a" })}`),
        lines: [
          { say: "A guide shows customers the way. It sends a probe, a small question: are you well?", gap: 0.7, do: (s) => { s.show("ask"); s.go("guide", "r1", { t: "Are you well?", wait: 600 }); } },
          { say: "Region one always said yes. So why could nobody use the shop?", cap: "Region 1 always said yes. So why could nobody use the shop?", gap: 0.9, do: (s) => { s.show("yes", "why"); s.go("r1", "guide", { t: "Yes!", fill: "#a9ecc4" }); } },
        ] },
      { name: "The cake", draw: (d) => stall(d, "", `${d.g("bub", 486, 122, `<path d="M-62 -54Q-70 -66 -50 -66H50Q70 -66 62 -48V26Q64 42 44 42H6L18 60L-16 42H-46Q-66 42 -60 24Z" fill="#fffdf6" stroke="#0002"/><g transform="translate(0 32) scale(.66)">${cake}</g>`, { c: "h" })}
          ${d.sign("tea", 540, 112, "Hot tea", { size: 24, fill: "#fff1cf" })}
          ${d.g("steam", 556, 282, `<path d="M-10 0q-12 -14 0 -28t0 -28M14 -2q-12 -14 0 -28t0 -28" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85"/>`, { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Maybe the guide didn't ask often enough?", gap: 0.8, do: (s) => { s.look("jyotsna", 1.35); } },
          { by: "phoolchand", say: "My neighbour has a cake in his window. It looks fresh every day. It's made of plaster!", gap: 0.8, do: (s) => { s.show("bub"); s.cam(470, 190, 1.3); } },
          { by: "phoolchand", say: "Is my tea ready? Do you look at my sign, or at my kettle?", gap: 0.8, do: (s) => { s.hide("bub"); s.show("tea", "steam"); s.cam(500, 220, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => `${street}${front(d)}<rect width="640" height="400" fill="#10152c44"/>${d.sign("state", 320, 76, ["Homepage: OK.", "Shop: not OK."], { size: 32, fill: "#fff1cf", c: "" })}`,
        lines: [
          { say: "Now you. The probe says yes, and the customers can't use the shop. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Ask the homepage more often" }, { l: "B", t: "Ask the part that works" }, { l: "C", t: "Look at the homepage every morning" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then you hear the same friendly yes, only more often. B is better: ask the part that does the work.",
            B: "Yes! Ask the machine: can you really answer the customers' requests? Don't ask the picture in the window.",
            C: "A person sees a nice bright page too. And the trouble can come at noon. B is better: ask the part that does the work." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#3b4272"/><path d="M30 96L320 26L610 96Z" fill="#c8614a"/><rect x="50" y="96" width="270" height="264" fill="#ffe3a0"/><rect x="320" y="96" width="270" height="264" fill="#3d3650"/><path d="M320 96V360" stroke="#7a4b2a" stroke-width="12"/><rect x="50" y="96" width="540" height="264" fill="none" stroke="#7a4b2a" stroke-width="9"/>
          <rect x="100" y="300" width="170" height="14" fill="#a5642f"/><g transform="translate(185 300) scale(1.15)">${cake}</g>
          ${d.person("baker", 500, 236, { style: "short", cloth: "#eef1f5", trim: "#9aa6b3", skin: "#a96b3d", moustache: "#2a211d", s: 0.95, c: "h" })}<path d="M350 292H570" stroke="#8a5a35" stroke-width="16"/><path d="M372 298V360M548 298V360" stroke="#6b4329" stroke-width="11"/>
          ${d.sign("home", 185, 130, "Homepage", { size: 24, fill: "#fff" })}${d.sign("db", 400, 250, "Database", { size: 22, fill: "#dfe8f5" })}${d.bubble("not", 420, 140, "Not now", { fill: "#ffe1c4" })}
          ${d.rule("The probe asked the window.", "It should ask the kitchen.")}`,
        lines: [
          { say: "Here's the cause. The homepage was a finished page, like the plaster cake. It needs no kitchen.", do: (s) => { s.cam(200, 220, 1.35); s.show("home"); } },
          { say: "Behind it, the database was changing over. The part that serves the customers said: not now.", gap: 0.7, do: (s) => { s.hide("home"); s.cam(440, 220, 1.35); s.show("baker", "db", "not"); } },
          { say: "The probe asked the window. It should ask the kitchen.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ ...boxes, person: [2, 4, "Person", "🧑", { c: "h" }] }, wires,
          `${d.sign("tm", 244, 214, "Traffic Manager", { c: "", size: 18 })}
          ${d.g("door", 364, 84, `<rect x="-20" y="-30" width="40" height="60" rx="5" fill="#c48d4c" stroke="#fff1cf" stroke-width="3"/><circle cx="10" cy="2" r="4" fill="#ffd54a"/>${d.text(0, -40, "Ready?", { size: 18, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("path", 190, 72, "/healthz/ready", { size: 18, fill: "#d6f5e0" })}
          ${d.g("alarm", 0, 0, `<path d="M545 92Q622 190 578 286Q520 362 298 336" stroke="#ffc4b8" stroke-width="4" stroke-dasharray="9 7" fill="none"/><text x="342" y="304" font-size="34" text-anchor="middle">🔔</text>${d.text(400, 300, "Alarm", { size: 20, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}`),
        lines: [
          { say: "Now there's a special page for the probe. It says yes only if the machine can do real work.", gap: 0.7, do: (s) => { s.show("door", "path"); s.send([[244, 158], [364, 84]], { t: "Ready?", fill: "#c9f2d6", ms: 1400, wait: 500 }); } },
          { say: "And when customers see too many errors, an alarm calls a person.", gap: 0.8, do: (s) => { s.show("person", "alarm"); s.send([[472, 70], [592, 180], [560, 300], [430, 345], [244, 334]], { t: "errors", fill: "#ffc4b8", ms: 900 }); } },
        ] },
      { name: "Told at the tea stall", draw: (d) => d.lesson("Told at the tea stall", "A probe is a promise.", "", "And never bite the cake in the window.", `<path d="M104 286V316M70 318H138" stroke="#8a5a35" stroke-width="10" stroke-linecap="round"/><g transform="translate(104 286)">${cake}</g>
          ${d.g("chip", 62, 250, `<path d="M-9 -8L9 -4L4 10L-10 6Z" fill="#f4f1ea" stroke="#9aa0a8" stroke-width="2"/>`, { c: "slow" })}
          ${d.g("spoon", 182, 186, `<path d="M0 0L-36 30" stroke="#8c96a2" stroke-width="7" stroke-linecap="round"/><ellipse cx="-40" cy="34" rx="12" ry="8" fill="#c9ced6" stroke="#8c96a2" stroke-width="2" transform="rotate(-40 -40 34)"/>`, { c: "h slow" })}
          ${d.sign("tock", 112, 118, "Tock!", { size: 28, fill: "#ffd54a" })}`) + two(d, "l2b", 206, "First write down what healthy means.", "Then build the question."),
        lines: [
          { by: "raghunandan", say: "A probe is a promise.", gap: 0.6, do: (s) => { s.show("l1"); s.move("chip", -8, 62); } },
          { say: "First write down what healthy means. Then build the question.", gap: 0.6, do: (s) => s.show("l2b") },
          { by: "phoolchand", say: "And never bite the cake in the window.", gap: 0.8, do: (s) => { s.show("l3", "spoon", "tock"); s.move("spoon", -6, 5); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.hide("spoon", "tock"); s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
