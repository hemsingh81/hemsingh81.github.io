/* The film of question 66 of Solution Architect module 2: two hands on one fan */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every film
  const plant = `<g transform="translate(62 326)"><path d="M0 -38C-34 -60 -30 -100 -8 -84C-12 -124 20 -124 10 -84C34 -102 40 -62 4 -38Z" fill="#5d8f62"/><path d="M-22 -38H22L16 0H-16Z" fill="#b5653f"/></g>`;
  const interview = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(132, 498) + extra });
  const knobArt = `<circle r="34" fill="#f4ead2" stroke="#8a6a3a" stroke-width="5"/>${Array.from({ length: 12 }, (_, k) => `<path d="M0 -31v7" transform="rotate(${k * 30})" stroke="#8a6a3a" stroke-width="4"/>`).join("")}<circle r="17" fill="#e9d7ae"/><path d="M0 0V-22" stroke="#d2452f" stroke-width="6" stroke-linecap="round"/>`;
  const turning = `<g>${knobArt}<animateTransform attributeName="transform" type="rotate" values="-55;55;-55" dur="3s" repeatCount="indefinite"/></g>`;
  const fan = (x, y, s, spin = true) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -52V-8" stroke="#5b4636" stroke-width="10"/><g transform="scale(1 .34)"><g>${[0, 120, 240].map((a) => `<path d="M-14 -20C-34 -80 -26 -142 0 -144C26 -142 34 -80 14 -20Z" transform="rotate(${a})" fill="#c99a63" stroke="#7a4b2a" stroke-width="4"/>`).join("")}${spin ? `<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="5s" repeatCount="indefinite"/>` : ""}</g></g><ellipse rx="34" ry="19" fill="#7a4b2a"/></g>`;
  // An arm from the left (1) or the right (-1); the hand ends at 0, 0
  const arm = (dir, col, len = 480) => `<g transform="scale(${dir} 1)"><rect x="${-40 - len}" y="-22" width="${len}" height="44" rx="18" fill="${col}"/><rect x="-52" y="-17" width="36" height="34" rx="12" fill="#b67a4c"/><path d="M-26 -18Q6 -34 10 -20Q14 -12 -2 -8Q14 -4 10 6Q6 14 -8 10Q8 18 0 24Q-14 30 -26 18Z" fill="#b67a4c" stroke="#8d5a37" stroke-width="2"/></g>`;
  const plate = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-58" y="-58" width="116" height="116" rx="16" fill="#fffaf0" stroke="#c9b48f" stroke-width="5"/></g>`;
  const mail = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-9" width="26" height="18" rx="3" fill="#fff6dc" stroke="#8a6a3a" stroke-width="2"/><path d="M-13 -8L0 3L13 -8" fill="none" stroke="#8a6a3a" stroke-width="2"/></g>`;
  const worker = (x, y) => `<rect x="${x}" y="${y}" width="22" height="16" rx="4" fill="#8fc1ff"/><circle cx="${x + 11}" cy="${y + 8}" r="3" fill="#1f2f45"/>`;
  const map = (d, boxes, lines, extra) => d.system({ msg: [1, 2.5, "Messages", ""], cop: [2.6, 2.5, "Copies", "📦"], ...boxes }, ["msg>cop", ...lines], extra);

  window.LabFilm.films["sa-m02-q66"] = { title: "Two hands on one fan", cast: { ...T },
    scenes: [
      { name: "The fan", draw: (d) => `${d.room("#6e4a58", "#4d3442", { sky: "#f0a06a" })}${d.title("Two hands", "on one fan", 56)}${fan(320, 188, 0.95)}
          ${plate(320, 302)}<g transform="translate(320 302)">${knobArt}</g><g transform="translate(284 306)">${arm(1, "#3c8a78")}</g><g transform="translate(356 298)">${arm(-1, "#c96f4a")}</g>`,
        lines: [
          { say: "One fan, one knob, and two hands. It will not be a quiet evening.", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => interview(d, `${d.g("knob", 430, 300, `${knobArt}<ellipse cx="-14" cy="34" rx="20" ry="12" fill="#b67a4c"/><ellipse cx="20" cy="33" rx="15" ry="11" fill="#b67a4c"/>`)}${d.sign("jump", 210, 52, ["8 ... 60 ... 8 ... 60", "every 2 minutes"], { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Tanay has an interview today. He has a knob in his hand, and doesn't explain it.", gap: 0.8, do: (s) => s.cam(400, 215, 1.2) },
          { by: "madhavi", say: "A platform reads events. The number of copies jumps between eight and sixty, every two minutes. Why?", cap: "A platform reads events. The number of copies jumps between 8 and 60, every 2 minutes. Why?", gap: 0.8, do: (s) => { s.cam(260, 190, 1.12); s.show("jump"); } },
          { by: "tanay", say: "Sixty copies, and then eight? They hardly have time to sit down!", cap: "60 copies, and then 8? They hardly have time to sit down!", gap: 0.8, do: (s) => { s.hide("jump"); s.look("tanay", 1.3); } },
        ] },
      { name: "The jumping number", draw: (d) => `${d.room("#e6ddd0", "#c3b29c", { sky: "#bfe0f2" })}<rect x="30" y="34" width="380" height="252" rx="16" fill="#39434f"/><rect x="42" y="46" width="356" height="228" rx="8" fill="#20303f"/>
          ${d.g("n8", 220, 100, `${d.text(0, 0, "8", { size: 52, w: 800, fill: "#fff" })}${d.text(0, 26, "copies", { size: 20, fill: "#cfe0f0" })}`)}
          ${d.g("n60", 220, 100, `${d.text(0, 0, "60", { size: 52, w: 800, fill: "#ffd54a" })}${d.text(0, 26, "copies", { size: 20, fill: "#cfe0f0" })}`, { c: "h" })}
          ${Array.from({ length: 8 }, (_, k) => worker(54 + k * 28, 142)).join("")}
          ${d.g("extra", 0, 0, Array.from({ length: 52 }, (_, k) => worker(54 + ((k + 8) % 12) * 28, 142 + Math.floor((k + 8) / 12) * 20)).join(""), { c: "h" })}
          ${d.g("queue", 0, 0, `${d.text(60, 224, "Waiting messages", { size: 17, fill: "#cfe0f0", a: "start" })}${Array.from({ length: 11 }, (_, k) => mail(68 + k * 30, 248)).join("")}`, { c: "h" })}
          ${d.who("chitralekha", 520, 262, 1.25)}${d.table()}${d.cups(440, 590)}`,
        lines: [
          { say: "Chitralekha looks after this platform. She counts eight copies, and goes to get tea.", cap: "Chitralekha looks after this platform. She counts 8 copies, and goes to get tea.", gap: 0.4, do: (s) => s.cam() },
          { by: "chitralekha", say: "I'm back, and it's sixty. Who invited all these people?", cap: "I'm back, and it's 60. Who invited all these people?", gap: 0.8, do: (s) => { s.cam(); s.hide("n8"); s.show("n60", "extra"); } },
          { say: "Two minutes later, it's eight again. And the queue of messages isn't getting shorter.", cap: "2 minutes later, it's 8 again. And the queue of messages isn't getting shorter.", gap: 0.8, do: (s) => { s.hide("n60", "extra"); s.show("n8", "queue"); s.cam(); } },
        ] },
      { name: "The puzzle", draw: (d) => map(d, { cpu: [2.6, 1, "CPU scaler", ""], que: [2.6, 4, "Queue scaler", ""] }, ["cpu>cop", "que>cop"],
          `${d.g("env", 0, 0, `${mail(188, 202)}${mail(222, 202)}${mail(256, 202)}`, { c: "h" })}${d.sign("e8", 520, 70, "8 are enough", { size: 22, fill: "#dff5e3" })}${d.sign("e60", 520, 334, "60, please!", { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "Each scaler does its job correctly. So why is there no peace?", gap: 0.8 },
          { say: "The copies read messages. Mostly they wait, so their processor has little to do.", gap: 0.4, do: (s) => { s.show("env"); [0, 600, 1200].forEach((w) => s.go("msg", "cop", { t: "✉", wait: w })); } },
          { say: "The first scaler looks at the processor. It says: eight are enough.", cap: "The first scaler looks at the processor. It says: 8 are enough.", gap: 0.5, do: (s) => { s.show("e8"); s.on("cpu", "hot"); s.go("cpu", "cop", { t: "8", fill: "#c9f2d6" }); } },
          { say: "The second one looks at the waiting messages. It says: sixty, please!", cap: "The second one looks at the waiting messages. It says: 60, please!", gap: 0.8, do: (s) => { s.off("cpu", "hot"); s.show("e60"); s.on("que", "hot"); s.go("que", "cop", { t: "60" }); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${d.g("knob", 360, 340, `<g transform="scale(.8)">${knobArt}</g>`, { c: "slow" })}${d.sign("two", 210, 52, "8 and 60", { size: 26, fill: "#22303c", ink: "#ffd54a" })}
          ${d.g("pic", 566, 186, `<rect x="-62" y="-60" width="124" height="120" rx="10" fill="#fffdf6" stroke="#8a6a3a" stroke-width="4"/>${fan(0, -14, 0.36)}<g transform="translate(-10 34) scale(.26)">${arm(1, "#3c8a78", 150)}</g><g transform="translate(10 34) scale(.26)">${arm(-1, "#c96f4a", 150)}</g><circle cy="34" r="9" fill="#e9d7ae" stroke="#8a6a3a" stroke-width="2"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Maybe the scalers are too fast? I'd make them slower.", gap: 0.8, do: (s) => s.cam(320, 245, 1.1) },
          { by: "madhavi", say: "Then they'd still want eight and sixty, only later. Who owns the number?", cap: "Then they'd still want 8 and 60, only later. Who owns the number?", gap: 0.8, do: (s) => { s.cam(260, 190, 1.12); s.show("two"); } },
          { by: "tanay", say: "Oh. My brother turned the fan up, and I turned it down. Then I had the knob in my hand.", gap: 0.8, do: (s) => { s.hide("two"); s.cam(430, 220, 1.25); s.move("knob", 70, -56); s.show("pic"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 20, "16:20, and the number jumps every 2 minutes"),
        lines: [
          { say: "Now you. Two scalers turn the same knob. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Only act on big changes" },
            { l: "B", t: "Keep only the processor scaler" },
            { l: "C", t: "One scaler that looks at both numbers" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: { say: "This calms small jumps. But eight and sixty are far apart, so the fight goes on. C is better: one scaler that sees both numbers.", cap: "This calms small jumps. But 8 and 60 are far apart, so the fight goes on. C is better: one scaler that sees both numbers." },
            B: { say: "Now it's quiet. But the copies mostly wait, so it asks for about eight, and the queue grows. C is better: one scaler that sees both numbers.", cap: "Quiet now. But the copies mostly wait, so it asks for about 8, and the queue grows. C is better: one scaler that sees both numbers." },
            C: { say: "Good choice! It works out both answers and takes the larger one. One owner, one number, and no fight." } } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#6e4a58", "#4d3442", { sky: "" })}${plate(320, 200, 1.2)}<g data-id="still" transform="translate(320 200)">${knobArt}</g>${d.g("rot", 320, 200, turning, { c: "h" })}
          <g transform="translate(281 204)">${arm(1, "#3c8a78")}</g><g transform="translate(359 196)">${arm(-1, "#c96f4a")}</g>
          ${d.sign("s1", 130, 268, "CPU: 8", { size: 26, c: "" })}${d.sign("s2", 510, 268, "Queue: 60", { size: 26, c: "" })}
          ${d.g("wk", 0, 0, Array.from({ length: 9 }, (_, k) => worker(100 + k * 32, 44)).join(""), { c: "h" })}${d.sign("who", 490, 52, "Who reads what?", { size: 22, fill: "#ffd54a" })}
          ${d.g("row", 0, 0, `${Array.from({ length: 12 }, (_, k) => mail(60 + k * 32, 350)).join("")}<path d="M444 350Q540 356 548 300" stroke="#ffd54a" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M533 312L549 292L561 315Z" fill="#ffd54a"/>`, { c: "h" })}
          ${d.rule("One number needs one owner.", "Two owners make a fight.")}`,
        lines: [
          { say: "Here's the cause. The queue tool brings its own scaler, so there were two.", gap: 0.4, do: (s) => s.cam() },
          { say: "And each change made it worse. The copies share out the work again, and reading stops for a moment.", gap: 0.5, do: (s) => { s.show("rot", "wk", "who"); } },
          { say: "So the queue jumps, and the call for sixty comes again.", cap: "So the queue jumps, and the call for 60 comes again.", gap: 0.5, do: (s) => { s.hide("wk", "who"); s.show("row"); } },
          { say: "One number needs one owner. Two owners make a fight.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => map(d, { one: [2.6, 1, "One scaler", "⚖️"], cpu: [2.6, 4, "CPU scaler", ""] }, ["one>cop", "cpu>cop"],
          `${d.g("lc", 210, 70, `<circle r="11" fill="#35c46a"/>${d.text(-18, 7, "CPU", { size: 20, w: 800, fill: "#fff", a: "end" })}`, { c: "h" })}${d.g("lq", 460, 70, `<circle r="11" fill="#35c46a"/>${d.text(18, 7, "Queue", { size: 20, w: 800, fill: "#fff", a: "start" })}`, { c: "h" })}
          ${d.g("stairs", 0, 0, `<path d="M422 290H448V160H526V186H548V212H570V238H592V264H620" stroke="#ffd54a" stroke-width="6" fill="none" stroke-linejoin="round"/>${d.text(486, 148, "10 minutes", { size: 18, w: 800, fill: "#fff" })}${d.text(440, 318, "Up fast", { size: 18, w: 700, fill: "#a9ecc4" })}${d.text(574, 318, "Down slowly", { size: 18, w: 700, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("bef", 320, 290, "Before: 8 to 60, every 2 minutes", { size: 21, fill: "#ffe3dd" })}${d.sign("aft", 320, 348, "Now: down after 10 calm minutes", { size: 21, fill: "#dff5e3" })}
          ${d.sign("price", 320, 320, "The price: 10 extra minutes", { size: 24, fill: "#ffd1a8" })}`),
        lines: [
          { by: "chitralekha", say: "I remove one scaler. The other one gets both numbers.", gap: 0.4, do: (s) => { s.move("cpu", -230, 0); s.hide("cpu"); s.show("lc", "lq"); } },
          { by: "chitralekha", say: "Up is fast. Down is slow: first ten minutes of calm, then small steps.", cap: "Up is fast. Down is slow: first 10 minutes of calm, then small steps.", gap: 0.5, do: (s) => s.show("stairs") },
          { say: "Before, the number jumped every two minutes. Now it walks down the stairs.", cap: "Before, the number jumped every 2 minutes. Now it walks down the stairs.", gap: 0.4, do: (s) => { s.hide("stairs"); s.show("bef", "aft"); } },
          { say: "The price: after each rush, you pay up to ten minutes for extra copies.", cap: "The price: after each rush, you pay up to 10 minutes for extra copies.", gap: 0.5, do: (s) => { s.hide("bef", "aft"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "One number, one owner", "Up fast, down slowly", "Remove a scaler, don't add one", `
          ${fan(105, 122, 0.55, false)}${d.g("spin", 105, 122, fan(0, 0, 0.55), { c: "h" })}${plate(105, 232, 0.6)}<circle cx="105" cy="232" r="11" fill="#8a6a3a"/><g transform="translate(94 236) scale(.55)">${arm(1, "#5c6f9e")}</g>
          ${d.g("kn", 105, 344, `<g transform="scale(.75)">${knobArt}</g>`)}`),
        lines: [
          { by: "tanay", say: "First I look for the owner of the number, and I keep only one.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "Then one scaler sees both signals: up fast, and down slowly.", gap: 0.5, do: (s) => s.show("l2") },
          { say: "At home, his brother has the fan now. Tanay still has the knob.", gap: 0.8, do: (s) => { s.show("l3", "spin"); s.on("kn", "hop"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.off("kn", "hop"); s.cam(); } },
        ] },
    ] };
})();
