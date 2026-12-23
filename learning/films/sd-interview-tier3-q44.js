/* Interview film: The light goes out in the middle of the show (system design, question 44) */
(() => {
  // the interview room: the same in every interview film
  const plant = `<g transform="translate(46 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d) => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 170, 262, 1.3)}${d.who("tanay", 470, 262, 1.3)}${d.table()}${d.cups(236, 390)}`;
  const tiny = (x, y, c) => `<g transform="translate(${x} ${y})"><circle cy="-22" r="7" fill="#b97a4b"/><path d="M-9 2Q-9 -14 0 -14Q9 -14 9 2Z" fill="${c}"/><rect x="6" y="-16" width="6" height="10" rx="1.5" fill="#dff1ff"/></g>`;
  // a small festival stage centred on x, floor at y 0; its light is a part of its own
  const stage = (d, id, x, y, lit = true, s = 1, c = "") => d.g(id, x, y, `<rect x="-78" y="-112" width="156" height="112" fill="#3b3350"/>${d.g(id + "light", 0, 0, `<rect x="-70" y="-104" width="140" height="100" fill="#ffd98a"/><ellipse cy="-52" rx="96" ry="78" fill="#ffd98a" opacity=".22"/>`, { c: lit ? "" : "h" })}<path d="M-78 -112H-44Q-46 -50 -70 -6H-78ZM78 -112H44Q46 -50 70 -6H78Z" fill="#a8433f"/><path d="M-86 -126H86V-108H-86Z" fill="#7a4b2a"/><rect x="-88" y="-6" width="176" height="18" rx="4" fill="#8a5f45"/>`, { s, c });
  const torch = `<rect x="-34" y="-11" width="52" height="22" rx="6" fill="#3f6f8e"/><path d="M18 -11L34 -18V18L18 11Z" fill="#8f9aa6"/><ellipse cx="34" rx="5" ry="18" fill="#dfe8ee"/><rect x="-14" y="-16" width="16" height="7" rx="3" fill="#e5484d"/>`;
  const torchAt = (d, id, x, y, rot = -8) => d.g(id, x, y, `<g transform="rotate(${rot})">${torch}</g>`);
  const held = (d) => `${torchAt(d, "torch", 414, 298, 190)}<path d="M462 340Q452 310 424 302" stroke="#3c8a78" stroke-width="20" fill="none" stroke-linecap="round"/><ellipse cx="420" cy="301" rx="13" ry="11" fill="#b67a4c"/>`;
  const seats = (d, id, x, y) => d.g(id, x, y, [-44, -22, 0, 22, 44].map((k) => `<path d="M${k - 8} -12V8M${k - 8} 0H${k + 8}V12" stroke="#ffd54a" stroke-width="4" fill="none" stroke-linecap="round"/>`).join(""), { c: "h" });
  const curtain = (d, id, x, y) => d.g(id, x, y, `<path d="M-36 0H36V-10H-36Z" fill="#7a4b2a"/><path d="M-36 0H-18Q-22 14 -34 18ZM36 0H18Q22 14 34 18Z" fill="#c2483f"/><path d="M-18 0Q-9 10 0 0Q9 10 18 0Z" fill="#c2483f"/>`, { c: "h" });
  const map = (d) => `<rect x="300" y="52" width="260" height="150" rx="8" fill="#fffdf6" stroke="#8a6a4a" stroke-width="4"/><path d="M322 130Q340 90 390 104T470 92Q540 92 540 130T470 168Q430 148 390 170T322 130Z" fill="#cfe0c4"/>
    ${[[360, "we"], [440, "r2"], [510, "r3"]].map(([x, id]) => `<circle cx="${x}" cy="128" r="11" fill="#8d96a0"/>${d.g(id, x, 128, `<circle r="24" fill="#ffd54a" opacity=".35"/><circle r="11" fill="#f0a92c"/>`)}`).join("")}
    ${d.text(372, 82, "West Europe", { size: 18, w: 750 })}`;
  const web = (d) => `${d.grid()}
    ${d.wire("in", 320, 76, 320, 113, "h")}${d.wire("a", 290, 167, 130, 223, "h")}${d.wire("b", 320, 167, 320, 223, "h")}${d.wire("c", 350, 167, 510, 223, "h")}`;
  window.LabFilm.films["sd-interview-tier3-q44"] = { title: "The light goes out in the middle of the show", cast: { ...window.LabFilm.team },
    scenes: [
      { name: "The dark stage", draw: (d) => `<rect width="640" height="400" fill="#3d3a66"/><path d="M0 250H640V400H0Z" fill="#4f6a4c"/>
          ${stage(d, "s1", 110, 290)}${stage(d, "s2", 320, 290)}${stage(d, "s3", 530, 290)}
          ${[110, 320, 530].map((x, k) => d.g("crowd" + k, x, 340, tiny(-52, 0, "#c96f4a") + tiny(-18, 14, "#5c6f9e") + tiny(18, 2, "#4f7a55") + tiny(52, 16, "#b0812f"))).join("")}
          ${d.title("The light goes out", "in the middle of the show", 60)}`,
        lines: [ { say: "Three stages, one big show. And then one stage goes dark.", gap: 0.8, do: (s) => { s.hide("s1light"); s.move("crowd0", 14, -6); } } ] },
      { name: "The question", draw: (d) => `${room(d)}${held(d)}
          ${d.sign("mins", 300, 56, "The first 30 minutes?", { size: 26 })}
          ${d.sign("click", 372, 228, "click", { size: 18, fill: "#ffd9a8" })}`,
        lines: [
          { by: "madhavi", say: "A whole cloud region goes down in the middle of a big sale. What do you do in the first thirty minutes?", cap: "A cloud region goes down in a big sale. What do you do in the first 30 minutes?", gap: 0.8, do: (s) => { s.cam(250, 190, 1.12); s.show("mins"); } },
          { by: "tanay", say: "Good that I always carry a torch! One moment. It doesn't work.", gap: 0.8, do: (s) => { s.hide("mins"); s.cam(420, 250, 1.45); s.show("click"); s.on("torch", "shake"); } },
          { by: "madhavi", say: "Did you ever test it?", gap: 0.8, do: (s) => { s.hide("click"); s.off("torch", "shake"); s.cam(320, 220, 1.12); } },
        ] },
      { name: "The quiet region", draw: (d) => `${d.room("#e8dfd0", "#bfa98c", { sky: "" })}${map(d)}
          ${d.who("nikhil", 150, 262, 1.25)}${d.table()}
          ${d.g("tea", 244, 318, `<path d="M-18 -30h36l-5 32h-26z" fill="#fff"/><path d="M18 -24q14 2 2 18" stroke="#fff" stroke-width="5" fill="none"/><path d="M-13 -24h26l-2 9h-22z" fill="#a85f2c"/><path d="M-6 -40q-7 -10 0 -18M8 -40q-7 -10 0 -18" stroke="#8a6a4a" stroke-width="3" fill="none" stroke-linecap="round"/>`)}
          ${d.g("empty", 250, 130, d.phone("ph", 0, 0, d.text(0, 6, "empty", { size: 24, fill: "#5b6470" }), { s: 0.75 }), { c: "h" })}
          ${d.sign("changes", 430, 250, "Changes tonight: ?", { size: 22 })}`,
        lines: [
          { say: "Tonight there's a worldwide sale. Suresh keeps the site running." },
          { say: "Suddenly, every test call to West Europe fails. Buyers there see an empty page.", gap: 0.6, do: (s) => { s.hide("we"); s.show("empty"); s.cam(340, 140, 1.25); } },
          { by: "nikhil", say: "It's quiet over there. Not the nice kind of quiet.", gap: 0.8, do: (s) => { s.cam(190, 240, 1.35); s.move("tea", -14, 6); } },
          { say: "Nobody touched anything tonight. Or did somebody?", gap: 0.8, do: (s) => { s.cam(); s.show("changes"); } },
        ] },
      { name: "How the site works", draw: (d) => `${web(d)}
          ${d.node("buyers", 320, 50, "Buyers", { w: 140, c: "h" })}${d.node("door", 320, 140, "Entrance", { w: 140, c: "h", fill: "#ffd54a" })}
          ${d.node("we", 110, 250, "West Europe", { w: 150, c: "h" })}${d.node("r2", 320, 250, "Region 2", { w: 150, c: "h" })}${d.node("r3", 530, 250, "Region 3", { w: 150, c: "h" })}
          ${curtain(d, "k1", 110, 214)}${curtain(d, "k2", 320, 214)}${curtain(d, "k3", 530, 214)}
          ${d.drum("stock", 110, 350, "Stock list", { c: "h", w: 140 })}`,
        lines: [
          { say: "Think of the three stages. Each stage is a cloud region.", do: (s) => s.show("we", "r2", "r3", "k1", "k2", "k3") },
          { say: "At the entrance, a guide shows every buyer the way.", do: (s) => { s.show("buyers", "door", "in", "a", "b", "c"); s.send([[320, 50], [320, 140], [110, 250]], { t: "🙂", wait: 300 }); s.send([[320, 50], [320, 140], [320, 250]], { t: "🙂", wait: 700 }); s.send([[320, 50], [320, 140], [530, 250]], { t: "🙂", wait: 1100 }); } },
          { say: "The guide asks each region again and again: are you well?", gap: 0.8, do: (s) => { s.send([[320, 140], [320, 250]], { t: "well?" }); s.send([[320, 250], [320, 140]], { t: "yes", fill: "#c9f2d6", wait: 1100 }); s.send([[320, 140], [110, 250]], { t: "well?", wait: 2000, stop: true }); } },
          { say: "And one region keeps the list of the stock.", do: (s) => { s.show("stock"); s.on("we", "hot"); } },
        ] },
      { name: "Rohan's idea", draw: (d) => `${room(d)}${torchAt(d, "torch", 316, 316)}
          ${d.g("beams", 316, 170, [-64, -32, 0, 32, 64].map((r) => `<g transform="rotate(${r})"><path d="M-4 40L-18 -110H18L4 40Z" fill="#ffd54a" opacity=".5"/></g>`).join(""), { c: "h" })}
          ${d.g("move", 0, 0, stage(d, "dark", 150, 86, false, 0.65) + stage(d, "bright", 370, 86, true, 0.65) + `<path d="M212 46H300" stroke="#5b4a7a" stroke-width="7" stroke-linecap="round"/><path d="M290 32L312 46L290 60Z" fill="#5b4a7a"/>`, { c: "h" })}
          ${d.g("full", 370, 88, [-42, -26, -10, 6, 22, 38].map((x, k) => tiny(x, k % 2 * 8, ["#c96f4a", "#5c6f9e", "#4f7a55"][k % 3])).join("") + [-34, -16, 2, 20, 34].map((x, k) => tiny(x, 24, ["#b0812f", "#7d5a94"][k % 2])).join(""), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "I'd call all engineers. Everybody takes a torch and looks for the fault!", do: (s) => { s.cam(330, 210, 1.08); s.show("beams"); } },
          { by: "madhavi", say: "And who talks to the people in the dark?", gap: 0.8, do: (s) => { s.hide("beams"); s.cam(240, 220, 1.25); } },
          { by: "tanay", say: "Nobody. Hmm. Then I'd wait. The cloud guides them.", do: (s) => { s.cam(330, 180, 1.1); s.show("move"); } },
          { by: "madhavi", say: "And is there enough space for them?", gap: 0.8, do: (s) => { s.show("full"); s.cam(); } },
          { by: "tanay", say: "Oh. So what comes first?", gap: 0.8, do: (s) => s.cam() },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(0, 2, "Minute 2 of the outage"),
        lines: [
          { say: "Now you. One region is dark, and many engineers join the call. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Ask everybody to look for the fault at the same time" },
            { l: "B", t: "Name one leader, give out roles, and ask: is it us?" },
            { l: "C", t: "Wait, because the cloud moves everything by itself" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It feels quick. But nobody decides, and nobody tells the buyers. B is better: one leader, clear roles, and the question \"Is it us?\"",
            B: "Good choice! One person decides, one repairs, one talks to the buyers. And if it was your own change, you just take it back.",
            C: "It moves the visitors, yes. But the data, the space and the messages need people. B is better: one leader, clear roles, and the question \"Is it us?\"" } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e8dfd0", "#bfa98c", { sky: "" })}${map(d).replace(/x="300" y="52"/, 'x="300" y="52"')}
          ${d.who("nikhil", 100, 262, 1.15)}${d.who("tanvi", 590, 262, 1.05)}${d.table()}
          ${d.g("list", 205, 88, d.sign("lh", 0, 0, ["Changes:", "last hour"], { size: 20, c: "" }))}
          ${d.g("tick", 205, 154, `<circle r="20" fill="#35c46a"/><path d="M-9 0l6 7l12 -14" stroke="#fff" stroke-width="5" fill="none"/>${d.text(0, 44, "No change", { size: 18, w: 750 })}`, { c: "h" })}
          ${["Leader", "Repairs", "Messages", "Notes"].map((t, k) => d.sign("role" + k, [130, 250, 390, 510][k], 362, t, { size: 20, fill: "#fffdf6" })).join("")}
          ${d.rule("First the roles, then the tools.", "Practise before it's dark.")}`,
        lines: [
          { by: "nikhil", say: "I lead the call. Did we change anything in the last hour?", do: (s) => { s.hide("we"); s.cam(); s.show("role0", "role1", "role2", "role3"); } },
          { say: "No, it's the region itself. And the guide already shows people to the other stages.", gap: 0.8, do: (s) => { s.show("tick"); s.send([[360, 128], [440, 128]], { t: "🙂", wait: 300, ms: 1400 }); s.send([[360, 128], [510, 128]], { t: "🙂", wait: 1200, ms: 1600 }); s.cam(320, 190, 1.04); } },
          { say: "It goes calmly, because they practised it. First the roles, then the tools.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("in", 320, 76, 320, 113)}${d.wire("b", 320, 167, 320, 223)}${d.wire("c", 350, 167, 510, 223)}
          ${d.node("buyers", 320, 50, "Buyers", { w: 140 })}${d.node("door", 320, 140, "Entrance", { w: 140, fill: "#ffd54a" })}
          ${d.node("we", 110, 250, "West Europe", { w: 150, fill: "#8d96a0" })}${d.g("back", 110, 250, d.node("we2", 0, 0, "West Europe", { w: 150, fill: "#fff0c2" }), { c: "h" })}${d.node("r2", 320, 250, "Region 2", { w: 150 })}${d.node("r3", 530, 250, "Region 3", { w: 150 })}
          ${d.drum("stock", 110, 350, "Stock list", { w: 140 })}
          ${d.bars("load", 24, 40, 180, [["Before", 100, "100%", "#8fc1ff"], ["Now", 150, "150%", "#ffd166"]])}
          ${d.g("extra", 520, 70, d.sign("e1", 0, -18, "Recommendations", { size: 18, c: "" }) + d.sign("e2", 0, 32, "View counts", { size: 18, c: "" }), { c: "h" })}
          ${d.sign("check", 500, 350, "Check later", { size: 20, fill: "#ffd9a8" })}
          ${d.g("buyer", 530, 130, d.phone("ph", 0, 0, ["You won't", "lose your", "place"].map((t, k) => d.text(0, -22 + k * 24, t, { size: 17, w: 800 })).join("")), { c: "h" })}
          ${d.sign("p10", 110, 190, "10%", { size: 22, fill: "#ffd54a" })}${d.sign("p25", 110, 190, "25%", { size: 22, fill: "#ffd54a" })}${d.sign("p50", 110, 190, "50%", { size: 22, fill: "#ffd54a" })}
          ${seats(d, "f1", 110, 300)}${seats(d, "f2", 320, 300)}${seats(d, "f3", 530, 300)}
          ${d.sign("free", 320, 350, "Free, just in case", { size: 22 })}`,
        lines: [
          { say: "The two other regions now get fifty percent more traffic.", cap: "The two other regions now get 50% more traffic.", do: (s) => s.show("load") },
          { by: "nikhil", say: "Turn off the extras! No recommendations, no view counts.", gap: 0.8, do: (s) => { s.show("extra"); s.move("extra", 0, -20); } },
          { by: "tanvi", say: "I move the stock list to a healthy region. The last seconds may be lost, so I check every record later.", do: (s) => { s.cam(); s.hide("extra"); s.move("stock", 210, 0); s.show("check"); } },
          { say: "The business pauses the sale. Buyers read: you won't lose your place.", gap: 0.6, do: (s) => { s.hide("load", "check"); s.show("buyer"); } },
          { say: "After forty minutes, the light comes back. But nobody runs back! First ten percent, then twenty-five, then fifty.", cap: "After 40 minutes, the light comes back. But nobody runs back! 10%, then 25%, then 50%.", gap: 0.8, do: (s) => { s.hide("buyer"); s.cam(); s.hide("we"); s.show("back", "p10"); s.send([[320, 140], [110, 250]], { t: "🙂", wait: 2500 }); s.send([[320, 140], [110, 250]], { t: "🙂🙂", wait: 3800 }); s.send([[320, 140], [110, 250]], { t: "🙂🙂🙂", wait: 5100 }); s.move("p10", -70, 0); s.show("p25"); s.show("p50"); s.move("p50", 80, 0); } },
          { say: "The price: each region needs free space for a lost neighbour, all the time.", gap: 0.8, do: (s) => { s.hide("p10", "p25", "p50", "stock"); s.show("f1", "f2", "f3", "free"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "One leader. Ask: is it us?", "Check the data. Don't rush back.", "Never practised? Only hope.", `
          ${stage(d, "t1a", 105, 140, true, 0.62)}${stage(d, "t2a", 58, 246, true, 0.6)}${stage(d, "t3a", 156, 246, true, 0.6)}
          ${d.g("beam", 108, 340, `<path d="M0 6L-84 -236H84Z" fill="#ffd54a" opacity=".38"/>`, { c: "h" })}
          ${torchAt(d, "torch", 108, 352, -90)}`),
        lines: [
          { by: "tanay", say: "One leader, clear roles. And ask: is it us?", do: (s) => s.show("l1") },
          { by: "tanay", say: "Move people, check the data, and don't hurry back.", do: (s) => s.show("l2") },
          { say: "If you never practised, you only hope. Rohan has a new battery now. And he tested it.", gap: 0.8, do: (s) => { s.show("l3", "beam"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
