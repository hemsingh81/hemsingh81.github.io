/* The film of Chapter 2 of The Architecture Atlas: the drawing that nobody could read */
(() => {
  const T = window.LabFilm.team;
  // the big drawing: 83 tiny boxes and purple lines, inside x, y, w, h
  const pts = (x, y, w, h) => Array.from({ length: 83 }, (_, k) => [x + 8 + (k % 14) * (w - 34) / 13 + ((k * 7) % 5) - 2, y + 9 + Math.floor(k / 14) * (h - 28) / 5 + ((k * 11) % 7) - 3]);
  const drawing = (x, y, w, h) => { const P = pts(x, y, w, h); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fffdf6" stroke="#cdbd99" stroke-width="3"/><path d="${Array.from({ length: 44 }, (_, k) => { const a = P[(k * 13) % 83], b = P[(k * 29 + 7) % 83]; return `M${a[0] + 8} ${a[1] + 5}L${b[0] + 8} ${b[1] + 5}`; }).join("")}" stroke="#9b6fc4" stroke-width="1.5" fill="none" opacity=".75"/>${P.map(([a, b]) => `<rect x="${a.toFixed(0)}" y="${b.toFixed(0)}" width="17" height="10" rx="2" fill="#dbe7f3" stroke="#5f7690"/>`).join("")}`; };
  const sock = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 -44H14V0Q14 8 24 12Q40 20 32 34Q24 46 4 36Q-14 26 -14 6Z" fill="#c9483f" stroke="#8f2f2a" stroke-width="3"/><path d="M-14 -44H14V-30H-14Z" fill="#f1d9b8"/><path d="M22 36Q34 30 34 22" stroke="#f1d9b8" stroke-width="6" fill="none"/></g>`;
  const bedroom = (d) => `<rect width="640" height="400" fill="#2c3054"/><path d="M0 320H640V400H0Z" fill="#454166"/><rect x="470" y="40" width="130" height="120" rx="6" fill="#141a38" stroke="#8a6a5a" stroke-width="7"/><circle cx="548" cy="86" r="24" fill="#ffe9b0"/><circle cx="538" cy="80" r="20" fill="#141a38"/>`;
  const bed = `<rect x="20" y="268" width="330" height="70" rx="14" fill="#8a7fb5"/><rect x="20" y="220" width="30" height="130" rx="8" fill="#7a4b2a"/><rect x="56" y="246" width="80" height="34" rx="14" fill="#e9e4f3"/><path d="M50 338v34M320 338v34" stroke="#7a4b2a" stroke-width="10"/>`;
  const shirt = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-22 -26L-40 -12L-30 4L-22 -2V34H22V-2L30 4L40 -12L22 -26Q0 -12 -22 -26Z" fill="#8fc1e8"/><rect x="-2" y="2" width="20" height="13" rx="2" fill="#fff" stroke="#333"/><path d="M2 8h12" stroke="#333" stroke-width="2"/></g>`;
  const towel = (k) => { const R = [6, 5, 4, 3, 2]; let n = 0, row = 0; while (k >= n + R[row]) n += R[row++]; return `<rect x="${462 + (k - n) * 28 + row * 14}" y="${372 - row * 17}" width="30" height="16" rx="7" fill="#f4f1ea" stroke="#b9b2a4" stroke-width="2"/>`; };
  const sheet = (d, id, x, y, lines, c = "h") => d.g(id, x, y, `<rect x="-57" y="-60" width="114" height="120" rx="7" fill="#fff" stroke="#0002" stroke-width="2"/><rect x="-57" y="-60" width="114" height="18" rx="6" fill="#3b6ea5"/>${lines.map((l, k) => d.text(0, -8 + k * 24 + (lines.length === 1 ? 12 : 0), l, { size: 17, w: 800 })).join("")}`, { c });
  const box = (d, x, y, t, fill = "#ffd54a") => `<rect x="${x - 50}" y="${y - 19}" width="100" height="38" rx="8" fill="${fill}"/>${d.text(x, y + 7, t, { size: 18, w: 800 })}`;
  const server = (d, x, name) => `<rect x="${x - 56}" y="130" width="112" height="180" rx="10" fill="#46586a"/><g stroke="#2c3947" stroke-width="4"><path d="M${x - 40} 154h80M${x - 40} 176h80M${x - 40} 270h80M${x - 40} 290h80"/></g><circle cx="${x + 38}" cy="138" r="5" fill="#7df0a8"/>${d.text(x, 340, name, { size: 18, w: 800 })}`;

  window.LabFilm.films["atl-c02"] = { title: "The drawing that nobody could read", cast: { ...T },
    scenes: [
      { name: "The paper tube", draw: (d) => `<rect width="640" height="400" fill="#efe0c4"/><rect x="40" y="30" width="110" height="130" rx="55" fill="#ffe6a8" stroke="#8a5a35" stroke-width="7"/>
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${k * 92}" y="${360 - k * 34}" width="96" height="${40 + k * 34}" fill="${k % 2 ? "#b98a5c" : "#a87a4e"}"/>`).join("")}
          ${d.g("peek", 470, 112, d.who("pundalik", 0, 0, 0.95), { c: "h" })}
          <g fill="#4a3a30"><ellipse cx="478" cy="205" rx="22" ry="11"/><ellipse cx="530" cy="190" rx="22" ry="11"/></g>
          ${d.g("tube", 0, 0, `<path d="M70 300L585 98" stroke="#d8c49a" stroke-width="66" stroke-linecap="round"/><path d="M70 284L585 82" stroke="#fbf1d8" stroke-width="22" stroke-linecap="round"/><ellipse cx="70" cy="300" rx="27" ry="33" transform="rotate(-21 70 300)" fill="#b89c6c"/><ellipse cx="70" cy="300" rx="12" ry="16" transform="rotate(-21 70 300)" fill="#7b6440"/>`)}
          ${d.g("sock", 232, 316, sock(0, 0, 1.2), { c: "h" })}`,
        lines: [
          { say: "A long paper tube is stuck on the stairs. Somewhere behind it, there's a man.", gap: 0.5, do: (s) => { s.on("tube", "shake"); s.show("peek"); } },
          { say: "Inside is a map of his whole system. And one red sock.", gap: 0.8, do: (s) => { s.off("tube", "shake"); s.show("sock"); s.cam(260, 280, 1.3); } },
        ] },
      { name: "Eighty-three boxes", draw: (d) => `${d.naksha()}${d.who("pundalik", 130, 232, 1.2)}${d.who("maitreyi", 330, 232, 1.2)}${d.who("tukaram", 520, 232, 1.2)}
          ${drawing(30, 270, 580, 122)}
          ${d.g("purple", 0, 0, `<path d="M60 372C180 270 300 400 420 310S560 340 590 290" stroke="#8e44ad" stroke-width="10" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("fork", 455, 350, `<rect x="-24" y="-18" width="38" height="26" rx="4" fill="#f0b429"/><path d="M-18 -18v-16h18l8 16" stroke="#7a5a10" stroke-width="4" fill="none"/><path d="M18 -32V10H36" stroke="#444" stroke-width="5" fill="none"/><circle cx="-16" cy="10" r="8" fill="#333"/><circle cx="8" cy="10" r="8" fill="#333"/>`, { c: "h" })}
          ${d.num("n140", 320, 80, "140", "laundry shops")}${d.num("n83", 320, 80, "83", "boxes in one drawing")}`,
        lines: [
          { say: "Pundalik works for a laundry with one hundred and forty shops.", cap: "Pundalik works for a laundry with 140 shops.", gap: 0.4, do: (s) => { s.cam(220, 180, 1.2); s.show("n140"); } },
          { by: "pundalik", say: "Everything is in here! Eighty-three boxes!", cap: "Everything is in here! 83 boxes!", gap: 0.5, do: (s) => { s.hide("n140"); s.cam(); s.show("n83"); } },
          { by: "maitreyi", say: "What's the purple line?", gap: 0.6, do: (s) => { s.hide("n83"); s.show("purple"); s.cam(330, 270, 1.2); } },
          { by: "pundalik", say: "That's... important. I think.", gap: 0.8, do: (s) => s.cam(180, 230, 1.4) },
          { by: "tukaram", say: "I see a forklift truck. Does it have an address?", gap: 0.8, do: (s) => { s.hide("purple"); s.show("fork"); s.cam(470, 290, 1.5); } },
        ] },
      { name: "The night alarm", draw: (d) => `${bedroom(d)}${bed}${d.who("pundalik", 190, 220, 1.3, { tired: true })}
          ${d.g("ph", 362, 236, `${d.phone("p", 0, 0, `${d.g("m1", 0, 0, `${d.text(0, -20, "Labels", { size: 18, w: 800, fill: "#a4432f" })}${d.text(0, 4, "stopped", { size: 18, w: 800, fill: "#a4432f" })}${d.text(0, 36, "02:07", { size: 22, w: 800 })}`)}${d.g("m2", 0, 0, `<path d="M-40 -46L30 -20M-36 50L38 28" stroke="#9b6fc4" stroke-width="3"/><rect x="-38" y="-24" width="76" height="50" rx="7" fill="#dbe7f3" stroke="#5f7690" stroke-width="2"/>${d.text(0, -3, "Labels:", { size: 16, w: 800 })}${d.text(0, 17, "tag-01", { size: 16, w: 800 })}`, { c: "h" })}`, { s: 1.1 })}`, { c: "h" })}
          ${d.sign("s1", 130, 362, "Labels: stopped", { size: 22, fill: "#ffd9cf" })}${d.sign("s2", 430, 362, "Bookings: stopped too", { size: 22, fill: "#ffd9cf" })}`,
        lines: [
          { say: "Three nights later, his phone rings. The laundry can't print labels any more.", gap: 0.5, do: (s) => { s.show("ph"); s.cam(300, 230, 1.25); } },
          { say: "He opens a photo of the drawing. He restarts the machine that it names.", gap: 0.5, do: (s) => { s.hide("m1"); s.show("m2"); s.cam(340, 230, 1.45); } },
          { say: "The labels stay away. And now the app has a problem too: nobody can book a pick-up. Why?", gap: 1, do: (s) => { s.cam(); s.show("s1", "s2"); } },
        ] },
      { name: "How the laundry works", draw: (d) => `${d.system({ a: [1, 1, "App", "📱"], b: [2, 1, "Bookings"], o: [3, 1, "Orders"], l: [3, 2, "Labels", "🏷️"], p: [4, 2, "Printers", "🖨️"] }, ["a>b", "b>o", "o>l", "l>p"], "", d.grid("#141c3a"))}
          ${d.g("shirt", 320, 290, shirt(0, 0), { c: "h" })}
          ${d.g("pile", 0, 0, Array.from({ length: 20 }, (_, k) => towel(k)).join(""), { c: "h" })}
          ${d.sign("per", 340, 345, "15 a minute", { size: 24, fill: "#ffd54a" })}`,
        lines: [
          { say: "A customer books in the app. Then somebody picks up the clothes.", gap: 0.4, do: (s) => { s.go("a", "b", { t: "shirt" }); s.go("b", "o", { t: "shirt", wait: 1700 }); } },
          { say: "Each piece gets a label, so that it finds the way home.", gap: 0.4, do: (s) => { s.go("l", "p", { t: "label" }); s.show("shirt"); } },
          { say: "Tonight, every minute, fifteen more pieces arrive without a name.", cap: "Tonight, every minute, 15 more pieces arrive without a name.", gap: 0.8, do: (s) => { s.hide("shirt"); s.show("pile", "per"); s.on("p", "dead"); } },
        ] },
      { name: "The team talks", draw: (d) => `${bedroom(d)}<rect x="300" width="340" height="400" fill="#efdcb8"/>${bed.replace('width="330"', 'width="260"').replace("M320", "M255")}${d.who("pundalik", 150, 222, 1.2, { tired: true })}
          ${d.phone("p", 254, 232, `<path d="M-34 -50L30 -10M-30 40L34 4" stroke="#9b6fc4" stroke-width="4"/>${[[-34, -56], [8, -18], [-30, 34], [14, -2]].map(([x, y]) => `<rect x="${x}" y="${y}" width="28" height="16" rx="3" fill="#dbe7f3" stroke="#5f7690" stroke-width="2"/>`).join("")}`, { s: 0.6 })}
          ${d.who("tukaram", 342, 268, 0.82)}${d.who("nachiket", 424, 268, 0.82)}${d.who("lopamudra", 506, 268, 0.82)}${d.who("gargi", 588, 268, 0.82)}
          <rect x="300" y="322" width="340" height="78" fill="#a8743f"/><path d="M466 70V0" stroke="#5a4a3a" stroke-width="4"/><path d="M430 100Q466 56 502 100Z" fill="#e0a93a"/><path d="M430 100L372 322H560L502 100Z" fill="#ffe9a8" opacity=".18"/><path d="M300 0V400" stroke="#fffdf6" stroke-width="8"/>`,
        lines: [
          { by: "pundalik", say: "I followed the drawing exactly. Twice!", gap: 0.4, do: (s) => s.cam(170, 230, 1.4) },
          { by: "nachiket", say: "Could we draw it new, quickly?", gap: 0.4, do: (s) => s.cam(440, 250, 1.5) },
          { by: "tukaram", say: "No. What does the machine say? Ask it what it's running.", gap: 0.5, do: (s) => s.cam(380, 250, 1.6) },
          { by: "gargi", say: "The drawing is wrong, Pundalik. Not you.", gap: 0.8, do: (s) => s.cam(540, 240, 1.6) },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(2, 54, "02:54, and the night shift ends at 05:00"),
        lines: [
          { say: "Now you. The pile of towels grows. What do you tell Pundalik?", gap: 0.2, ask: [
            { l: "A", t: "Put the drawing away. Ask the machines which one prints labels, and restart only that one" },
            { l: "B", t: "Restart every machine near the word \"labels\", one after the other" },
            { l: "C", t: "Wait for the morning. A colleague who helped with the drawing starts at nine" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! A machine always knows what it's running today. The right restart takes two minutes.",
            B: "There are five, and one takes payments. A wrong restart has already cost enough. A is better: ask the machines first.",
            C: { say: "It's calm. But about nineteen hundred more pieces lose their names. A is better: ask the machines first.", cap: "It's calm. But about 1,900 more pieces lose their names. A is better: ask the machines first." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d9bb"/><path d="M0 326H640V400H0Z" fill="#c4a478"/>
          ${drawing(30, 60, 300, 230)}${d.g("wrong", 0, 0, pts(30, 60, 300, 230).filter((_, k) => (k * 10) % 33 < 10).map(([a, b]) => `<rect x="${a.toFixed(0)}" y="${b.toFixed(0)}" width="17" height="10" rx="2" fill="#f2a24b"/>`).join(""), { c: "h" })}
          ${d.g("tag", 180, 318, box(d, 0, 0, "", "#fffdf6").replace('x="-50" y="-19" width="100"', 'x="-100" y="-19" width="200"') + d.text(0, 7, "Labels: tag-01", { size: 20, w: 800 }), { c: "h" })}
          ${server(d, 432, "tag-01")}${server(d, 570, "plant-edge-02")}
          ${d.g("book", 432, 220, box(d, 0, 0, "Bookings", "#8fe0c0"), { c: "h" })}
          ${d.g("lab", 432, 220, box(d, 0, 0, "Labels"))}
          ${d.rule("One drawing answers one question.", "And somebody keeps it true.")}`,
        lines: [
          { say: "Here's the cause. In November, the label program moved to another machine.", gap: 0.4, do: (s) => { s.cam(500, 220, 1.12); s.move("lab", 138, 0); } },
          { say: "The old machine got a new job: bookings. The drawing never heard of it.", gap: 0.5, do: (s) => { s.cam(); s.show("book", "tag"); } },
          { say: "Twenty-five of the eighty-three boxes were false. Nobody could see which ones.", cap: "25 of the 83 boxes were false. Nobody could see which ones.", gap: 0.8, do: (s) => { s.hide("tag"); s.show("wrong"); s.cam(); } },
          { say: "One drawing answers one question. And somebody keeps it true.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${d.g("big", 0, 0, drawing(140, 100, 360, 210))}
          ${[["What runs", "where?"], ["Who calls", "whom?"], ["Where is", "the data?"], ["How is an", "order done?"], ["Who owns", "what?"]].map((l, k) => sheet(d, "pg" + k, 72 + k * 124, 100, l)).join("")}
          ${sheet(d, "code", 140, 246, ["Code"])}${d.g("same", 0, 0, `<path d="M205 246H290M350 246Q430 246 444 178" stroke="#9fb3c4" stroke-width="4" stroke-dasharray="6 7" fill="none"/>${d.lamp("lm", 320, 236, true, 18)}${d.text(320, 282, "Same?", { size: 22, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.then("Before: 55 minutes", "Now: 7 minutes", 345)}
          ${d.sign("price", 320, 345, "The price: 14 changes stopped", { size: 22, fill: "#ffe1cf" })}`,
        lines: [
          { say: "The big drawing becomes five small ones. Each has one question and one owner.", gap: 0.4, do: (s) => { s.hide("big"); s.show("pg0", "pg1", "pg2", "pg3", "pg4"); } },
          { say: "They live beside the code. If a part moves, a check asks for the drawing too.", gap: 0.5, do: (s) => s.show("code", "same") },
          { say: "The next night alarm takes seven minutes, not fifty-five.", cap: "The next night alarm takes 7 minutes, not 55.", gap: 0.6, do: (s) => s.show("before", "after") },
          { say: "The price: the check stopped fourteen changes in one month. Not everybody was polite.", cap: "The price: the check stopped 14 changes in one month. Not everybody was polite.", gap: 0.8, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new page in the Atlas", "Who is the reader?", "One drawing, one question.", "Everything needs an owner.", `
          <path d="M10 130Q104 158 198 130" stroke="#7a5a3a" stroke-width="4" fill="none"/>
          ${d.g("sock1", 70, 200, sock(0, 0, 1.4))}${d.g("sock2", 155, 200, sock(0, 0, 1.4), { c: "h" })}
          ${d.g("tag", 104, 300, `<path d="M-34 -38L0 -14" stroke="#7a5a3a" stroke-width="3"/><rect x="-66" y="-16" width="132" height="34" rx="7" fill="#fffdf6" stroke="#8a6a3a" stroke-width="2"/>${d.text(0, 7, "Whose am I?", { size: 18, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "gargi", say: "If you don't know the reader, don't draw yet.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "lopamudra", say: "I gave the sock a tag, and hung it in the window of the oldest shop.", gap: 0.6, do: (s) => { s.show("l2", "tag"); s.on("tag", "shake"); } },
          { say: "After four days, a man came with the other one.", gap: 0.8, do: (s) => { s.off("tag", "shake"); s.show("l3", "sock2"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
