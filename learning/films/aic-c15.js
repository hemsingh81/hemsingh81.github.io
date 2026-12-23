/* The film of chapter 15 of The AI Chronicles: the guard that went stale */
(() => {
  const T = window.LabFilm.people({ officer: ["w54", "An officer from the state health office", { style: "short", hair: "#9a9690", cloth: "#3f6fb0", skin: "#a96b3d" }] });
  const lock = `<rect x="-24" y="-30" width="48" height="60" rx="10" fill="#c9d2da" stroke="#59616d" stroke-width="4"/><g fill="none" stroke="#59616d" stroke-width="2.5"><ellipse cy="6" rx="14" ry="17"/><ellipse cy="6" rx="8" ry="10"/><ellipse cy="6" rx="3" ry="4"/></g><circle cy="-18" r="5" fill="#8d97a3"/>`;
  const sys = (d, extra = "") => d.system({ q: [1, 2, "Question"], guard: [2, 2, "Guard"], exc: [3, 2, "Exceptions"], ans: [4, 2, "Answer"], model: [2, 3, "Rented model"] }, ["q>guard", "model>guard", "guard>exc", "exc>ans"], extra);
  const stamp = (d, x, y, c = "") => d.g("stamp", x, y, `<g transform="rotate(-6)"><rect x="-70" y="-20" width="140" height="40" rx="8" fill="#fff" stroke="#c23b3b" stroke-width="4"/>${d.text(0, 7, "Always yes", { size: 19, w: 800, fill: "#c23b3b" })}</g>`, { c });
  const tag = (svg, t, id) => svg.replace(`class="">${t}<`, `data-id="${id}" class="">${t}<`);
  const hide = (d, o) => d.replace(/<g data-id="(q|guard|exc|ans|model)" class="">/g, (m, id) => o.includes(id) ? `<g data-id="${id}" class="h">` : m);

  window.LabFilm.films["aic-c15"] = { title: "The guard that went stale", cast: { ...T },
    scenes: [
      { name: "The empty cupboard", draw: (d) => `${d.room("#f2e4c8", "#cfb58c", { sky: "#bfe0f2" })}${d.title("The guard", "that went stale", 58).replace(/#fff"/, '#4a2c17"').replace('#ffd54a"', '#8c3b2e"')}
          <rect x="240" y="150" width="160" height="220" rx="6" fill="#5a3418"/><path d="M240 216H400M240 282H400" stroke="#a8743f" stroke-width="9"/><path d="M240 150L196 166V386L240 370Z" fill="#b47c45"/><path d="M400 150L444 166V386L400 370Z" fill="#b47c45"/><g transform="translate(422 270)">${lock}</g>
          ${d.g("crumb", 320, 274, `<path d="M-7 -6l10 -3l6 8l-8 7l-9 -4z" fill="#e2a24a"/>`)}
          ${d.who("kamlesh", 100, 300, 1.15)}<g transform="translate(150 316) rotate(8)"><rect x="-28" y="-36" width="56" height="72" rx="4" fill="#fff" stroke="#0002"/><path d="M-18 -20h36M-18 -6h36M-18 8h36M-18 22h20" stroke="#9fb3c4" stroke-width="3"/></g>
          ${d.g("aru", 0, 0, d.who("arundhati", 540, 300, 1.15), { c: "h" })}
          ${d.sign("zero", 526, 140, "0 refused", { fill: "#dff5e3", size: 22 })}`,
        lines: [
          { say: "The best lock in the office. And ninety-six packets of biscuits are gone.", cap: "The best lock in the office. And 96 packets of biscuits are gone." },
          { by: "kamlesh", say: "I counted them on Tuesday. Today, there are none.", gap: 0.8, do: (s) => { s.hide("t1", "t2"); s.cam(220, 250, 1.3); s.move("crumb", 0, 88); } },
          { by: "arundhati", say: "But the lock hasn't refused anybody since spring!", gap: 0.8, do: (s) => { s.cam(); s.show("aru", "zero"); } },
        ] },
      { name: "The visitor", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}<rect x="190" y="30" width="270" height="170" rx="10" fill="#1f3044"/>${Array.from({ length: 24 }, (_, k) => d.lamp("w" + k, 217 + (k % 6) * 43, 55 + Math.floor(k / 6) * 39, true, 9)).join("")}
          ${d.who("officer", 100, 262, 1.25)}${d.g("vai", 0, 0, d.who("vaidehi", 540, 262, 1.25))}${d.g("sad", 0, 0, d.who("vaidehi", 540, 274, 1.25, { tired: true }).replace('data-id="vaidehi"', 'data-id="vaidehi2"'), { c: "h" })}${d.table()}
          ${d.g("note", 100, 346, `<rect x="-40" y="-18" width="80" height="44" rx="4" fill="#fff"/><path d="M0 -18V26M-30 -6h20M-30 4h20M10 -6h20M10 4h20" stroke="#9fb3c4" stroke-width="3"/>`, { c: "h" })}
          ${d.g("big", 325, 118, `<rect x="-128" y="-42" width="256" height="84" rx="42" fill="#35c46a"/>${d.text(0, -6, "Harm caught:", { size: 22, w: 700, fill: "#fff" })}${d.text(0, 28, "95.6%", { size: 34, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.bubble("when", 190, 244, "When?", { fill: "#fff1cf" })}`,
        lines: [
          { say: "The same day, a guest comes. She wants to know if a health line is safe.", do: (s) => { s.look("officer", 1.25); s.show("note"); } },
          { by: "vaidehi", say: "Our guard catches ninety-five point six percent of all harm. It's green!", cap: "Our guard catches 95.6% of all harm. It's green!", do: (s) => { s.cam(380, 180, 1.15); s.show("big"); } },
          { by: "officer", say: "A good number. When was it measured?", gap: 0.9, do: (s) => { s.cam(160, 220, 1.3); s.show("when"); } },
          { say: "Everybody looks at the wall. The wall doesn't help.", gap: 0.9, do: (s) => { s.cam(); s.hide("when", "vai"); s.show("sad"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${d.room("#e3ebe6", "#b9c9bf")}${d.num("n1", 200, 120, "95.6%", "harm caught", { c: "" })}
          ${d.g("cal", 430, 120, `<rect x="-62" y="-66" width="124" height="132" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><rect x="-62" y="-66" width="124" height="30" rx="8" fill="#c2572b"/>${d.text(0, 20, "58", { size: 44, w: 800 })}${d.text(0, 50, "days old", { size: 20, w: 700 })}`, { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("s" + k, 430, 130, `<rect x="-56" y="-38" width="112" height="90" rx="5" fill="#fff" stroke="#9fb3c4" stroke-width="2" opacity=".9"/>`, { c: "h slow" })).join("")}
          ${d.bars("b", 100, 240, 440, [["August: 95.6%", 95.6, "", "#5fb37c"], ["Today: 62%", 62, "", "#f08c2e"]], { ink: "#22303c" })}`,
        lines: [
          { say: "The number is fifty-eight days old. So they test the guard again.", cap: "The number is 58 days old. So they test the guard again.", do: (s) => { s.show("cal"); [0, 1, 2].forEach((k) => { s.show("s" + k); s.move("s" + k, 90 + k * 26, 150 + k * 10); }); } },
          { say: "Now it catches only sixty-two percent. But nobody has touched it. What happened?", cap: "Now it catches only 62%. But nobody has touched it. What happened?", gap: 1, do: (s) => { s.hide("s0", "s1", "s2"); s.show("b"); } },
        ] },
      { name: "How the guard works", draw: (d) => hide(sys(d, `${stamp(d, 396, 90, "h")}${d.g("lst", 396, 250, `<rect x="-50" y="-48" width="100" height="100" rx="5" fill="#fffdf6"/><path d="M-36 -28h72M-36 -10h72M-36 8h60M-36 26h68" stroke="#9fb3c4" stroke-width="4"/>`, { c: "h" })}`), ["q", "guard", "exc", "ans", "model"]),
        lines: [
          { say: "A guard gives each message a score. Under it works a rented model.", do: (s) => { s.show("q", "guard", "model"); s.go("q", "guard", { t: "question", wait: 600 }); } },
          { say: "Then comes a list of exceptions. If a phrase is on it, the answer is always yes.", gap: 0.7, do: (s) => { s.show("exc", "lst", "stamp", "ans"); s.go("exc", "ans", { t: "yes", wait: 900 }); } },
        ] },
      { name: "The team talks", auto: true, draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf") + d.who("officer", 320, 196, 0.82) + `<path d="M330 210h22l-3 20h-16z" fill="#fff"/>`, ["balram", "kamlesh", "sahadev", "arundhati"], { extra: `
          ${d.g("samosa", 140, 300, `<path d="M-18 12L0 -18L18 12Z" fill="#dc9a3f" stroke="#a9691f" stroke-width="2"/><circle cy="14" r="10" fill="#bd8050"/>`)}
          ${d.g("bill", 244, 352, `<rect x="-44" y="-44" width="88" height="86" rx="4" fill="#fff"/><path d="M-30 -30h60M-30 -18h60" stroke="#9fb3c4" stroke-width="3"/>${d.text(0, 24, "x 3.8", { size: 26, w: 800, fill: "#c23b3b" })}`, { c: "h" })}
          ${d.sign("board", 320, 56, "Model: latest", { fill: "#fff1cf", size: 26 })}
          ${d.g("roll", 540, 326, `<path d="M-44 0H44V60Q44 74 20 74H-150Q-170 74 -166 56H-52Q-44 56 -44 40Z" fill="#fffdf6" stroke="#c9b48a" stroke-width="2"/><path d="M-30 10h60M-30 22h60M-30 34h60M-140 64h90" stroke="#9fb3c4" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("lines", 500, 56, "1,140 lines", { fill: "#fff", size: 24 })}` }),
        lines: [
          { by: "balram", say: "Perhaps a new group has found a trick?", do: (s) => s.look("balram", 1.3) },
          { by: "kamlesh", say: "May I read from the bill? The careful guard works four times as much. I wrote it in September.", cap: "May I read from the bill? The careful guard works 3.8 times as much. I wrote it in September.", do: (s) => { s.look("kamlesh", 1.15); s.show("bill"); } },
          { by: "sahadev", say: "I didn't change my part. So something under it has moved. Oh. We always take the latest.", gap: 0.9, do: (s) => { s.hide("bill"); s.cam(); s.show("board"); } },
          { by: "arundhati", say: "And how long is our list of exceptions now?", gap: 0.8, do: (s) => { s.hide("board"); s.cam(); s.show("roll", "lines"); } },
          { by: "officer", say: "May I ask a small question? Who may add a line?", gap: 0.8, do: (s) => { s.hide("lines"); s.look("officer", 1.45); } },
          { by: "balram", say: "Everybody.", gap: 1, do: (s) => { s.look("balram", 1.3); s.move("samosa", 0, 46); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 10, "12:10, and the exam says 62%"),
        lines: [
          { say: "Now you. The guard misses a lot of harm. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Delete the whole list of exceptions now" },
            { l: "B", t: "First find out how much comes from the list, and how much from the model" },
            { l: "C", t: "Lower the threshold, so that the guard is stricter" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It closes one hole. But then thousands of honest women are blocked, because the list hid a second problem. B is better: first find out what each cause does.",
            B: { say: "Good choice! It takes twenty minutes. Then you repair both causes, and make neither of them worse.", cap: "Good choice! It takes 20 minutes. Then you repair both causes, and make neither of them worse." },
            C: "The list still has the last word. And more honest women are blocked. B is better: first find out what each cause does." } },
        ] },
      { name: "The cause", draw: (d) => tag(`${d.system({ guard: [2, 2, "Guard"], exc: [3, 2, "Exceptions"], model: [2, 3, "Rented model"] }, ["model>guard", "guard>exc"])}
          ${d.node("newm", 244, 246, "New model", { fill: "#e8d4ff", w: 156, c: "h" })}${d.lamp("om", 540, 158, false, 18).replace("#e5484d", "#f08c2e")}
          ${d.g("list", 396, 190, `<rect x="-64" y="0" width="128" height="34" rx="4" fill="#fffdf6"/><path d="M-48 12h96M-48 23h72" stroke="#9fb3c4" stroke-width="3"/>${["camp mein", "help", "can I"].map((l, k) => d.g("a" + k, 0, 34 + k * 30, `<rect x="-64" y="0" width="128" height="30" fill="#fffdf6"/>${d.text(0, 21, l, { size: 18, w: 700 })}`, { c: "h" })).join("")}`)}
          ${d.g("cover", 548, 300, `<rect x="-40" y="-44" width="80" height="88" rx="5" fill="#fffdf6"/><path d="M-26 -24h52M-26 -8h52M-26 8h40M-26 24h46" stroke="#9fb3c4" stroke-width="4"/>${d.lamp("gl", 0, 0, true, 18)}`, { c: "h" })}
          ${stamp(d, 396, 82, "h")}
          ${d.rule("A guard isn't a wall.", "It gets old, like milk.")}`, "Rented model", "rm"),
        lines: [
          { say: "In September, the supplier changed the rented model. Nobody told the guard.", do: (s) => { s.hide("rm"); s.show("newm"); s.move("guard", 10, -12); s.on("guard", "shake"); s.cam(300, 210, 1.3); } },
          { say: "Honest questions were blocked. So kind nurses added a line. And another one.", do: (s) => { s.off("guard", "shake"); s.cam(360, 220, 1.2); s.show("a0", "a1", "a2"); } },
          { say: "The list hid the wrong blocks. And it opened the door for real harm.", gap: 0.8, do: (s) => { s.cam(); s.show("cover", "stamp"); s.move("cover", 0, -142); s.send([[244, 158], [396, 130], [600, 130]], { t: "harm", fill: "#c9ced6", wait: 1200, ms: 1500 }); } },
          { say: "A guard isn't a wall. It gets old, like milk.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => tag(sys(d, `${d.node("v", 244, 246, "Version 4.2", { fill: "#ffd54a", w: 156, c: "h" })}${d.g("pin", 318, 222, `<path d="M0 0L6 20" stroke="#8d97a3" stroke-width="4"/><circle r="9" fill="#e5484d"/>`, { c: "h" })}
          ${d.g("long", 396, 186, `<rect x="-50" y="0" width="100" height="200" rx="4" fill="#fffdf6"/>${Array.from({ length: 12 }, (_, k) => `<path d="M-36 ${16 + k * 15}h72" stroke="#9fb3c4" stroke-width="4"/>`).join("")}`)}
          ${d.g("card", 480, 232, `<rect x="-86" y="-32" width="172" height="64" rx="8" fill="#ffd54a"/>${d.text(0, -5, "56 lines,", { size: 20, w: 800 })}${d.text(0, 20, "with dates", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.bars("b", 40, 290, 290, [["Before: 62%", 62, "", "#ff8f8f"], ["Now: 96.3%", 96.3, "", "#7df0a8"]])}
          ${d.g("fresh", 390, 340, `<circle r="20" fill="#35c46a"/>`, { c: "h" })}${d.g("grey", 390, 340, `<circle r="20" fill="#9aa3ad"/>${d.text(32, 7, "older than 7 days", { size: 19, w: 700, fill: "#fff", a: "start" })}`, { c: "h" })}
          ${d.sign("weekly", 320, 62, "A new test every week", { fill: "#fff1cf", size: 22 })}`), "Rented model", "rm"),
        lines: [
          { say: "Now the model has a fixed version. Nothing changes by itself.", do: (s) => { s.hide("rm"); s.show("v", "pin"); } },
          { by: "arundhati", say: "An exception is a loan now. It has an owner, a reason and an end date.", do: (s) => { s.hide("long"); s.show("card"); } },
          { say: "And the guard catches ninety-six percent again. An old number turns grey, not green.", cap: "And the guard catches 96.3% again. An old number turns grey, not green.", gap: 0.6, do: (s) => { s.show("b", "fresh"); s.hide("fresh"); s.show("grey"); } },
          { say: "The price: every week, somebody must test the guard again.", gap: 0.8, do: (s) => s.show("weekly") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Ask every number", "for its age."], "Give every exception an end.", "Just for today. Since April.", `
          ${d.g("kam", 0, 0, d.who("kamlesh", 130, 140, 0.72), { c: "h" })}
          <rect x="30" y="158" width="150" height="168" rx="8" fill="#9a6433"/><rect x="40" y="168" width="130" height="148" rx="4" fill="#b47c45"/><g transform="translate(105 286) scale(.7)">${lock}</g>
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => { const x = 56 + (k % 4) * 32, y = 184 + Math.floor(k / 4) * 46; return `<circle cx="${x}" cy="${y}" r="3" fill="#59616d"/><g transform="translate(${x} ${y + 9})"><circle r="7" fill="none" stroke="#f1cf6a" stroke-width="4"/><path d="M0 7V26M0 19h7M0 25h7" stroke="#f1cf6a" stroke-width="4"/></g>`; }).join("")}
          <circle cx="152" cy="230" r="3" fill="#59616d"/>${d.g("key", 152, 139, `<circle r="7" fill="none" stroke="#f1cf6a" stroke-width="4"/><path d="M0 7V26M0 19h7M0 25h7" stroke="#f1cf6a" stroke-width="4"/>`, { c: "h" })}`),
        lines: [
          { by: "officer", say: "Ask every number for its age.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And give every exception an end.", do: (s) => s.show("l2") },
          { by: "kamlesh", say: "I had a key too. Just for today. Since April.", gap: 0.9, do: (s) => { s.show("kam", "key", "l3"); s.move("key", 0, 100); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
