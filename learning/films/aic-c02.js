/* The film of Chapter 2 of The AI Chronicles: eleven thousand weddings in one night */
(() => {
  const T = window.LabFilm.team;
  const node = (d, id, x, y, l, o = {}) => d.node(id, x, y, l, { w: 130, c: "h", ...o });
  const whiteHorse = `<g stroke="#e4ded0" stroke-width="12" stroke-linecap="round"><path d="M-38 -48V-6M-18 -48V-6M22 -48V-6M40 -48V-6"/></g><path d="M-52 -74C-76 -74 -78 -46 -70 -28" stroke="#d8cdb8" stroke-width="11" fill="none" stroke-linecap="round"/><ellipse cy="-62" rx="56" ry="28" fill="#f8f5ee"/><path d="M26 -72L42 -124L68 -118L54 -58Z" fill="#f8f5ee"/><path d="M38 -118C38 -138 58 -140 68 -128L92 -104C94 -92 82 -88 72 -94L54 -106Z" fill="#f8f5ee"/><path d="M46 -132l2 -18l13 15Z" fill="#f8f5ee"/><circle cx="62" cy="-120" r="3.5" fill="#2a211d"/><path d="M42 -130C26 -116 28 -94 22 -80" stroke="#d8cdb8" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  const dots = (n, x) => Array.from({ length: n }, (_, k) => { const cols = n > 9 ? 3 : 1; return `<circle cx="${x + (k % cols) * 22}" cy="${200 + (Math.floor(k / cols) - (n / cols - 1) / 2) * 24}" r="9" fill="#ffd54a"/>`; }).join("");
  const jar = (d, id, x, y, label, c = "h") => d.g(id, x, y, `<rect x="-34" y="-46" width="68" height="62" rx="12" fill="#cfe8efcc" stroke="#7fa8b8" stroke-width="3"/><rect x="-26" y="-56" width="52" height="10" rx="3" fill="#7a4b2a"/><g><rect x="-68" y="-28" width="136" height="28" rx="6" fill="#fffdf6"/>${d.text(0, -8, label, { size: 16, w: 800 })}</g>`, { c });
  const office = (d, sky, wall, floor, inner = "") => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/><rect x="232" y="36" width="176" height="118" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/>${[262, 320, 378].map((x) => `<path d="M${x - 26} 146L${x} 104L${x + 26} 146Z" fill="#e9b36a"/><path d="M${x - 8} 146L${x} 124L${x + 8} 146Z" fill="#fff1b8"/>`).join("")}${inner}<rect width="640" height="400" fill="url(#fl-room)"/>`;

  window.LabFilm.films["aic-c02"] = { title: "Eleven thousand weddings, one night", cast: { ...T },
    scenes: [
      { name: "The wrong gate", draw: (d) => `<rect width="640" height="400" fill="#2c2a4e"/><path d="M0 318H640V400H0Z" fill="#4f5a48"/>
          <path d="M238 320V190Q320 110 402 190V320" stroke="#8a6a4a" stroke-width="18" fill="none"/><path d="M270 320V212h100V320" stroke="#c9a06a" stroke-width="5" fill="none"/>
          ${[[238, 250], [244, 200], [270, 164], [298, 148], [320, 143], [342, 148], [370, 164], [396, 200], [402, 250]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="6" fill="#ffe2a0" class="fl-lamp" style="--d:${k * 0.4}s"/>`).join("")}
          ${d.g("band", 0, 0, [0, 1, 2].map((k) => `${d.person("band" + k, 30 + k * 38, 328 - (k % 2) * 12, { style: "cap", cloth: "#a8453c", moustache: "#2a211d", s: 0.55 })}<path d="M${34 + k * 38} ${316 - (k % 2) * 12}h22l14 -10v28l-14 -10h-22Z" fill="#e8b94a"/>`).join(""))}
          ${d.g("groom", 176, 352, `${whiteHorse}${d.person("rider", -8, -106, { style: "short", cloth: "#f0e2c4", shawl: "#b8404c", s: 0.62 })}<path d="M-28 -176Q-30 -200 -8 -200Q14 -200 12 -176Q-8 -186 -28 -176Z" fill="#b8404c"/><circle cx="-8" cy="-190" r="4" fill="#ffd54a"/>`)}
          ${d.person("u1", 482, 322, { style: "knot", cloth: "#2f7f7c", shawl: "#e8b94a", bindi: true, s: 0.9 })}${d.person("u2", 568, 322, { style: "side", cloth: "#7d5a94", moustache: "#2a211d", s: 0.9 })}
          ${d.text(520, 188, "?", { size: 44, w: 800, fill: "#ffd54a" })}
          ${d.title("Eleven thousand weddings,", "one night", 56)}`,
        lines: [{ say: "A groom arrives at a wedding tonight. It's a lovely wedding. But it isn't his.", gap: 0.8, do: (s) => { s.move("groom", 30, 0); s.move("band", 16, 0); s.cam(310, 220, 1.05); } }] },
      { name: "The calm evening", draw: (d) => `${office(d, "#e9a57a", "#e3ebe6", "#b9c9bf", `${d.g("more", 0, 0, `<g fill="#fff1b8">${Array.from({ length: 30 }, (_, k) => `<circle cx="${244 + (k * 37) % 154}" cy="${48 + (k * 23) % 52}" r="2.6"/>`).join("")}</g>`, { c: "h" })}`)}
          ${d.who("balram", 122, 262, 1.25)}${d.who("urmila", 512, 262, 1.25)}${d.table()}
          ${[238, 330].map((x) => `<rect x="${x - 40}" y="260" width="80" height="56" rx="6" fill="#39434f"/><rect x="${x - 34}" y="266" width="68" height="44" rx="3" fill="#8fc1d8"/><path d="M${x - 8} 316h16v12h-16z" fill="#39434f"/>`).join("")}
          <g transform="translate(462 352)"><rect x="-44" y="-24" width="88" height="46" rx="4" fill="#fffdf6"/><path d="M-44 -12h88M-44 0h88M-44 11h88" stroke="#b9a88a" stroke-width="3"/><rect x="-44" y="-30" width="88" height="8" rx="3" fill="#94485f"/></g>
          ${d.g("ph", 186, 290, d.phone("phin", 0, 0, "", { s: 0.42 }), { c: "h" })}
          ${d.sign("many", 320, 190, "11,000 weddings tonight", { fill: "#fff1cf", size: 23 })}
          ${d.bubble("where", 392, 132, "Where? When?")}${d.bubble("samosa", 254, 132, "Samosas, please", { fill: "#fff1cf" })}`,
        lines: [
          { say: "Two hours earlier. Eleven thousand weddings begin tonight.", cap: "Two hours earlier. 11,000 weddings begin tonight.", gap: 0.4, do: (s) => { s.show("more", "many"); s.cam(320, 160, 1.15); } },
          { by: "urmila", say: "Every family will ask the same thing. Where do we go, and when?", gap: 0.6, do: (s) => { s.hide("many"); s.show("where"); s.look("urmila", 1.25); } },
          { by: "balram", say: "The computers are nearly asleep. I'm ordering samosas. One plate each.", gap: 0.8, do: (s) => { s.hide("where"); s.show("ph", "samosa"); s.look("balram", 1.25); } },
        ] },
      { name: "The puzzle", draw: (d) => `${office(d, "#3d3a63", "#c3cfca", "#97a89e")}
          <rect x="196" y="26" width="414" height="290" rx="14" fill="#39434f"/><rect x="208" y="38" width="390" height="266" rx="6" fill="#1d3550"/><path d="M380 316h46v30h-46z" fill="#39434f"/>
          ${d.g("qs", 0, 0, Array.from({ length: 15 }, (_, k) => `<g transform="translate(${260 + (k % 5) * 72} ${70 + Math.floor(k / 5) * 46})"><rect x="-27" y="-16" width="54" height="30" rx="9" fill="#dff5e3"/>${d.text(0, 6, "?", { size: 19, w: 800 })}</g>`).join(""))}
          ${d.g("grey", 0, 0, [1, 2, 3, 5, 6, 8, 9, 11, 12, 13].map((k) => `<g transform="translate(${260 + (k % 5) * 72} ${70 + Math.floor(k / 5) * 46})"><rect x="-27" y="-16" width="54" height="30" rx="9" fill="#7a8694"/><g fill="#fff"><circle cx="-9" r="3"/><circle r="3"/><circle cx="9" r="3"/></g></g>`).join(""), { c: "h" })}
          ${d.num("pct", 403, 245, "31%", "get an answer")}
          ${d.g("sleep", 403, 171, `<rect x="-195" y="-133" width="390" height="266" rx="6" fill="#24435f"/><rect x="-74" y="-100" width="148" height="104" rx="12" fill="#aab4bf"/><path d="M-44 -58q14 12 28 0M16 -58q14 12 28 0" stroke="#22303c" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cy="-24" rx="11" ry="8" fill="#22303c"/>${d.text(104, -76, "z z", { size: 28, w: 800, fill: "#fff" })}<rect x="-140" y="36" width="280" height="44" rx="12" fill="#0f1d30"/><rect x="-134" y="42" width="60" height="32" rx="8" fill="#7df0a8"/>${d.text(20, 65, "22% busy", { size: 24, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.who("balram", 78, 300, 0.95)}
          ${[0, 1, 2].map((k) => d.g("sv" + k, 164, 338 - k * 40, `<rect x="-28" y="-18" width="56" height="36" rx="6" fill="#46586a"/><path d="M-18 -4h24M-18 6h24" stroke="#2c3947" stroke-width="4"/><circle cx="17" r="4" fill="#ffb13d"/>`, { c: "h" })).join("")}`,
        lines: [
          { say: "Then the questions come, and most families get no answer.", gap: 0.5, do: (s) => { s.show("grey", "pct"); s.cam(350, 190, 1.05); } },
          { by: "balram", say: "I'm adding more servers. More servers, more errors!", gap: 0.8, do: (s) => { s.show("sv0", "sv1", "sv2"); s.cam(200, 260, 1.3); } },
          { say: "The computers have nearly nothing to do. So why does nobody get an answer?", gap: 1, do: (s) => { s.cam(); s.hide("pct", "qs", "grey"); s.show("sleep"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 145, 160, 175, 160, "h")}${d.wire("w2", 305, 160, 335, 160, "h")}${d.wire("w3", 465, 160, 495, 160, "h")}${d.wire("w4", 305, 265, 520, 188, "h")}
          ${node(d, "fam", 80, 160, "Family", { icon: "👪" })}${node(d, "chat", 240, 160, "Chat", { icon: "💬" })}${node(d, "lib", 400, 160, "Library", { icon: "📚" })}${node(d, "model", 560, 160, "Model", { icon: "🧠" })}${node(d, "photo", 240, 275, "Photo album", { w: 170, icon: "📷" })}
          ${d.g("pile", 560, 82, ["Facts", "Examples", "Rules"].map((t, k) => `<rect x="-56" y="${16 - k * 30}" width="112" height="28" rx="5" fill="#fffdf6"/>${d.text(0, 36 - k * 30, t, { size: 17, w: 700 })}`).join(""), { c: "h" })}`,
        lines: [
          { say: "A question goes through the chat service to one large model.", gap: 0.4, do: (s) => { s.show("fam", "w1", "chat", "w2", "lib", "w3", "model"); s.send([[80, 160], [240, 160], [400, 160], [560, 160]], { t: "Where?", wait: 1200, ms: 800 }); } },
          { say: "With it travel rules, examples and all wedding facts.", gap: 0.5, do: (s) => { s.send([[80, 185], [240, 185], [560, 185]], { t: "Where?", ms: 1200 }); s.send([[80, 140], [240, 140], [560, 100]], { t: "Rules, facts", fill: "#fffdf6", ms: 1200 }); s.show("pile"); } },
          { say: "The same model also writes captions for photo albums.", gap: 0.6, do: (s) => { s.show("photo", "w4"); s.send([[240, 275], [540, 170]], { t: "Smile!", fill: "#ffd1e6", wait: 900, ms: 1500 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#e3ebe6", "#b9c9bf"), ["madhavan", "arundhati", "balram", "abhimanyu"], { tea: false, extra: `${jar(d, "jar", 168, 352, "Saved answers")}
          ${d.g("note", 484, 352, `<rect x="-30" y="-20" width="60" height="40" rx="4" fill="#fffdf6"/><path d="M-20 -8h40M-20 2h40M-20 11h26" stroke="#9fb3c4" stroke-width="3"/><path d="M22 10l18 -26" stroke="#3d6f8e" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}` }),
        lines: [
          { by: "madhavan", say: "Most questions are the same. Let's save the answers, and use them again!", gap: 0.4, do: (s) => { s.look("madhavan", 1.3); s.show("jar"); } },
          { by: "arundhati", say: "And what if two families ask the same thing?", gap: 0.8, do: (s) => s.look("arundhati", 1.35) },
          { by: "madhavan", say: "That's exactly why it works!", gap: 0.8, do: (s) => s.look("madhavan", 1.45) },
          { by: "abhimanyu", say: "But why do we count questions? How long is one question?", gap: 0.9, do: (s) => { s.hide("jar"); s.show("note"); s.look("abhimanyu", 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(19, 33, "19:33, and the busiest minutes are still ahead"),
        lines: [
          { say: "Now you. Thousands of families wait for an answer. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Stop the extra work, and answer \"where\" and \"when\" from a checked table" },
            { l: "B", t: "Save each answer, and use it again for the same question" },
            { l: "C", t: "Ask for a higher limit, and add more servers" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The extra calls stop. And a simple table knows the right hall, without any model.",
            B: { say: "The team did this. It looked good for twenty minutes, then the groom got another couple's hall. A is better: stop the extra work, and use the table.", cap: "The team did this. It looked good for 20 minutes, then the groom got another couple's hall. A is better: use the table." },
            C: "Nobody can raise the limit tonight. And more servers only send more calls. A is better: stop the extra work, and use the table." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e4eaee"/><path d="M0 362H640V400H0Z" fill="#b9c6cc"/>
          ${d.g("tank", 0, 0, `<rect x="186" y="96" width="268" height="266" rx="10" fill="#cfe8ef"/><path d="M186 96V352Q186 362 196 362H444Q454 362 454 352V96" stroke="#5f8da0" stroke-width="7" fill="none"/><path d="M186 190H454" stroke="#c2572b" stroke-width="4" stroke-dasharray="9 7"/>${d.text(540, 196, "Limit: 3 million", { size: 19, w: 800, fill: "#a8452a" })}${d.who("balram", 86, 318, 0.8)}
          ${d.g("fill", 320, 0, [["#e2a35c", 290], ["#8fb7a0", 256], ["#c98aa0", 222], ["#8fa6d0", 188], ["#e2c35c", 154], ["#b59ad0", 120]].map(([f, y], k) => `<rect x="${-122 + (k % 2) * 8}" y="${y}" width="236" height="32" rx="6" fill="${f}"/><path d="M${-106 + (k % 2) * 8} ${y + 16}h200" stroke="#fff8" stroke-width="4"/>`).join(""), { c: "h" })}
          ${d.g("book", 320, 56, `<rect x="-128" y="-24" width="256" height="48" rx="7" fill="#3d6f8e"/>${d.text(0, 7, "1 question = 9,400 tokens", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })}`)}
          ${d.sign("need", 320, 52, "Needed: 6.4 million", { fill: "#22303c", ink: "#ffd54a", size: 24 })}
          ${d.g("gates", 0, 0, `${["Phone", "Chat", "Library"].map((t, k) => `<g transform="translate(${160 + k * 160} 200)"><path d="M-40 70V-30Q0 -76 40 -30V70" stroke="#5c6f9e" stroke-width="12" fill="none"/>${d.text(0, 108, t, { size: 22, w: 800 })}</g>`).join("")}`, { c: "h" })}
          ${d.g("d1", 0, 0, dots(1, 62), { c: "h" })}${d.g("d3", 0, 0, dots(3, 240), { c: "h" })}${d.g("d9", 0, 0, dots(9, 400), { c: "h" })}${d.g("d27", 0, 0, dots(27, 570), { c: "h" })}
          ${d.sign("calls", 320, 70, "1 question, 27 calls", { fill: "#ffd54a", size: 24 })}
          ${d.rule("Count tokens, not questions.", "Ask whose answer it is.")}`,
        lines: [
          { say: "A model counts pieces of words, called tokens. One question brought more than nine thousand.", cap: "A model counts pieces of words, called tokens. One question brought 9,400.", gap: 0.4, do: (s) => { s.show("book"); s.move("book", 0, 280); } },
          { say: "They needed six million a minute. The limit was three.", cap: "They needed 6.4 million a minute. The limit was 3 million.", gap: 0.8, do: (s) => { s.hide("book"); s.show("fill", "need"); } },
          { say: "And three parts each tried three times. One question became twenty-seven calls.", cap: "And 3 parts each tried 3 times. One question became 27 calls.", gap: 0.8, do: (s) => { s.hide("tank", "need"); s.show("gates", "d1", "d3", "d9", "d27", "calls"); } },
          { say: "Count tokens, not questions. And ask whose answer it is.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 145, 160, 175, 160)}${d.wire("w2", 305, 160, 335, 160)}${d.wire("w3", 465, 160, 495, 160)}${d.wire("w5", 400, 187, 400, 248, "h")}
          ${d.node("fam", 80, 160, "Family", { icon: "👪", w: 130 })}${d.node("chat", 240, 160, "Chat", { icon: "💬", w: 130 })}${d.node("sort", 400, 160, "Sorter", { icon: "🔀", w: 130, fill: "#ffd54a" })}${d.node("model", 560, 160, "Model", { icon: "🧠", w: 130 })}
          <g data-id="album"><g opacity=".4">${d.node("photo", 214, 275, "Photo album", { w: 170, icon: "📷" })}</g><circle cx="316" cy="246" r="14" fill="#ffe9b0"/><circle cx="309" cy="242" r="12" fill="#1d3550"/></g>
          ${node(d, "table", 400, 275, "Table", { icon: "📋", fill: "#c9f2d6" })}
          ${jar(d, "jar", 240, 110, "Wedding 4471")}
          ${d.bars("b", 40, 226, 230, [["Before", 31, "31%", "#ff9f8f"], ["Now", 99.6, "99.6%", "#7df0a8"]])}
          ${d.sign("dry", 475, 350, "Champa Palace, 19:00.", { fill: "#fffdf6" })}`,
        lines: [
          { say: "Now easy questions go to the table. Only hard ones need the large model.", gap: 0.4, do: (s) => { s.show("table", "w5"); s.send([[80, 160], [240, 160], [400, 160], [400, 275]], { t: "Where?", ms: 900, wait: 700 }); s.send([[400, 160], [560, 160]], { t: "Hard one", fill: "#ffc1b8", wait: 4400, ms: 1400 }); } },
          { say: "Only one part may try again. And a saved answer carries the wedding's name.", gap: 0.5, do: (s) => { s.show("jar"); s.cam(320, 170, 1.04); } },
          { say: "Before, thirty-one percent got an answer. Now nearly everybody does.", cap: "Before, 31% got an answer. Now 99.6% do.", gap: 0.6, do: (s) => { s.cam(); s.hide("album"); s.show("b"); } },
          { say: "The price: the quick answers are a little dry.", gap: 0.8, do: (s) => { s.show("dry"); s.cam(320, 240, 1.04); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["Plan with tokens,", "before the big night."], "Never share a family's answer.", "Only one may try again.", `
          ${Array.from({ length: 8 }, (_, k) => `<g transform="translate(${104 + (k % 2) * 7 - 3} ${322 - k * 25})"><ellipse rx="52" ry="9" fill="#fff" stroke="#b9a88a" stroke-width="2"/><path d="M-30 -2L-14 -22L2 -2ZM0 -2L17 -21L32 -2Z" fill="#d98a3a"/></g>`).join("")}
          ${d.g("top", 104, 92, `<ellipse rx="52" ry="9" fill="#fff" stroke="#b9a88a" stroke-width="2"/><path d="M-22 -2L-4 -24L14 -2Z" fill="#d98a3a"/>`, { c: "h" })}${d.sign("count", 104, 40, "27", { fill: "#ffd54a", size: 30 })}`),
        lines: [
          { by: "balram", say: "Plan with tokens, before the big night.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "arundhati", say: "Never give one family's answer to another.", gap: 0.5, do: (s) => s.show("l2") },
          { say: "And the samosas? Three people ordered, three times, and the app tried three times. Twenty-seven plates!", cap: "And the samosas? 3 people ordered, 3 times, and the app tried 3 times. 27 plates!", gap: 0.9, do: (s) => { s.show("l3", "top", "count"); s.move("top", 0, 22); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam(350, 190, 1.05) },
        ] },
    ] };
})();
