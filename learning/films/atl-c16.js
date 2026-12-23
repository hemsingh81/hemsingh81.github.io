/* The film of Chapter 16 of The Architecture Atlas: two truths about Tuesday */
(() => {
  const T = window.LabFilm.team;
  // A parrot lantern of green paper. The point 0,0 is the middle of the body; the string goes up
  const parrot = (d, id, x, y, { s = 1, c = "", flip = 1, tag = "" } = {}) => d.g(id, x, y, `<g transform="scale(${flip} 1)">
    <path d="M0 -74V-104" stroke="#d9b45a" stroke-width="4"/><circle cy="-107" r="6" fill="none" stroke="#d9b45a" stroke-width="4"/>
    <path d="M14 34L34 96L16 84L6 100L-6 44Z" fill="#1c7a48"/><path d="M-40 -20C-44 -90 38 -94 42 -20C46 40 18 58 0 58C-20 58 -38 34 -40 -20Z" fill="#35b56a"/>
    <path d="M-38 6C-26 14 26 14 41 6M-30 34C-18 42 20 42 33 34M-36 -40C-20 -34 24 -34 38 -40" stroke="#1f8a4d" stroke-width="2.5" fill="none"/>
    <path d="M8 -22C40 -22 48 14 34 44C16 32 4 6 8 -22Z" fill="#1f8a4d"/><path d="M-38 -44C-62 -46 -64 -22 -50 -12C-50 -24 -44 -28 -36 -28Z" fill="#e5484d"/>
    <circle cx="-16" cy="-46" r="13" fill="#fff"/><circle cx="-19" cy="-45" r="6" fill="#1d1a19"/><path d="M-30 -24C-14 -14 14 -14 32 -24" stroke="#ffd54a" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-12 -78q4 -16 14 -14q-4 8 0 14" fill="#ffb03a"/></g>${tag}`, { s, c });
  const small = (x, y, s = 0.3) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M14 34L34 96L6 100L-6 44Z" fill="#1c7a48"/><path d="M-40 -20C-44 -90 38 -94 42 -20C46 40 18 58 0 58C-20 58 -38 34 -40 -20Z" fill="#35b56a"/><path d="M-38 -44C-62 -46 -64 -22 -50 -12C-50 -24 -44 -28 -36 -28Z" fill="#e5484d"/><circle cx="-16" cy="-46" r="13" fill="#fff"/><circle cx="-19" cy="-45" r="6" fill="#1d1a19"/></g>`;
  const screen = (d, id, x, y, head, num, col, c = "") => d.g(id, x, y, `<rect x="-118" y="-70" width="236" height="140" rx="12" fill="#151d26" stroke="${col}" stroke-width="5"/>${d.text(0, -36, head, { size: 20, w: 700, fill: "#dbe6f0" })}${d.text(0, 22, num, { size: 56, w: 800, fill: col, id: id + "n" })}${d.text(0, 52, "crore rupees", { size: 17, w: 600, fill: "#a9b8c6" })}`, { c });
  const book = (d, id, x, y, name, n, col) => d.g(id, x, y, `<rect x="-112" y="-84" width="224" height="168" rx="8" fill="#fffdf6" stroke="${col}" stroke-width="5"/><rect x="-112" y="-84" width="224" height="36" rx="8" fill="${col}"/>${d.text(0, -59, name, { size: 20, w: 800, fill: "#fff" })}
    ${Array.from({ length: 14 }, (_, k) => { const x = -84 + (k % 7) * 28, y = -20 + Math.floor(k / 7) * 34; return k < n ? `<circle cx="${x}" cy="${y}" r="11" fill="#35c46a"/><path d="M${x - 5} ${y}l4 4l7 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>` : `<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="#e5484d" stroke-width="3" stroke-dasharray="5 4"/>`; }).join("")}${d.text(0, 66, n + " of 14 changes", { size: 20, w: 800, fill: n < 14 ? "#b3261e" : "#1f7a45" })}`, { c: "h" });
  const SH = [80, 190], CO = [250, 90], NI = [250, 290], WA = [410, 90], FI = [410, 290];

  window.LabFilm.films["atl-c16"] = {
    title: "Two truths about Tuesday",
    cast: { ...T,
      parrot1: { name: "The first parrot", color: "#8df5b4", voice: "af_bella", like: /samantha|tessa|karen/i, pitch: 1.6 },
      parrot2: { name: "The second parrot", color: "#ffdf57", voice: "am_fenrir", like: /rishi|aman|alex/i, pitch: 1.6 } },
    scenes: [
      { name: "Two parrots", draw: (d) => `${d.night()}<path d="M0 150Q320 176 640 150" stroke="#d9b45a" stroke-width="4" fill="none"/>
          ${parrot(d, "p1", 210, 280, { s: 1.1, flip: -1 })}${parrot(d, "p2", 430, 280, { s: 1.1 })}${d.bubble("b1", 130, 186, "Welcome!", { fill: "#dff5e3" })}${d.bubble("b2", 530, 186, "Goodbye!", { fill: "#fff1cf" })}${d.title("Two truths", "about Tuesday")}`,
        lines: [
          { say: "This is the story of one Tuesday with two sales numbers. And of two parrots.", gap: 0.4 },
          { by: "parrot1", say: "Happy Diwali! Welcome!", gap: 0.3, do: (s) => { s.hide("t1", "t2"); s.show("b1"); s.on("p1", "shake"); s.cam(250, 250, 1.3); } },
          { by: "parrot2", say: "Happy Diwali! Goodbye!", gap: 0.8, do: (s) => { s.off("p1", "shake"); s.hide("b1"); s.show("b2"); s.on("p2", "shake"); s.cam(390, 250, 1.3); } },
        ] },
      { name: "The finance head", draw: (d) => `${d.naksha()}${d.who("mandakini", 320, 262, 1.3)}${d.table()}${parrot(d, "p1", 120, 262, { s: 0.85, flip: -1 })}${parrot(d, "p2", 530, 262, { s: 0.85 })}
          ${d.sign("n", 320, 362, "49,200 parrots for 380 shops", { fill: "#1f8a4d", ink: "#fff", size: 23 })}${d.sign("q", 320, 362, "How much did we sell on Tuesday?", { fill: "#ffd54a", size: 24 })}`,
        lines: [
          { say: "Mandakini is head of finance for three hundred and eighty shops. They've ordered forty-nine thousand two hundred of these parrots.", cap: "Mandakini is head of finance for 380 shops. They've ordered 49,200 of these parrots.", gap: 0.3, do: (s) => s.show("n") },
          { by: "mandakini", say: "Two factories made them. Each one recorded the sentence itself.", gap: 0.6, do: (s) => { s.hide("n"); s.on("p2", "shake"); s.cam(410, 210, 1.3); } },
          { by: "mandakini", say: "But I have another question. How much did we sell on Tuesday?", gap: 0.6, do: (s) => { s.off("p2", "shake"); s.cam(); s.show("q"); } },
        ] },
      { name: "Two numbers", draw: (d) => `<rect width="640" height="400" fill="#d5e0e6"/><path d="M0 300H640V400H0Z" fill="#9fb0bb"/>
          ${screen(d, "wall", 150, 120, "Net sales, wall", "6.11", "#ffd54a", "h")}${screen(d, "fin", 490, 120, "Net sales, finance", "5.34", "#7fd0ff", "h")}
          ${d.who("mandakini", 320, 290, 1.2)}${d.table(350, "#7f929e")}${d.sign("avg", 320, 366, "Shall we take the average?", { fill: "#fff", size: 23 })}${d.sign("gap", 320, 366, "0.77 crore apart. Why?", { fill: "#e5484d", ink: "#fff", size: 25 })}`,
        lines: [
          { say: "The big screen on the wall says: six point one one crore rupees. Her finance page says: five point three four.", cap: "The big screen on the wall says: 6.11 crore rupees. Her finance page says: 5.34.", gap: 0.6, do: (s) => s.show("wall", "fin") },
          { by: "mandakini", say: "We had three meetings. In the third one, somebody proposed the average.", gap: 0.8, do: (s) => s.show("avg") },
          { say: "Both screens work. Both say: net sales. So why are there two truths?", gap: 0.9, do: (s) => { s.hide("avg"); s.show("gap"); s.on("wall", "shake"); s.on("fin", "shake"); } },
        ] },
      { name: "How the system works", draw: (d) => `${d.grid()}${d.wire("a", 146, 170, 184, 112)}${d.wire("b", 146, 210, 184, 268)}${d.wire("c", 316, 90, 346, 90)}${d.wire("e", 316, 290, 346, 290)}${d.wire("f", 474, 90, 504, 90)}
          ${d.node("shops", 82, 190, "380 shops", { w: 130 })}${d.node("live", ...CO, "Live counter", { w: 132 })}${d.node("night", ...NI, "Night job", { w: 132, icon: "🌙" })}${d.node("wall", ...WA, "Wall", { w: 126, icon: "📺" })}${d.node("fin", ...FI, "Finance", { w: 126, icon: "📄" })}${d.node("buy", 562, 90, "Buying", { w: 116 })}
          ${d.text(410, 150, "6.11", { size: 32, w: 800, fill: "#ffd54a", c: "h", id: "n1" })}${d.text(410, 350, "5.34", { size: 32, w: 800, fill: "#7fd0ff", c: "h", id: "n2" })}
          ${d.g("pile", 0, 0, [[520, 300], [548, 300], [576, 300], [604, 300], [534, 262], [562, 262], [590, 262], [548, 224], [576, 224], [562, 186]].map(([x, y]) => small(x, y, 0.32)).join(""), { c: "h" })}${d.sign("many", 538, 358, "18,000 too many", { fill: "#e5484d", ink: "#fff", size: 17 })}`,
        lines: [
          { say: "Here's the system. The shops send their bills, and the bills take two roads.", gap: 0.3, do: (s) => { s.send([SH, CO], { t: "Bill", fill: "#fff1cf", ms: 1300, wait: 900 }); s.send([SH, NI], { t: "Bill", fill: "#fff1cf", ms: 1300, wait: 900 }); } },
          { say: "On the first road, a live counter adds each bill at once. That's the wall.", gap: 0.4, do: (s) => { s.on("live", "hot"); s.send([CO, WA], { t: "+ 1", fill: "#ffd54a", ms: 1000 }); s.show("n1"); } },
          { say: "On the second road, a job runs at two in the night. That's the finance page.", gap: 0.4, do: (s) => { s.off("live", "hot"); s.on("night", "hot"); s.send([NI, FI], { t: "Sum", fill: "#bfe6ff", ms: 1000 }); s.show("n2"); } },
          { say: "The buying desk believes the wall. It orders eighteen thousand parrots too many.", cap: "The buying desk believes the wall. It orders 18,000 parrots too many.", gap: 0.8, do: (s) => { s.off("night", "hot"); s.send([WA, [562, 90]], { t: "6.11", fill: "#ffd54a", ms: 900 }); s.show("pile", "many"); s.on("pile", "shake"); } },
        ] },
      { name: "The team", draw: (d) => `${d.naksha()}${d.who("nachiket", 100, 262, 1.12)}${d.who("dhananjay", 246, 262, 1.12)}${d.who("tukaram", 394, 262, 1.12)}${d.who("mandakini", 540, 262, 1.12)}${d.table()}${d.cups(170, 310, 460)}`,
        lines: [
          { by: "nachiket", say: "The wall is live, so the wall is right. Streams are the future!", gap: 0.3, do: (s) => s.cam(180, 235, 1.35) },
          { by: "dhananjay", say: "Then the future is seven point seven million rupees too high.", cap: "Then the future is 7.7 million rupees too high.", gap: 0.6, do: (s) => s.cam(246, 235, 1.45) },
          { by: "nachiket", say: "So finance is right. Good. Lunch?", gap: 0.6, do: (s) => s.cam(170, 235, 1.5) },
          { by: "tukaram", say: "Wait. Is a cancelled bill a sale?", gap: 0.5, do: (s) => s.cam(400, 235, 1.4) },
          { by: "mandakini", say: "Of course not!", gap: 0.9, do: (s) => s.cam(500, 235, 1.5) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(12, 30, "Friday, 12:30. The next order leaves on Monday"),
        lines: [
          { say: "Now you. It's Friday, half past twelve. The next order goes out on Monday. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Turn off the wall, and use only the night number" },
            { l: "B", t: "Give both numbers honest names, repair the night number for all orders, and start on one road" },
            { l: "C", t: "Copy the missing rules into the live code this weekend" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "One wrong number is gone, but the night number is wrong too. And the shops can't see their empty shelves. B is better: honest names, and one repaired number for money.",
            B: "Good choice! On Monday, there's one number for orders. Then you can build one road, without a rush.",
            C: "On Monday both screens agree, and everybody relaxes. But the rule still lives in two places, and the next change comes soon. B is better: honest names, then one road." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#dfe8ee"/><path d="M0 330H640V400H0Z" fill="#b9c8d2"/>
          ${d.g("sale", 0, 0, `${d.sign("s1", 126, 60, "1 parrot", { size: 22 })}${d.sign("sx", 126, 60, "Cancelled", { size: 22, fill: "#e5484d", ink: "#fff" })}${d.sign("s2", 330, 60, "2 parrots", { size: 22 })}
            ${parrot(d, "q1", 126, 222, { s: 0.95, c: "h" })}${parrot(d, "q2", 280, 222, { s: 0.95, c: "h" })}${parrot(d, "q3", 384, 222, { s: 0.95, c: "h" })}
            ${d.g("count", 548, 200, `<rect x="-76" y="-86" width="152" height="172" rx="12" fill="#151d26" stroke="#ffd54a" stroke-width="5"/>${d.text(0, -48, "The wall", { size: 21, w: 700, fill: "#dbe6f0" })}${d.text(0, 44, "3", { size: 92, w: 800, fill: "#ffd54a" })}`, { c: "h" })}${d.sign("got", 330, 362, "The customer has 2", { size: 23, fill: "#1f8a4d", ink: "#fff" })}`)}
          ${book(d, "r1", 134, 130, "Finance rule", 14, "#2f6fa5")}${book(d, "r2", 376, 130, "Wall rule", 9, "#b07a10")}
          ${d.g("lop", 0, 0, d.who("lopamudra", 562, 284, 1.05) + d.table(350, "#8ea3b0"), { c: "h" })}${d.sign("late", 254, 284, ["Late bills: 0.12 crore", "True Tuesday: 5.46 crore"], { fill: "#ffd54a", size: 24 })}
          ${d.rule("One rule was written twice.", "Nothing kept the copies the same.")}`,
        lines: [
          { say: "On Tuesday, two parrots cost the same as one. A cashier scans one.", gap: 0.3, do: (s) => s.show("s1", "q1") },
          { say: "Then she cancels this bill, and scans two.", gap: 0.5, do: (s) => { s.hide("s1"); s.show("sx", "s2", "q2", "q3"); } },
          { say: "The customer goes home with two parrots. But the wall counts three!", gap: 0.7, do: (s) => { s.show("got", "count"); s.on("count", "shake"); } },
          { by: "lopamudra", say: "The rule for sales lives in two places. It changed fourteen times. The wall got only nine changes.", cap: "The rule for sales lives in two places. It changed 14 times. The wall got only 9 changes.", gap: 0.5, do: (s) => { s.hide("sale"); s.show("r1", "r2", "lop"); } },
          { by: "lopamudra", say: "And the night job missed the late bills. The true Tuesday was five point four six. No screen had it.", cap: "And the night job missed the late bills. The true Tuesday was 5.46. No screen had it.", gap: 0.9, do: (s) => s.show("late") },
          { say: "That's the cause. One rule was written twice. And nothing kept the copies the same.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${d.wire("a", 146, 190, 170, 190)}${d.wire("b", 286, 190, 316, 190)}${d.wire("c", 446, 172, 482, 104)}${d.wire("e", 446, 208, 482, 276)}
          ${d.node("shops", 82, 190, "380 shops", { w: 130 })}${d.node("store", 228, 190, "One store", { w: 116 })}
          ${d.g("one", 382, 190, `<rect x="-66" y="-52" width="132" height="104" rx="16" fill="#ffd54a"/>${d.text(0, -6, "One rule", { size: 26, w: 800, fill: "#3d2f06" })}${d.text(0, 24, "every 5 min", { size: 18, w: 700, fill: "#3d2f06" })}`)}
          ${d.node("wall", 548, 90, "Wall", { w: 126, icon: "📺" })}${d.node("fin", 548, 290, "Finance", { w: 126, icon: "📄" })}
          ${d.text(548, 152, "5.46", { size: 34, w: 800, fill: "#8df5b4", c: "h", id: "n1" })}${d.text(548, 250, "5.46", { size: 34, w: 800, fill: "#8df5b4", c: "h", id: "n2" })}
          ${d.sign("lateb", 228, 90, "Late bill? To its own day", { fill: "#ffe3ec", size: 19 })}
          ${d.sign("before", 166, 356, "Before: 0.77 crore apart", { fill: "#e5484d", ink: "#fff", size: 19 })}${d.sign("after", 440, 356, "Now: 0 apart", { fill: "#2f9e5b", ink: "#fff", size: 21 })}`,
        lines: [
          { say: "Now all bills take one road, into one store. And one rule makes the number.", gap: 0.4, do: (s) => { s.send([SH, [228, 190], [382, 190]], { t: "Bill", fill: "#fff1cf", ms: 2200 }); s.on("one", "hop"); } },
          { say: "A bill comes late? It goes to its own day, and the number is made again.", gap: 0.4, do: (s) => { s.off("one", "hop"); s.show("lateb"); s.send([SH, [228, 190]], { t: "Late bill", fill: "#ffc1dc", ms: 1500 }); } },
          { say: "Now both screens show the same number.", gap: 0.4, do: (s) => { s.hide("lateb"); s.send([[382, 190], [530, 90]], { t: "5.46", fill: "#c9f2d6" }); s.send([[382, 190], [530, 290]], { t: "5.46", fill: "#c9f2d6" }); s.show("n1", "n2", "before", "after"); } },
          { say: "The price? The wall is five minutes old, and not five seconds.", gap: 0.7, do: (s) => { s.on("wall", "hot"); s.cam(460, 160, 1.35); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", ["One fact, one road,", "one rule, one name."], "Fresh or exact? It depends.", "Every number has one owner.",
          parrot(d, "p1", 104, 208, { s: 1.15, flip: -1 }) + d.bubble("b1", 104, 60, "Welcome!", { fill: "#dff5e3" }) + d.sign("tag", 104, 346, "Owner: Mandakini", { size: 16, fill: "#fff" })),
        lines: [
          { by: "mandakini", say: "Both factories use one recording now. And yes, it has an owner. Me!", gap: 0.4, do: (s) => s.show("tag") },
          { by: "parrot1", say: "Happy Diwali! Welcome!", gap: 0.5, do: (s) => { s.show("b1"); s.on("p1", "shake"); } },
          { by: "gargi", say: "One fact, one road, one rule, one name. And one owner.", gap: 0.7, do: (s) => { s.off("p1", "shake"); s.show("l1", "l2", "l3"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.on("p1", "hop") },
        ] },
    ],
  };
})();
