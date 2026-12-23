/* One interview question as a film: the newspaper that came twice (a restarted night job adds the same day again) */
(() => {
  const T = window.LabFilm.people({ shubhangi: ["w83", "Shubhangi, owner of the sales dashboard", { style: "bob", hair: "#1f1b1a", cloth: "#2f6b4a", skin: "#b97a4b", bindi: false }] });
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const iv = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const grey = (x, y, s) => `<path d="M${x - 20 * s} ${y - 96 * s}q18 -10 34 2" stroke="#c9ccd2" stroke-width="${4 * s}" fill="none" stroke-linecap="round"/><circle cx="${x - 33 * s}" cy="${y - 58 * s}" r="${3.5 * s}" fill="#e8b93a"/><circle cx="${x + 33 * s}" cy="${y - 58 * s}" r="${3.5 * s}" fill="#e8b93a"/>`;
  const boss = (d, x, y, s) => d.who("shubhangi", x, y, s).replace('<g class="smile">', `${grey(0, 0, 1)}<g class="smile">`);
  // A folded newspaper
  const news = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<rect x="-30" y="-20" width="60" height="40" rx="3" fill="#fbf8ee" stroke="#8d8775" stroke-width="2.5"/><path d="M-22 -11h44" stroke="#3d3a33" stroke-width="6"/><path d="M-22 1h18M-22 9h18M4 1h18M4 9h18" stroke="#9a968a" stroke-width="3"/>`, { s, c });
  const DOORS = [80, 210, 340, 470];
  const lane = () => `<rect width="640" height="400" fill="#f6dcc0"/><rect y="60" width="540" height="240" fill="#e8c39a"/>${DOORS.map((x, k) => `<rect x="${x - 36}" y="138" width="72" height="162" rx="30" fill="${["#5c7f9e", "#8a5a94", "#4f7a55", "#b0663f"][k]}"/><circle cx="${x + 20}" cy="222" r="5" fill="#f1cf6a"/><rect x="${x - 46}" y="298" width="92" height="12" fill="#a8988a"/><rect x="${x - 26}" y="84" width="52" height="36" rx="5" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="5"/>`).join("")}<path d="M0 310H640V400H0Z" fill="#b7a693"/>`;
  const cycle = (flat) => `<circle cx="-32" cy="0" r="22" fill="none" stroke="#333" stroke-width="5"/>${flat ? `<path d="M16 12C4 -6 14 -24 34 -23C54 -24 64 -6 52 12Z" fill="none" stroke="#333" stroke-width="5"/><path d="M6 17H62" stroke="#333" stroke-width="10" stroke-linecap="round"/><path d="M68 4l14 -6M70 14h16" stroke="#8a7a68" stroke-width="3" stroke-linecap="round"/>` : `<circle cx="34" cy="0" r="22" fill="none" stroke="#333" stroke-width="5"/>`}<path d="M-32 0L-8 -30H24L34 0M-8 -30L4 0H-32M24 -30L20 -46H32" stroke="#c0392b" stroke-width="5" fill="none" stroke-linejoin="round"/>`;
  const boy = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-14 46L-18 96M14 46L18 96" stroke="#3d4a63" stroke-width="15" stroke-linecap="round"/>${d.person(id + "-p", 0, 0, { style: "curly", hair: "#2a211d", cloth: "#d28b3c", skin: "#b97a4b", s: 0.72 })}`, { c });
  const clockOf = (d, id, x, y, h, m, label, c = "h") => d.g(id, x, y, `${d.wallClock(0, 0, h, m, 1.1)}<rect x="-38" y="40" width="76" height="30" rx="8" fill="#fffdf6"/>${d.text(0, 61, label, { size: 18, w: 800 })}`, { c });
  const boxes = (h) => ({ stores: [1, 2, "Stores", "🏬", h], job: [2, 2, "Night job", "🌙", h], table: [3, 2, "Sales table", "", { drum: true, w: 136, ...h }], dash: [4, 2, "Dashboard", "📊", h] });
  const flow = ["stores>job", "job>table", "table>dash"];
  const steps = (d, id, x, y, c = "h") => d.sign(id, x, y, "Start again from step 1", { fill: "#fff6da", size: 18, c });
  const block = (d, id, x, y, fill, c = "") => d.g(id, x, y, `<rect x="-50" y="-17" width="100" height="34" rx="8" fill="${fill}"/>${d.text(0, 7, "Sunday", { size: 19, w: 800 })}`, { c });

  window.LabFilm.films["de-interview-tier3-q55"] = { title: "The same newspaper, delivered twice", cast: { ...T },
    scenes: [
      { name: "Two at every door", draw: (d) => `${lane()}
          ${DOORS.map((x, k) => news(d, "a" + k, x - 14, 326, 0.95) + news(d, "b" + k, x + 18, -40, 0.95, "slow h")).join("")}
          ${d.g("bike", 566, 352, cycle(false))}${boy(d, "boy", 540, 254)}
          ${d.g("head", 0, 0, `<rect x="90" y="8" width="460" height="108" rx="18" fill="#2a2350d9"/>${d.title("The same newspaper,", "delivered twice", 52)}`)}`,
        lines: [
          { say: "Good morning! Here's your newspaper. And here it is again.", gap: 0.8, do: (s) => { s.show("b0", "b1", "b2", "b3"); [0, 1, 2, 3].forEach((k) => s.move("b" + k, 0, 384)); } },
        ] },
      { name: "The question", draw: (d) => iv(d, `${d.g("roll", 548, 268, `<g transform="rotate(-28)"><rect x="-13" y="-44" width="26" height="92" rx="12" fill="#fbf8ee" stroke="#8d8775" stroke-width="2.5"/><path d="M-5 -30v64M5 -30v64" stroke="#9a968a" stroke-width="2.5"/></g>`)}
          ${d.sign("twice", 320, 84, "Sunday's sales: x 2", { size: 23 })}${news(d, "open", 470, 322, 2.1, "h")}`),
        lines: [
          { by: "madhavi", say: "A night job stopped, and somebody started it again. In the morning, Sunday's sales were doubled. Run the review.", gap: 0.8, do: (s) => { s.look("madhavi", 1.2); s.show("twice"); } },
          { by: "tanay", say: "Doubled? With my salary, I wouldn't say a word.", gap: 0.8, do: (s) => { s.hide("twice", "roll"); s.show("open"); s.look("tanay", 1.3); } },
        ] },
      { name: "The best Sunday ever", draw: (d) => `${d.room("#efe9dc", "#c6bca8", { sky: "", extra: `<rect x="26" y="50" width="112" height="120" rx="6" fill="#cfeaf8" stroke="#7a4b2a" stroke-width="7"/><path d="M82 50v120M26 110h112" stroke="#7a4b2a" stroke-width="4"/><path d="M40 170L10 300H170L130 170Z" fill="#fff3c4" opacity=".4"/>` })}
          ${boss(d, 220, 262, 1.25)}${d.table()}${d.cups(108)}
          ${clockOf(d, "clk", 598, 56, 7, 55, "07:55")}
          ${d.g("tab", 420, 204, `<rect x="-132" y="-130" width="264" height="246" rx="18" fill="#23282f"/><rect x="-120" y="-118" width="240" height="222" rx="8" fill="#f4f8fc"/>${d.text(0, 92, "", { size: 16 })}<path d="M-96 74H96" stroke="#c9d4dd" stroke-width="3"/>${d.g("tall", 0, 0, `<rect x="-96" y="-70" width="62" height="140" rx="6" fill="#ff9f43"/>${d.text(-64, -90, "8.2 million", { size: 19, w: 800 })}${d.text(-64, 92, "Sunday", { size: 17, w: 700 })}`, { c: "h" })}${d.g("real", 0, 0, `<rect x="34" y="0" width="62" height="70" rx="6" fill="#35a86a"/>${d.text(64, -20, "4.1 million", { size: 19, w: 800 })}${d.text(64, 92, "Real", { size: 17, w: 700 })}`, { c: "h" })}`)}
          ${d.g("photo", 420, 350, `<rect x="-36" y="-28" width="72" height="56" rx="4" fill="#fff" stroke="#8d8775" stroke-width="3"/><rect x="-28" y="-20" width="56" height="36" fill="#bfe0f2"/><path d="M-28 16L-8 -6L6 8L16 -2L28 16Z" fill="#5f9a6c"/><circle cx="16" cy="-10" r="6" fill="#ffd54a"/>`, { c: "slow h" })}`,
        lines: [
          { say: "It's Monday, five to eight. Shubhangi owns the sales dashboard.", cap: "It's Monday, 07:55. Shubhangi owns the sales dashboard.", gap: 0.4, do: (s) => { s.show("clk"); } },
          { by: "shubhangi", say: "Eight point two million on one Sunday! Did we sell the building, too?", cap: "8.2 million on one Sunday! Did we sell the building, too?", gap: 0.8, do: (s) => { s.cam(); s.show("tall"); } },
          { say: "The real number is four point one. And the pictures are on their way to the CEO.", cap: "The real number is 4.1. And the pictures are on their way to the CEO.", gap: 0.8, do: (s) => { s.show("real", "photo"); s.move("photo", 260, -10); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system(boxes({ c: "h" }), flow, `${clockOf(d, "c6", 92, 262, 6, 0, "06:00")}${clockOf(d, "c7", 244, 262, 6, 40, "06:40")}
          ${d.g("off", 244, 158, `<rect x="-67" y="-27" width="134" height="54" rx="12" fill="#5b6470d9"/>${d.text(0, 7, "Stopped", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${steps(d, "paper", 244, 262)}${d.g("q", 396, 270, d.text(0, 0, "?", { size: 60, w: 800, fill: "#ffd54a" }), { c: "h" })}`),
        lines: [
          { say: "Every night, a job collects the sales of all stores. It adds them to a table.", gap: 0.4, do: (s) => { s.show("stores", "job", "table", "dash"); s.send([[92, 158], [244, 158], [396, 158]], { t: "Sunday", wait: 1200, ms: 1200 }); } },
          { say: "At six, the job stopped. There was no more space. At six forty, somebody started it again.", cap: "At 06:00, the job stopped. There was no more space. At 06:40, somebody started it again.", gap: 0.4, do: (s) => { s.show("c6", "off"); s.hide("off"); s.show("c7"); s.on("job", "hot"); } },
          { say: "That's what the instructions said: start again from step one. So what went wrong?", gap: 0.8, do: (s) => { s.off("job", "hot"); s.hide("c6", "c7"); s.show("paper", "q"); } },
        ] },
      { name: "The first idea", draw: (d) => iv(d, `${news(d, "paper1", 462, 352, 1.3)}${d.bubble("human", 440, 84, "A human mistake!", { fill: "#fff1cf" })}
          ${steps(d, "steps", 214, 354)}${news(d, "second", 462, 352, 1.3, "slow h")}`),
        lines: [
          { by: "tanay", say: "Well, a person started it again. So it's a human mistake!", gap: 0.4, do: (s) => { s.look("tanay", 1.2); s.show("human"); } },
          { by: "madhavi", say: "The person followed the instructions. What let the mistake happen?", gap: 0.8, do: (s) => { s.hide("human"); s.cam(280, 240, 1.15); s.show("steps"); } },
          { by: "tanay", say: "The job doesn't know what it has already delivered. Like my newspaper boy!", gap: 0.8, do: (s) => { s.hide("steps"); s.look("tanay", 1.35); s.show("second"); s.move("second", 70, -34); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 0, "Monday, 09:00. The review begins"),
        lines: [
          { say: "Now you. What do you change first?", gap: 0.2, ask: [
            { l: "A", t: "Let the job start again by itself, five times" },
            { l: "B", t: "Tell everybody to be more careful at night" },
            { l: "C", t: "Let each run replace the day, and don't add to it" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Then you might get five more newspapers. C is better: make it safe to start again.",
            B: "They were careful. The next tired person does the same. C is better: change the job, not the people.",
            C: "Good choice! One run or five, Sunday is there only once." } },
        ] },
      { name: "The cause", draw: (d) => `${lane()}${DOORS.map((x, k) => news(d, "a" + k, x - 14, 326, 0.95) + news(d, "b" + k, x + 18, 344, 0.95, "h")).join("")}
          ${d.g("bike", 522, 358, cycle(true))}${boy(d, "boy", 576, 254, "slow")}
          ${d.sign("start", 535, 46, "Start at house 1", { fill: "#fff6da", size: 18 })}
          ${d.rule("Try again?", "Replace, don't add.")}`,
        lines: [
          { say: "The boy had been at every door. Then his bicycle stopped, on the way home.", gap: 0.4, do: (s) => { s.cam(470, 320, 1.5); s.on("bike", "shake"); } },
          { say: "The paper says: start again at house one. So he does.", gap: 0.4, do: (s) => { s.off("bike", "shake"); s.cam(); s.show("start"); s.move("boy", -430, 0); s.show("b0", "b1", "b2", "b3"); } },
          { say: "A second try must not add a second copy. Then anybody can press the button.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({}), flow, `
          ${d.who("chitralekha", 82, 340, 0.8)}${boss(d, 566, 340, 0.8)}
          ${block(d, "oldsun", 396, 252, "#ffb7a8", "slow h")}${block(d, "newsun", 250, 312, "#a9ecc4", "slow h")}
          ${d.g("shut", 472, 158, `<rect x="-7" y="-46" width="14" height="92" rx="5" fill="#e8a33d"/><path d="M-7 -26l14 14M-7 2l14 14" stroke="#7a4b2a" stroke-width="5"/>`, { c: "h" })}
          ${d.g("opened", 472, 158, `<rect x="-7" y="-78" width="14" height="44" rx="5" fill="#35a86a"/><rect x="-7" y="34" width="14" height="30" rx="5" fill="#35a86a"/>`, { c: "h" })}
          ${d.g("flag", 396, 78, `<path d="M-34 34V-28" stroke="#fff" stroke-width="5"/><path d="M-32 -28H42L30 -13L42 2H-32Z" fill="#35a86a"/>${d.text(1, -7, "Ready", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.then("Before: 8.2 million", "Now: 4.1 million", 222)}${d.sign("banner", 540, 224, "Not yet updated", { fill: "#fff1cf", size: 19 })}`),
        lines: [
          { by: "chitralekha", say: "Now the job takes Sunday out, and puts the new Sunday in.", gap: 0.4, do: (s) => { s.show("oldsun"); s.move("oldsun", -150, 60); s.show("newsun"); s.move("newsun", 146, -60); } },
          { say: "And the dashboard waits, until the numbers are ready and checked.", gap: 0.4, do: (s) => { s.hide("oldsun", "newsun"); s.show("shut", "flag"); s.hide("shut"); s.show("opened"); } },
          { say: "Started twice, Sunday was eight point two. Now it stays four point one.", cap: "Started twice, Sunday was 8.2. Now it stays 4.1.", gap: 0.8, do: (s) => { s.hide("opened", "flag"); s.show("before", "after"); } },
          { say: "The price: some mornings, you see yesterday's numbers, with a clear note.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("banner"); } },
          { by: "shubhangi", say: "Late is fine. Wrong isn't.", gap: 0.8, do: (s) => { s.look("shubhangi", 1.3); s.on("shubhangi", "hop"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "What let it happen?", "Safe to start again", "An owner and a date", `
          <rect x="50" y="84" width="110" height="234" rx="46" fill="#5c7f9e"/><circle cx="138" cy="214" r="7" fill="#f1cf6a"/><rect x="30" y="314" width="150" height="14" fill="#a8988a"/>
          ${news(d, "one", 104, 300, 1.6, "slow")}${d.g("hand", -90, 290, `<path d="M-90 30L-6 6" stroke="#8a4b6b" stroke-width="28" stroke-linecap="round"/><circle r="15" fill="#b97a4b"/>`, { c: "slow h" })}`),
        lines: [
          { by: "tanay", say: "Ask what let it happen, and not who did it.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Make every job safe to start again.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And give each repair an owner and a date.", gap: 0.8, do: (s) => { s.show("l3"); } },
          { say: "And at the door lies one newspaper. Now you can read it slowly.", gap: 0.4, do: (s) => { s.show("hand"); s.move("hand", 160, -40); s.move("one", 10, -50); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4 },
        ] },
    ] };
})();
