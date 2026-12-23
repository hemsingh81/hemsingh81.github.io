/* War story film: the cook with folded arms */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const SKIN = ["#b97a4b", "#a96b3d", "#c58a5a", "#bd8050"];
  const folded = (k) => `<path d="M-52 16Q-52 52 -20 46L26 32M52 16Q52 54 20 50L-26 34" stroke="#c9c3b6" stroke-width="21" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-52 16Q-52 52 -20 46L26 32M52 16Q52 54 20 50L-26 34" stroke="#f4f1ea" stroke-width="15" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="29" cy="31" r="10" fill="${SKIN[k % 4]}"/><circle cx="-29" cy="33" r="10" fill="${SKIN[k % 4]}"/>`;
  const face = (d, k) => d.person("", 0, 0, { style: ["short", "bob", "curly", "side"][k % 4], cloth: "#f4f1ea", trim: "#c9c3b6", skin: SKIN[k % 4], moustache: k % 4 === 0 || k % 4 === 3 ? "#241a18" : "" });
  const cap = `<path d="M-28 -96V-116C-48 -122 -40 -150 -18 -140C-12 -160 16 -160 20 -140C42 -150 50 -120 28 -116V-96Q0 -104 -28 -96Z" fill="#fff" stroke="#c9c3b6" stroke-width="2.5"/>`;
  const cook = (d, id, x, y, s, k = 0, c = "") => d.g(id, x, y, face(d, k) + cap + d.g(id + "f", 0, 0, folded(k)), { s, c });
  const pot = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-34 -36H34L29 6Q0 14 -29 6Z" fill="#b9bfc6"/><path d="M-34 -36H-14L-15 8L-29 6Z" fill="#dfe4e8"/><path d="M-34 -28h-14M34 -28h14" stroke="#5a4030" stroke-width="7" stroke-linecap="round"/><ellipse cy="-36" rx="34" ry="7" fill="#fffdf3" stroke="#8d949c" stroke-width="3"/><path d="M-10 -50q-8 -9 0 -18M10 -48q-8 -9 0 -18" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`, { s });
  const guest = (d, x, y, k, s = 0.5) => d.person("", x, y, { style: ["long", "side", "knot", "curly"][k % 4], cloth: ["#7d5a94", "#3d6f8e", "#a6583c", "#4f7a55"][k % 4], skin: SKIN[(k + 1) % 4], s });
  const kitchen = (d, wall = "#f1e1c6", floor = "#d3b58c", sky = "") => `${d.room(wall, floor, { sky })}<path d="M0 40H640" stroke="#8a5a35" stroke-width="6"/>${[56, 100].map((x) => `<path d="M${x} 40v14" stroke="#8a5a35" stroke-width="4"/><circle cx="${x}" cy="68" r="16" fill="#6b7480"/>`).join("")}`;
  const hall = (d) => `<g transform="translate(528 214)"><rect x="-92" y="-78" width="184" height="156" rx="10" fill="#c98a5a" stroke="#7a4b2a" stroke-width="7"/>${guest(d, -46, 4, 0, 0.45)}${guest(d, 46, 4, 1, 0.45)}${[-46, 46].map((x) => `<rect x="${x - 36}" y="32" width="72" height="12" rx="4" fill="#fffaf0"/><ellipse cx="${x}" cy="34" rx="17" ry="5" fill="#dfe4e8" stroke="#8793a0" stroke-width="2"/><path d="M${x} 44v28" stroke="#7a4b2a" stroke-width="7"/>`).join("")}</g>`;
  const circle = (x, y, r, col) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#0002" stroke-width="7"/><path d="M${x} ${y - r}A${r} ${r} 0 1 1 ${x - r} ${y}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`;
  const sys = (d, extra) => d.system({ req: [1, 1.7, "Requests", "📨"], work: [2.5, 1.7, "", "", { w: 196, h: 128, fill: "#fdf3df" }], sto: [4, 1.7, "Storage", "🗄️"], cpu: [2.5, 4, "CPU", "⚙️"] }, ["req>work", "work>sto", "work>cpu"],
    d.text(320, 92, "Workers", { size: 21, w: 800 }) + extra);
  const small = (d, open = false) => [0, 1, 2].map((k) => { const x = 260 + k * 60; return d.g("k" + k, x, 168, face(d, k) + cap + d.g("fold" + k, 0, 0, folded(k)) + (open ? d.g("open" + k, 0, 0, `<path d="M-50 20L-70 -20M50 20L70 -20" stroke="#8d8579" stroke-width="28" stroke-linecap="round"/><path d="M-50 20L-70 -20M50 20L70 -20" stroke="#f4f1ea" stroke-width="18" stroke-linecap="round"/><circle cx="-71" cy="-24" r="10" fill="${SKIN[k]}"/><circle cx="71" cy="-24" r="10" fill="${SKIN[k]}"/>`, { c: "h" }) : ""), { s: 0.38 }); }).join("");
  const queue = (d) => [0, 1, 2, 3, 4].map((k) => d.g("w" + k, 46 + (k % 3) * 46, 248 + Math.floor(k / 3) * 56, `<rect x="-19" y="-13" width="38" height="27" rx="4" fill="#dfe8f5"/><path d="M-19 -11L0 4L19 -11" stroke="#5b6b7c" stroke-width="2.5" fill="none"/>`)).join("");

  window.LabFilm.films["sre-pillars-war2"] = { title: "The cook with the folded arms", cast: { ...T },
    scenes: [
      { name: "The kitchen", draw: (d) => `${kitchen(d).replace("M0 40H640", "M0 0H0")}${hall(d)}
          ${cook(d, "c", 220, 292, 1.2)}
          <rect y="354" width="640" height="46" fill="#8d6748"/><rect y="354" width="640" height="8" fill="#fff4"/>
          ${pot(d, "p", 390, 386, 1.3)}
          ${d.bubble("h", 512, 112, "We're hungry!", { fill: "#fff1cf", c: "" })}
          ${d.title("The cook", "with the folded arms", 46).replace('fill="#fff"', 'fill="#5a2f14"').replace('fill="#ffd54a"', 'fill="#b8431f"')}`,
        lines: [ { say: "The guests are hungry. And the cook just stands there, with folded arms. Why?", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), WHO, { extra: d.g("pour", 0, 0, `<path d="M518 254Q510 280 511 344" stroke="#c8853f" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" }) + d.g("glass", 500, 340, `<path d="M0 0h22l-3 25h-16z" fill="#fff"/><path d="M2 5h18l-1 12H3z" fill="#a85f2c"/>`) + d.kettle() + d.num("n", 160, 76, "30", "seconds") }),
        lines: [
          { by: "raghunandan", say: "This happens to many teams. A service becomes slow. An answer needs thirty seconds.", cap: "This happens to many teams. A service becomes slow. An answer needs 30 seconds.", gap: 0.5, do: (s) => { s.cam(200, 180, 1.25); s.show("n"); } },
          { by: "phoolchand", say: "Thirty seconds? I pour tea for the whole queue!", cap: "30 seconds? I pour tea for the whole queue!", gap: 0.8, do: (s) => { s.hide("n"); s.cam(470, 240, 1.45); s.move("kettle", -46, -60); s.show("pour"); } },
        ] },
      { name: "The green lamp", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${d.g("scr", 184, 150, `<rect x="-120" y="-90" width="240" height="180" rx="12" fill="#20303f" stroke="#8793a0" stroke-width="5"/>${d.text(-22, -46, "CPU", { size: 34, w: 800, fill: "#fff" })}<circle cx="58" cy="-58" r="17" fill="#35c46a"/><rect x="-90" y="-16" width="180" height="34" rx="8" fill="#ffffff22"/>${d.g("full", 0, 0, `<rect x="-90" y="-16" width="126" height="34" rx="8" fill="#8fc1ff"/>`)}${d.g("low", 0, 0, `<rect x="-90" y="-16" width="24" height="34" rx="8" fill="#8fc1ff"/>`, { c: "h" })}${d.text(0, 62, "calculating", { size: 20, fill: "#cfe0f2" })}`)}
          ${d.phone("ph", 452, 196, circle(0, -6, 24, "#3b6ea5") + d.text(0, 48, "Loading", { size: 17 }))}
          <g transform="translate(580 330)"><path d="M-26 0h52l-8 44h-36z" fill="#a6583c"/><path d="M0 0C-40 -20 -38 -66 -34 -70C-8 -56 -2 -30 0 0C2 -40 18 -70 38 -74C40 -40 20 -14 0 0Z" fill="#4f7a55"/></g>
          ${[0, 1, 2].map((k) => d.g("s" + k, 90 + k * 94, 320, `<rect x="-36" y="-34" width="72" height="68" rx="8" fill="#46586a"/><path d="M-24 -18h48M-24 -2h48" stroke="#2c3947" stroke-width="5"/><circle cx="-20" cy="18" r="6" fill="#35c46a"/>`, { c: "h" })).join("")}
          ${d.sign("still", 452, 342, "Still 30 seconds", { fill: "#ffd1c4", size: 24 })}`,
        lines: [
          { say: "Users look at a circle that turns, and turns.", gap: 0.4, do: (s) => s.cam(452, 200, 1.15) },
          { say: "But the CPU, the part that calculates, has less and less to do.", gap: 0.5, do: (s) => { s.cam(184, 160, 1.3); s.hide("full"); s.show("low"); } },
          { say: "So the team adds more servers. And nothing gets better.", gap: 0.8, do: (s) => { s.cam(); s.show("s0", "s1", "s2", "still"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${small(d)}${queue(d).replace(/class=""/g, 'class="h"')}${d.lamp("green", 410, 334)}${d.g("zz", 462, 326, d.text(0, 0, "Zzz", { size: 30, w: 800, fill: "#fff" }), { c: "h" })}`).replace('data-id="green"', 'data-id="green" opacity="1"'),
        lines: [
          { say: "Every request gets a worker, called a thread. Often the worker needs something from another place, and asks for it.", gap: 0.4, do: (s) => { s.go("req", "work", { t: "request" }); s.go("work", "sto", { t: "please", fill: "#c9f2d6", wait: 2400 }); } },
          { say: "Many requests are waiting. So why is the CPU nearly asleep?", gap: 1, do: (s) => { s.show("w0", "w1", "w2", "w3", "w4", "zz"); } },
        ] },
      { name: "The question", draw: (d) => d.talk(d.stall(), WHO, { extra: d.kettle() + d.g("row", 320, 100, `<rect x="-178" y="-72" width="356" height="108" rx="16" fill="#fdf3df" stroke="#ffd54a" stroke-width="5"/>${[0, 1, 2, 3].map((k) => cook(d, "r" + k, -126 + k * 84, 0, 0.44, k)).join("")}`, { c: "h" }) + d.bubble("milk", 320, 108, "They look at the milk!", { fill: "#fff1cf" }) }),
        lines: [
          { by: "jyotsna", say: "They need more cooks!", gap: 0.5, do: (s) => s.cam(320, 190, 1.35) },
          { by: "raghunandan", say: "They got more cooks. Soon the new ones stood there too.", gap: 0.7, do: (s) => { s.cam(280, 160, 1.15); s.show("row"); } },
          { by: "phoolchand", say: "When my milk gets warm, I serve the next guest. What do your cooks do?", gap: 0.8, do: (s) => { s.hide("row"); s.cam(470, 220, 1.4); s.move("kettle", -46, -34); } },
          { by: "jyotsna", say: "They look at the milk!", gap: 0.8, do: (s) => { s.show("milk"); s.cam(320, 180, 1.25); } },
        ] },
      { name: "You decide", draw: (d) => `${kitchen(d, "#4d4a6e", "#373453", "#2b3160")}${cook(d, "c", 320, 272, 1.15)}<rect y="326" width="640" height="74" fill="#6b4c38"/>${pot(d, "p", 450, 374, 1.1)}
          ${d.sign("q", 320, 76, ["CPU: green.", "Answer: 30 seconds."], { size: 30, c: "" })}`,
        lines: [
          { say: "Now you. The CPU has time, but the users wait. What do you do?", gap: 0.2, ask: [ { l: "A", t: "Add even more servers" }, { l: "B", t: "Buy a faster CPU" }, { l: "C", t: "Don't stand still while waiting" } ] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The new servers work in the same way. Soon their workers stand still too. C is better: let a worker do other work while it waits.",
            B: "The CPU has almost nothing to do. A faster one would only wait faster. C is better: let a worker do other work while it waits.",
            C: "Good choice! A worker asks for the milk, and then serves the next guest." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d)}
          <rect x="478" y="118" width="150" height="208" rx="8" fill="#7a4b2a"/><rect x="488" y="128" width="130" height="198" fill="#f2c99a"/>${[3, 2, 1, 0].map((k) => guest(d, 506 + k * 32, 270 - (k % 2) * 26, k, 0.56)).join("")}
          ${[0, 1, 2, 3].map((k) => cook(d, "c" + k, 70 + k * 112, 272, 0.78, k)).join("")}
          <rect y="326" width="640" height="74" fill="#8d6748"/><rect y="326" width="640" height="8" fill="#fff4"/>
          ${[0, 1, 2, 3].map((k) => pot(d, "p" + k, 70 + k * 112, 370, 0.9)).join("")}
          ${d.sign("free", 532, 92, "No free cook", { fill: "#ffd1c4", size: 21 })}
          ${d.g("cpu", 238, 92, `<rect x="-62" y="-26" width="124" height="52" rx="12" fill="#fffdf6"/><circle cx="-32" r="13" fill="#35c46a"/>${d.text(20, 9, "CPU", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.rule("Slow answers and a quiet CPU?", "Then the work is waiting.")}`,
        lines: [
          { say: "Each worker asked for something, and stood still until it came.", gap: 0.4, do: (s) => s.cam(150, 280, 1.7) },
          { say: "Soon all of them were waiting. Nobody was free for the next guest.", gap: 0.6, do: (s) => { s.cam(); s.show("free"); } },
          { say: "And waiting is no work for the CPU. So its lamp stayed green.", gap: 0.6, do: (s) => { s.show("cpu"); s.cam(320, 180, 1.05); } },
          { say: "Slow answers and a quiet CPU? Then the work is waiting.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => sys(d, `${small(d, true)}${queue(d)}${d.sign("io", 196, 272, "async I/O", { fill: "#c9f2d6", size: 18 })}${d.sign("few", 92, 212, "Waiting: few", { size: 21 })}${d.sign("price", 472, 266, "The price: change the code", { fill: "#ffe0c2", size: 19 })}`),
        lines: [
          { say: "Now a worker asks, and takes the next request. When the answer comes, a free worker goes on. That's called async.", gap: 0.5, do: (s) => { s.show("io"); s.go("work", "sto", { t: "please", fill: "#c9f2d6" }); s.go("req", "work", { t: "request" }); [0, 1, 2].forEach((k) => { s.hide("fold" + k); s.show("open" + k); }); s.hide("w2", "w3", "w4"); } },
          { say: "And the team counts how many requests wait for a worker. The price: the code must change.", gap: 0.8, do: (s) => { s.hide("w0", "w1"); s.show("few", "price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["A green lamp can mean:", "everybody is waiting."], "Find out what they wait for.", "Don't stand still while you wait.", `
          <rect x="20" y="96" width="92" height="76" rx="8" fill="#c98a5a" stroke="#7a4b2a" stroke-width="6"/>${guest(d, 66, 146, 0, 0.42)}
          ${d.g("c", 108, 272, face(d, 0) + cap, { s: 0.85 })}
          <g stroke="#f4f1ea" stroke-width="15" fill="none" stroke-linecap="round"><path d="M68 286Q40 300 50 262M148 286Q176 300 172 270"/></g>
          <ellipse cx="166" cy="258" rx="24" ry="9" fill="#3a3a46"/><path d="M184 254l8 -14" stroke="#3a3a46" stroke-width="7"/><circle cx="172" cy="268" r="9" fill="#b97a4b"/>
          ${d.g("plate", 50, 252, `<ellipse rx="30" ry="9" fill="#fff" stroke="#8793a0" stroke-width="2.5"/><path d="M-16 -2Q0 -26 16 -2Z" fill="#ffb13d"/><circle cy="10" r="9" fill="#b97a4b"/>`)}`),
        lines: [
          { by: "raghunandan", say: "A green lamp can mean: everybody is waiting.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Find out what they wait for. And don't stand still while you wait.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "Folded arms never made any tea!", gap: 0.8, do: (s) => { s.move("plate", 14, -92); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
