/* War story film: the readiness probe that stopped checkout. The slow samosa neighbour. */
(() => {
  const T = window.LabFilm.team, P = ["raghunandan", "jyotsna", "phoolchand"];
  const street = (sky = "#bfe0f2", low = "#f6d9a8", road = "#8d8a86") => `<rect width="640" height="400" fill="${sky}"/><rect y="150" width="640" height="120" fill="${low}"/><rect y="330" width="640" height="70" fill="${road}"/><path d="M0 364h60M120 364h60M240 364h60M360 364h60M480 364h60M600 364h40" stroke="#fff8" stroke-width="5"/>`;
  const loaf = (x, y) => `<path d="M${x - 24} ${y}Q${x - 28} ${y - 26} ${x} ${y - 26}Q${x + 28} ${y - 26} ${x + 24} ${y}Z" fill="#d99a4e" stroke="#8a5a25" stroke-width="2.5"/><path d="M${x - 10} ${y - 20}l8 9M${x + 4} ${y - 22}l8 9" stroke="#8a5a25" stroke-width="3" stroke-linecap="round"/>`;
  const awning = (w, col) => Array.from({ length: 6 }, (_, k) => `<path d="M${-w / 2 + k * w / 6} -92h${w / 6}v18a${w / 12} 10 0 0 1 ${-w / 6} 0z" fill="${k % 2 ? "#fff3df" : col}"/>`).join("");
  // A bread shop, 260 wide; its foot is at y = 90
  const bakery = (d) => `<rect x="-130" y="-120" width="260" height="210" rx="6" fill="#e8b27a"/><rect x="-118" y="-60" width="236" height="96" rx="5" fill="#fff0c9" stroke="#7a4b2a" stroke-width="5"/><path d="M-112 -12H112M-112 30H112" stroke="#7a4b2a" stroke-width="5"/>${[-84, -28, 28, 84].map((x) => loaf(x, -15) + loaf(x, 27)).join("")}${awning(260, "#c8614a")}<rect x="-44" y="36" width="88" height="54" fill="#7a4b2a"/>`;
  const snail = `<path d="M-30 14Q-6 8 22 14Q30 0 34 -6" stroke="#b7c97a" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="-4" cy="-2" r="17" fill="#c98a4a" stroke="#6b4329" stroke-width="3"/><path d="M-4 -2a8 8 0 1 1 8 8" stroke="#6b4329" stroke-width="3" fill="none"/><path d="M32 -6l-2 -14M36 -5l7 -12" stroke="#6b8a3a" stroke-width="3" stroke-linecap="round"/>`;
  // The neighbour's small shop with a snail on the sign, 170 wide
  const neighbour = (d, label = "") => `<rect x="-85" y="-100" width="170" height="190" rx="6" fill="#9fb8a0"/>${awning(170, "#4f7a55")}<rect x="-62" y="-160" width="124" height="60" rx="10" fill="#fffaf0" stroke="#4f7a55" stroke-width="4"/>${d.g("snail", 0, -132, snail, { c: "slow" })}<rect x="-30" y="0" width="60" height="90" fill="#4f7a55"/>${label ? `<rect x="-78" y="-56" width="156" height="36" rx="8" fill="#fffaf0"/>${d.text(0, -31, label, { size: 20, w: 800 })}` : ""}`;
  const small = (d, k, x) => d.g("shop" + k, x, 250, `<rect x="-52" y="-70" width="104" height="150" rx="6" fill="#e8b27a"/><path d="M-56 -70L0 -106L56 -70Z" fill="#c8614a"/><rect x="-18" y="26" width="36" height="54" fill="#7a4b2a"/>${loaf(0, 16)}${d.text(0, -40, "Checkout", { size: 19, w: 800 })}`);
  const samosa = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-30 6L0 -32L30 6Q0 16 -30 6Z" fill="#d9a24a" stroke="#8a5a25" stroke-width="3" stroke-linejoin="round"/><path d="M-10 -8l6 4M8 -4l5 -3M0 -18l3 4" stroke="#8a5a25" stroke-width="3" stroke-linecap="round"/></g>`;
  const glass = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-15 -36h30l-4 40h-22Z" fill="#fff" stroke="#8793a0" stroke-width="2"/><path d="M-13 -22h26l-3 24h-20Z" fill="#a85f2c"/></g>`;
  const stall = (d, extra) => d.talk(d.stall(), P, { extra: d.kettle() + extra });
  const pod = (d, id, y, x, label) => d.node(id, x, y, label, { w: 92, h: 46 });
  const flow = (d, x, more = "") => `<rect x="${x - 60}" y="96" width="120" height="212" rx="16" fill="#ffffff12" stroke="#ffd54a" stroke-width="3" stroke-dasharray="9 7"/>${d.text(x, 330, "Checkout pods", { size: 18, w: 700, fill: "#ffd54a" })}${d.node("probe", x, 48, "Probe", { w: 110, fill: "#ffd54a" })}${d.wire("w3", x, 77, x, 96)}${d.wire("w1", 138, 205, 156, 205)}${d.wire("w2", 270, 205, x - 62, 205)}${d.node("cust", 76, 205, "Customers", { w: 124 })}${d.node("svc", 213, 205, "Service", { w: 112 })}${pod(d, "p1", 138, x, "Pod 1")}${pod(d, "p2", 205, x, "Pod 2")}${pod(d, "p3", 272, x, "Pod 3")}${more}`;

  window.LabFilm.films["k8s-pod-lifecycle-war1"] = { title: "The shop that closed for a slow neighbour", cast: { ...T },
    scenes: [
      { name: "The closed shop", draw: (d) => `${street("#8fc0e8")}${d.g("bk", 190, 240, bakery(d))}${d.g("nb", 500, 256, neighbour(d), { s: 0.82 })}
          ${d.sign("closed", 190, 302, "Closed", { c: "", fill: "#fffaf0", ink: "#b23a1c", size: 30 })}
          ${d.title("The shop that closed", "for a slow neighbour", 48)}`,
        lines: [ { say: "Fresh bread, friendly people, and a closed door. Only because the neighbour is slow!", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, `${d.sign("check", 320, 358, ["Check what", "you need"], { size: 20 })}
          ${d.g("sugar", 478, 366, `<path d="M-26 -40Q-34 -20 -30 12H30Q34 -20 26 -40Z" fill="#ffffffcc" stroke="#8793a0" stroke-width="3"/><path d="M-29 -18H29L30 10H-30Z" fill="#fff"/><rect x="-28" y="-54" width="56" height="15" rx="5" fill="#c8614a"/>${d.text(0, 3, "Sugar", { size: 16, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at an online shop, one afternoon.", do: (s) => s.look("raghunandan", 1.3) },
          { by: "raghunandan", say: "The team had read a good rule. They followed it exactly.", gap: 0.5, do: (s) => { s.cam(280, 260, 1.2); s.show("check"); } },
          { by: "phoolchand", say: "Rules are like sugar. You can take too much.", gap: 0.8, do: (s) => { s.hide("check"); s.show("sugar"); s.cam(470, 270, 1.35); } },
        ] },
      { name: "Nobody can pay", draw: (d) => `${d.room("#e6e0d2", "#c9bba0", { extra: `<g transform="translate(84 330)"><path d="M-28 0h56l-8 46h-40Z" fill="#b9543f"/><path d="M0 0C-40 -20 -40 -60 -20 -70C-4 -54 0 -30 0 0C0 -40 8 -74 30 -84C46 -60 30 -20 0 0Z" fill="#4f8a5b"/></g>` })}
          ${d.phone("ph", 320, 204, `<path d="M-24 -44h48l-6 30h-36Z" fill="#e0a93a"/><path d="M-14 -44Q0 -66 14 -44" stroke="#7a4b2a" stroke-width="4" fill="none"/><rect x="-36" y="26" width="72" height="30" rx="9" fill="#2f8f6b"/>${d.text(0, 48, "Pay", { size: 20, w: 800, fill: "#fff" })}<g data-id="err" class="h"><rect x="-44" y="-62" width="88" height="74" rx="8" fill="#ffe0d6"/>${d.text(0, -34, "No", { size: 17, w: 800, fill: "#b23a1c" })}${d.text(0, -10, "connection", { size: 15, w: 800, fill: "#b23a1c" })}</g>`, { s: 1.75 })}
          ${d.g("finger", 372, 322, `<path d="M-30 -20Q-42 -34 -30 -40Q-22 -42 -8 -26L40 4Q58 30 44 78H8Q-4 46 -6 12Z" fill="#b97a4b" stroke="#7a4b2a" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("pay", 112, 150, ["Payments", "OK"], { fill: "#dff5e3", size: 24 })}${d.sign("run", 528, 196, ["Checkout", "running"], { fill: "#dff5e3", size: 24 })}`,
        lines: [
          { say: "Customers want to pay. They only get a connection error.", gap: 0.6, do: (s) => { s.show("finger"); s.move("finger", -30, -22); s.show("err"); } },
          { say: "But payments work. And the checkout programs are running!", gap: 0.8, do: (s) => { s.hide("finger"); s.show("pay", "run"); } },
        ] },
      { name: "How customers get in", draw: (d) => `${d.grid()}${flow(d, 440)}${d.sign("q", 213, 128, "?", { fill: "#ffd54a", size: 40 })}`,
        lines: [
          { say: "A pod is one running copy of a program. The checkout has several.", gap: 0.4, do: (s) => { ["p1", "p2", "p3"].forEach((p) => s.on(p, "hot")); } },
          { say: "A readiness probe asks each pod a small question: are you ready?", gap: 0.6, do: (s) => { s.cam(); ["p1", "p2", "p3"].forEach((p) => s.off(p, "hot")); [138, 205, 272].forEach((y, k) => s.send([[440, 48], [440, y]], { t: "ready?", wait: k * 500, ms: 1100 })); s.on("probe", "hot"); } },
          { say: "Only pods that say yes get customers. So why does nobody get in?", gap: 1, do: (s) => { s.off("probe", "hot"); s.show("q"); [0, 700].forEach((w) => s.send([[76, 205], [213, 205]], { t: "●", fill: "#8fc1ff", wait: w, stop: true })); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.g("status", 320, 356, `<rect x="-78" y="-40" width="156" height="78" rx="10" fill="#fff" stroke="#8793a0" stroke-width="2"/>${d.text(-22, -12, "Status", { size: 20, w: 800 })}${d.wallClock(50, -10, 3, 0, 0.6)}${d.text(0, 26, "3 seconds", { size: 20, w: 800, fill: "#b23a1c" })}`, { c: "h" })}
          ${d.g("plate", 476, 362, `<ellipse cy="10" rx="52" ry="13" fill="#e9eef0" stroke="#8793a0" stroke-width="2"/>${samosa(0, 0)}`, { c: "h" })}
          ${d.g("glass", 372, 366, glass(0, 0, 1.2), { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Then the payment company was down!", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "raghunandan", say: "No. Only its status page was slow. It took three seconds.", cap: "No. Only its status page was slow. It took 3 seconds.", gap: 0.5, do: (s) => { s.cam(200, 260, 1.35); s.show("status"); } },
          { by: "phoolchand", say: "The samosa man next door is slow too. Should I close my stall?", gap: 0.8, do: (s) => { s.hide("status"); s.show("plate"); s.cam(470, 260, 1.35); } },
          { by: "jyotsna", say: "No! You still have tea.", gap: 0.8, do: (s) => { s.look("jyotsna", 1.3); s.show("glass"); s.move("glass", 14, -62); } },
        ] },
      { name: "You decide", draw: (d) => `${street("#2e3358", "#4a4468", "#34364a")}<g opacity=".55">${d.g("bk", 190, 240, bakery(d))}${d.g("nb", 500, 240, neighbour(d))}</g>
          ${d.sign("ready", 320, 100, "Are you ready?", { c: "", size: 36, fill: "#fffaf0" })}`,
        lines: [
          { say: "Now you. The checkout needs a payment partner. What should the probe ask each pod?", gap: 0.2, ask: [
            { l: "A", t: "Is the partner's status page fine?" }, { l: "B", t: "Can this pod serve customers?" }, { l: "C", t: "Ask nothing, always say yes" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Every pod asks the same page. When the page is slow, all pods close together. B is better: ask if this pod can serve.",
            B: "Good choice! Each pod speaks only for itself. The partner may be slow, and the shop stays open.",
            C: "Then a pod that's still starting gets customers too. They'd see errors. B is better: ask if this pod can serve." } },
        ] },
      { name: "The cause", draw: (d) => `${street()}${[70, 184, 298].map((x, k) => small(d, k, x)).join("")}${d.g("nb", 528, 250, neighbour(d, "Status page"))}
          ${[0, 1, 2].map((k) => d.bubble("r" + k, 70 + k * 114, 112, "ready?", { fill: "#fff1cf" })).join("")}
          ${[70, 184, 298].map((x, k) => d.sign("c" + k, x, 290, "Closed", { fill: "#fffaf0", ink: "#b23a1c", size: 21 })).join("")}
          ${d.rule("Ready means: I can work.", "It doesn't mean: my neighbour is fast.")}`,
        lines: [
          { say: "Here's the cause. Every pod asked the partner's status page, and waited too long.", gap: 0.6, do: (s) => { s.show("r0", "r1", "r2"); s.move("r0", 250, 20); s.move("r1", 190, -18); s.move("r2", 130, -56); s.move("snail", 30, 0); } },
          { say: "Within fifteen seconds, all pods were \"not ready\". No customer could go in.", cap: "Within 15 seconds, all pods were \"not ready\". No customer could go in.", gap: 0.8, do: (s) => { s.hide("r0", "r1", "r2"); s.show("c0", "c1", "c2"); } },
          { say: "Ready means: I can work. It doesn't mean: my neighbour is fast.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${flow(d, 340, `${d.wire("w4", 402, 205, 522, 205)}${d.node("partner", 576, 205, "Partner", { w: 104 })}
          ${d.g("clock", 420, 205, d.wallClock(0, 0, 12, 10, 0.55), { c: "h" })}
          ${d.g("bell", 462, 205, `<circle r="18" fill="#fffaf0"/><path d="M-11 7Q-7 3 -7 -4Q-7 -12 0 -12Q7 -12 7 -4Q7 3 11 7Z" fill="#e0a93a" stroke="#7a4b2a" stroke-width="2"/><circle cy="11" r="3" fill="#7a4b2a"/>`, { c: "h" })}
          ${d.g("sw", 504, 205, `<circle r="18" fill="#fffaf0"/><circle cx="-10" cy="4" r="3.5" fill="#22303c"/><circle cx="10" cy="4" r="3.5" fill="#22303c"/><path d="M-10 4L7 -10" stroke="#c0392b" stroke-width="4" stroke-linecap="round"/>`, { c: "h" })}`)}
          ${d.then("Before: asks the partner", "Now: asks the pod", 368)}`,
        lines: [
          { say: "The better way: the probe asks only about the pod itself.", gap: 0.6, do: (s) => { [138, 205, 272].forEach((y, k) => s.send([[340, 48], [340, y]], { t: "can you serve?", fill: "#b9f0c9", wait: k * 300, ms: 1100 })); s.send([[76, 205], [213, 205], [340, 205]], { t: "●", fill: "#8fc1ff", wait: 1600 }); ["p1", "p2", "p3"].forEach((p) => s.on(p, "hot")); s.show("before", "after"); } },
          { say: "For the partner, use a time limit, an alert, and a circuit breaker. That's a switch that stops calls for a while.", gap: 0.8, do: (s) => { ["p1", "p2", "p3"].forEach((p) => s.off(p, "hot")); s.cam(420, 180, 1.25); s.show("clock", "bell", "sw"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "A probe speaks for one pod only.", "Watch a shared partner in another way.", "And read a good rule twice.", `
          ${d.g("bk", 104, 252, bakery(d), { s: 0.62 })}${d.sign("open", 104, 292, "Open", { c: "", fill: "#dff5e3", size: 24 })}
          ${d.g("treat", 104, 366, `${glass(-30, 6)}${samosa(22, 0, 1)}`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "A probe speaks for one pod only.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Watch a shared partner in another way.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "And read a good rule twice.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "The samosas are still slow. So I sell more tea!", gap: 0.8, do: (s) => { s.show("treat"); s.move("treat", 0, -8, 1.15); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.move("treat", 0, -8, 1.15) },
        ] },
    ] };
})();
