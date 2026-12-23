/* War story: the prompt that stopped caching. One small stamp on the first line */
(() => {
  const T = window.LabFilm.team;
  const WHO = ["raghunandan", "jyotsna", "phoolchand"];
  // The proud stamp: base at (0, 0), the round handle is its head
  const stamp = (d, id, x, y, s = 1) => d.g(id, x, y, `<rect x="-48" y="-18" width="96" height="18" rx="4" fill="#4a3020"/><rect x="-44" y="0" width="88" height="7" rx="3" fill="#c8243b"/><rect x="-36" y="-36" width="72" height="20" rx="8" fill="#b9543f"/><path d="M-14 -34Q-8 -50 -16 -66H16Q8 -50 14 -34Z" fill="#8a5a35"/><circle cy="-86" r="30" fill="#c98a48"/><path d="M-22 -104Q-6 -118 14 -110" stroke="#fff" stroke-opacity=".4" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-17 -90q6 -6 12 0M5 -90q6 -6 12 0" stroke="#3a1408" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-10 -76q10 8 20 0" stroke="#3a1408" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="-18" cy="-80" r="5" fill="#e2703a" opacity=".6"/><circle cx="18" cy="-80" r="5" fill="#e2703a" opacity=".6"/>`, { s });
  const pour = (d) => d.g("pour", 468, 282, `<g transform="rotate(-32)"><path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-25 -14L-46 -30l6 -5L-20 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/></g><path d="M-48 -12Q-54 20 -52 60" stroke="#b5662c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-66 56h28l-4 34h-20z" fill="#fff"/><path d="M-63 66h22l-2 22h-18z" fill="#a85f2c"/>`, { c: "h" });
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { tea: false, extra: d.cups(64, 108) + d.kettle("kettle", 560, 322) + extra });
  const glass = (x) => `<path d="M${x} 330h34l-5 48h-24z" fill="#ffffffd0" stroke="#fff" stroke-width="3"/><path d="M${x + 3} 345h28l-4 31h-20z" fill="#a85f2c"/>`;
  const boxes = { prompt: [1, 2.5, "Prompt", "📄"], cache: [2.5, 2.5, "Cache", "🧠"], model: [4, 2.5, "Model"] };
  const tick = (d, id, x, y) => d.g(id, x, y, `<circle r="24" fill="#35c46a" stroke="#fff" stroke-width="3"/><path d="M-12 0l9 10l16 -19" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" });

  window.LabFilm.films["llmops-finops-war3"] = { title: "One small stamp on the first line", cast: { ...T },
    scenes: [
      { name: "The stamp", draw: (d) => `<rect width="640" height="400" fill="#6b4a5e"/><path d="M0 140H640V400H0Z" fill="#c08a54"/><path d="M0 140H640V150H0Z" fill="#fff3"/><path d="M0 210Q200 196 640 214M0 300Q300 288 640 306" stroke="#0001" stroke-width="5" fill="none"/>
          ${d.g("letter", 290, 290, `<rect x="-190" y="-108" width="380" height="220" rx="8" fill="#0003" transform="translate(6 8)"/><rect x="-190" y="-108" width="380" height="220" rx="8" fill="#fffdf6"/><rect x="-168" y="-88" width="270" height="36" rx="6" fill="none" stroke="#e8a33d" stroke-width="2" stroke-dasharray="7 6"/><path d="M-164 -28h320M-164 0h300M-164 28h322M-164 56h270M-164 84h200" stroke="#b9c6d2" stroke-width="8" stroke-linecap="round"/>`)}
          ${d.g("date", 257, 228, `<rect x="-135" y="-25" width="270" height="36" rx="6" fill="#ffe0e0"/>${d.text(0, 1, "It's Tuesday, 9:41 …", { size: 24, w: 800, fill: "#a81f34" })}`, { c: "h" })}
          ${stamp(d, "stamp", 550, 270)}${d.title("One small stamp", "on the first line", 50)}`,
        lines: [
          { say: "A small stamp puts the date and the time on a letter. How can that make a system forget?", gap: 0.9, do: (s) => { s.move("stamp", -110, -32); s.show("date"); } },
        ] },
      { name: "At the stall", draw: (d) => stall(d, pour(d) + d.g("long", 225, 56, `<path d="M-24 0L0 -10L24 0" stroke="#4a3020" stroke-width="3" fill="none"/><rect x="-44" y="0" width="88" height="262" rx="6" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 30, "Prompt", { size: 22, w: 800 })}<path d="${Array.from({ length: 12 }, (_, k) => `M-32 ${50 + k * 17}h${k % 3 ? 64 : 46}`).join("")}" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })),
        lines: [
          { by: "raghunandan", say: "A team had an AI assistant. Every question went to the model with a long letter.", gap: 0.4, do: (s) => s.cam(290, 230, 1.08) },
          { by: "raghunandan", say: "This letter is the prompt. It says how the model should behave.", gap: 0.5, do: (s) => { s.cam(); s.show("long"); } },
          { by: "phoolchand", say: "Every time the whole letter? The poor postman!", gap: 0.8, do: (s) => { s.hide("long", "kettle"); s.show("pour"); s.cam(350, 240, 1.08); } },
        ] },
      { name: "The next morning", draw: (d) => `${d.room("#e6e9e0", "#c3c9b8", { sky: "" })}
          <rect x="478" y="40" width="130" height="104" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M543 40v104" stroke="#7a4b2a" stroke-width="4"/>
          ${d.g("sun", 510, 80, `<circle r="20" fill="#ffc83d"/><circle r="28" fill="#ffc83d" opacity=".3"/>`)}${d.g("moon", 576, 82, `<circle r="19" fill="#fff3c0"/><circle cx="-9" cy="-5" r="16" fill="#bfe0f2"/>`, { c: "h" })}
          <rect x="44" y="34" width="400" height="228" rx="12" fill="#39434f"/><rect x="54" y="44" width="380" height="208" rx="6" fill="#20303f"/>
          ${d.sign("mem", 244, 148, "Cache = remembered text", { size: 24 })}
          ${d.bars("b", 80, 100, 320, [["Yesterday", 29, "29%", "#8fc1ff"], ["Today", 2, "2%", "#ffb08a"]])}
          <path d="M0 322H640V342H0Z" fill="#a8743f"/><path d="M0 342H640V400H0Z" fill="#8a5c34"/>
          ${d.g("plant", 90, 322, `<path d="M-22 -34h44l-6 34h-32z" fill="#b9543f"/><path d="M0 -34C-34 -48 -30 -78 -8 -66C-10 -96 20 -96 12 -66C34 -80 40 -48 0 -34Z" fill="#4f8a55"/>`)}
          ${stamp(d, "stamp", 540, 316, 0.6)}`,
        lines: [
          { say: "The model had a cache, a memory for text it has read before.", gap: 0.5, do: (s) => s.show("mem") },
          { say: "Yesterday, twenty-nine percent came from this memory. This morning, only two.", cap: "Yesterday, 29% came from this memory. This morning, only 2%.", gap: 0.6, do: (s) => { s.hide("mem"); s.show("b"); } },
          { say: "Overnight, it had forgotten nearly everything.", gap: 0.8, do: (s) => { s.hide("sun"); s.show("moon"); s.cam(320, 190, 1.03); } },
        ] },
      { name: "How the memory works", draw: (d) => d.system(boxes, ["prompt>cache", "cache>model"],
          d.sign("beg", 92, 278, "beginning", { fill: "#ffd54a" }) + d.sign("old", 320, 278, "Same as before?", {}) + tick(d, "ok", 320, 150) + d.sign("q", 320, 134, "?", { size: 50, fill: "#ffd54a" })),
        lines: [
          { say: "Before the model reads, the cache compares the beginning of the prompt.", gap: 0.4, do: (s) => { s.show("beg"); s.go("prompt", "cache", { t: "beginning" }); } },
          { say: "Is it the same as before? Then this part costs less.", gap: 0.5, do: (s) => { s.show("old", "ok"); s.on("cache", "hot"); } },
          { say: "The rules in the letter looked the same. So why did it remember almost nothing?", gap: 0.9, do: (s) => { s.hide("ok", "old"); s.off("cache", "hot"); s.show("q"); s.cam(320, 180, 1.07); } },
        ] },
      { name: "A question about glasses", draw: (d) => stall(d, d.sign("big", 320, 368, "Bigger memory?", { size: 24 }) + d.g("two", 0, 0, glass(440) + glass(484), { c: "h" }) + d.bubble("tue", 320, 92, "It's Tuesday, two teas!", { fill: "#fff1cf" })),
        lines: [
          { by: "jyotsna", say: "Maybe the memory is too small. Let's make it bigger!", gap: 0.5, do: (s) => { s.cam(350, 240, 1.08); s.show("big"); } },
          { by: "phoolchand", say: "I know my customers by the first word. \"Two\", and I take two glasses.", gap: 0.5, do: (s) => { s.hide("big"); s.show("two"); s.cam(350, 240, 1.08); } },
          { by: "phoolchand", say: "What if they first tell me the date and the time? Then I'm lost. What's your first word?", gap: 0.9, do: (s) => { s.cam(); s.show("tue"); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4d5578", "#353b5a", { sky: "#f0a868" })}${d.sign("drop", 270, 160, "From 29% to 2%", { size: 40, fill: "#ffd54a", c: "" })}${stamp(d, "stamp", 320, 340, 0.9)}`,
        lines: [
          { say: "Now you. The beginning of the prompt has changed. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Make the cache bigger" },
            { l: "B", t: "Remove the stamp completely" },
            { l: "C", t: "Move the date further down" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "More room doesn't help. If the first line is different, the old text doesn't match. C is better: move the date down.",
            B: "The memory works again. But then the assistant doesn't know what day it is. C is better: move the date down.",
            C: "Yes! The part that stays the same comes first. The date goes to the part that changes." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}<path d="M0 368H640V400H0Z" fill="#8a5c34"/>
          <rect x="70" y="30" width="330" height="344" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>
          <rect x="90" y="50" width="290" height="44" rx="8" fill="#ffe0e0"/>${d.text(235, 80, "It's Tuesday, 9:41 …", { size: 24, w: 800, fill: "#a81f34" })}
          ${[0, 1, 2, 3, 4].map((k) => `<rect x="90" y="${112 + k * 50}" width="${k % 2 ? 250 : 290}" height="30" rx="8" fill="#8fd6a2"/>${d.g("n" + k, 0, 0, `<rect x="90" y="${112 + k * 50}" width="${k % 2 ? 250 : 290}" height="30" rx="8" fill="#b7bcc4"/>`, { c: "h" })}`).join("")}
          ${d.g("ring", 0, 0, `<rect x="82" y="42" width="306" height="60" rx="12" fill="none" stroke="#e8a33d" stroke-width="6"/>`, { c: "h" })}
          ${d.sign("new", 520, 90, "Counts as new", { fill: "#b7bcc4", size: 22 })}
          ${stamp(d, "stamp", 510, 362, 1.35)}
          ${d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${d.text(0, -34, "What stays the same goes first.", { size: 30, w: 800, fill: "#fff" })}${d.text(0, 22, "What changes goes last.", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`,
        lines: [
          { say: "Here's the cause. The first line was new each time: the date and the time.", gap: 0.5, do: (s) => { s.cam(300, 195, 1.06); s.show("ring"); } },
          { say: "The comparison starts at the top. After the first difference, everything counts as new.", gap: 0.6, do: (s) => { s.cam(); s.show("n0", "n1", "n2", "n3", "n4", "new"); } },
          { say: "What stays the same goes first. What changes goes last.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          <path class="wire" d="M184 200L282 200"/><path class="wire" d="M398 200L486 200"/>
          <rect x="22" y="66" width="162" height="264" rx="10" fill="#f4f7fb"/>${d.text(103, 96, "Prompt", { size: 21, w: 800 })}
          <rect x="32" y="148" width="142" height="90" rx="8" fill="#8fd6a2"/>${d.text(103, 188, "Stays the", { size: 20, w: 800 })}${d.text(103, 214, "same", { size: 20, w: 800 })}
          <rect x="32" y="248" width="142" height="72" rx="8" fill="#ffe3b0"/>${d.text(103, 270, "Changes", { size: 18, w: 800 })}
          ${d.g("date", 103, 124, `<rect x="-66" y="-17" width="132" height="34" rx="6" fill="#ffc1c1"/>${d.text(0, 6, "Date, time", { size: 17, w: 800, fill: "#8c1628" })}`)}
          ${d.node("cache", 340, 200, "Cache", { icon: "🧠", w: 116 })}${d.node("model", 540, 200, "Model", { w: 108 })}
          ${tick(d, "ok", 340, 134)}
          ${d.g("chk", 236, 200, `<circle r="13" fill="#ffd54a" stroke="#fff" stroke-width="3" class="fl-lamp"/>`, { c: "h" })}
          ${d.g("chkt", 340, 284, `<path d="M-104 -68L-104 -22" stroke="#ffd54a" stroke-width="3" stroke-dasharray="5 5"/><rect x="-124" y="-22" width="236" height="44" rx="10" fill="#ffd54a"/>${d.text(-6, 7, "Beginning changed?", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "The date moved down, and it was repaired the same day.", gap: 0.6, do: (s) => { s.move("date", 0, 172); s.show("ok"); } },
          { say: "Now a check warns the team when the beginning of a prompt changes.", gap: 0.8, do: (s) => s.show("chk", "chkt") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Small line, big effect.", "Watch your cache number every day.", "Dates go to the bottom.", `
          <rect x="30" y="82" width="152" height="244" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(106, 112, "Prompt", { size: 22, w: 800 })}<path d="${[0, 1, 2, 3, 4].map((k) => `M48 ${132 + k * 20}h${k % 2 ? 90 : 112}`).join("")}" stroke="#8fd6a2" stroke-width="8" stroke-linecap="round"/>
          ${stamp(d, "stamp", 106, 316, 0.8)}`),
        lines: [
          { by: "raghunandan", say: "Small line, big effect.", gap: 0.6, do: (s) => s.show("l1") },
          { say: "And watch your cache number every day.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And the stamp? It's at the bottom now. It still feels important.", gap: 0.9, do: (s) => { s.show("l3"); s.on("stamp", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("stamp", "hop"); s.cam(); } },
        ] },
    ] };
})();
