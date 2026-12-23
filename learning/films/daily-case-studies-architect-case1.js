/* Daily case study 1 for architects: green outside, red inside */
(() => {
  const T = window.LabFilm.people({
    architect: ["w83", "The architect", { style: "long", hair: "#211a18", bindi: 1, cloth: "#2f7f7c", skin: "#b97a4b" }],
    engineer: ["m88", "The engineer", { style: "curly", hair: "#221b19", glasses: 1, cloth: "#b0812f", skin: "#a96b3d" }],
    manager: ["w87", "The delivery manager", { style: "bob", hair: "#4a413d", glasses: 1, cloth: "#94485f", skin: "#c58a5a" }],
    sponsor: ["m87", "The sponsor", { style: "side", hair: "#7a736e", moustache: "#7a736e", cloth: "#46698a", skin: "#b97a4b" }],
    arjun: ["m89", "Arjun, senior developer"], meera: ["w85", "Anjali, senior developer"] });
  const room = (d, o = {}) => d.room("#efe8d8", "#c9b48f", o);
  const flag = (d, id, x, y, t, fill, c = "") => { const W = t.length * 9 + 26; return d.g(id, x, y, `<path d="M0 0V-62" stroke="#7a4b2a" stroke-width="5" stroke-linecap="round"/><rect x="0" y="-70" width="${W}" height="30" rx="4" fill="${fill}" stroke="#0003"/>${d.text(W / 2, -49, t, { size: 16.5, w: 800 })}`, { c }); };
  const melon = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<ellipse cy="70" rx="100" ry="10" fill="#0003"/><ellipse rx="108" ry="76" fill="#3f8a3a"/><g stroke="#255c28" stroke-width="11" fill="none" stroke-linecap="round"><path d="M-78 -46q-18 46 0 92M-40 -66q-20 66 0 132M0 -73q-14 36 2 73t-2 73M40 -66q20 66 0 132M78 -46q18 46 0 92"/></g><ellipse rx="108" ry="76" fill="url(#fl-skin)"/><path d="M-4 -76q2 -16 16 -18" stroke="#5f3820" stroke-width="6" fill="none" stroke-linecap="round"/>`, { s, c });
  const cut = (inner = "") => `<ellipse rx="100" ry="88" fill="#2f6b30"/><ellipse rx="90" ry="78" fill="#e8f2c8"/><ellipse rx="80" ry="68" fill="#d8303f"/><g fill="#2a1512"><ellipse cx="-44" cy="-26" rx="4" ry="6"/><ellipse cx="46" cy="-20" rx="4" ry="6"/><ellipse cx="-34" cy="34" rx="4" ry="6"/><ellipse cx="38" cy="36" rx="4" ry="6"/></g>${inner}`;
  const plate = (x, y, w) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="14" fill="#fff" stroke="#d8cdb8" stroke-width="3"/>`;
  const kitchen = (d) => `${room(d)}${d.table(300)}<rect x="185" y="318" width="270" height="26" rx="8" fill="#d8a566"/>`;
  const drumIcon = (x, y) => `<path d="M${x - 26} ${y}v30c0 12 52 12 52 0v-30z" fill="#9fc0e8"/><ellipse cx="${x}" cy="${y}" rx="26" ry="9" fill="#dcebfb" stroke="#6f93bd" stroke-width="2"/>`;
  const card = (d, id, x, y, w, inner, c = "h") => d.g(id, x, y, `<rect x="${-w / 2}" y="-38" width="${w}" height="88" rx="12" fill="#fffdf6" stroke="#d8cdb8" stroke-width="3"/>${inner}`, { c });
  const mini = (x, y, col, face) => `<g transform="translate(${x} ${y})"><path d="M-20 40C-20 8 -10 0 0 0S20 8 20 40Z" fill="${col}"/><circle cy="-13" r="15" fill="#b97a4b"/>${face ? `<path d="M-15 -16C-14 -34 14 -34 15 -16C6 -24 -6 -24 -15 -16Z" fill="#221b19"/><g class="f"><circle cx="-5" cy="-13" r="2.3" fill="#221b19"/><circle cx="5" cy="-13" r="2.3" fill="#221b19"/></g>` : `<circle cy="-14" r="15.5" fill="#221b19"/>`}</g>`;
  const group = (d, id, x, col, face, c = "") => d.g(id, x, 250, mini(-22, 0, col, face) + mini(20, 6, col, face) + mini(0, 34, col, face), { c });
  const chair = (x) => `<rect x="${x - 60}" y="180" width="120" height="140" rx="16" fill="#8a5a35"/><rect x="${x - 76}" y="316" width="152" height="16" rx="6" fill="#7a4b2a"/><path d="M${x - 64} 330v52M${x + 64} 330v52" stroke="#7a4b2a" stroke-width="9" stroke-linecap="round"/>`;
  const sheet = (d, x, y, fill, t = "") => `<rect x="${x}" y="${y}" width="52" height="66" rx="5" fill="${fill}" stroke="#0003"/><path d="M${x + 9} ${y + 22}h34M${x + 9} ${y + 36}h34M${x + 9} ${y + 50}h22" stroke="#0004" stroke-width="3"/>`;
  const six = (d, col) => [0, 1, 2, 3, 4, 5].map((k) => sheet(d, 62 + (k % 3) * 62, 60 + Math.floor(k / 3) * 76, col)).join("");
  const stack = (d) => `${Array.from({ length: 16 }, (_, k) => `<rect x="${430 + (k % 3) * 4}" y="${214 - k * 9}" width="120" height="8" rx="2" fill="#fffdf6" stroke="#b9a88a"/>`).join("")}${d.text(492, 252, "Real work", { size: 24, w: 800 })}`;

  window.LabFilm.films["daily-case-studies-architect-case1"] = { title: "Green outside, red inside", cast: { ...T },
    scenes: [
      { name: "The watermelon", draw: (d) => `${kitchen(d)}${melon(d, "melon", 320, 252, 1.05)}${flag(d, "flag", 332, 182, "Status: Green", "#8fe0a0")}
          ${d.text(250, 58, "Green outside,", { size: 40, w: 800, fill: "#2f6b30", id: "t1" })}${d.text(250, 104, "red inside", { size: 40, w: 800, fill: "#c22535", id: "t2" })}`,
        lines: [{ say: "This project is green. The report says so. But did you ever cut a watermelon?", gap: 0.8 }] },
      { name: "Month four", draw: (d) => `${room(d, { sky: "" })}
          ${[1, 2, 3, 4, 5, 6].map((n) => { const x = 110 + (n - 1) * 72; return `<rect x="${x}" y="34" width="60" height="70" rx="6" fill="#fffdf6" stroke="#b9a88a" stroke-width="2"/><rect x="${x}" y="34" width="60" height="16" rx="6" fill="#c8605a"/>${d.text(x + 30, 82, String(n), { size: 28, w: 800 })}`; }).join("")}
          ${[0, 1, 2].map((k) => d.g("tick" + k, 140 + k * 72, 108, `<circle r="13" fill="#35a85a"/><path d="M-6 0l4 5l8 -10" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>`, { c: "h" })).join("")}
          ${d.g("ring", 356, 69, `<ellipse rx="40" ry="46" fill="none" stroke="#e08a1e" stroke-width="6"/>`, { c: "h" })}
          ${d.who("architect", 130, 262, 1.25)}${d.who("manager", 510, 262, 1.25, { tired: true })}${d.table()}
          ${d.g("melon", 390, 326, plate(0, 34, 70) + melon(d, "m", 0, -4, 0.55))}`,
        lines: [
          { say: "The plan has six months. In month four, a new architect comes to the team.", gap: 0.4, do: (s) => s.show("tick0", "tick1", "tick2", "ring") },
          { by: "manager", say: "Welcome! Everything is green. Please, have some watermelon.", gap: 0.4, do: (s) => { s.cam(430, 260, 1.35); s.move("melon", -130, 0); } },
          { by: "architect", say: "Thank you. But why is it so quiet here?", gap: 0.8, do: (s) => s.cam(200, 250, 1.45) },
          { by: "manager", say: "Oh, it's only a hard week. Like the last three.", gap: 0.8, do: (s) => s.cam(480, 230, 1.6) },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d, { sky: "" })}
          <rect x="274" y="56" width="344" height="286" rx="10" fill="#cfe4ee"/>
          ${d.g("ga", 340, 0, group(d, "ga1", 0, "#46698a", true))}${d.g("gb", 552, 0, group(d, "gb1", 0, "#a6583c", true))}
          ${d.g("backA", 310, 0, group(d, "ba", 0, "#46698a", false), { c: "h" })}${d.g("backB", 582, 0, group(d, "bb", 0, "#a6583c", false), { c: "h" })}
          ${d.who("arjun", 405, 264, 0.66)}${d.who("meera", 488, 264, 0.66)}
          <path d="M274 310H618V342H274Z" fill="#b98a5c"/><rect x="274" y="56" width="344" height="286" rx="10" fill="none" stroke="#7a4b2a" stroke-width="10"/><path d="M446 56V130" stroke="#7a4b2a" stroke-width="6"/>
          ${d.bubble("one", 372, 134, "One!", { fill: "#ffd9c2" })}${d.bubble("two", 530, 134, "Two!", { fill: "#d5e6ff" })}
          ${chair(110)}${d.who("sponsor", 110, 252, 1.05)}
          ${d.g("rep", 112, 340, `<rect x="-74" y="-24" width="148" height="48" rx="8" fill="#fff" stroke="#0003"/><circle cx="-59" r="7" fill="#35c46a"/>${d.text(10, 6, "Status: Green", { size: 16, w: 800 })}`)}
          ${d.g("q", 232, 150, d.text(0, 30, "?", { size: 100, w: 800, fill: "#c2572b" }), { c: "h" })}`,
        lines: [
          { say: "The sponsor hears only good news.", gap: 0.4, do: (s) => { s.cam(140, 260, 1.45); s.move("sponsor", 0, 6); } },
          { say: "But here, two teams blame each other. And two senior developers argue, and everybody can hear it.", gap: 0.4, do: (s) => { s.cam(446, 200, 1.5); s.hide("ga", "gb"); s.show("backA", "backB", "one", "two"); } },
          { say: "The report is green. So why is nobody happy?", gap: 1, do: (s) => { s.cam(); s.show("q"); } },
        ] },
      { name: "One week of listening", draw: (d) => `${room(d)}
          <g transform="translate(44 330)"><path d="M0 0C-30 -40 -20 -80 0 -100C20 -80 30 -40 0 0ZM0 0C-44 -20 -44 -50 -34 -66C-10 -50 -2 -24 0 0ZM0 0C44 -20 44 -50 34 -66C10 -50 2 -24 0 0Z" fill="#4f8a55"/><path d="M-22 0H22L16 42H-16Z" fill="#b5653f"/></g>
          ${d.g("c1", 0, 0, chair(160) + d.who("architect", 160, 250, 1.05))}
          ${d.g("c2", 0, 0, chair(550) + d.g("sit", 0, 0, d.who("meera", 550, 250, 1.05), { c: "h" }))}
          ${d.sign("k1", 130, 80, "Works well?", { c: "h" })}${d.sign("k2", 320, 80, "Slows you down?", { c: "h" })}${d.sign("k3", 510, 80, "One change?", { c: "h" })}
          ${d.g("green", 0, 0, six(d, "#a5e0ae") + d.text(152, 250, "Last 6 reports", { size: 22, w: 800 }), { c: "h" })}
          ${d.g("faded", 0, 0, `<g opacity=".35">${six(d, "#cfe4d2")}</g>` + d.text(152, 250, "Last 6 reports", { size: 22, w: 800 }), { c: "h" })}
          ${d.g("work", 0, 0, stack(d), { c: "h" })}
          ${d.sign("late", 320, 330, "3 weeks late", { fill: "#e08a1e", ink: "#fff", size: 34 })}`,
        lines: [
          { say: "The architect changes nothing for one week. She only listens.", gap: 0.4, do: (s) => { s.move("c2", -180, 0); s.show("sit"); } },
          { by: "architect", say: "What works well? What slows you down? What would you change?", gap: 0.8, do: (s) => s.show("k1", "k2", "k3") },
          { say: "Then she reads the last six reports, and looks at the real work.", cap: "Then she reads the last 6 reports, and looks at the real work.", gap: 0.4, do: (s) => { s.hide("c1", "c2", "k1", "k2", "k3"); s.show("green", "work"); } },
          { say: "The data move is three weeks late. The reports hide it behind soft words.", cap: "The data move is 3 weeks late. The reports hide it behind soft words.", gap: 0.8, do: (s) => { s.hide("green"); s.show("faded", "late"); } },
        ] },
      { name: "The talk", draw: (d) => `${room(d, { sky: "" })}
          ${["manager", "arjun", "meera", "architect"].map((n, k) => d.who(n, [92, 244, 396, 548][k], 262, 1.1)).join("")}${d.table()}${d.cups(157, 461)}
          ${melon(d, "melon", 320, 352, 0.45)}
          ${card(d, "one", 244, 84, 110, drumIcon(0, -10))}${card(d, "two", 396, 84, 140, drumIcon(-33, -10) + drumIcon(33, -10))}`,
        lines: [
          { by: "manager", say: "Let's wait. Maybe next month we'll be quicker.", gap: 0.4, do: (s) => s.cam(120, 230, 1.5) },
          { by: "arjun", say: "It's the design! One shared database is simple.", gap: 0.4, do: (s) => { s.cam(244, 180, 1.4); s.show("one"); } },
          { by: "meera", say: "And slow at the end of the month! We need two.", gap: 0.4, do: (s) => { s.cam(396, 180, 1.4); s.show("two"); } },
          { by: "architect", say: "And who tells the sponsor the truth?", gap: 0.8, do: (s) => { s.hide("one", "two"); s.cam(); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "10:00, and week two begins"),
        lines: [
          { say: "Now you. The report is green, but the work is three weeks late. What do you do?", cap: "Now you. The report is green, but the work is 3 weeks late. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Keep it green, and work harder until it's true" },
            { l: "B", t: "Change it to amber now, and bring a plan" },
            { l: "C", t: "Call the sponsor at once. The plan can come later" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Then the sponsor finds out in month six, and the trust is gone. B is better: tell it now, with a plan.",
            B: "Good choice! The news is early. It has a plan, and one clear question. So the sponsor can still help.",
            C: "That's honest. But without a plan, you only give him your worry. B is better: tell it now, with a plan." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}${d.table(300)}
          ${d.g("whole", 320, 252, melon(d, "w", 0, 0, 1.05) + flag(d, "f0", 12, -70, "Status: Green", "#8fe0a0"))}
          ${d.g("knife", 320, 372, `<path d="M-90 -6H30L48 8H-70Z" fill="#dfe6ee" stroke="#8a96a3" stroke-width="2"/><rect x="46" y="-4" width="56" height="14" rx="6" fill="#7a4b2a"/>`)}
          ${d.g("hl", 320, 216, flag(d, "f1", -20, -78, "Status: Green", "#8fe0a0") + cut(d.g("s1", 0, 4, `<path d="M0 -28C22 -10 24 24 0 30C-24 24 -22 -10 0 -28Z" fill="#2a1512"/>`, { c: "h" })), { c: "h" })}
          ${d.g("hr", 320, 216, cut(d.g("s2", 0, 4, `<path d="M0 -28C22 -10 24 24 0 30C-24 24 -22 -10 0 -28Z" fill="#2a1512"/>`, { c: "h" })), { c: "h" })}
          ${d.sign("w1", 160, 336, "Unclear handover", { size: 22 })}${d.sign("w2", 480, 336, "Decision not written", { size: 22 })}
          ${d.rule("Tell bad news early.", "And bring a plan.")}`,
        lines: [
          { say: "Now we cut the watermelon. Green outside, red inside.", gap: 0.8, do: (s) => { s.hide("whole", "knife"); s.show("hl", "hr"); s.move("hl", -160, 0); s.move("hr", 160, 0); } },
          { say: "The people were good. But nobody passed on the work clearly. And one design decision was written nowhere.", gap: 0.5, do: (s) => s.show("s1", "s2", "w1", "w2") },
          { say: "Tell bad news early. And bring a plan.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${room(d, { sky: "" })}
          ${d.g("pa", 0, 0, d.who("architect", 100, 262, 1.2))}${d.g("pm", 0, 0, d.who("manager", 320, 262, 1.2))}${d.g("ps", 0, 0, d.g("sp", 0, 0, d.who("sponsor", 540, 262, 1.2), { c: "h" }))}
          ${d.g("j1", 0, 0, d.who("arjun", 92, 262, 1.1), { c: "h" })}${d.g("j2", 0, 0, d.who("meera", 548, 262, 1.1), { c: "h" })}
          ${d.table()}
          ${flag(d, "green", 400, 350, "Green", "#8fe0a0")}${flag(d, "amber", 400, 350, "Amber", "#ffc04d", "h")}
          ${d.g("list", 320, 114, `<rect x="-120" y="-94" width="240" height="188" rx="10" fill="#fffdf6" stroke="#d8cdb8" stroke-width="3"/>${["Month-end speed", "Team skills", "Cost", "Risk"].map((t, k) => d.text(0, -52 + k * 42, t, { size: 22, w: 700 })).join("")}`, { c: "h" })}
          ${d.drum("d1", 256, 266, "Store 1", { w: 100, c: "h" })}${d.drum("d2", 384, 266, "Store 2", { w: 100, c: "h" })}
          ${d.g("sig", 320, 362, `<rect x="-130" y="-22" width="260" height="44" rx="8" fill="#fffdf6"/>${d.text(-62, 8, "Arjun", { size: 24, w: 600, fill: "#2f5d8c" })}${d.text(62, 8, "Anjali", { size: 24, w: 600, fill: "#a5366f" })}<path d="M-104 14h84M20 14h84" stroke="#0005" stroke-width="2"/>`, { c: "h" })}
          ${d.g("day", 0, 0, `<circle cx="120" cy="130" r="42" fill="#ffd54a"/><circle cx="520" cy="130" r="42" fill="#46586a"/><circle cx="538" cy="118" r="34" fill="#efe8d8"/><path d="M180 130H460" stroke="#8a5a35" stroke-width="3" stroke-dasharray="8 8"/>`, { c: "h" })}
          ${d.g("note", 180, 130, `<rect x="-26" y="-32" width="52" height="64" rx="5" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-15 -14h30M-15 0h30M-15 14h20" stroke="#0005" stroke-width="3"/>`, { c: "h slow" })}
          ${d.sign("before", 170, 262, "Before: several a week", { fill: "#ffd9cf", size: 20 })}${d.sign("after", 470, 262, "Now: about 1 a week", { fill: "#cdeed3", size: 20 })}
          ${d.g("cal", 320, 184, `<rect x="-270" y="-120" width="540" height="220" rx="14" fill="#fffdf6" stroke="#d8cdb8" stroke-width="3"/><path d="M-230 0H230" stroke="#8a5a35" stroke-width="5"/>${[0, 1, 2, 3].map((k) => d.text(-180 + k * 120, 34, "Week " + (k || "0"), { size: 17 }).replace("Week 0", "Planned")).join("")}<circle cx="-180" r="24" fill="#35a85a"/><path d="M-191 0l8 9l15 -18" stroke="#fff" stroke-width="5" fill="none"/>${d.text(-180, -46, "Main reports", { size: 22, w: 800 })}`, { c: "h" })}
          ${d.g("rest", 500, 184, `<circle r="24" fill="#e08a1e"/><path d="M-11 0l8 9l15 -18" stroke="#fff" stroke-width="5" fill="none"/>${d.text(-10, -46, "The rest", { size: 22, w: 800 })}`, { c: "h" })}`,
        lines: [
          { by: "architect", say: "The project isn't green. I know it's hard to say. I'll help you.", gap: 0.5, do: (s) => { s.cam(220, 240, 1.3); s.move("pa", 40, 0); s.move("pm", -40, 0); } },
          { by: "sponsor", say: "Thank you for your honest words. Let's do it in two steps.", gap: 0.5, do: (s) => { s.cam(); s.show("sp", "amber"); s.hide("green"); } },
          { say: "Arjun and Anjali first agree what's important. Then they compare both designs, together.", gap: 0.4, do: (s) => { s.hide("pa", "pm", "ps", "amber"); s.show("list", "j1", "j2"); } },
          { say: "They choose two stores, with Arjun's simple ideas. Both names are on the page.", gap: 0.5, do: (s) => s.show("d1", "d2", "sig") },
          { say: "Every evening, one team writes a note for the other. Broken builds fall to about one a week.", gap: 0.5, do: (s) => { s.hide("list", "j1", "j2", "d1", "d2", "sig"); s.show("day", "note", "before", "after"); s.move("note", 280, 0); } },
          { say: "The price: some reports come three weeks later. But the main ones are there on the first planned date.", gap: 0.8, do: (s) => { s.hide("day", "note", "before", "after"); s.show("cal", "rest"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Try it on Monday", "Listen first. Then act.", "Show the real colour early, and bring a plan.", "Cut the watermelon first.", `
          ${plate(105, 318, 86)}${d.g("open", 92, 248, cut(), { s: 0.72 })}${flag(d, "amb", 28, 190, "Amber, with a plan", "#ffc04d")}
          ${d.g("slice", 100, 244, `<path d="M-34 0A34 34 0 0 0 34 0Z" fill="#d8303f" stroke="#2f6b30" stroke-width="8"/><circle cx="-10" cy="12" r="3" fill="#2a1512"/><circle cx="10" cy="14" r="3" fill="#2a1512"/>`, { c: "h slow" })}`),
        lines: [
          { by: "architect", say: "Listen first. Then act.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "Show the real colour early, and bring a plan.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "manager", say: "And I'll cut the watermelon before the meeting.", gap: 0.8, do: (s) => { s.show("l3", "slice"); s.move("slice", 56, 56); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.02) },
        ] },
    ] };
})();
