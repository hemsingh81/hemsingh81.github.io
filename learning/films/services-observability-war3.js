/* War story: the dashboard that everyone trusted */
(() => {
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  // The smiling man with the wet shirt, drawn from his shoulders; id + "w" are the wet spots
  const man = (d, id, x, y, s, c = "") => d.g(id, x, y, `<g transform="scale(${s})">${d.person(id + "p", 0, 0, { style: "side", hair: "#8d8681", moustache: "#8d8681", cloth: "#4c7fb8", skin: "#b97a4b" })}
    <path d="M-14 -46Q0 -30 14 -46" stroke="#5a2a1a" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${d.g(id + "w", 0, 34, `<g fill="#1f3f68" opacity=".85"><ellipse cx="-26" cy="-8" rx="11" ry="15"/><ellipse cx="24" cy="4" rx="14" ry="11"/><ellipse cx="-2" cy="18" rx="9" ry="12"/><circle cx="12" cy="-18" r="6"/></g><path d="M-26 14q-5 9 0 11q5 -2 0 -11M26 18q-5 9 0 11q5 -2 0 -11" fill="#9fd0f0"/>`, { c: "slow" })}</g>`, { c });
  const screen = (d, id, x, y, w, c = "") => d.g(id, x, y, `<rect x="${-w / 2 - 10}" y="-60" width="${w + 20}" height="120" rx="10" fill="#23282f"/><rect x="${-w / 2}" y="-50" width="${w}" height="100" rx="5" fill="#bfeccb"/>`, { c });
  const office = (d) => `${d.room("#e6eadf", "#b7a98c")}`;
  const desk = (x) => `<rect x="${x - 90}" y="306" width="180" height="16" rx="4" fill="#8a5a35"/><path d="M${x - 76} 322v70M${x + 76} 322v70" stroke="#8a5a35" stroke-width="10"/><path d="M${x + 30} 306L${x + 24} 282H${x + 56}L${x + 50} 306Z" fill="#c2572b"/><path d="M${x + 40} 282q-24 -10 -20 -32q20 8 20 32q2 -30 24 -34q2 24 -24 34" fill="#4f8a55"/>`;
  const sys = (d, extra) => d.system({ user: [1, 2, "User", "🙂"], svc: [2, 2, "Service", "⚙️"], log: [3, 2, "Log", "📒"], dash: [4, 2, "Dashboard", ""] }, ["user>svc", "svc>log", "log>dash"], extra);

  window.LabFilm.films["services-observability-war3"] = { title: "The smiling man", cast: window.LabFilm.people({ raghunandan: ["m92"], jyotsna: ["w93"], phoolchand: ["m94"] }),
    scenes: [
      { name: "The man", draw: (d) => `<rect width="640" height="400" fill="#aebfcc"/><g fill="#8798aa"><path d="M330 330V210h80v-30h60v60h70v-44h80v134z"/></g><g fill="#ffe9a8" opacity=".8"><path d="M350 232h16v18h-16zM430 204h16v18h-16zM562 222h16v18h-16zM500 262h16v18h-16z"/></g>
          <rect y="326" width="640" height="74" fill="#77808a"/><ellipse cx="330" cy="366" rx="90" ry="12" fill="#b9cbd8"/>
          <path d="${Array.from({ length: 46 }, (_, k) => `M${(k * 97) % 636 + 4} ${(k * 61) % 320 + 10}l-7 20`).join("")}" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/>
          ${man(d, "man", 178, 258, 2.2)}
          ${d.g("umb", 318, 300, `<path d="M0 -84V46q0 16 -16 12" stroke="#4a3020" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M0 -84L19 24Q0 36 -19 24Z" fill="#c2572b"/><circle cy="10" r="14" fill="#b97a4b"/>`)}
          ${d.g("fine", 452, 196, `<path d="M-100 -34H100Q114 -34 114 -20V20Q114 34 100 34H-60L-112 46L-92 26Q-114 24 -114 10V-20Q-114 -34 -100 -34Z" fill="#fff"/>${d.text(0, 11, "All is fine!", { size: 32, w: 800 })}`)}
          ${d.text(440, 66, "The smiling man", { size: 36, w: 800, fill: "#22303c", id: "t1" })}${d.text(440, 112, "with the wet shirt", { size: 36, w: 800, fill: "#1f4f80", id: "t2" })}`,
        lines: [{ say: "His shirt is full of water. But he smiles: all is fine! Do you believe him?", gap: 0.8, do: (s) => s.on("fine", "hop") }] },
      { name: "The tea stall", draw: (d) => stall(d, `${screen(d, "scr", 320, 82, 190, "h")}${d.g("zero", 320, 92, d.text(0, 0, "0 errors", { size: 32, w: 800, fill: "#1f5c36" }), { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "A team had a dashboard, a screen with numbers about their service.", gap: 0.4, do: (s) => { s.cam(300, 205, 1.05); s.show("scr"); } },
          { by: "raghunandan", say: "For a whole week, it showed zero errors.", cap: "For a whole week, it showed 0 errors.", gap: 0.6, do: (s) => s.show("zero") },
          { by: "jyotsna", say: "A whole week? I'd put that screen on my wall!", gap: 0.8, do: (s) => s.cam(320, 200, 1.03) },
        ] },
      { name: "The happy office", draw: (d) => `${office(d)}
          ${d.g("glow", 260, 150, `<ellipse rx="220" ry="130" fill="#9ff0b4" opacity=".35"/>`, { c: "h" })}
          ${screen(d, "big", 260, 150, 320)}${d.text(260, 168, "0 errors", { size: 54, w: 800, fill: "#1f5c36" })}${desk(130)}${desk(400)}
          ${d.g("ph", 520, 262, `<rect x="-86" y="-108" width="172" height="220" rx="20" fill="#23282f"/><rect x="-76" y="-92" width="152" height="188" rx="8" fill="#fff"/><circle cy="-42" r="24" fill="#e06a5a"/>${d.text(0, -32, "!", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 20, "Sorry,", { size: 26, w: 800 })}${d.text(0, 54, "an error", { size: 26, w: 800, fill: "#a8381f" })}`, { c: "h" })}`,
        lines: [
          { say: "Everybody in the office trusts the big green screen.", gap: 0.5, do: (s) => { s.cam(260, 180, 1.2); s.show("glow"); } },
          { say: "But the service is failing, all the time. Users get a message with an error inside.", gap: 0.8, do: (s) => { s.cam(); s.hide("glow"); s.show("ph"); } },
        ] },
      { name: "How it works", draw: (d) => sys(d, `${d.g("nil", 548, 232, `<circle r="36" fill="#bfeccb"/>${d.text(0, 14, "0", { size: 42, w: 800, fill: "#1f5c36" })}`, { c: "h" })}`),
        lines: [
          { say: "A user asks, and the service answers. It also writes notes. That's the log, its diary.", gap: 0.5, do: (s) => { s.go("user", "svc", { t: "question" }); s.go("svc", "user", { t: "answer", wait: 2200, fill: "#dff5e3" }); s.go("svc", "log", { t: "note", wait: 4400 }); } },
          { say: "The dashboard counts the errors. So why does it find none?", gap: 0.8, do: (s) => { s.show("nil"); s.cam(440, 190, 1.35); } },
        ] },
      { name: "The question", draw: (d) => stall(d, `${d.g("pic", 320, 72, `<rect x="-70" y="-58" width="140" height="116" rx="8" fill="#eaf2f8" stroke="#8a5a35" stroke-width="7"/>${man(d, "sm", 0, 14, 0.56)}<rect x="-66" y="48" width="132" height="12" fill="#8a5a35"/>`, { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Then the dashboard is bad. Get a better one!", gap: 0.5, do: (s) => s.cam(320, 220, 1.08) },
          { by: "phoolchand", say: "A man comes to my stall, with tea all over his shirt. He smiles, and says that all is fine.", gap: 0.6, do: (s) => { s.cam(320, 200, 1.02); s.show("pic"); } },
          { by: "phoolchand", say: "Do I count his smile, or his shirt?", gap: 0.8, do: (s) => { s.cam(320, 195, 1.04); s.move("smw", 0, 0, 1.7); } },
          { by: "raghunandan", say: "That's it. The dashboard counted the smile.", gap: 0.8, do: (s) => s.cam(315, 200, 1.03) },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4a5068", "#5c5066", { sky: "" })}${desk(130)}${desk(510)}
          ${d.g("sg", 320, 160, `<rect x="-216" y="-80" width="432" height="160" rx="16" fill="#fffdf6" stroke="#8a98a8" stroke-width="5"/>${d.text(0, -18, "Screen: 0 errors.", { size: 34, w: 800, fill: "#1f5c36" })}${d.text(0, 38, "Users: errors.", { size: 34, w: 800, fill: "#a8381f" })}`)}`,
        lines: [
          { say: "Now you. The service fails, but the screen shows zero. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Get a better dashboard" }, { l: "B", t: "Ask the users to call" }, { l: "C", t: "Mark each failure as failure" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "A new screen reads the same notes. It would show zero too, only in nicer colours. C is better: mark each failure as a failure.",
            B: "They'd tell you the truth. But they'd do your work, and many would just go away. C is better: mark each failure as a failure.",
            C: "Good choice! Then every tool can count it. The old screen can do it too." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${d.g("log", 512, 196, `<rect x="-108" y="-116" width="216" height="232" rx="8" fill="#fffdf6" stroke="#b9a88a" stroke-width="3"/><rect x="-108" y="-116" width="216" height="46" rx="8" fill="#3b6ea5"/>${d.text(0, -84, "Log", { size: 27, w: 800, fill: "#fff" })}<path d="M-84 -40H84M-84 60H84M-84 86H40" stroke="#d8cdb8" stroke-width="5"/>${d.text(0, 2, "Information:", { size: 23, w: 800 })}${d.text(0, 32, "error", { size: 23, w: 800, fill: "#a8381f" })}`)}
          ${d.g("env", 210, 220, `<rect x="-160" y="-90" width="320" height="190" rx="8" fill="#e8c98f" stroke="#8a6a3a" stroke-width="3"/><path d="M-160 -86L0 26L160 -86" stroke="#8a6a3a" stroke-width="3" fill="none"/>`)}
          ${d.g("flap", 210, 130, `<path d="M-160 0L0 -92L160 0" fill="#d9b678" stroke="#8a6a3a" stroke-width="3"/>`, { c: "h" })}
          ${d.g("wet", 210, 110, `<path d="M-84 -56H84V54Q56 40 28 54T-28 54T-84 54Z" fill="#cfe4f4" stroke="#4c7fb8" stroke-width="3"/>${d.text(0, 6, "Error", { size: 38, w: 800, fill: "#a8381f" })}<g fill="#4c7fb8"><path d="M-62 62q-8 14 0 18q8 -4 0 -18M54 66q-8 14 0 18q8 -4 0 -18"/></g>`, { c: "h" })}
          ${d.g("stamp", 210, 262, `<g transform="rotate(-6)"><rect x="-112" y="-32" width="224" height="62" rx="12" fill="#fffdf6" stroke="#2f8f52" stroke-width="6"/>${d.text(0, 12, "200", { size: 36, w: 800, fill: "#2f8f52", id: "code" })}</g>`)}
          ${d.rule("A tool counts only what is marked.", "A hidden error counts as fine.")}`,
        lines: [
          { say: "The code caught the error. But it wrote it down as normal information.", gap: 0.6, do: (s) => s.cam(345, 210, 1.06) },
          { say: "And the answer had the number two hundred. That means: all is fine. The error was inside, under a smile.", cap: "And the answer had the number 200. That means: all is fine. The error was inside, under a smile.", gap: 0.8, do: (s) => { s.cam(); s.set("code", "200 = fine"); s.show("flap", "wet"); } },
          { say: "A tool counts only what is marked. A hidden error counts as fine.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("mark", 168, 214, `<circle r="20" fill="#e88a7a"/><path d="M-8 -8L8 8M8 -8L-8 8" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("steps", 244, 250, `<path d="M-48 0H48" stroke="#9fb0c8" stroke-width="4"/>${[[-48, "#7fd694"], [0, "#7fd694"], [48, "#e88a7a"]].map(([x, f]) => `<circle cx="${x}" r="17" fill="${f}" stroke="#fff" stroke-width="3"/>`).join("")}<path d="M-56 0l6 7l10 -13M-8 0l6 7l10 -13M42 -6l12 12M54 -6l-12 12" stroke="#1f2f45" stroke-width="3.500" fill="none"/>${d.text(0, 46, "span status", { size: 18, w: 700, fill: "#fff" })}`, { c: "h" })}
          ${d.g("found", 540, 228, `<rect x="-86" y="-24" width="172" height="48" rx="10" fill="#ffdcd2"/>${d.text(0, 8, "Errors: found", { size: 22, w: 800, fill: "#8a2a14" })}`, { c: "h" })}
          ${d.sign("price", 320, 346, "The price: less green", { size: 26 })}`),
        lines: [
          { say: "Now a failed answer has a number that says: failed.", gap: 0.5, do: (s) => { s.go("svc", "user", { t: "failed", fill: "#ffb9a8" }); s.show("mark"); } },
          { say: "And each step in the service gets its own mark: good, or failed.", gap: 0.5, do: (s) => s.show("steps") },
          { say: "The price: the green screen isn't green any more. But now it's true.", gap: 0.8, do: (s) => s.show("found", "price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Mark a failure as a failure.", "Zero errors for a week?", "Be happy, and then check.", `
          ${man(d, "end", 105, 236, 1.3)}
          ${d.g("towel", 105, 130, `<path d="M-74 -10Q0 14 74 -10L84 62L56 66L48 18Q0 34 -48 18L-56 66L-84 62Z" fill="#f4c56a" stroke="#b9853a" stroke-width="3"/><path d="M-80 44l26 4M54 48l26 -4" stroke="#fff" stroke-width="6"/>`, { c: "h slow" })}`),
        lines: [
          { by: "raghunandan", say: "Mark a failure as a failure.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Zero errors for a week? Be happy, and then check.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "phoolchand", say: "And give the man a towel!", gap: 0.8, do: (s) => { s.show("towel"); s.move("towel", 0, 104); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
