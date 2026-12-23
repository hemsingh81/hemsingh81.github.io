/* War story film: the service CIDR and the warehouses. The sister's letters and the parcel of sweets. */
(() => {
  const T = window.LabFilm.team, P = ["raghunandan", "jyotsna", "phoolchand"];
  const BLUE = "#5c86c4", YELLOW = "#e2b44a";
  const street = () => `<rect width="640" height="400" fill="#4a4a82"/><rect y="140" width="640" height="80" fill="#8a5f8e"/><rect y="200" width="640" height="130" fill="#e09a6a"/><rect y="330" width="640" height="70" fill="#6f6470"/><path d="M0 366h60M120 366h60M240 366h60M360 366h60M480 366h60M600 366h40" stroke="#fff6" stroke-width="5"/>`;
  // A house, 160 wide, its foot at y = 80
  const house = (d, col, n) => `<rect x="-80" y="-80" width="160" height="160" rx="5" fill="${col}"/><path d="M-96 -78L0 -140L96 -78Z" fill="#8a4f3a"/><rect x="-28" y="6" width="56" height="74" rx="4" fill="#5f3820"/><circle cx="16" cy="44" r="4" fill="#ffd54a"/><rect x="-30" y="-68" width="60" height="60" rx="10" fill="#fffaf0"/>${d.text(0, -22, n, { size: 46, w: 800 })}<rect x="-68" y="12" width="28" height="30" fill="#ffd98a"/><rect x="40" y="12" width="28" height="30" fill="#ffd98a"/>`;
  const letter = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-24" y="-16" width="48" height="32" rx="3" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2.5"/><path d="M-24 -16L0 4L24 -16" fill="none" stroke="#8a6a3a" stroke-width="2.5"/></g>`;
  const postman = (d) => d.g("post", 320, 282, `${d.person("pm", 0, 0, { style: "cap", hair: "#3a322e", moustache: "#3a322e", cloth: "#b9704a", skin: "#a96b3d", s: 1 })}<path d="M-46 4L24 56" stroke="#5f3820" stroke-width="7"/><rect x="10" y="40" width="48" height="34" rx="6" fill="#7a4b2a"/>${letter(-42, 30, 1.2)}`);
  const stall = (d, extra) => d.talk(d.stall(), P, { extra: d.kettle() + extra });
  const scanner = `<path d="M-44 -30H20Q34 -30 34 -16V-6Q34 6 20 6H-4L-10 40H-34L-28 6H-44Q-54 6 -54 -6V-20Q-54 -30 -44 -30Z" fill="#39434f" stroke="#1f2730" stroke-width="3"/><rect x="-44" y="-24" width="40" height="22" rx="4" fill="#8fe0c0"/><path d="M34 -24L48 -30V6L34 -2Z" fill="#e5484d"/>`;
  const box = (w, h) => `<rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="3" fill="#c48d4c"/><rect x="-9" y="${-h}" width="18" height="${h}" fill="#e7cc92"/>`;
  const pcs = `<rect x="-112" y="-32" width="224" height="66" rx="12" fill="#ffffffe6" stroke="#3b6ea5" stroke-width="4"/>${[-70, 0, 70].map((x) => `<rect x="${x - 24}" y="-18" width="48" height="30" rx="4" fill="#20303f"/><rect x="${x - 18}" y="-12" width="36" height="18" fill="#8fc1ff"/><rect x="${x - 14}" y="14" width="28" height="6" fill="#39434f"/>`).join("")}`;
  const warehouse = (wall, floor, sky) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 300H640V400H0Z" fill="${floor}"/><rect x="262" y="24" width="112" height="84" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/><path d="M318 24v84M262 66h112" stroke="#7a4b2a" stroke-width="4"/>${[16, 424].map((x) => `<g transform="translate(${x} 30)"><path d="M0 0V270M200 0V270M0 66H200M0 138H200" stroke="#7a5a3c" stroke-width="8"/>${[12, 76, 140].map((b, k) => `<rect x="${b}" y="${20 + (k % 2) * 8}" width="48" height="${42 - (k % 2) * 8}" fill="#c48d4c"/><rect x="${b}" y="96" width="48" height="38" fill="#b57f42"/>`).join("")}</g>`).join("")}`;
  const flow = (d, more) => `${d.wire("w1", 152, 150, 214, 150)}${d.wire("w2", 368, 150, 434, 150)}${d.node("app", 90, 150, "App", { w: 124, h: 58 })}${d.node("rules", 291, 150, "Address rules", { w: 154, h: 58 })}${d.node("svc", 502, 150, "Services", { w: 136, h: 58 })}${more}`;
  const block = (d, id, h, col, label, c = "h") => d.g(id, 502, 72, `<rect x="-106" y="0" width="212" height="${h}" rx="20" fill="${col}22" stroke="${col}" stroke-width="4" stroke-dasharray="10 7"/>${d.text(0, 34, label, { size: 20, w: 800, fill: col })}`, { c });

  window.LabFilm.films["k8s-networking-war1"] = { title: "Two houses with the same number", cast: { ...T },
    scenes: [
      { name: "Two houses", draw: (d) => `${street()}${d.g("h1", 114, 258, house(d, BLUE, "7"))}${d.g("h2", 526, 258, house(d, YELLOW, "7"))}${postman(d)}
          ${d.g("q", 416, 214, d.text(0, 0, "?", { size: 56, w: 800, fill: "#fff" }))}${d.title("Two houses", "with the same number", 52)}`,
        lines: [ { say: "One letter, one number, and two houses. Where does the postman go?", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, `${d.g("scan", 292, 368, `<g transform="translate(70 0)">${box(70, 42)}</g><g transform="translate(-8 -34)">${scanner}</g>`, { c: "h" })}
          ${d.g("pcs", 320, 356, pcs, { c: "h" })}
          ${d.g("milk", 476, 372, `<path d="M-30 0V-44Q-30 -54 -18 -58V-70H18V-58Q30 -54 30 -44V0Z" fill="#cfd5dc" stroke="#6d7782" stroke-width="3"/><ellipse cy="-70" rx="20" ry="7" fill="#fffdf6" stroke="#6d7782" stroke-width="3"/><path d="M-30 -30H30" stroke="#8793a0" stroke-width="4"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a team with warehouses. People there scan boxes with small devices.", gap: 0.5, do: (s) => { s.cam(230, 250, 1.3); s.show("scan"); } },
          { by: "raghunandan", say: "The team built a cluster, many computers that work as one. For months, all was well.", gap: 0.5, do: (s) => { s.hide("scan"); s.show("pcs"); s.cam(280, 250, 1.2); } },
          { by: "phoolchand", say: "That's when I smell the milk.", gap: 0.8, do: (s) => { s.hide("pcs"); s.show("milk"); s.cam(480, 260, 1.45); } },
        ] },
      { name: "The silence", draw: (d) => `${warehouse("#e6e0d2", "#b9a98a", "#bfe0f2")}
          ${d.g("bx", 140, 330, box(150, 76))}${d.g("sc", 146, 226, scanner, { s: 1.5 })}
          ${d.laptop("lap", 490, 252, `<g data-id="c1">${d.text(0, 6, "Calling...", { size: 26, w: 800, fill: "#fff" })}</g><g data-id="c2" class="h">${d.text(0, -8, "Still", { size: 26, w: 800, fill: "#ffd54a" })}${d.text(0, 24, "waiting...", { size: 26, w: 800, fill: "#ffd54a" })}</g>`)}
          ${d.g("dots", 0, 0, [[366, 1], [340, 0.7], [314, 0.45], [288, 0.2]].map(([x, o]) => `<circle cx="${x}" cy="236" r="9" fill="#2f6fbf" opacity="${o}"/>`).join(""), { c: "h" })}
          ${d.g("web", 214, 196, `<g stroke="#4f5a66" stroke-width="2" fill="none"><path d="M0 0L-46 4M0 0L-36 32M0 0L-8 44M0 0L22 36"/><path d="M-30 3Q-24 14 -24 21Q-12 22 -5 29Q6 24 15 25M-16 1Q-13 8 -13 11Q-7 12 -3 16Q3 13 8 13"/></g><circle cx="22" cy="36" r="5" fill="#2a2422"/>`, { c: "h" })}`,
        lines: [
          { say: "Then one day, the apps can't reach the scanners any more.", gap: 0.5, do: (s) => { s.show("dots"); [0, 800].forEach((w) => s.send([[390, 236], [290, 236]], { t: "●", fill: "#8fc1ff", wait: w, stop: true })); } },
          { say: "No error, no red lamp. They call, and nobody answers.", gap: 0.8, do: (s) => { s.hide("c1", "dots"); s.show("c2", "web"); s.on("web", "hop"); } },
        ] },
      { name: "How a call travels", draw: (d) => `${d.grid()}${block(d, "vb", 122, "#ff9fcb", "Virtual block")}
          ${flow(d, d.g("gwg", 0, 0, d.node("gw", 444, 310, "Scanner gateway", { w: 190, h: 58 }), { c: "h" }))}
          ${d.sign("only", 250, 250, "It's only virtual", { fill: "#fff1cf", size: 24 })}${d.sign("q", 580, 306, "?", { fill: "#ffd54a", size: 40 })}`,
        lines: [
          { say: "In the cluster, services have virtual addresses, from one block.", cap: "In the cluster, services have virtual addresses, from one block: the service CIDR.", gap: 0.4, do: (s) => { s.show("vb"); s.cam(330, 190, 1.02); } },
          { say: "The team took the standard block. It's virtual, they said, so it doesn't matter.", gap: 0.5, do: (s) => { s.cam(); s.show("only"); } },
          { say: "Rules on each computer guide the calls.", gap: 0.4, do: (s) => { s.hide("only"); s.send([[90, 150], [291, 150], [502, 150]], { t: "call", ms: 1100 }); s.on("rules", "hot"); } },
          { say: "The scanners' gateway, their front door, has just moved to a new address. So why is it silent?", gap: 1, do: (s) => { s.off("rules", "hot"); s.show("gwg", "q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${d.g("wall", 320, 368, `${[0, 1, 2].map((r) => [0, 1, 2].map((k) => `<rect x="${-58 + k * 39 + (r % 2) * 8}" y="${-52 + r * 18}" width="36" height="15" rx="2" fill="#c0603f"/>`).join("")).join("")}`, { c: "h" })}
          ${d.g("home1", 278, 356, house(d, BLUE, "7"), { s: 0.42, c: "h" })}${d.g("home2", 364, 356, house(d, YELLOW, "7"), { s: 0.42, c: "h" })}
          ${d.crow("you", 320, 92, "You did!", 0.9)}`),
        lines: [
          { by: "jyotsna", say: "Something blocks the calls. A firewall!", gap: 0.5, do: (s) => { s.look("jyotsna", 1.25); s.show("wall"); } },
          { by: "phoolchand", say: "My sister moved. Her new house has my number! Who got her letters?", gap: 0.8, do: (s) => { s.hide("wall"); s.show("home1", "home2"); s.cam(420, 260, 1.3); } },
          { by: "jyotsna", say: "You did! So two places had the same address!", gap: 0.8, do: (s) => { s.cam(340, 215, 1.12); s.show("you"); } },
        ] },
      { name: "You decide", draw: (d) => `${warehouse("#3b3f5c", "#2c3048", "#232744")}<rect width="640" height="400" fill="#1c214066"/>
          ${d.sign("same", 320, 180, "Same addresses, two places", { c: "", size: 30, fill: "#fffaf0" })}`,
        lines: [
          { say: "Now you. The cluster and the warehouses use the same addresses. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Rebuild with a new block" }, { l: "B", t: "Let the apps wait longer" }, { l: "C", t: "Restart the scanner gateway" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! It's a lot of work. But then every address exists only once, and the calls arrive.",
            B: "Then the silence is only longer. The calls still go to the wrong house. A is better: rebuild the cluster with a new block.",
            C: "The gateway is fine. No call ever reaches its door. A is better: rebuild the cluster with a new block." } },
        ] },
      { name: "The cause", draw: (d) => `${street()}${d.g("h1", 114, 258, house(d, BLUE, "7"))}${d.g("h2", 526, 258, house(d, YELLOW, "7"))}
          ${d.g("vb", 320, 222, `<rect x="-312" y="-148" width="624" height="276" rx="30" fill="#ff9fcb30" stroke="#ff9fcb" stroke-width="5" stroke-dasharray="12 8"/>${d.text(0, -106, "Virtual block", { size: 28, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${postman(d)}${d.sign("v", 114, 364, "Virtual", { c: "", size: 24, fill: "#fffaf0" })}${d.sign("sc", 526, 364, "Scanners", { c: "", size: 24, fill: "#fffaf0" })}
          ${d.g("l1", 140, 316, letter(0, 0))}${d.g("l2", 170, 340, letter(0, 0, 0.9))}
          ${d.rule("Virtual doesn't mean free.", "Two places can still clash.")}`.replace('data-id="l1" class=""', 'data-id="l1" class="h"').replace('data-id="l2" class=""', 'data-id="l2" class="h"'),
        lines: [
          { say: "Here's the cause. The new address was inside the virtual block, and a service already had it.", gap: 0.5, do: (s) => s.show("vb") },
          { say: "So the rules caught every call. No call ever reached the scanners.", gap: 0.8, do: (s) => { s.move("post", -90, 0); s.show("l1", "l2");  } },
          { say: "Virtual doesn't mean free. Two places can still clash.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${block(d, "old", 272, "#ff9fcb", "Old block", "")}${block(d, "new", 122, "#7df0a8", "New block")}
          ${flow(d, `${d.wire("w3", 130, 180, 370, 286)}${d.node("gw", 444, 310, "Scanner gateway", { w: 190, h: 58 })}`)}
          ${d.then("Before: same addresses", "Now: a new block", 372)}
          ${d.page("plan", 110, 292, ["Warehouses", "Virtual block"], { head: "Address plan", c: "h", s: 1.15 })}`,
        lines: [
          { say: "They built the cluster again, with a new block.", gap: 0.6, do: (s) => { s.hide("old"); s.show("new", "before", "after"); s.on("gw", "hot"); s.send([[90, 150], [444, 310]], { t: "call", ms: 1600, wait: 700 }); } },
          { say: "And a virtual block needs a line in the address plan too.", cap: "And a virtual block needs a line in the address plan (IPAM) too.", gap: 0.8, do: (s) => { s.off("gw", "hot"); s.hide("before", "after"); s.show("plan"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Virtual addresses can", "clash with real ones."], "So write every block into one plan.", "And look at the plan before something moves.", `
          ${d.g("h7", 58, 270, house(d, BLUE, "7"), { s: 0.5 })}${d.g("h8", 154, 270, house(d, YELLOW, "8"), { s: 0.5 })}
          ${d.g("sweet", 66, 356, `<path d="M-38 -14L-30 -42H46L38 -14Z" fill="#f08cb0" stroke="#8a2f55" stroke-width="3"/><rect x="-38" y="-14" width="76" height="30" rx="3" fill="#d2557e" stroke="#8a2f55" stroke-width="3"/><path d="M-30 -8H30V6H-30Z" fill="#fff0c9"/><circle cx="-12" cy="2" r="2.5" fill="#c98a4a"/><circle cx="16" cy="-1" r="2" fill="#c98a4a"/>`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "Virtual addresses can clash with real ones.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So write every block into one plan.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "And look at the plan before something moves.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "My sister has her letters now. The parcel of sweets, well...", cap: "My sister has her letters now. The parcel of sweets, well…", gap: 0.8, do: (s) => { s.show("sweet"); s.move("sweet", 0, -6, 1.2); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.move("sweet", 0, -6, 1.2) },
        ] },
    ] };
})();
