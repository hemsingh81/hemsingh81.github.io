/* The film of performance question 496: one stall for all the fans */
(() => {
  const T = window.LabFilm.team;

  // The interview room: the same in every interview film
  const plant = `<g transform="translate(52 250)"><path d="M0 0C-34 -20 -34 -62 -26 -74C-4 -62 4 -34 0 0ZM0 0C30 -18 40 -54 32 -72C10 -62 -4 -36 0 0ZM0 0C-10 -34 -4 -76 6 -92C22 -68 18 -30 0 0Z" fill="#5d8a63"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const iroom = (d, more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(128, 548)}${more}`;
  const cap = (d, id, x, y, c = "") => d.g(id, x, y, `<path d="M-30 6C-30 -30 26 -32 28 6Z" fill="#2f62b5"/><path d="M20 -2C40 -2 52 4 54 10C40 12 26 10 16 6Z" fill="#244d91"/><path d="M-30 6H28" stroke="#1c3c73" stroke-width="5"/><circle cx="-2" cy="-22" r="4" fill="#ffd54a"/><path d="M-2 -20C-14 -14 -18 -4 -18 4M-2 -20C10 -14 14 -4 14 4" stroke="#ffffff55" stroke-width="2" fill="none"/>`, { c });
  const hand = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="16" ry="11" fill="#b67a4c"/>`;

  // The cricket ground
  const ground = () => `<rect width="640" height="400" fill="#5c4a82"/><path d="M0 100H640V400H0Z" fill="#b4688a"/><path d="M0 150H640V400H0Z" fill="#e89b6a"/><path d="M0 190C160 150 480 150 640 190V250H0Z" fill="#6d5570"/><path d="M0 250H640V400H0Z" fill="#5f8a54"/><g stroke="#4b3c55" stroke-width="6"><path d="M40 190V118M600 190V118"/></g><g fill="#fff4c4"><rect x="20" y="102" width="42" height="18" rx="4"/><rect x="580" y="102" width="42" height="18" rx="4"/></g>`;
  const smallCap = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-10 3C-10 -10 9 -11 10 3Z" fill="#2f62b5"/><path d="M6 0C16 0 20 2 21 5L5 4Z" fill="#244d91"/></g>`;
  const stall = (x, y, full, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-42" y="-26" width="84" height="72" fill="#8a5b3f"/><rect x="-34" y="-20" width="68" height="34" fill="${full ? "#ffe9b0" : "#4a3428"}"/><rect x="-46" y="14" width="92" height="10" rx="3" fill="#b98a5c"/><path d="M-50 -26L-40 -52H40L50 -26Z" fill="${full ? "#e5665c" : "#a8939c"}"/><path d="M-18 -52L-22 -26H0V-52ZM22 -52L26 -26H48L40 -52Z" fill="#fff6" />${full ? smallCap(-18, 8) + smallCap(12, 8) : ""}</g>`;
  const fan = (x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 30C-13 2 -8 -4 0 -4C8 -4 13 2 13 30Z" fill="${col}"/><circle cy="-13" r="9" fill="#b97a4b"/><path d="M-9 -15C-9 -26 9 -26 9 -15C4 -19 -4 -19 -9 -15Z" fill="#241c1a"/></g>`;
  const CL = ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94", "#b0812f", "#2f7f7c", "#94485f"];
  const shutter = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-36" y="-22" width="72" height="40" fill="#8b96a3"/><path d="M-36 -12H36M-36 -2H36M-36 8H36" stroke="#5d6875" stroke-width="3"/></g>`;

  const note = (x, y) => `<g transform="translate(${x} ${y}) rotate(-3)"><rect x="-36" y="-30" width="72" height="62" rx="3" fill="#ffe58a"/><circle cy="-30" r="5" fill="#d2452f"/><text y="-3" font-size="16" font-weight="700" text-anchor="middle" fill="#3a2b08">Fixed by</text><text y="18" font-size="16" font-weight="700" text-anchor="middle" fill="#3a2b08">restart</text></g>`;
  const sys = (d, extra) => d.system({ readers: [1, 2, "Readers", "📱"], app: [2, 2, "App servers", "", { w: 140 }], a: [4, 1, "Cache A"], b: [4, 2, "Cache B"], c: [4, 3, "Cache C"] }, ["readers>app", "app>a", "app>b", "app>c"], extra);
  const posts = (d, id, y, col) => d.g(id, 548, y, [-34, -8, 18].map((x, k) => `<rect x="${x}" y="-7" width="20" height="14" rx="3" fill="${col[k]}"/>`).join(""), { c: "h" });
  const load = (d, id, y, label, w, fill, t) => d.g(id, 0, y, `${d.text(150, 7, label, { size: 18, fill: "#fff", a: "end" })}<rect x="166" y="-12" width="${w}" height="26" rx="7" fill="${fill}"/>${d.text(176 + w, 7, t, { size: 18, w: 800, fill: "#fff", a: "start" })}`, { c: "h" });

  window.LabFilm.films["perf-m10-q496"] = { title: "One stall for all the fans", cast: { ...T },
    scenes: [
      { name: "One stall", draw: (d) => `${ground()}
          ${d.title("One stall", "for all the fans", 50)}
          ${[70, 170, 270, 370].map((x) => stall(x, 236, false, 0.9)).join("")}${stall(530, 232, true, 1.15)}
          ${d.g("fans", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => fan(522 - k * 38, 266 + Math.min(k, 5) * 9, CL[k % 7], 1.05)).join(""))}
          ${d.g("shutter", 0, 0, shutter(530, 232, 1.15), { c: "h" })}`,
        lines: [
          { say: "Twenty stalls at the cricket ground. But only one sells the cap that every fan wants.", cap: "20 stalls at the cricket ground. But only one sells the cap that every fan wants.", gap: 0.4, do: (s) => s.cam(430, 0, 1.14) },
          { say: "The seller closes, and the crowd goes. He opens, and everybody is back!", gap: 0.8, do: (s) => { s.cam(); s.hide("t1", "t2", "fans"); s.show("shutter"); setTimeout(() => { s.hide("shutter"); s.show("fans"); }, 2800); } },
        ] },
      { name: "The interview", draw: (d) => iroom(d, `
          ${d.g("paper", 320, 118, `<rect x="-86" y="-66" width="172" height="134" rx="8" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${[0, 1, 2, 3].map((k) => d.text(-70, -34 + k * 29, "✓ Fixed by restart", { size: 17, a: "start" })).join("")}`, { c: "h" })}
          ${d.g("cap", 476, 300, `${cap(d, "capin", 0, 0)}${hand(-24, 14)}`)}`),
        lines: [
          { by: "madhavi", say: "One cache server gets too busy, for the fourth time. Each time, a restart helps. Is it fixed?", gap: 0.8, do: (s) => s.show("paper") },
          { by: "tanay", say: "My cap says no. I stood in that queue four times.", gap: 0.6, do: (s) => { s.hide("paper"); s.cam(440, 250, 1.35); s.move("cap", -66, 48); } },
        ] },
      { name: "The quiet evening", draw: (d) => `${d.room("#7a7298", "#544d74", { sky: "#1c2140" })}<circle cx="584" cy="48" r="12" fill="#ffe9b0"/>
          ${d.lamp("lamp", 62, 214, true)}<path d="M62 232V326" stroke="#3a3550" stroke-width="7"/>
          ${d.who("chitralekha", 320, 262, 1.3)}${d.table(326, "#8a6440")}
          <g transform="translate(320 340)"><path d="M-62 -48H62L56 30H-56Z" fill="#aab4bf"/><circle cy="-10" r="9" fill="#e8eef4"/><path d="M-74 30H74L68 40H-68Z" fill="#8d97a3"/></g>
          ${d.g("clock1", 320, 60, `<rect x="-60" y="-30" width="120" height="56" rx="12" fill="#1c2140"/>${d.text(0, 10, "20:31", { size: 34, w: 800, fill: "#ffd54a" })}`, { c: "h" })}
          ${d.g("clock2", 320, 60, `<rect x="-60" y="-30" width="120" height="56" rx="12" fill="#1c2140"/>${d.text(0, 10, "20:44", { size: 34, w: 800, fill: "#7df0a8" })}`, { c: "h" })}
          ${d.phone("wait", 150, 190, `<circle cy="-20" r="22" fill="none" stroke="#c7d3df" stroke-width="7"/><path d="M0 -42A22 22 0 0 1 22 -20" stroke="#3b6ea5" stroke-width="7" fill="none" stroke-linecap="round"/>${d.text(0, 46, "3 s", { size: 30, w: 800 })}`, { c: "h" })}
          ${d.phone("posts", 150, 190, [-52, -8, 36].map((y, k) => `<rect x="-38" y="${y}" width="76" height="34" rx="6" fill="#fff"/><circle cx="-24" cy="${y + 17}" r="8" fill="${CL[k]}"/><path d="M-8 ${y + 12}h36M-8 ${y + 23}h26" stroke="#9fb3c4" stroke-width="4"/>`).join(""), { c: "h" })}
          ${d.g("notes", 0, 0, note(436, 180) + note(512, 176) + note(588, 182), { c: "h" })}`,
        lines: [
          { say: "Now we're inside his answer. It's evening, and a social network gets slow. People wait three seconds for new posts.", cap: "Now we're inside his answer. It's evening, and a social network gets slow. People wait 3 seconds for new posts.", gap: 0.4, do: (s) => s.show("clock1", "wait") },
          { say: "Thirteen minutes later, Chitralekha restarts the busy server. The posts are back!", cap: "13 minutes later, Chitralekha restarts the busy server. The posts are back!", gap: 0.6, do: (s) => { s.hide("clock1", "wait"); s.show("clock2", "posts"); } },
          { by: "chitralekha", say: "It works. Like the last three times. That's what I don't like.", gap: 0.8, do: (s) => { s.show("notes"); s.cam(420, 190, 1.15); } },
        ] },
      { name: "How posts come", draw: (d) => sys(d, `
          ${posts(d, "pa", 108, ["#ffd54a", "#8fc1ff", "#7df0a8"])}${posts(d, "pb", 196, ["#ff8fbb", "#ffd54a", "#c9b6ff"])}${posts(d, "pc", 284, ["#8fc1ff", "#ffb08a", "#ffd54a"])}
          ${load(d, "la", 306, "Cache A", 30, "#7df0a8", "")}${load(d, "lb", 338, "Cache B", 300, "#ff9f8f", "100% busy")}${load(d, "lc", 370, "Cache C", 30, "#7df0a8", "")}`),
        lines: [
          { say: "An app server doesn't keep the posts. It asks the cache.", gap: 0.4, do: (s) => s.send([[92, 158], [244, 158], [548, 70]], { t: "post?", fill: "#c9f2d6", ms: 1100 }) },
          { say: "The cache has several servers. Each post lives on exactly one of them.", gap: 0.4, do: (s) => s.show("pa", "pb", "pc") },
          { say: "Tonight one server is full, and the others are nearly asleep. Why?", gap: 0.9, do: (s) => { s.show("la", "lb", "lc"); s.on("b", "hot"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => iroom(d, `
          ${d.g("stalls", 0, 0, stall(246, 352, false, 0.55) + stall(320, 352, false, 0.55) + stall(394, 352, false, 0.55), { c: "h" })}
          ${cap(d, "cap", 462, 350)}
          ${d.sign("which", 320, 62, "Which post is the cap?", { size: 22, fill: "#fff1cf" })}`),
        lines: [
          { by: "tanay", say: "Then I'd open more stalls. More servers!", gap: 0.6, do: (s) => { s.cam(390, 250, 1.3); s.show("stalls"); } },
          { by: "madhavi", say: "And which of them sells the cap?", gap: 0.8, do: (s) => { s.cam(230, 250, 1.3); s.move("cap", -224, -30); } },
          { by: "tanay", say: "Still only one. So, which post is the cap tonight?", gap: 0.8, do: (s) => { s.cam(); s.hide("stalls"); s.show("which"); s.move("cap", -142, -8); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(20, 44, "20:44, and the posts are back"),
        lines: [
          { say: "Now you. The evening is quiet again. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Close the case: \"fixed by restart\"" },
            { l: "B", t: "Buy a bigger cache server" },
            { l: "C", t: "Collect the clues now, and find out which post was so busy" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "That's quick. But the next popular post brings the same evening again. C is better: find the busy post.",
            B: "It helps once. But the next post can grow much more, and it still lives on one server. C is better: find the busy post.",
            C: "Good choice! Now you know the cap, and you can bring it closer to the fans." } },
        ] },
      { name: "The cause", draw: (d) => `${ground()}
          ${stall(520, 232, true, 1.35)}
          ${d.sign("cb", 520, 134, "Cache B", { size: 24, c: "" })}
          ${d.g("big", 388, 220, cap(d, "bigcap", 0, 0) + `<path d="M-40 16H44" stroke="#b98a5c" stroke-width="8"/><path d="M0 20V70" stroke="#8a5b3f" stroke-width="7"/>`)}
          ${d.sign("one", 360, 140, ["One popular", "post"], { size: 21, fill: "#ffd54a", c: "" })}
          ${d.g("feet", 0, 0, [[470, 320], [438, 336], [402, 326], [366, 346], [330, 334], [290, 354]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="5" fill="#3f5f38"/><ellipse cx="${x + 12}" cy="${y + 13}" rx="11" ry="5" fill="#3f5f38"/>`).join(""), { c: "h" })}
          ${d.g("crowd", 0, 0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => fan(52 + (k % 5) * 66, 280 + Math.floor(k / 5) * 66, CL[k % 7], 1.3)).join(""))}
          ${d.g("hands", 0, 0, [[0, 0], [2, 0], [4, 0], [3, 1]].map(([c, r]) => `<path d="M${64 + c * 66} ${286 + r * 66}l14 -30" stroke="#b97a4b" stroke-width="8" stroke-linecap="round"/><circle cx="${79 + c * 66}" cy="${253 + r * 66}" r="7" fill="#ffd54a"/>`).join(""), { c: "h" })}
          ${d.num("forty", 150, 80, "40%", "an example")}
          ${d.g("shutter", 0, 0, shutter(520, 232, 1.35), { c: "h" })}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -48, "Look first, and restart then.", { size: 32, w: 800, fill: "#fff" })}${d.text(0, 18, "The same trouble four times", { size: 30, w: 800, fill: "#ffd54a" })}${d.text(0, 58, "is one problem.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. Four out of ten visits want the same post. That's our example.", gap: 0.5, do: (s) => s.show("hands", "forty") },
          { say: "A restart sends the crowd away. But it wipes away the clues too.", gap: 0.8, do: (s) => { s.hide("forty", "hands"); s.show("feet", "shutter"); s.hide("crowd"); setTimeout(() => s.hide("feet"), 3000); } },
          { say: "Look first, and restart then. The same trouble four times is one problem.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("shelf", 244, 214, `<rect x="-72" y="-19" width="144" height="56" rx="9" fill="#b98a5c"/>${d.text(0, 2, "Popular posts", { size: 17, w: 800, fill: "#fff" })}<path d="M-62 12H62" stroke="#7a4b2a" stroke-width="4"/>`)}
          ${d.g("card", 548, 158, `<rect x="-62" y="-15" width="124" height="30" rx="7" fill="#ffd54a"/>${smallCap(-42, 4)}${d.text(18, 6, "2 seconds", { size: 16, w: 800 })}`, { c: "h" })}
          ${d.bars("cmp", 90, 282, 400, [["Before", 60000, "60,000", "#ff9f8f"], ["After", 150, "150", "#7df0a8"]])}
          ${d.phone("ring", 92, 296, `${d.text(0, -30, "One server:", { size: 15, w: 800 })}${d.text(0, 10, "3 x", { size: 34, w: 800, fill: "#d2452f" })}${d.text(0, 40, "the", { size: 17 })}${d.text(0, 62, "average", { size: 17 })}`, { c: "h" })}
          ${d.sign("price", 230, 340, "The price: 2 seconds old", { size: 24, fill: "#fff1cf" })}`),
        lines: [
          { by: "chitralekha", say: "Now every app server keeps the popular posts itself, for two seconds.", gap: 0.4, do: (s) => { s.show("card"); s.move("card", -304, 80); } },
          { say: "In our example, sixty thousand questions a second become one hundred and fifty.", cap: "In our example, 60,000 questions a second become 150.", gap: 0.6, do: (s) => s.show("cmp") },
          { by: "chitralekha", say: "And if one server works much harder than the others, my phone rings early.", gap: 0.5, do: (s) => { s.hide("cmp"); s.show("ring"); s.on("b", "hot"); } },
          { say: "The price: the number of likes can be two seconds old.", cap: "The price: the number of likes can be 2 seconds old.", gap: 0.8, do: (s) => { s.hide("ring"); s.off("b", "hot"); s.show("price"); } },
        ] },
      { name: "In one minute", draw: (d) => d.lesson("Say it in one minute", ["A restart gives us time.", "It isn't the repair."], "I find the busy post,", "and keep a copy near the readers.", `
          <path d="M18 270H196V292H18Z" fill="#3d6f8e"/><path d="M18 214H196V232H18Z" fill="#5c86a8"/>
          ${fan(62, 250, "#a6583c", 2)}<g><rect x="40" y="284" width="52" height="12" rx="3" fill="#8a5b3f"/>${smallCap(52, 283)}${smallCap(74, 283)}</g>
          ${d.g("boxes", 0, 0, [[112, 218], [156, 218], [134, 278], [178, 278]].map(([x, y]) => `<rect x="${x - 19}" y="${y - 8}" width="38" height="20" rx="3" fill="#c98a5a"/>${smallCap(x - 8, y - 7, 0.8)}${smallCap(x + 7, y - 7, 0.8)}`).join(""), { c: "h" })}
          ${d.g("seller", 112, 154, fan(0, 0, "#4f7a55", 2.1) + `<path d="M24 34h18l-3 20h-12z" fill="#fff"/><path d="M42 40q10 4 -2 10" stroke="#fff" stroke-width="3" fill="none"/><path d="M28 28q4 -8 0 -14" stroke="#a89a8a" stroke-width="3" fill="none"/>`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "A restart gives us time. It isn't the repair.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "I find the busy post, and I keep a copy near the readers.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "Now every seat row has its own box of caps. And the seller? He watches the match.", gap: 0.8, do: (s) => s.show("boxes", "seller") },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.cam(320, 200, 1.04) },
        ] },
    ] };
})();
