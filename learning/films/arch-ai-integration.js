/* The film of the AI integration talk: the famous guest chef who makes things up */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#f0e3dc", "#cfae9f", { extra });
  const kitchen = (extra) => `<rect width="640" height="400" fill="#f0e3dc"/><path d="M0 320H640V400H0Z" fill="#cfae9f"/>${extra}`;
  const hat = `<path d="M-28 0V-40C-52 -44 -48 -80 -22 -74C-20 -98 20 -98 22 -74C48 -80 52 -44 28 -40V0Z" fill="#fff" stroke="#b9a99a" stroke-width="3"/><path d="M-12 -6V-46M12 -6V-46" stroke="#e2d8cc" stroke-width="3"/>`;
  const chef = (d, x, y, s) => `${d.g("chef", x, y, d.person("", 0, 0, { style: "short", hair: "#2a211d", moustache: "#2a211d", cloth: "#fbf7f0", trim: "#c2572b", skin: "#b97a4b", s }))}${d.g("hat", x, y - 98 * s, `<g transform="scale(${s})">${hat}</g>`)}`;
  const cloche = `<path d="M-42 0C-42 -50 42 -50 42 0Z" fill="#cfd6df" stroke="#8c97a6" stroke-width="3"/><path d="M-28 -16C-24 -30 -12 -34 -2 -34" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><circle cy="-40" r="6" fill="#8c97a6"/>`;
  const plate = `<ellipse cy="2" rx="50" ry="9" fill="#e8eef2" stroke="#8c97a6" stroke-width="2"/>`;
  const basket = `<path d="M-30 -10C-26 -46 26 -46 30 -10" stroke="#8a5a35" stroke-width="5" fill="none"/><circle cx="-12" cy="-14" r="11" fill="#d2452f"/><circle cx="10" cy="-16" r="12" fill="#e8a33d"/><path d="M-2 -20C4 -40 18 -38 14 -20Z" fill="#4f9a6a"/><path d="M-36 -12H36L28 20H-28Z" fill="#b0812f"/><path d="M-32 0H32" stroke="#8a5a35" stroke-width="3"/>`;
  const board = `<rect x="90" y="14" width="360" height="102" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>`;
  const sheet = (d, t) => `<rect x="-24" y="-30" width="48" height="60" rx="5" fill="#fff" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 2, t, { size: 17, w: 800 })}<path d="M-14 14h28M-14 21h20" stroke="#9fb3c4" stroke-width="3"/>`;
  const msg = (d, id, y, lines, fill, size = 14) => d.g(id, 0, y, `<rect x="-43" y="${-lines.length * 9 - 6}" width="86" height="${lines.length * 18 + 12}" rx="8" fill="${fill}"/>${lines.map((l, k) => d.text(0, (k - (lines.length - 1) / 2) * 18 + 5, l, { size, w: 700 })).join("")}`, { c: "h" });
  const heart = (x, y) => `<path transform="translate(${x} ${y})" d="M0 8C-18 -4 -8 -20 0 -9C8 -20 18 -4 0 8Z" fill="#e2708a"/>`;

  window.LabFilm.films["arch-ai-integration"] = { title: "The assistant that invented a rule", cast: { ...T },
    scenes: [
      { name: "The chef", draw: (d) => kitchen(`<rect x="512" y="40" width="96" height="86" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M560 40v86M512 83h96" stroke="#7a4b2a" stroke-width="4"/>
          ${d.text(260, 58, "The assistant", { size: 34, w: 800, fill: "#4a2a1c" })}${d.text(260, 100, "that invented a rule", { size: 34, w: 800, fill: "#a8552b" })}
          <path d="M40 180h140" stroke="#8a5a35" stroke-width="8"/>${[64, 110, 156].map((x) => `<path d="M${x - 18} 146h36v30q-18 8 -36 0Z" fill="#c9ced6"/>`).join("")}
          ${chef(d, 300, 330, 1.02)}<path d="M0 346H640V400H0Z" fill="#a8743f"/>
          ${d.g("dish", 408, 334, `${plate}${cloche}`)}`),
        lines: [{ say: "He's brilliant. He's quick with words. And sometimes he cooks things that aren't on the menu.", gap: 0.9, do: (s) => s.cam(330, 210, 1.05) }] },
      { name: "A quiet Monday", draw: (d) => `${room(d)}${d.who("milind", 94, 262, 1.15)}${d.who("rupali", 548, 262, 1.1)}
          <rect x="180" y="122" width="180" height="180" rx="10" fill="#20303f" stroke="#39434f" stroke-width="8"/><path d="M270 306v24" stroke="#39434f" stroke-width="12"/>
          ${["Gate times?", "Pushchair?", "Gate times?", "Pushchair?"].map((t, k) => d.g("m" + k, 270, 148 + k * 42, `<rect x="-76" y="-17" width="152" height="34" rx="7" fill="#fff1cf"/>${d.text(0, 7, t, { size: 19, w: 700 })}`, { c: "h" })).join("")}
          ${d.g("shelf", 270, 84, `<path d="M-90 16H90" stroke="#8a5a35" stroke-width="8"/>${[-70, -42, -14, 14, 42, 70].map((x, k) => `<rect x="${x - 11}" y="-40" width="22" height="52" rx="3" fill="${["#7d5a94", "#3d6f8e", "#a6583c", "#4f7a55", "#b0812f", "#94485f"][k]}"/>`).join("")}<path d="M-78 -46h30M-6 -46h34M52 -46h24" stroke="#a99c90" stroke-width="5" stroke-linecap="round" stroke-dasharray="3 7"/>`, { c: "h" })}
          ${d.table()}
          ${d.phone("ph", 424, 232, d.g("chat", 0, 0, `<rect x="-42" y="-40" width="84" height="58" rx="8" fill="#dff5e3"/>${d.text(0, -16, "Ask", { size: 17, w: 800 })}${d.text(0, 8, "MelaPass", { size: 17, w: 800 })}`, { c: "h" }), { c: "h" })}
          ${d.g("love", 424, 112, `${heart(-34, 8)}${heart(2, -12)}${heart(36, 6)}`, { c: "h slow" })}`,
        lines: [
          { by: "milind", say: "On the last big day, we had fourteen hundred mails. \"Gate times?\" \"Pushchair?\"", cap: "On the last big day, we had 1,400 mails. “Gate times?” “Pushchair?”", do: (s) => { s.cam(240, 220, 1.2); s.show("m0", "m1", "m2", "m3"); } },
          { by: "milind", say: "And we've written all the answers already. Nobody finds them.", gap: 0.7, do: (s) => { s.cam(260, 180, 1.15); s.show("shelf"); } },
          { by: "rupali", say: "So we built an assistant. You ask, it answers. Two thousand fans are testing it.", cap: "So we built an assistant. You ask, it answers. 2,000 fans are testing it.", do: (s) => { s.cam(360, 210, 1.05); s.show("ph", "chat"); } },
          { say: "It's friendly, day and night. Everybody loves it.", gap: 0.8, do: (s) => { s.cam(); s.show("love"); s.move("love", 0, -30, 1); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 362H640V400H0Z" fill="#cfae9f"/>
          ${d.phone("ph", 150, 205, `${msg(d, "q", -40, ["Money", "back?"], "#dfe8f5")}${msg(d, "a", 32, ["Yes, until", "1 day", "before"], "#dff5e3")}`, { s: 1.6 })}
          ${d.g("page", 484, 205, `<rect x="-106" y="-122" width="212" height="244" rx="10" fill="#fff" stroke="#0002" stroke-width="2"/><rect x="-106" y="-122" width="212" height="46" rx="10" fill="#a8552b"/>${d.text(0, -92, "Our refund rule", { size: 21, w: 800, fill: "#fff" })}${d.text(0, -30, "No refunds.", { size: 24, w: 800 })}${d.text(0, 22, "You can sell", { size: 22 })}${d.text(0, 52, "your ticket on.", { size: 22 })}`, { c: "h" })}
          ${d.g("ask", 312, 228, d.text(0, 0, "?", { size: 76, w: 800, fill: "#a8552b" }), { c: "h" })}`,
        lines: [
          { say: "Then a fan asks: can I get my money back? Yes, it says, until one day before.", cap: "Then a fan asks: can I get my money back? Yes, it says, until 1 day before.", gap: 0.7, do: (s) => { s.show("q", "a"); s.cam(220, 200, 1.1); } },
          { say: "It sounds perfect. But MelaPass has no such rule. So where does it come from?", gap: 0.9, do: (s) => { s.cam(); s.show("page", "ask"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ fan: [1, 2, "Fan", "", { c: "h", w: 104 }], app: [2, 2, "App", "", { c: "h", w: 104 }], model: [3, 2, "AI model", "", { c: "h", w: 112, fill: "#e6dcff" }], rules: [4, 3, "Our rules", "", { c: "h", drum: true }] },
          ["fan>app", "app>model"], `
          ${d.g("books", 396, 100, [-44, -26, -8, 10, 28].map((x, k) => `<rect x="${x}" y="${-22 + (k % 2) * 6}" width="15" height="${42 - (k % 2) * 6}" rx="3" fill="${["#ffd54a", "#8fc1ff", "#a9ecc4", "#ffc4b8", "#d8c2ff"][k]}"/>`).join(""), { c: "h" })}
          ${d.g("web", 592, 204, `<path d="M0 0L-34 0M0 0L-26 22M0 0L0 34M-22 0Q-20 11 -17 14Q-8 16 0 22M-11 0Q-10 6 -8 7Q-4 9 0 11" stroke="#dfe6ee" stroke-width="2" fill="none"/>`, { c: "h" })}`),
        lines: [
          { say: "The app takes the question, and sends it straight to the AI model.", do: (s) => { s.show("fan", "app", "model"); s.send([[92, 158], [244, 158], [396, 158]], { t: "Money back?", wait: 600, ms: 1000 }); } },
          { say: "The model knows a great deal about the world. It writes a nice answer.", do: (s) => { s.show("books"); s.send([[396, 158], [244, 158], [92, 158]], { t: "Yes!", fill: "#c9f2d6", wait: 1200, ms: 900 }); } },
          { say: "Our own rules lie over here. Nobody has shown them to the model.", gap: 0.9, do: (s) => { s.show("rules", "web"); s.cam(440, 210, 1.25); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `${board}
            ${d.g("ans", 270, 66, `<rect x="-130" y="-28" width="260" height="56" rx="14" fill="#dff5e3"/>${d.text(0, 7, "Yes, until 1 day before", { size: 21, w: 700 })}`, { c: "h" })}
            ${d.g("shelf", 270, 80, `<path d="M-90 20H90" stroke="#8a5a35" stroke-width="8"/>${[-60, -32, -4, 24, 52].map((x, k) => `<rect x="${x - 11}" y="-36" width="22" height="52" rx="3" fill="#a99c90"/>`).join("")}<path d="M-72 -42H62" stroke="#c9bfb4" stroke-width="6" stroke-linecap="round" stroke-dasharray="3 9"/><path d="M76 -10l14 -14M76 -10h18M76 -10l16 8" stroke="#a99c90" stroke-width="2"/>`, { c: "h" })}`), ["ujwala", "pournima", "rupali", "sudhir"],
          { tea: false, extra: `${d.g("model", 244, 374, `<rect x="-38" y="-24" width="76" height="44" rx="7" fill="#e6dcff" stroke="#5b4aa0" stroke-width="3"/><g transform="translate(0 -24) scale(.6)">${hat}</g>`, { c: "h" })}
            ${d.g("sure", 396, 362, `<rect x="-66" y="-30" width="132" height="62" rx="12" fill="#23282f"/>${d.text(0, -4, "I'm quite", { size: 18, w: 700, fill: "#fff" })}${d.text(0, 20, "sure: yes!", { size: 18, w: 700, fill: "#fff" })}`, { c: "h" })}` }),
        lines: [
          { by: "ujwala", say: "What our assistant says, our company has said.", gap: 0.7, do: (s) => { s.look("ujwala", 1.15); s.show("ans"); } },
          { by: "pournima", say: "Could we take a bigger model? It would know the rule better.", do: (s) => { s.cam(260, 210, 1.08); s.show("model"); } },
          { by: "rupali", say: "I told it to be careful. It's very careful now, and still wrong.", gap: 0.7, do: (s) => { s.hide("model"); s.cam(380, 210, 1.08); s.show("sure"); } },
          { by: "sudhir", say: "How would it know our rule? Who told it?", gap: 0.9, do: (s) => { s.hide("sure", "ans"); s.show("shelf"); s.cam(330, 170, 1.12); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(8, 40, "Monday 8:40. Soon all fans can ask"),
        lines: [
          { say: "Now you. Soon, every fan will use the assistant. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Take a bigger, more expensive model" },
            { l: "B", t: "Write below it: answers may be wrong" },
            { l: "C", t: "Find your own rule first, and give it to the model with the question" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It writes even better. But it still doesn't know your refund rule. C is better: give it the facts.",
            B: "Then the fan reads a wrong rule and a small excuse. C is better: the right rule, with its source.",
            C: "Good choice! Now it answers from your page. And the fan can see where it stands." } },
        ] },
      { name: "The guest chef", draw: (d) => kitchen(`
          <rect x="466" y="112" width="144" height="212" fill="#6b4a38" stroke="#7a4b2a" stroke-width="10"/><path d="M478 176h120M478 240h120" stroke="#c9a77f" stroke-width="8"/><g fill="#e8d3a8">${[494, 530, 566].map((x) => `<rect x="${x}" y="146" width="22" height="26" rx="5"/><rect x="${x}" y="212" width="22" height="24" rx="5"/>`).join("")}</g>
          ${d.g("door", 538, 218, `<rect x="-68" y="-102" width="136" height="204" fill="#a8743f"/><rect x="-50" y="-82" width="100" height="70" rx="6" fill="none" stroke="#8a5a35" stroke-width="5"/><circle cx="-50" cy="16" r="8" fill="#e2c46a"/>`)}
          ${chef(d, 128, 254, 1)}
          <rect x="30" y="300" width="250" height="16" rx="5" fill="#a8743f"/><path d="M50 316v60M260 316v60" stroke="#8a5a35" stroke-width="10"/>
          ${d.g("odd", 196, 296, `<path d="M-26 0C-34 -26 -6 -18 -4 -32C10 -16 30 -26 26 0Z" fill="#8a6ab0"/><circle cx="-8" cy="-12" r="5" fill="#9cd06a"/><circle cx="12" cy="-10" r="4" fill="#ffd54a"/><path d="M14 -20V-50" stroke="#555" stroke-width="3"/><path d="M14 -50l22 8l-22 8z" fill="#e2703a"/>`, { c: "h" })}
          ${d.g("plate", 196, 298, plate)}${d.g("lid", 196, 296, cloche, { c: "slow" })}
          ${d.g("waiter", 390, 236, `${d.person("", 0, 0, { style: "side", hair: "#77716c", cloth: "#3d4f63", trim: "#fff", skin: "#a96b3d", s: 0.95 })}${d.g("note", 0, 36, `<rect x="-18" y="-22" width="36" height="46" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-10 -10h20M-10 0h20M-10 10h14" stroke="#9fb3c4" stroke-width="3"/>`)}${d.g("hands", 0, 40, `<g fill="#a96b3d"><ellipse cx="-44" rx="15" ry="9"/><ellipse cx="44" rx="15" ry="9"/></g>`, { c: "h" })}`)}
          ${d.g("bask", 500, 280, basket, { c: "h slow" })}
          ${d.sign("sorry", 344, 92, "Sorry, not today", { size: 21 })}
          ${d.rule("Facts first, then the answer.", "No source, no answer.")}`),
        lines: [
          { by: "sudhir", say: "The model is like a famous guest chef. Give him nothing, and he makes something up.", do: (s) => { s.cam(210, 230, 1.25); s.show("odd"); s.move("lid", 30, -84, 1); } },
          { say: "He isn't lying. He's filling a gap.", gap: 0.8, do: (s) => { s.hide("odd", "lid"); s.cam(200, 210, 1.25); } },
          { say: "So a waiter writes the order down, and brings the right things from the store.", do: (s) => { s.cam(); s.hide("door"); s.show("bask"); s.move("bask", -304, 0, 1); } },
          { say: "And if the store has nothing, the waiter says: sorry, we don't have that.", gap: 0.8, do: (s) => { s.hide("bask", "note"); s.show("door", "hands", "sorry"); } },
          { say: "Facts first, then the answer. No source, no answer.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ fan: [1, 1, "Fan", "", { w: 104 }], app: [2, 1, "App", "", { w: 104 }], help: [3, 1, "Helper", "", { c: "h", w: 104 }], gate: [4, 1, "AI gate", "", { c: "h", w: 104, fill: "#ffd54a" }], model: [4, 2, "AI model", "", { w: 112, fill: "#e6dcff" }], rules: [3, 3, "Our rules", "", { drum: true }] },
          ["fan>app", "app>help", "help>gate", "gate>model", "help>rules"], `
          ${d.phone("ph", 196, 228, `${d.text(0, -30, "No refund.", { size: 17.5, w: 800 })}${d.text(0, 0, "Sell it on.", { size: 17.5, w: 700 })}${d.text(0, 46, "[1]", { size: 24, w: 800, fill: "#3b6ea5" })}`, { s: 0.85, c: "h" })}
          ${d.g("oldp", 500, 254, sheet(d, "Old"), { c: "h slow" })}${d.g("newp", 596, 254, sheet(d, "New"), { c: "h slow" })}
          ${d.then("Before: invented", "Now: with its source", 356)}`),
        lines: [
          { say: "Now a helper on our side takes the question. It looks for the right page first.", do: (s) => { s.show("help"); s.send([[92, 70], [244, 70], [396, 70]], { t: "Money back?", wait: 500, ms: 800 }); s.send([[396, 246], [396, 70]], { t: "page", fill: "#fff", wait: 2400, ms: 1000 }); } },
          { say: "Then question and page go to the model together, through one guarded gate.", do: (s) => { s.show("gate"); s.send([[396, 70], [548, 70], [548, 158]], { t: "Question + page", wait: 700, ms: 1100 }); } },
          { say: "No refund, says the assistant. But you can sell your ticket on. Here's the rule.", gap: 0.8, do: (s) => s.show("ph", "before", "after") },
          { say: "The price: somebody must keep the pages right. An old page gives an old answer.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("oldp", "newp"); s.move("oldp", -16, 100, 1); s.move("newp", -96, 0, 1); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["It speaks for you:", "give it your facts"], "\"I don't know\" is fine", "Keep the pages fresh", `
          ${chef(d, 105, 254, 0.95)}
          <g transform="translate(40 344) scale(.75)">${basket}</g>
          <g transform="translate(174 332)"><rect x="-18" y="-26" width="36" height="48" rx="4" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-10 -14h20M-10 -4h20M-10 6h14" stroke="#9fb3c4" stroke-width="3"/></g>
          ${d.g("curry", 108, 350, `${plate}<path d="M-38 0C-30 -26 30 -26 38 0Z" fill="#e8a33d"/><circle cx="-12" cy="-10" r="5" fill="#d2452f"/><circle cx="12" cy="-12" r="4" fill="#4f9a6a"/><path d="M-12 -30q-8 -10 0 -20M12 -30q-8 -10 0 -20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("lid", 108, 350, cloche, { c: "slow" })}`),
        lines: [
          { by: "sudhir", say: "Your assistant speaks for you? Then give it your facts.", do: (s) => s.show("l1") },
          { by: "rupali", say: "And \"I don't know\" is a good answer.", gap: 0.7, do: (s) => s.show("l2", "l3") },
          { say: "And the chef? Today he cooks from the menu. Only the hat has grown a little.", gap: 0.9, do: (s) => { s.hide("lid"); s.show("curry"); s.move("hat", 0, 0, 1.22); } },
          { say: "On the page, two fans ask the same question, word for word. One of them gets the wrong gate time.", do: (s) => s.cam() },
        ] },
    ] };
})();
