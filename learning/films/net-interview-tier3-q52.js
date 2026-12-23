/* The interview film net-interview-tier3-q52: the ambulance lane at the toll gate */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const dec = (d, h, m, t) => d.stopwatch(h, m, t);
  const wheels = (a, b, y) => [a, b].map((x) => `<circle cx="${x}" cy="${y}" r="10" fill="#2b2f36"/><circle cx="${x}" cy="${y}" r="4" fill="#cfd6de"/>`).join("");
  const amb = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M-52 -46H20L34 -46L52 -22V0H-52Z" fill="#fffdf8" stroke="#8793a0" stroke-width="2"/><path d="M26 -38H32L44 -22H26Z" fill="#9fd0ea"/><path d="M-28 -34h10v-10h10v10h10v10h-10v10h-10v-10h-10z" transform="translate(2 5) scale(.85)" fill="#d2452f"/><rect x="-10" y="-56" width="20" height="10" rx="4" fill="#4cc3b0"/><path d="M-52 -8H52" stroke="#e8a33d" stroke-width="5"/>${wheels(-30, 30, 2)}`, { s, c });
  const car = (d, id, x, y, col, s = 1, c = "", top = "") => d.g(id, x, y, `${top}<path d="M-36 0V-16L-20 -20L-10 -34H16L26 -20L36 -16V0Z" fill="${col}"/><path d="M-12 -21L-6 -30H3V-21ZM8 -21V-30H14L20 -21Z" fill="#cfe8ef"/>${wheels(-21, 21, 2)}`, { s, c });
  const cake = `<g transform="translate(2 -34)"><rect x="-22" y="-22" width="44" height="22" rx="4" fill="#f6c6dd"/><rect x="-14" y="-38" width="28" height="16" rx="4" fill="#fffaf0"/><path d="M-22 -14q7 8 14 0q8 8 15 0q8 8 15 0" stroke="#a0567a" stroke-width="3" fill="none"/><path d="M0 -38v-9" stroke="#e8a33d" stroke-width="4"/><circle cy="-50" r="3.5" fill="#ff8f3d"/></g>`;
  const cakeCar = (d, id, x, y, s = 1, c = "") => car(d, id, x, y, "#4f7a9e", s, c, `<circle cx="7" cy="-25" r="6" fill="#a96b3d"/>${cake}`);
  const road = `<rect width="640" height="400" fill="#f6c99a"/><path d="M0 190Q160 150 320 188T640 180V400H0Z" fill="#c9a36c"/><path d="M0 232H640V330H0Z" fill="#6d7079"/><path d="M0 281H640" stroke="#f3e9c8" stroke-width="4" stroke-dasharray="26 20"/><circle cx="90" cy="150" r="24" fill="#ffe3a0"/>`;
  const toll = `<g>${[388, 468, 548].map((x) => `<g transform="translate(${x} 232)"><rect x="0" y="-60" width="54" height="60" fill="#e9dcc3"/><path d="M-8 -60L27 -92L62 -60Z" fill="#b8694a"/><rect x="12" y="-48" width="30" height="24" fill="#ffd98a" stroke="#7a4b2a" stroke-width="3"/></g>`).join("")}<path d="M372 232H626" stroke="#7a4b2a" stroke-width="7"/><path d="M574 312V258" stroke="#7a4b2a" stroke-width="9"/><path d="M574 264H462" stroke="#fffdf6" stroke-width="10" stroke-linecap="round"/><path d="M552 264h-14M512 264h-14M486 264h-10" stroke="#d2452f" stroke-width="10"/></g>`;
  const fence = (y) => `<g stroke="#8a5a35" stroke-width="7">${[...Array(23)].map((_, k) => 10 + k * 28).filter((x) => x < 150 || x > 240).map((x) => `<path d="M${x} ${y - 30}V${y + 12}"/>`).join("")}<path d="M0 ${y - 18}H150M0 ${y}H150M240 ${y - 18}H640M240 ${y}H640"/></g>`;
  const person = (d, id, x, y, o) => d.person(id, x, y, o);
  const man = (d, id, x, y, s, c = "") => d.person(id, x, y, { style: "short", hair: "#2a211d", cloth: "#3f74a8", skin: "#bd8050", s, c });
  const clockSmall = (d, x, y) => d.wallClock(x, y, 10, 10, 0.55);
  const lock = (d, id, x, y) => d.g(id, x, y, `<circle r="17" fill="#ffd54a"/><path d="M-6 -1V-6a6 6 0 0 1 12 0V-1" stroke="#33302c" stroke-width="3" fill="none"/><rect x="-9" y="-2" width="18" height="12" rx="2" fill="#33302c"/>`, { c: "h" });
  const boxes = (rep) => { const x = rep ? [1.75, 2.9, 4] : [1, 2.3, 3.6], z = rep ? [1.75, 2.9, 4] : [1.6, 2.9, 4], h = rep ? {} : { c: "h" }; return { build: [x[0], 1, "Build", "🔨", h], tests: [x[1], 1, "Tests", "✅", h], scan: [x[2], 1, "Scan", "🔍", h], trial: [z[0], 2.6, "Trial", "", h], watch: [z[1], 2.6, "Long watch", "", h], all: [z[2], 2.6, "Everybody", "", h] }; };
  const LINES = ["build>tests", "tests>scan", "scan>trial", "trial>watch", "watch>all"];
  const panel = (d, id, inner) => d.g(id, 346, 52, `<rect x="-138" y="-46" width="276" height="92" rx="22" fill="#fff"/><path d="M-130 8H-12M46 8H130" stroke="#8a5a35" stroke-width="6"/>${[-116, -90, -64, -38, -14, 48, 74, 100, 126].map((x) => `<path d="M${x} -8V26" stroke="#8a5a35" stroke-width="6"/>`).join("")}${inner}`, { c: "h" });

  window.LabFilm.films["net-interview-tier3-q52"] = { title: "The ambulance lane at the toll gate", cast: { ...T },
    scenes: [
      { name: "The toll gate", draw: (d) => `${road}${toll}${amb(d, "a", 80, 312, 1.1)}${[["#d2452f", 182], ["#4f7a55", 262], ["#e8a33d", 342], ["#7d5a94", 422], ["#3f74a8", 502]].map(([c, x], k) => car(d, "c" + k, x, 312, c, 0.95)).join("")}${d.title("The ambulance lane", "at the toll gate", 46).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#8a3a16")}${d.sign("wait", 80, 210, "Hurry!", { fill: "#ffd54a" })}`,
        lines: [
          { say: "The ambulance is in a hurry. But the queue at the toll gate is long.", gap: 0.8, do: (s) => { s.show("wait"); s.on("a", "hop"); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${amb(d, "toy", 446, 356, 0.5)}${d.sign("s1", 320, 58, "Repair needed now", { size: 24 })}${d.sign("s2", 320, 58, "Normal way: 50 minutes", { size: 24 })}`),
        lines: [
          { by: "madhavi", say: "It's the busiest week for a parcel company. Its tracking program needs a repair, now.", gap: 0.4, do: (s) => { s.cam(290, 200, 1.08); s.show("s1"); } },
          { by: "madhavi", say: "The normal way takes fifty minutes. Tushar asks for a way around it.", cap: "The normal way takes 50 minutes. Tushar asks for a way around it.", gap: 0.4, do: (s) => { s.hide("s1"); s.show("s2"); } },
          { by: "madhavi", say: "What do you tell him?", gap: 0.8, do: (s) => { s.hide("s2"); s.look("madhavi", 1.3); } },
          { by: "tanay", say: "Let the ambulance through!", gap: 0.8, do: (s) => { s.cam(340, 270, 1.3); s.move("toy", -122, 0); } },
        ] },
      { name: "The busy week", draw: (d) => `${d.room("#e6eef0", "#c2d0d4")}<path d="M16 124H170" stroke="#8a5a35" stroke-width="8"/><path d="M26 80h50v40h-50zM84 90h38v30H84zM128 72h36v48h-36z" fill="#c48d4c"/>${d.wallClock(448, 74, 2, 50, 1.1)}${d.g("pic", 290, 82, `<rect x="-92" y="-56" width="184" height="112" rx="8" fill="#d9ecc8" stroke="#7a4b2a" stroke-width="7"/><path d="M-76 -6H-6M22 -6H44" stroke="#8a5a35" stroke-width="5"/>${[-72, -52, -32, -12, 28].map((x) => `<path d="M${x} -18V10" stroke="#8a5a35" stroke-width="5"/>`).join("")}<ellipse cx="54" cy="30" rx="30" ry="16" fill="#5fb4e0"/>${d.g("path", 0, 0, `<path d="M-74 36C-30 36 -20 30 6 -6S44 8 52 24" stroke="#b8694a" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="10 8"/>`, { c: "h" })}`)}${d.who("chitralekha", 150, 258, 1.2)}${d.person("tushar", 500, 258, { style: "short", hair: "#1f1b1a", cloth: "#3f74a8", skin: "#a96b3d", s: 1.2 })}${d.table(314)}${d.laptop("lap", 292, 328, `${d.text(0, -8, "Repair:", { fill: "#fff", size: 30 })}${d.text(0, 30, "ready", { fill: "#7df0a8", size: 30, w: 800 })}`, { s: 0.75, c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "My repair is ready! And now we wait, and wait, and wait.", gap: 0.8, do: (s) => { s.show("lap"); s.cam(290, 230, 1.12); } },
          { say: "They had a way around before. It worked, until one day it didn't.", gap: 0.4, do: (s) => { s.cam(300, 140, 1.4); s.show("path"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system(boxes(false), LINES, `${d.g("three", 244, 260, `${[-34, 0, 34].map((x) => `<g transform="translate(${x} 0)"><circle cy="-8" r="10" fill="#ffd98a"/><path d="M-15 22Q0 -8 15 22Z" fill="#7df0a8"/></g>`).join("")}`, { c: "h" })}${d.g("clk", 396, 264, clockSmall(d, 0, 0), { c: "h" })}${d.g("q", 548, 150, `<circle r="28" fill="#ffd54a"/>${d.text(0, 13, "?", { size: 40, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "Every change is built, tested, and scanned for danger.", gap: 0.4, do: (s) => { s.show("build", "tests", "scan"); s.go("build", "tests", { t: "repair", wait: 900 }); s.go("tests", "scan", { t: "repair", wait: 2300 }); } },
          { say: "Then a few people try it, and somebody watches it for a long time.", gap: 0.4, do: (s) => { s.show("trial", "three", "watch", "clk"); } },
          { say: "Only then does everybody get it. So which part can an ambulance leave out?", gap: 0.8, do: (s) => { s.show("all", "q"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => interview(d, `${amb(d, "toy", 324, 356, 0.5)}${panel(d, "bub", `${amb(d, "a2", -70, 40, 0.8)}${cakeCar(d, "k", -92, 42, 0.7, "h slow")}`)}`),
        lines: [
          { by: "tanay", say: "I'd cut a hole in the fence, next to the gate!", gap: 0.8, do: (s) => { s.show("bub"); s.move("a2", 148, 0); } },
          { by: "madhavi", say: "And who drives through that hole next week?", gap: 0.8, do: (s) => { s.cam(300, 180, 1.08); } },
          { by: "tanay", say: "Everybody. Also the man with the cake.", gap: 0.8, do: (s) => { s.cam(350, 180, 1.08); s.hide("a2"); s.show("k"); s.move("k", 108, 0); } },
        ] },
      { name: "You decide", draw: (d) => dec(d, 2, 0, "2:00 at night, in the busiest week"),
        lines: [
          { say: "Now you. The repair is urgent, and the normal way is long. What do you build?", gap: 0.8, ask: [
            { l: "A", t: "A fast lane on the same road, without the long steps" },
            { l: "B", t: "A second road for urgent repairs, without any checks" },
            { l: "C", t: "The same road, but without the trial" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! It's much faster. But the scan, the trial and the yes of a second person stay.",
            B: "That hole stays open for everybody. A is better: a fast lane on the same road.",
            C: "Then a bad repair reaches everybody at once. A is better: leave out the long steps, and keep the trial." } },
        ] },
      { name: "The cause", draw: (d) => `${road}${toll}${fence(204)}<path d="M108 306C170 290 180 250 184 206S230 150 320 140M128 306C192 290 204 250 204 206S250 160 330 154" stroke="#7a5a3c" stroke-width="5" fill="none" stroke-dasharray="14 7"/>${cakeCar(d, "k", 86, 308, 1.2, "slow")}${d.rule("Go faster through the gate.", "Never go around it.")}`,
        lines: [
          { say: "Urgent repairs will always come. With no fast lane, people look for a hole.", gap: 0.4, do: (s) => { s.cam(250, 240, 1.3); s.move("k", 102, -88, 0.85); } },
          { say: "Go faster through the gate. Never go around it.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(true), LINES, `${d.who("chitralekha", 62, 300, 0.85)}${d.g("tic", 206, 140, `<rect x="-90" y="-19" width="180" height="38" rx="7" fill="#fffdf6" stroke="#e8a33d" stroke-width="3" stroke-dasharray="8 4"/>${d.text(0, 6, "Emergency number", { size: 17, w: 800 })}`, { c: "h" })}${lock(d, "l1", 606, 46)}${lock(d, "l2", 268, 222)}${man(d, "oc", 522, 326, 0.55, "h")}${d.g("ph", 556, 318, `<rect x="-12" y="-22" width="24" height="44" rx="5" fill="#23282f"/><rect x="-8" y="-16" width="16" height="30" fill="#eef4fa"/>`, { c: "h" })}${d.sign("yes", 388, 330, "Yes, from on call", { fill: "#ffd54a", size: 19 })}${d.then("Before: 50 minutes", "Fast lane: 12 minutes", 368)}${d.sign("price", 320, 370, "The price: long tests come later", { fill: "#ffd54a", size: 19 })}${d.node("late", 548, 310, "Long watch", { w: 130, c: "h" })}`, d.grid() + d.g("lane", 0, 0, `<path d="M206 70H548C640 70 640 140 548 140H206C120 140 120 211 206 211H548" stroke="#35c46a" stroke-width="18" fill="none" opacity=".7" stroke-linecap="round"/>`, { c: "h" })),
        lines: [
          { by: "chitralekha", say: "The fast lane has its own ticket: the number of the emergency. No number, no lane.", gap: 0.4, do: (s) => { s.show("tic", "lane"); } },
          { say: "It skips the long watch and the big load test. Never the scan or the trial.", gap: 0.4, do: (s) => { s.hide("tic"); s.on("watch", "dead"); s.hide("watch"); s.show("l1", "l2"); } },
          { say: "And at two at night, the person on call says yes. Nobody wakes a manager.", gap: 0.4, do: (s) => { s.show("oc", "ph", "yes"); } },
          { say: "Before, fifty minutes. In this example, the fast lane takes twelve.", cap: "Before: 50 minutes. In this example, the fast lane takes 12.", gap: 0.4, do: (s) => { s.hide("oc", "ph", "yes"); s.show("before", "after"); } },
          { say: "The price: the long tests run later. And the team looks back within two working days.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("price", "late"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Build the fast lane before you need it,", "on the same road."], "Cut waiting. Keep checks and a second person.", "Fast, but with a gate", `<g><path d="M20 318H190" stroke="#6d7079" stroke-width="12"/><path d="M36 312V176" stroke="#7a4b2a" stroke-width="10"/><path d="M36 184L150 112" stroke="#fffdf6" stroke-width="10" stroke-linecap="round"/><path d="M56 171l8 -5M92 148l8 -5M128 126l8 -5" stroke="#d2452f" stroke-width="11"/></g>${amb(d, "a", 104, 302, 0.9, "slow")}${cakeCar(d, "k", 62, 310, 0.8, "h")}`),
        lines: [
          { by: "tanay", say: "Build the fast lane before you need it, on the same road.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Leave out waiting time. Keep the checks, and a second person.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And the man with the cake? He waits in the queue, like everybody.", gap: 0.8, do: (s) => { s.show("l3", "k"); s.move("a", 46, 0); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.03); } },
        ] },
    ] };
})();
