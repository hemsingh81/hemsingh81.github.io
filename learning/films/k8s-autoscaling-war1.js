/* War story film: the HPA and the wrong pods. The cousin asleep in the rowing boat. */
(() => {
  const T = window.LabFilm.team, P = ["raghunandan", "jyotsna", "phoolchand"];
  const lake = () => `<rect width="640" height="400" fill="#4a4a82"/><rect y="120" width="640" height="70" fill="#8a5f8e"/><rect y="180" width="640" height="50" fill="#e09a6a"/><circle cx="566" cy="178" r="34" fill="#ffd98a"/><path d="M0 214Q90 170 190 214T400 212T640 208V232H0Z" fill="#3f3a68"/><rect y="228" width="640" height="172" fill="#3d6f8e"/><g stroke="#ffffff40" stroke-width="4" stroke-linecap="round"><path d="M40 376h60M180 388h80M360 372h50M470 390h90M560 356h50M20 300h34"/></g>`;
  const rower = { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#d2643a", skin: "#a96b3d" };
  const cousin = { style: "curly", hair: "#2a211d", cloth: "#5b4aa0", skin: "#c58a5a" };
  const hat = `<ellipse cx="0" cy="-74" rx="52" ry="14" fill="#e6c36a" stroke="#8a6a2a" stroke-width="3"/><path d="M-27 -76Q-24 -116 0 -116Q24 -116 27 -76Q0 -66 -27 -76Z" fill="#f0d27e" stroke="#8a6a2a" stroke-width="3"/><path d="M-26 -86Q0 -76 26 -86" stroke="#c0503c" stroke-width="7" fill="none"/>`;
  const oar = `<path d="M-70 -62L96 40" stroke="#c99a5c" stroke-width="10" stroke-linecap="round"/><path d="M84 22Q122 40 118 66Q92 66 76 40Z" fill="#e0b678" stroke="#7a4b2a" stroke-width="3"/>`;
  const hull = `<path d="M-250 -22Q0 6 250 -22Q232 66 150 72H-150Q-232 66 -250 -22Z" fill="#8a4f2c" stroke="#4a2a18" stroke-width="4"/><path d="M-238 6Q0 30 238 6" stroke="#c98a4a" stroke-width="8" fill="none"/><path d="M-200 36Q0 52 200 36" stroke="#4a2a18" stroke-width="3" fill="none"/>`;
  // The big boat: a man who rows hard on the left, the cousin asleep with his hat over his face on the right
  const boat = (d, wide = "") => `${d.person("rower", 200, 268, { ...rower, s: 0.95 })}
    <g transform="rotate(16 440 290)">${d.person("cousin", 440, 278, { ...cousin, s: 0.95 })}<g transform="translate(440 278) scale(.95)">${hat}</g></g>
    ${d.g("hull", 320, 296, hull)}${wide}${d.g("oar", 214, 292, oar)}
    ${d.g("zz", 562, 196, d.text(0, 0, "z z z", { size: 30, w: 800, fill: "#fff" }))}`;
  const toy = (d) => d.g("toy", 320, 354, `<path d="M-62 -6H62Q52 24 34 24H-34Q-52 24 -62 -6Z" fill="#8a4f2c" stroke="#4a2a18" stroke-width="3"/><circle cx="-24" cy="-22" r="11" fill="#c58a5a"/><path d="M-36 -5Q-24 -22 -12 -5Z" fill="#d2643a"/><path d="M-24 -12L6 14" stroke="#e0b678" stroke-width="5"/><g transform="translate(26 -12) rotate(30)"><circle r="11" fill="#c58a5a"/><ellipse cy="-4" rx="18" ry="6" fill="#f0d27e"/></g>`, { c: "h" });
  const stall = (d, extra) => d.talk(d.stall(), P, { extra: d.kettle() + extra });
  const office = (d, wall, floor, extra, sky) => d.room(wall, floor, { sky, extra });
  const dial = (d) => `<path d="M-66 30A66 66 0 0 1 -33 -27" stroke="#35c46a" stroke-width="18" fill="none"/><path d="M-33 -27A66 66 0 0 1 33 -27" stroke="#ffd54a" stroke-width="18" fill="none"/><path d="M33 -27A66 66 0 0 1 66 30" stroke="#ff8f8f" stroke-width="18" fill="none"/>`;
  const block = (d, extra = "") => `<rect x="-78" y="-70" width="156" height="140" rx="16" fill="#f4f7fb" stroke="#b9c8dd" stroke-width="3"/>${d.text(0, -36, "App", { size: 28, w: 800 })}<rect x="-58" y="-16" width="116" height="24" rx="8" fill="#dbe3ee"/>${extra}`;
  const meter = (d, id, x, y, W, label, fill, c = "") => d.g(id, x, y, `<rect x="-55" y="0" width="110" height="24" rx="8" fill="#ffffff55"/><rect x="-55" y="0" width="${W}" height="24" rx="8" fill="${fill}"/>${d.text(0, -10, label, { size: 20, w: 800, fill: "#fff" })}`, { c });
  const frame = (d) => d.g("pod", 180, 210, `<rect x="-92" y="-118" width="184" height="236" rx="20" fill="#ffffff14" stroke="#ffd54a" stroke-width="4" stroke-dasharray="10 7"/>${d.text(0, -86, "Pod", { size: 24, w: 800, fill: "#ffd54a" })}`, { c: "h" });
  const grey = { fill: "#aab2bd", ink: "#2a3340", w: 124, h: 60 };

  window.LabFilm.films["k8s-autoscaling-war1"] = { title: "The cousin who slept in the boat", cast: { ...T },
    scenes: [
      { name: "The boat", draw: (d) => `${lake()}${boat(d)}${d.title("The cousin", "who slept in the boat", 56)}`,
        lines: [ { say: "One man rows with all his strength. His cousin sleeps. And no help comes!", gap: 0.8 } ] },
      { name: "The stall", draw: (d) => stall(d, `${d.node("app", 262, 356, "App", { c: "h", w: 110 })}${d.node("helper", 384, 356, "Helper", { c: "h", w: 110 })}`),
        lines: [
          { by: "raghunandan", say: "It was at a team with a busy app.", do: (s) => s.look("raghunandan", 1.3) },
          { by: "raghunandan", say: "They put a small helper next to every copy of the app.", gap: 0.5, do: (s) => { s.cam(280, 260, 1.2); s.show("app", "helper"); } },
          { by: "phoolchand", say: "I have a helper too. My cousin. He mostly sits.", gap: 0.8, do: (s) => { s.hide("app", "helper"); s.look("phoolchand", 1.35); } },
        ] },
      { name: "No help comes", draw: (d) => `${office(d, "#e4e8f0", "#b6c0d2", "")}
          ${d.g("tired", 108, 200, block(d, `<g data-id="full" class="h"><rect x="-58" y="-16" width="116" height="24" rx="8" fill="#ff8f6b"/>${d.text(0, 44, "very busy", { size: 22, w: 800, fill: "#b23a1c" })}</g>`))}
          ${d.laptop("lap", 322, 190, `<g transform="translate(0 6)">${dial(d)}<g data-id="n1"><path d="M0 30L-4 -22" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g><g data-id="n2" class="h"><path d="M0 30L-48 0" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g><circle cy="30" r="9" fill="#fff"/></g>`)}
          ${d.g("none", 534, 200, `<rect x="-78" y="-70" width="156" height="140" rx="16" fill="#ffffff55" stroke="#6b7890" stroke-width="3" stroke-dasharray="9 8"/>${d.text(0, -8, "New copies:", { size: 20, w: 800 })}${d.text(0, 26, "none", { size: 30, w: 800, fill: "#6b7890" })}`, { c: "h" })}
          ${d.sign("relax", 320, 322, "Relaxed", { fill: "#dff5e3", size: 28 })}`,
        lines: [
          { say: "The app works as hard as it can. But no new copies come to help.", gap: 0.4, do: (s) => s.show("full", "none") },
          { say: "And the screen says: everything is relaxed.", gap: 0.8, do: (s) => { s.hide("n1"); s.show("n2", "relax"); s.cam(322, 215, 1.03); } },
        ] },
      { name: "How the help works", draw: (d) => `${d.grid()}${frame(d)}
          ${d.wire("w0", 274, 210, 340, 210, "h")}${d.wire("w9", 490, 210, 508, 210, "h")}
          ${d.node("app", 180, 180, "App", { w: 130, h: 60 })}${d.node("helper", 180, 276, "Helper", { w: 130, h: 60 })}
          ${d.node("auto", 416, 210, "Autoscaler", { w: 150, h: 60, c: "h" })}${d.node("newp", 570, 210, "New pods", { w: 120, h: 60, c: "h" })}${d.node("grey", 570, 210, "New pods", { ...grey, w: 120, c: "h" })}
          ${d.sign("q", 570, 132, "?", { fill: "#ffd54a", size: 40 })}`,
        lines: [
          { say: "App and helper live together in one pod. It's like one small boat.", gap: 0.4, do: (s) => { s.show("pod"); s.cam(230, 210, 1.2); } },
          { say: "The autoscaler asks: how busy is this pod? Very busy means: start more pods.", cap: "The autoscaler (HPA) asks: how busy is this pod? Very busy means: start more pods.", gap: 0.5, do: (s) => { s.cam(); s.show("auto", "w0", "w9", "newp"); s.send([[416, 210], [200, 210]], { t: "how busy?", ms: 1500 }); } },
          { say: "The app is very busy. So why does the autoscaler do nothing?", gap: 1, do: (s) => { s.on("app", "hot"); s.hide("newp"); s.show("grey", "q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => stall(d, `${toy(d)}${d.crow("oh", 320, 92, "Oh!", 0.9)}`),
        lines: [
          { by: "jyotsna", say: "It starts too late. Let's give it a lower limit!", gap: 0.5, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "I rowed, and my cousin slept. I was completely wet! Was our boat busy?", gap: 0.8, do: (s) => { s.show("toy"); s.cam(480, 260, 1.35); } },
          { by: "jyotsna", say: "Together? Only a little. Oh! It asks the boat, and not the rower!", gap: 0.8, do: (s) => { s.cam(330, 210, 1.15); s.show("oh"); } },
        ] },
      { name: "You decide", draw: (d) => `${office(d, "#3b3f5c", "#2c3048", "", "#232744")}
          ${d.sign("busy", 320, 130, "App busy, no help", { c: "", size: 34, fill: "#fffaf0" })}
          ${d.laptop("lap", 320, 280, d.text(0, 8, "Relaxed", { size: 28, w: 800, fill: "#7df0a8" }))}`,
        lines: [
          { say: "Now you. The app is tired, and no help comes. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Start more pods by hand" }, { l: "B", t: "Give the autoscaler a lower limit" }, { l: "C", t: "Measure only the app" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That helps for this evening. But tomorrow somebody must watch and count again. C is better: measure only the app.",
            B: "It starts a little earlier. But it still mixes the rower and the sleeper. C is better: measure only the app.",
            C: "Good choice! The autoscaler looks at the rower alone. When the app is busy, new pods come." } },
        ] },
      { name: "The cause", draw: (d) => `${lake()}${boat(d, d.g("wide", 448, 320, `<path d="M-120 -30Q20 -52 168 -40Q162 56 80 62H-90Z" fill="#a86a3c" stroke="#ffd54a" stroke-width="5"/>`, { c: "h" }))}
          ${meter(d, "b1", 180, 92, 110, "very busy", "#ff8f6b")}${meter(d, "b2", 450, 92, 8, "idle", "#8fc1ff")}${meter(d, "low", 320, 92, 30, "Relaxed", "#7df0a8", "h")}
          ${d.sign("res", 452, 142, "Reserved", { fill: "#ffd54a", size: 26 })}
          ${d.rule("Don't measure the boat.", "Measure the one who rows.")}`,
        lines: [
          { say: "Here's the cause. The helper had reserved a very large part of the processor. And it did almost nothing.", cap: "Here's the cause. The helper had a very large CPU request, and was idle.", gap: 0.5, do: (s) => { s.show("wide", "res"); s.cam(380, 220, 1.1); } },
          { say: "Busy app and sleeping helper: together, they looked relaxed.", gap: 0.8, do: (s) => { s.cam(); s.hide("b1", "b2"); s.show("low"); } },
          { say: "Don't measure the boat. Measure the one who rows.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${frame(d).replace('class="h"', 'class=""')}
          ${d.wire("w0", 274, 210, 340, 210)}${d.wire("w1", 246, 180, 344, 204, "h")}${d.wire("w9", 490, 210, 508, 210)}
          ${d.node("app", 180, 180, "App", { w: 130, h: 60 })}${d.node("helper", 180, 276, "Helper", { w: 130, h: 60 })}${d.node("small", 180, 282, "Helper", { w: 104, h: 36, c: "h" })}
          ${d.node("auto", 416, 210, "Autoscaler", { w: 150, h: 60 })}${d.node("grey", 570, 210, "New pods", { ...grey, w: 120 })}${d.node("newp", 570, 210, "New pods", { w: 120, h: 60, fill: "#b9f0c9", c: "h" })}
          ${d.then("Before: the whole pod", "Now: only the app", 368)}`,
        lines: [
          { say: "Now the autoscaler looks only at the app.", cap: "Now the autoscaler looks only at the app (a ContainerResource metric).", gap: 0.5, do: (s) => { s.hide("w0"); s.show("w1"); s.on("app", "hot"); s.send([[180, 180], [416, 210]], { t: "very busy", fill: "#ffc1b8", ms: 1300 }); s.hide("grey"); s.show("newp"); } },
          { say: "And the helper reserves only what it needs.", gap: 0.8, do: (s) => { s.off("app", "hot"); s.hide("helper"); s.show("small", "before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["An average can hide", "a very tired worker."], "So measure the part that does the work.", "And give a helper the right size.", `
          <rect x="20" y="236" width="170" height="92" rx="10" fill="#3d6f8e"/>
          ${d.person("rower", 68, 262, { ...rower, s: 0.56 })}<path d="M116 292L172 262" stroke="#c99a5c" stroke-width="7" stroke-linecap="round"/>
          ${d.g("nap", 140, 266, `<g transform="rotate(18)">${d.person("cousin", 0, 0, { ...cousin, s: 0.56 })}<g transform="scale(.56)">${hat}</g></g>`)}
          <path d="M22 280Q105 296 188 280Q178 326 140 328H70Q32 326 22 280Z" fill="#8a4f2c" stroke="#4a2a18" stroke-width="3"/>`),
        lines: [
          { by: "raghunandan", say: "An average can hide a very tired worker.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So measure the part that does the work.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "raghunandan", say: "And give a helper the right size.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "phoolchand", say: "My cousin has his own oar now. It's a good pillow.", gap: 0.8, do: (s) => { s.move("nap", -8, 14); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.move("nap", -8, 14) },
        ] },
    ] };
})();
