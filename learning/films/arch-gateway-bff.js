/* The film of the gateway talk: a whole book to read one postcard */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "", o = {}) => d.room("#f0e3dc", "#cfae9f", { ...o, extra });
  const COL = ["#c2572b", "#2a6f97", "#7a3fa0", "#2f8f6b", "#b0812f", "#94485f"];
  const fig = (x, y, k, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 30Q-13 2 0 2Q13 2 13 30Z" fill="${COL[k % 6]}"/><circle cy="-8" r="9" fill="#b97a4b"/><path d="M-9 -11Q0 -23 9 -11Z" fill="#1f1b1a"/></g>`;
  const book = `<rect x="-70" y="-58" width="140" height="120" rx="6" fill="#7a3558"/><rect x="-60" y="-50" width="126" height="104" rx="3" fill="#fffdf6"/><rect x="-70" y="-58" width="26" height="120" rx="6" fill="#5c2740"/><path d="M-34 -30h86M-34 -12h86M-34 6h86M-34 24h64" stroke="#c9c2b8" stroke-width="4"/>`;
  const card = (d, w = 150) => `<rect x="${-w / 2}" y="-20" width="${w}" height="40" rx="4" fill="#fff1cf" stroke="#a8761f" stroke-width="2"/>${d.text(0, 6, "Gates open 11:00", { size: 17, w: 800 })}`;
  const spin = `<circle r="17" fill="none" stroke="#2a6f97" stroke-width="6" stroke-dasharray="78 30" stroke-linecap="round"/>`;
  const sheets = (x, y) => `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4].map((k) => `<rect x="${-20 + (k % 2) * 3}" y="${14 - k * 8}" width="40" height="7" rx="2" fill="#fffdf6" stroke="#0004"/>`).join("")}</g>`;
  const person = (d, id, x, y, cloth, s = 1) => d.g(id, x, y, `<path d="M-24 50Q-26 2 0 2Q26 2 24 50Z" fill="${cloth}"/><circle cy="-16" r="16" fill="#b97a4b"/><path d="M-16 -20Q0 -44 16 -20Q0 -28 -16 -20Z" fill="#1f1b1a"/><circle cx="-5" cy="-16" r="2" fill="#2a1b12"/><circle cx="5" cy="-16" r="2" fill="#2a1b12"/><path d="M-6 -8q6 4 12 0" stroke="#6b2a22" stroke-width="2" fill="none"/>`, { s });
  const paper = `<rect x="-13" y="-17" width="26" height="34" rx="2" fill="#fffdf6" stroke="#0005"/><path d="M-7 -6h14M-7 2h14" stroke="#8793a0" stroke-width="2.5"/>`;

  window.LabFilm.films["arch-gateway-bff"] = { title: "A whole book to read one postcard", cast: { ...T },
    scenes: [
      { name: "The postcard", draw: (d) => `<rect width="640" height="400" fill="#bfe0f2"/>${[[80, 90, 52, "#f08c2e"], [130, 70, 40, "#ffd54a"], [556, 96, 56, "#b0569a"], [506, 68, 36, "#4fb08a"], [590, 190, 34, "#ffd54a"], [52, 190, 34, "#4fb08a"]].map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".45"/>`).join("")}<path d="M0 300Q320 268 640 300V400H0Z" fill="#7fae62"/>
          ${d.g("book", 320, 200, `<rect x="-190" y="-130" width="380" height="270" rx="12" fill="#7a3558"/><rect x="-162" y="-116" width="340" height="242" rx="5" fill="#fffdf6"/><rect x="-190" y="-130" width="52" height="270" rx="12" fill="#5c2740"/>${[-90, -68, -46, 62, 84, 106].map((y) => `<path d="M-112 ${y}h260" stroke="#d5cec3" stroke-width="6"/>`).join("")}`)}
          ${d.g("card", 340, 206, card(d, 168))}`,
        lines: [{ say: "She only wants to know when the gates open. Her phone gets something much bigger.", gap: 0.8 }] },
      { name: "Eight seconds", draw: (d) => `${room(d, `${d.g("field", 130, 66, `<rect x="-92" y="-52" width="184" height="104" rx="6" fill="#bfe0f2" stroke="#8a5a35" stroke-width="5"/><path d="M-89 16h178v33h-178z" fill="#7fae62"/>${Array.from({ length: 9 }, (_, k) => fig(-70 + k * 17, 24 + (k % 2) * 6, k, 0.6)).join("")}<path d="M36 -14v-8" stroke="#2a6f97" stroke-width="7"/><path d="M48 -14v-16M60 -14v-24" stroke="#fff" stroke-width="7"/>`, { c: "h" })}`)}
          ${d.who("rupali", 96, 262, 1.15)}${d.who("milind", 552, 262, 1.15)}${d.table(300)}
          ${d.phone("ph", 290, 292, d.g("spin", 0, 0, spin), { s: 0.95 })}
          ${d.g("watch", 400, 318, `<rect x="-7" y="-52" width="14" height="12" rx="3" fill="#8a96a5"/><circle r="40" fill="#fffaf0" stroke="#46586a" stroke-width="7"/><path data-id="hand" d="M0 0V-26" stroke="#c23b3b" stroke-width="4" stroke-linecap="round"/>${d.g("stop", 0, 15, d.text(0, 0, "8", { size: 22, w: 800 }), { c: "h" })}`, { c: "h" })}
          ${d.num("n", 320, 90, "8 seconds", "until the page is there")}`,
        lines: [
          { say: "Monday morning. Pooja puts her phone on the table and starts a stopwatch.", do: (s) => { s.show("watch"); s.cam(320, 240, 1.05); } },
          { by: "milind", say: "Is it thinking?", gap: 0.8, do: (s) => s.cam(370, 220, 1.1) },
          { by: "rupali", say: "It's loading. This is what a fan sees at the festival gate.", do: (s) => { s.cam(290, 180, 1.08); s.show("field"); } },
          { say: "After eight seconds, the page is there. Most fans have left after four.", cap: "After 8 seconds, the page is there. Most fans have left after 4.", gap: 0.8, do: (s) => { s.cam(); s.hide("field"); s.show("stop", "n"); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${d.table()}
          ${d.laptop("lap", 190, 262, d.g("page", 0, 0, `<rect x="-90" y="-50" width="180" height="30" rx="4" fill="#c2572b"/>${[0, 1, 2].map((k) => `<rect x="${-90 + k * 63}" y="-12" width="54" height="38" rx="4" fill="#cfe0f5"/>`).join("")}<path d="M-90 40h180" stroke="#e8eef7" stroke-width="6"/>`, { c: "h" }))}
          ${d.phone("ph", 470, 250, `${d.g("spin", 0, 0, spin)}${d.g("qm", 0, 8, d.text(0, 0, "?", { size: 24, w: 800 }), { c: "h" })}`)}
          ${d.sign("q", 190, 110, "Services: quick", { size: 24 })}`,
        lines: [
          { say: "On the website, the same page is quick. The services answer in no time.", do: (s) => s.show("page", "q") },
          { say: "So what is the phone doing for eight seconds?", cap: "So what is the phone doing for 8 seconds?", gap: 0.9, do: (s) => { s.hide("q"); s.show("qm"); s.cam(470, 240, 1.4); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.g("weak", 0, 0, `<path d="M224 0q-18 50 0 100t0 100t0 100t0 100H290q-18 -50 0 -100t0 -100t0 -100t0 -100Z" fill="#8793a0" fill-opacity=".32"/>${d.text(256, 40, "Weak signal", { size: 18, w: 800, fill: "#ffd98a" })}`, { c: "h" })}
          ${d.wire("e", 142, 190, 438, 80, "h")}${d.wire("b", 142, 200, 438, 200, "h")}${d.wire("p", 142, 210, 438, 320, "h")}
          ${d.node("ph", 80, 200, "Phone", { icon: "📱", c: "h" })}${d.node("ev", 500, 80, "Events", { c: "h" })}${d.node("bk", 500, 200, "Booking", { c: "h" })}${d.node("pm", 500, 320, "Payments", { c: "h" })}
          ${d.g("six", 372, 40, d.text(0, 0, "1", { size: 40, w: 800, fill: "#fff", id: "count" }), { c: "h" })}
          ${d.g("stacks", 0, 0, `${sheets(44, 340)}${sheets(100, 340)}${sheets(156, 340)}`, { c: "h" })}
          ${d.g("grey", 0, 0, `<rect x="76" y="298" width="106" height="66" rx="6" fill="#5d6776" fill-opacity=".75"/>`, { c: "h" })}
          ${d.g("bigbook", 80, 190, book, { c: "h" })}${d.g("pc", 80, 214, card(d, 144), { c: "h" })}
          ${d.who("rupali", 78, 390, 0.8, { c: "h" })}`,
        lines: [
          { say: "To draw one page, the phone asks three services.", do: (s) => s.show("weak", "ph", "ev", "e", "bk", "b", "pm", "p") },
          { say: "It asks six times, and often it waits for one answer before the next question.", cap: "It asks 6 times, and often it waits for one answer before the next question.", do: (s) => { s.show("six"); s.set("count", "6"); [0, 1, 2, 3, 4, 5].forEach((k) => s.send([[80, 200], [500, [80, 200, 320][k % 3]], [80, 200]], { t: "?", wait: k * 700, ms: 1100 })); } },
          { say: "And each service sends everything it has. The phone uses a third of it.", gap: 0.7, do: (s) => { s.hide("six"); [80, 200, 320].forEach((y, k) => s.send([[500, y], [44 + k * 56, 340]], { t: "data", wait: k * 300, ms: 1200 })); s.show("stacks"); setTimeout(() => s.show("grey"), 2400); } },
          { by: "rupali", say: "I'm downloading a whole book to read one postcard.", gap: 0.9, do: (s) => { s.hide("stacks", "grey", "ph", "e", "b", "p"); s.show("bigbook", "pc", "rupali"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `<rect x="126" y="14" width="346" height="100" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/><path d="M178 44h60v42h-60zM250 66h90M340 34h80v62h-80z" stroke="#8a96a5" stroke-width="4" fill="none"/>`), ["ganesh", "rupali", "pournima", "sudhir"],
          { tea: false, extra: `${d.g("bk", 170, 350, `<g transform="scale(.62)">${book}</g>`)}
          ${d.g("cut", 92, 330, `<path d="M0 0L42 16M0 16L42 0" stroke="#5d6776" stroke-width="5" stroke-linecap="round"/><circle cx="-7" cy="-3" r="8" fill="none" stroke="#c23b3b" stroke-width="4"/><circle cx="-7" cy="19" r="8" fill="none" stroke="#c23b3b" stroke-width="4"/>`, { c: "h" })}
          ${d.g("sw", 410, 352, `<rect x="-72" y="-44" width="144" height="84" rx="10" fill="#46586a"/>${d.text(0, -20, "Phone / Web", { size: 18, w: 800, fill: "#fff" })}<rect x="-26" y="-6" width="52" height="24" rx="12" fill="#cfe0f5"/><circle cx="-13" cy="6" r="9" fill="#2a6f97"/>
            ${d.g("many", 0, 0, [-64, -48, 36, 52].map((x) => [-4, 8, 20].map((y) => `<rect x="${x}" y="${y}" width="12" height="8" rx="4" fill="#ffd54a"/>`).join("")).join(""), { c: "h" })}
            ${d.g("more", 0, 0, Array.from({ length: 8 }, (_, k) => `<rect x="${-60 + k * 16}" y="26" width="12" height="8" rx="4" fill="#ffd54a"/>`).join(""), { c: "h" })}`, { c: "h" })}` }),
        lines: [
          { by: "ganesh", say: "Then the services send less. To everybody.", do: (s) => { s.show("cut"); s.move("cut", 14, -6); s.cam(260, 230, 1.15); } },
          { by: "rupali", say: "The website needs the whole book. It shows the seats, the artists, everything.", gap: 0.7, do: (s) => { s.hide("cut"); s.move("bk", 74, -42, 1.1); s.cam(260, 230, 1.2); } },
          { by: "pournima", say: "Could one helper do it, with a switch for phone and website?", do: (s) => { s.show("sw"); s.cam(370, 240, 1.15); } },
          { by: "sudhir", say: "In a year, that box has a hundred switches.", gap: 0.8, do: (s) => { s.cam(420, 260, 1.3); s.show("many"); setTimeout(() => s.show("more"), 900); } },
          { by: "sudhir", say: "Who knows best what the phone needs?", gap: 0.9, do: (s) => { s.hide("sw"); s.cam(300, 210, 1.1); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(9, 30, "Monday 9:30. The next festival has a weak signal, too"),
        lines: [
          { say: "Now you. The phone needs little, the website needs a lot. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "All services send less, to everybody" },
            { l: "B", t: "One helper for all, with many switches" },
            { l: "C", t: "A small helper for each kind of app" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The phone gets quicker. But the website loses half its page. C is better: each one gets what it shows.",
            B: "That works for a while. Then two teams change the same box, and wait for each other. C is better: two small helpers.",
            C: "Good choice! The phone asks once, and gets a postcard. The website keeps its book." } },
        ] },
      { name: "The two directors", draw: (d) => `<rect width="640" height="400" fill="#f6ecd8"/><path d="M0 290H640V400H0Z" fill="#d9b98c"/>
          ${[250, 320, 390].map((x) => `<rect x="${x - 27}" y="80" width="54" height="120" rx="4" fill="#8a5a35"/><circle cx="${x + 16}" cy="142" r="4" fill="#ffd54a"/>`).join("")}
          ${person(d, "dl", 80, 210, "#2a6f97", 1.4)}${person(d, "dr", 560, 210, "#7a3fa0", 1.4)}
          <rect x="20" y="262" width="130" height="22" rx="4" fill="#a8743f"/><rect x="490" y="262" width="130" height="22" rx="4" fill="#a8743f"/><path d="M36 284v50M134 284v50M506 284v50M604 284v50" stroke="#8a5a35" stroke-width="9"/>
          <g transform="translate(122 244)">${paper}</g>${sheets(506, 240)}<g transform="translate(606 240)">${[0, 1, 2, 3, 4].map((k) => `<rect x="-14" y="${14 - k * 10}" width="28" height="9" rx="2" fill="${COL[k]}"/>`).join("")}</g>
          ${person(d, "al", 196, 320, "#2f8f6b")}${person(d, "ar", 444, 320, "#b0812f")}
          ${d.g("pl", 232, 340, `<g transform="translate(-6 0) rotate(-12)">${paper}</g><g transform="translate(4 2)">${paper}</g><g transform="translate(14 0) rotate(12)">${paper}</g>`, { c: "h" })}
          ${d.g("pr", 408, 340, `<g transform="translate(-6 0) rotate(-12)">${paper}</g><g transform="translate(4 2)">${paper}</g>`, { c: "h" })}
          ${d.g("give", 150, 342, paper, { c: "h" })}
          ${d.rule("One helper for each kind of app.", "It carries, it makes no rules.")}`,
        lines: [
          { say: "Two directors, one company. One wants a single page. The other wants every number.", do: (s) => { s.cam(130, 250, 1.3); setTimeout(() => s.cam(510, 250, 1.3), 2800); } },
          { say: "They don't run from door to door. Each has an assistant.", do: (s) => { s.cam(); s.move("al", 54, -86); s.move("ar", -54, -86); setTimeout(() => { s.move("al", 0, 0); s.move("ar", 0, 0); s.show("pl", "pr"); }, 2200); } },
          { say: "The assistant asks all doors at once, and brings only what's needed.", gap: 0.7, do: (s) => { s.show("pl", "pr"); setTimeout(() => { s.hide("pl"); s.show("give"); s.move("give", -22, -96); }, 1500); } },
          { say: "One helper for each kind of app. It carries things, it makes no rules.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.g("weak", 145, 90, `<rect x="-26" y="-60" width="52" height="122" rx="14" fill="#8793a0" fill-opacity=".32"/>${d.text(0, -72, "Weak signal", { size: 17, w: 800, fill: "#ffd98a" })}`)}
          ${d.wire("pf", 110, 100, 200, 190, "")}${d.wire("wf", 122, 310, 200, 214, "")}
          ${d.wire("fh", 290, 180, 360, 112, "h")}${d.wire("fw", 290, 222, 360, 288, "h")}
          ${[90, 200, 310].map((y, k) => d.wire("h" + k, 483, 90, 508, y, "h") + d.wire("k" + k, 483, 310, 508, y, "h")).join("")}
          ${d.node("ph", 62, 90, "Phone", { w: 100 })}${d.node("web", 62, 310, "Website", { w: 120 })}${d.node("door", 250, 200, "Front door", { c: "h", w: 140 })}
          ${d.node("hp", 410, 90, "Phone helper", { c: "h", w: 150 })}${d.node("hw", 410, 310, "Web helper", { c: "h", w: 146 })}
          ${d.node("ev", 570, 90, "Events")}${d.node("bk", 570, 200, "Booking")}${d.node("pm", 570, 310, "Payments")}
          ${d.sign("r1", 410, 142, "No rules in here", { size: 16 })}${d.sign("r2", 410, 362, "No rules in here", { size: 16 })}
          ${d.sign("b4", 180, 374, "Before: 8 seconds", { size: 19, fill: "#ffc4b8" })}${d.sign("now", 420, 374, "Now: 1.2 seconds", { size: 19, fill: "#c9f2d6" })}`,
        lines: [
          { say: "Now there's one front door. It checks who is coming. Behind it, each app has its helper.", do: (s) => { s.show("door"); setTimeout(() => s.show("hp", "fh", "hw", "fw", "h0", "h1", "h2", "k0", "k1", "k2"), 2200); } },
          { say: "The phone asks once. The helper asks three services at the same time.", gap: 0.7, do: (s) => { s.show("door", "hp", "fh", "hw", "fw", "h0", "h1", "h2", "k0", "k1", "k2"); s.send([[62, 90], [250, 200], [410, 90]], { t: "?", wait: 300, ms: 1100 }); [90, 200, 310].forEach((y) => s.send([[410, 90], [570, y]], { t: "?", wait: 1500, ms: 800 })); s.send([[410, 90], [250, 200], [62, 90]], { t: "postcard", fill: "#fff1cf", wait: 2700, ms: 1200 }); } },
          { say: "Eight seconds became a little more than one.", cap: "8 seconds became 1.2 seconds.", gap: 0.8, do: (s) => s.show("b4", "now") },
          { say: "The price: two more services to look after. And prices and refunds never move in there.", do: (s) => { s.hide("b4", "now"); s.show("r1", "r2"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Different apps:", "each its own helper"], "The app team owns it", "Rules stay in the services", `
          <rect x="24" y="270" width="162" height="50" rx="5" fill="#7a3558"/><rect x="42" y="278" width="140" height="34" rx="2" fill="#fffdf6"/><path d="M50 290h122M50 300h122" stroke="#c9c2b8" stroke-width="3"/>
          <rect x="44" y="132" width="122" height="136" rx="16" fill="#23282f"/><rect x="52" y="146" width="106" height="108" rx="5" fill="#eef4fa"/>
          ${d.g("pc", 105, 200, card(d, 156))}
          ${d.g("sw", 105, 86, `<circle r="32" fill="#fffaf0" stroke="#46586a" stroke-width="6"/>${d.text(0, 8, "1.2", { size: 22, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "sudhir", say: "Do your apps need different things? Give each its own helper.", do: (s) => s.show("l1") },
          { by: "rupali", say: "And the team that builds the app looks after it.", gap: 0.7, do: (s) => s.show("l2", "l3") },
          { by: "milind", say: "It's open already? I hadn't even bent down!", gap: 0.9, do: (s) => { s.show("sw"); s.on("pc", "hop"); } },
          { say: "On the page, Mohan wants one small discount at the front door. Only a few lines, and a big trap.", do: (s) => { s.off("pc", "hop"); s.cam(); } },
        ] },
    ] };
})();
