/* The film of a war story of React performance: the radio under the blanket */
(() => {
  const T = window.LabFilm.team;
  const PATCH = ["#d2604a", "#e8b04a", "#4aa89a", "#7b6fb0", "#d67ba8", "#8ab55a"];
  // a patchwork blanket with a round top; w, h = half width and height, the middle of the lower edge is at 0 0
  const quilt = (w, h, id) => { const path = `M${-w} 0C${-w * 0.8} ${-h * 0.25} ${-w * 0.55} ${-h} 0 ${-h}C${w * 0.55} ${-h} ${w * 0.8} ${-h * 0.25} ${w} 0Z`; const cw = w / 4, ch = h / 3;
    return `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})">${Array.from({ length: 24 }, (_, k) => `<rect x="${-w + (k % 8) * cw}" y="${-h + Math.floor(k / 8) * ch}" width="${cw + 1}" height="${ch + 1}" fill="${PATCH[(k * 5 + Math.floor(k / 8)) % 6]}"/>`).join("")}</g><path d="${path}" fill="url(#fl-down)"/><path d="${path}" fill="none" stroke="#fff6" stroke-width="3" stroke-dasharray="8 7"/>`; };
  const note = (d, id, x, y, t = "♪", size = 34, fill = "#ffd54a", c = "h") => d.g(id, x, y, d.text(0, 0, t, { size, w: 800, fill }), { c });
  const notes = (d, p, at, fill) => at.map(([x, y], k) => note(d, p + k, x, y, k % 2 ? "♫" : "♪", 34, fill)).join("");
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  const radio = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<path d="M26 -54L50 -92" stroke="#cfd6dd" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="-92" r="4" fill="#cfd6dd"/><rect x="-54" y="-56" width="108" height="56" rx="10" fill="#b9603f"/><circle cx="-24" cy="-28" r="19" fill="#4a3020"/><circle cx="-24" cy="-28" r="12" fill="none" stroke="#c9a57c" stroke-width="3" stroke-dasharray="4 4"/><rect x="8" y="-42" width="36" height="12" rx="3" fill="#ffe3a0"/><circle cx="17" cy="-16" r="6" fill="#e9c46a"/><circle cx="36" cy="-16" r="6" fill="#e9c46a"/>`, { s, c });
  const cat = (d, x, y) => d.g("cat", x, y, `<ellipse cy="2" rx="52" ry="30" fill="#d99a55"/><path d="M38 10q36 4 24 -24" stroke="#d99a55" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="-32" cy="-12" r="24" fill="#e6aa66"/><path d="M-52 -24l-2 -24l20 12zM-12 -24l2 -24l-20 12z" fill="#e6aa66"/>
    <path d="M-44 -14q6 5 12 0" stroke="#3a2418" stroke-width="3" fill="none" stroke-linecap="round"/><g data-id="shut"><path d="M-28 -14q6 5 12 0" stroke="#3a2418" stroke-width="3" fill="none" stroke-linecap="round"/></g><g data-id="eye" class="h"><circle cx="-22" cy="-15" r="7" fill="#fff"/><circle cx="-23" cy="-15" r="4" fill="#2f5d3a"/></g><path d="M-33 -5l3 3l3 -3" stroke="#3a2418" stroke-width="2" fill="none"/>`);
  const armchair = (col) => `<rect x="24" y="190" width="160" height="160" rx="30" fill="${col}"/><rect x="10" y="300" width="188" height="56" rx="18" fill="${col}"/><rect x="10" y="300" width="188" height="56" rx="18" fill="#0002"/><path d="M36 356v14M174 356v14" stroke="#5a4336" stroke-width="10"/>`;
  const boxes = (h) => ({ tabs: [1, 2, "Tabs", "🗂️", { c: h }], act: [2, 2, "Activity", "", { c: h }], video: [4, 1, "Video player", "", { c: h }], about: [4, 3, "About text", "", { c: h }] });
  const links = ["tabs>act", "act>video", "act>about"];
  const cloth = (d, c = "h") => d.g("cloth", 548, 70, `<path d="M-84 -36Q0 -48 84 -36L90 36Q66 28 44 40Q22 28 0 40Q-22 28 -44 40Q-66 28 -90 36Z" fill="#cfd8e8" fill-opacity=".55" stroke="#fff8" stroke-width="2"/>`, { c });
  const thing = (d) => `${radio(d, "r", 72, 318, 1.1)}<g transform="translate(160 318) scale(1.15)">${[0, 1, 2].map((k) => `<rect x="-36" y="${-22 - k * 19}" width="72" height="22" rx="9" fill="${PATCH[k]}" stroke="#fff6" stroke-width="2" stroke-dasharray="7 6"/>`).join("")}</g>
    ${note(d, "last", 140, 150, "♪", 40, "#b9603f", "")}`;

  window.LabFilm.films["react-performance-war1"] = { title: "The radio under the blanket", cast: { ...T },
    scenes: [
      { name: "The blanket", draw: (d) => `<rect width="640" height="400" fill="#353f6e"/><path d="M0 330H640V400H0Z" fill="#55466a"/>
          <rect x="32" y="130" width="112" height="100" rx="6" fill="#1c2140" stroke="#7a5a45" stroke-width="7"/><path d="M88 130v100M32 180h112" stroke="#7a5a45" stroke-width="4"/><circle cx="114" cy="154" r="15" fill="#ffe9b0"/>
          <rect x="84" y="240" width="34" height="140" rx="8" fill="#8a5530"/><rect x="560" y="284" width="30" height="96" rx="8" fill="#8a5530"/><rect x="100" y="312" width="476" height="50" rx="12" fill="#e9e0d0"/><rect x="116" y="282" width="96" height="42" rx="18" fill="#fffaf0"/>
          <path d="M426 222L468 160" stroke="#e8eef7" stroke-width="5" stroke-linecap="round"/><circle cx="468" cy="160" r="6" fill="#ff8f8f"/>
          <g transform="translate(362 358)">${quilt(214, 150, "q1")}</g>
          ${d.g("mouth", 372, 270, `<path d="M-34 -12q8 -9 16 0M18 -12q8 -9 16 0" stroke="#3a1d18" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cy="14" rx="13" ry="15" fill="#3a1d18"/>`, { c: "h" })}
          ${notes(d, "n", [[250, 200], [500, 210], [196, 250], [556, 250]])}
          ${d.title("The radio", "under the blanket", 56)}`,
        lines: [
          { say: "You can't see a radio here. So why is the blanket singing?", gap: 0.8, do: (s) => { s.show("mouth", "n0", "n1", "n2", "n3"); ["n0", "n1", "n2", "n3"].forEach((k, i) => s.move(k, i % 2 ? 14 : -14, -28)); s.cam(330, 215, 1.04); } },
        ] },
      { name: "The stall", draw: (d) => stall(d, `
          ${d.laptop("lap", 320, 332, `<rect x="-86" y="-10" width="172" height="56" rx="4" fill="#fff"/><path d="M-72 6h140M-72 20h110M-72 34h126" stroke="#9fb3c4" stroke-width="5"/>
            ${d.g("vtab", -44, -30, `<rect x="-40" y="-16" width="80" height="32" rx="8" fill="#ffd54a"/>${d.text(0, 6, "Video", { size: 19, w: 800 })}`)}
            ${d.g("atab", 44, -30, `<rect x="-42" y="-16" width="84" height="32" rx="8" fill="#eef4fa"/>${d.text(0, 6, "About", { size: 19, w: 800 })}`)}`, { s: 0.9, c: "h" })}
          ${d.sign("act", 225, 100, "Activity", { size: 24, fill: "#a9ecc4" })}`),
        lines: [
          { by: "raghunandan", say: "It was at a site with two tabs: a video, and a text called About.", gap: 0.4, do: (s) => { s.show("lap"); s.cam(300, 260, 1.25); } },
          { by: "raghunandan", say: "A helper, Activity, hides a tab, but keeps it ready.", gap: 0.4, do: (s) => { s.show("act"); s.move("vtab", 70, -28); s.cam(310, 220, 1.1); } },
          { by: "jyotsna", say: "So you come back, and everything is still there. Nice!", gap: 0.8, do: (s) => { s.move("vtab", 0, 0); s.cam(320, 250, 1.15); } },
        ] },
      { name: "The text that talks", draw: (d) => `${d.room("#e8ddd0", "#bfa68e", { sky: "#e9a879" })}${armchair("#7d6a94")}
          ${d.person("reader", 104, 270, { style: "side", hair: "#332a26", glasses: true, cloth: "#3d6f8e", skin: "#b97a4b", s: 1.05 })}
          <path d="M196 340H470V354H196ZM212 354V392M454 354V392" stroke="#8a5a35" stroke-width="10" fill="#8a5a35"/>
          ${d.laptop("lap", 332, 232, `<rect x="-100" y="-60" width="200" height="118" rx="4" fill="#fff"/>${d.text(0, -34, "About", { size: 22, w: 800 })}<path d="M-80 -14H80M-80 2H64M-80 18H78M-80 34H30" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`, { s: 1.3 })}
          ${notes(d, "n", [[238, 118], [430, 126], [500, 184], [202, 176]], "#8c3f6a")}
          ${d.g("waves", 476, 232, `<path d="M0 -26q18 26 0 52M16 -40q28 40 0 80" stroke="#8c3f6a" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${cat(d, 556, 328)}
          ${d.bubble("hear", 318, 56, "I can hear Anushka's video!", { fill: "#fff", w: 268 })}`,
        lines: [
          { say: "Weeks later, somebody reads the About tab. Quiet text, no video.", gap: 0.4, do: (s) => s.cam(340, 225, 1.1) },
          { say: "And the text begins to talk!", gap: 0.8, do: (s) => { s.cam(340, 205, 1.08); s.show("n0", "n1", "n2", "n3", "waves", "eye"); s.hide("shut"); } },
          { say: "Users wrote: I can hear Anushka's video while I read!", gap: 0.6, do: (s) => { s.cam(); s.show("hear"); } },
        ] },
      { name: "How the tabs work", draw: (d) => d.system(boxes("h"), links, `
          ${cloth(d)}${notes(d, "n", [[428, 78], [430, 150], [360, 96]], "#ffd54a")}
          ${d.sign("who", 270, 310, "So who is singing?", { size: 28, fill: "#ffd54a" })}`),
        lines: [
          { say: "You click on About. Activity hides the video, and shows the text.", gap: 0.4, do: (s) => { s.show("tabs", "act", "about"); s.go("tabs", "act", { t: "About" }); s.go("act", "about", { t: "About", wait: 1500 }); } },
          { say: "The video player is off the screen, but still in the page.", gap: 0.6, do: (s) => { s.show("video", "cloth"); s.cam(350, 170, 1.05); } },
          { say: "The hiding works. So where does the sound come from?", gap: 1, do: (s) => { s.cam(); s.show("n0", "n1", "n2", "who"); } },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, `
          ${radio(d, "radio", 320, 388, 0.95, "h")}
          ${d.g("cover", 320, 392, `${quilt(92, 82, "q2")}`, { c: "h" })}
          ${d.g("hand", 232, 352, `<path d="M-34 -28L0 0" stroke="#bd8050" stroke-width="18" stroke-linecap="round"/><circle r="12" fill="#bd8050"/>`, { c: "h" })}
          ${notes(d, "n", [[222, 312], [418, 306], [320, 288]], "#ffd54a")}`),
        lines: [
          { by: "jyotsna", say: "Maybe we must hide the video better!", gap: 0.4, do: (s) => s.look("jyotsna", 1.3) },
          { by: "phoolchand", say: "At night, I put a blanket over my radio. Then nobody can see it.", gap: 0.4, do: (s) => { s.cam(350, 250, 1.15); s.show("radio", "cover"); } },
          { by: "phoolchand", say: "Does it stop singing?", gap: 0.8, do: (s) => { s.show("n0", "n1", "n2"); s.cam(340, 250, 1.18); } },
          { by: "jyotsna", say: "No! It sings under the blanket. Nobody switched it off!", gap: 0.8, do: (s) => { s.move("cover", -62, -34); s.show("hand"); s.cam(320, 260, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#2b3052"/><path d="M0 320H640V400H0Z" fill="#453a55"/>
          <rect x="500" y="40" width="104" height="92" rx="6" fill="#1c2140" stroke="#7a5a45" stroke-width="7"/><circle cx="576" cy="64" r="13" fill="#ffe9b0"/>${armchair("#4f4668")}
          <path d="M240 330H450V344H240ZM254 344V388M436 344V388" stroke="#6b4a35" stroke-width="10" fill="#6b4a35"/>
          <path d="M290 318H410L424 330H278Z" fill="#aab4bf"/><path d="M288 318L300 272H404L414 318Z" fill="#39434f"/><path d="M296 316L306 292H398L406 316Z" fill="#bfe0f2" opacity=".35"/>
          ${notes(d, "n", [[262, 290], [452, 282]], "#ffd54a").replace(/class="h"/g, 'class=""')}
          ${d.sign("play", 350, 160, "Hidden, but playing", { size: 34, c: "", fill: "#fff1cf" })}`,
        lines: [
          { say: "Now you. The video is hidden, and you can still hear it. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Pause the player when it's hidden" }, { l: "B", t: "Only switch the sound off" }, { l: "C", t: "Stop using Activity" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The video stops, and it can go on when you come back.",
            B: "Then it's quiet. But the video still runs in secret, and you miss a part of it. A is better: pause the player when it's hidden.",
            C: "Then you lose the quick way back to the tab. And the helper did its job. A is better: pause the player when it's hidden." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9dcc8"/><path d="M0 300H640V400H0Z" fill="#c7a888"/>
          <rect x="130" y="38" width="380" height="230" rx="16" fill="#39434f"/><rect x="144" y="52" width="352" height="202" rx="8" fill="#20303f"/><path d="M160 236H480" stroke="#fff5" stroke-width="7" stroke-linecap="round"/><path d="M160 236H300" stroke="#ff8f66" stroke-width="7" stroke-linecap="round"/>
          ${d.g("cover", 222, 290, quilt(196, 246, "q3"), { c: "h" })}
          <circle cx="320" cy="146" r="50" fill="#35c46a"/><path d="M304 120L348 146L304 172Z" fill="#fff"/>
          ${d.g("start", 200, 344, `<rect x="-84" y="-28" width="168" height="56" rx="28" fill="#35c46a"/><circle cx="52" r="20" fill="#fff"/>${d.text(-20, 9, "Start", { size: 26, w: 800, fill: "#08331a" })}`, { c: "h" })}
          ${d.g("stop", 440, 344, `<rect x="-84" y="-28" width="168" height="56" rx="28" fill="#fff6" stroke="#8a3a2a" stroke-width="4" stroke-dasharray="9 7"/>${d.text(0, 9, "Stop ?", { size: 26, w: 800, fill: "#8a3a2a" })}`, { c: "h" })}
          ${d.rule("Hiding isn't stopping.", "If it must stop, say so.")}`,
        lines: [
          { say: "The video was only invisible. Nothing told it to pause.", gap: 0.5, do: (s) => { s.show("cover"); s.cam(310, 180, 1.06); } },
          { say: "The player's code had a start, but no stop.", gap: 0.6, do: (s) => { s.cam(); s.show("start", "stop"); } },
          { say: "Hiding isn't stopping. If it must stop, say so.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(""), links, `
          ${cloth(d, "")}${notes(d, "n", [[428, 78], [430, 150], [360, 96]], "#ffd54a").replace(/class="h"/g, 'class=""')}
          ${d.person("mihir", 62, 278, { style: "curly", hair: "#241a18", cloth: "#5c6f9e", skin: "#a96b3d", s: 0.7, c: "h" })}
          ${d.sign("clean", 222, 252, "Cleanup: pause", { size: 22, fill: "#a9ecc4" })}
          ${d.g("sw", 548, 146, `<rect x="-62" y="-21" width="124" height="42" rx="21" fill="#35c46a"/><circle cx="38" r="15" fill="#fff"/>${d.text(-18, 7, "Pause", { size: 20, w: 800, fill: "#08331a" })}`, { c: "h" })}
          ${d.then("Before: hidden, still playing", "Now: hidden and paused", 350)}`),
        lines: [
          { say: "Mihir added a cleanup, a stop for every start. It pauses the player.", gap: 0.5, do: (s) => { s.show("mihir", "clean", "sw"); } },
          { say: "Activity runs it when it hides a tab. So now the video pauses.", gap: 0.8, do: (s) => { s.go("act", "video", { t: "hide", ms: 1400 }); s.hide("n0", "n1", "n2"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Unseen things", "can still work."], "Give every start its stop.", "Let the blanket sleep", thing(d)),
        lines: [
          { by: "raghunandan", say: "Something you can't see can still be working.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "So give every start its own stop.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "Tonight I'll switch my radio off. The blanket has a sore throat.", gap: 0.8, do: (s) => { s.show("l3"); s.move("last", 6, 118, 0.6); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.hide("last"); s.cam(); } },
        ] },
    ] };
})();
