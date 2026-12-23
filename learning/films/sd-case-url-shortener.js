/* The film of the link shortener case: a very long link that gets everywhere */
(() => {
  const T = window.LabFilm.people({});
  const room = (d, extra = "", o = {}) => d.room("#e4e8f0", "#b6c0d2", { extra, ...o });
  const scarf = (path, w = 40) => `<path d="${path}" stroke="#e2703a" stroke-width="${w}" fill="none" stroke-linejoin="round"/><path d="${path}" stroke="#ffd98a" stroke-width="${w}" fill="none" stroke-dasharray="5 34" opacity=".55"/>`;
  const fringe = (x, y) => `<path d="M${x} ${y - 16}h16M${x} ${y - 8}h16M${x} ${y}h16M${x} ${y + 8}h16M${x} ${y + 16}h16" stroke="#e2703a" stroke-width="4" stroke-linecap="round"/>`;
  const ticket = (d, t, w = 96) => `<rect x="${-w / 2}" y="-22" width="${w}" height="44" rx="6" fill="#fff1cf" stroke="#b0812f" stroke-width="2.5"/>${d.text(0, 6, t, { size: 18, w: 800 })}`;
  const scissors = `<g stroke="#46586a" stroke-width="6" fill="none" stroke-linecap="round"><path d="M-20 -30L16 16M20 -30L-16 16"/><circle cx="-22" cy="26" r="11"/><circle cx="22" cy="26" r="11"/></g>`;
  const linkText = (d, lines) => lines.map((l, k) => d.text(0, 4 + k * 19, l, { size: 16, w: 700, fill: "#2a5db0" })).join("");
  const video = `<rect x="-38" y="-68" width="76" height="50" rx="6" fill="#7d5a94"/><path d="M-8 -54L14 -43L-8 -32Z" fill="#fff"/>`;

  window.LabFilm.films["sd-case-url-shortener"] = { title: "The link that was too long", cast: { ...T },
    scenes: [
      { name: "The long scarf", draw: (d) => `<rect width="640" height="400" fill="#2b3160"/><path d="M0 330H640V400H0Z" fill="#1c2140"/>
          ${[[20, 180], [480, 170]].map(([x, y]) => `<rect x="${x}" y="${y + 80}" width="140" height="${250 - y}" fill="#232a52"/><rect x="${x + 24}" y="${y + 104}" width="26" height="30" fill="#ffd98a"/><rect x="${x + 86}" y="${y + 104}" width="26" height="30" fill="#ffd98a" opacity=".6"/>`).join("")}
          ${d.title("The link that was", "too long")}
          <path d="M0 172Q320 196 640 172" stroke="#d9dbe0" stroke-width="3" fill="none"/>
          ${d.g("sc", 0, 0, `${scarf("M-30 196Q320 232 670 196", 46)}<path d="M96 210V316" stroke="#e2703a" stroke-width="40"/>${fringe(88, 334).replace(/h16/g, "h0v12")}${d.text(322, 221, "https://www…?ref=share&src=…", { size: 19, w: 800, fill: "#3a1c08" })}`)}`,
        lines: [{ say: "This is a link. It should fit in a small message. It doesn't.", gap: 0.9 }] },
      { name: "The cut link", draw: (d) => `${room(d)}
          ${d.who("ishaan", 100, 262, 1.25)}${d.who("ira", 530, 262, 1.2)}${d.table()}
          ${d.g("end", 0, 0, `${scarf("M330 352H470Q500 352 500 400", 30)}${fringe(314, 352)}`, { c: "slow" })}
          ${d.g("ph", 262, 222, d.phone("p", 0, 0, `${video}<g data-id="full">${linkText(d, ["https://", "…video?", "ref=share", "&src=ph"])}</g><g data-id="cut" class="h">${linkText(d, ["https://www", ".…video…"])}</g>`), { s: 1.2 })}
          ${d.g("sci", 440, 200, scissors, { c: "h" })}
          ${d.sign("cuts", 320, 56, ["3 other apps.", "2 cut our link!"], { fill: "#fff1cf" })}
          ${d.g("bars", 0, 0, `<rect x="190" y="20" width="290" height="140" rx="14" fill="#fffdf6"/>${d.bars("in", 210, 46, 250, [["Clicks we hoped for", 3, "", "#8fc1ff"], ["Clicks we got", 2, "", "#e2703a"]], { c: "", ink: "#22303c" })}`, { c: "h" })}`,
        lines: [
          { say: "It's Monday morning. Ishaan holds up his phone.", do: (s) => s.cam(250, 220, 1.1) },
          { by: "ishaan", say: "Anushka shared her new video on three other apps. Two of them cut our link!", cap: "Anushka shared her new video on 3 other apps. 2 of them cut our link!", gap: 0.7, do: (s) => { s.cam(); s.show("cuts", "sci"); s.move("sci", -130, 40); s.hide("full"); s.show("cut"); s.move("end", 30, 90); } },
          { by: "ishaan", say: "We lost maybe a third of the clicks.", cap: "We lost maybe 1/3 of the clicks.", gap: 0.8, do: (s) => { s.hide("cuts", "sci", "ph"); s.show("bars"); s.cam(320, 180, 1.1); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}
          ${d.g("left", 180, 230, d.phone("a", 0, 0, `${video}${d.text(0, 14, "pls.to/…", { size: 17, w: 800, fill: "#2a5db0" })}`), { s: 1.2 })}
          ${d.g("right", 460, 230, d.phone("b", 0, 0, linkText(d, ["https://www", ".…video…"])), { s: 1.2 })}
          ${d.sign("s1", 180, 74, "Our app", { c: "", size: 22 })}${d.sign("s2", 460, 74, "Other app", { c: "", size: 22 })}
          ${d.g("ok", 180, 290, `<circle r="24" fill="#2f8f6b"/><path d="M-11 0l8 9l15 -17" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("nf", 460, 292, "Not found", { fill: "#ffc1b8" })}
          ${d.g("face", 320, 130, `<circle r="72" fill="#fffdf6" stroke="#46586a" stroke-width="5"/>${d.who("ira", 0, 30, 0.6)}`, { c: "h" })}
          ${d.num("mil", 320, 284, "100 million", "people", { c: "h" })}`,
        lines: [
          { say: "In our own app, the link works. So why does it break outside?", gap: 1, do: (s) => s.show("ok", "nf") },
          { by: "ira", say: "Short links are easy. But we need them for a hundred million people.", cap: "Short links are easy. But we need them for 100 million people.", gap: 0.8, do: (s) => { s.hide("left", "right", "s1", "s2", "ok", "nf"); s.show("face", "mil"); } },
        ] },
      { name: "How a short link works", draw: (d) => d.system({ maker: [1, 1, "Creator", "🎬", { c: "h" }], shop: [3, 1, "Link shop", "🏪", { c: "h" }], links: [4, 1, "Links", "", { drum: true, c: "h" }], viewer: [1, 3, "Viewer", "📱", { c: "h" }] }, ["maker>shop", "shop>links", "viewer>shop"], `
          ${d.g("cloak", 0, 0, `<rect x="120" y="70" width="400" height="14" rx="6" fill="#7a4b2a"/>${[180, 260, 340, 420].map((x) => `<path d="M${x} 84v22q0 14 14 6" stroke="#f1cf6a" stroke-width="6" fill="none" stroke-linecap="round"/>`).join("")}<rect x="90" y="290" width="460" height="60" rx="8" fill="#a8743f"/>${d.g("coat", 150, 240, `${scarf("M-40 20Q0 -20 40 20", 30)}${scarf("M-30 16V60M30 16V50", 22)}`, { c: "slow" })}${d.g("tk", 320, 250, ticket(d, "k7Qm2xA", 120), { c: "h" })}`)}
          ${d.sign("way", 92, 316, "This way", { fill: "#c9f2d6" })}`),
        lines: [
          { say: "Think of a cloakroom. You hand over a big coat, and get a small ticket.", gap: 0.7, do: (s) => { s.move("coat", 190, -96); s.show("tk"); } },
          { say: "The creator hands over the long address. The shop keeps it, and gives back a short code.", do: (s) => { s.hide("cloak"); s.show("maker", "shop", "links"); s.go("maker", "shop", { t: "long address", wait: 700 }); s.go("shop", "links", { t: "long address", wait: 2300 }); s.go("shop", "maker", { t: "k7Qm2xA", fill: "#fff1cf", wait: 3900 }); } },
          { say: "A viewer shows the code, and is sent to the right place.", gap: 0.6, do: (s) => { s.show("viewer"); s.go("viewer", "shop", { t: "k7Qm2xA", fill: "#fff1cf", wait: 500 }); s.show("way"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["ishaan", "sid", "ira", "tanvi"], { tea: false, extra: `
          ${scarf("M-30 368Q320 392 670 368", 30)}
          ${d.g("small", 118, 82, `<rect x="-78" y="-44" width="156" height="76" rx="8" fill="#fffdf6" stroke="#46586a" stroke-width="2"/>${[-24, -12, 0, 12].map((y) => `<path d="M-60 ${y}h120" stroke="#2a5db0" stroke-width="2" stroke-dasharray="3 2"/>`).join("")}<circle cx="42" cy="6" r="30" fill="#cfe6ff99" stroke="#46586a" stroke-width="6"/><path d="M62 28l24 24" stroke="#46586a" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}
          ${[0, 1, 2].map((k) => d.g("n" + k, 86 + k * 110, 80, ticket(d, "000000" + (k + 1)), { c: "h" })).join("")}
          ${d.g("nq", 416, 80, ticket(d, "?"), { c: "h" })}
          ${d.sign("want", 250, 70, "Short. New. Hard to guess.", { fill: "#fff1cf", size: 24 })}` }),
        lines: [
          { by: "ishaan", say: "Can't we just write the link in very small letters?", gap: 0.8, do: (s) => { s.show("small"); s.cam(280, 210, 1.08); } },
          { by: "sid", say: "Let's count. Link one, link two, link three. Nice and tidy!", cap: "Let's count. Link 1, link 2, link 3. Nice and tidy!", gap: 0.7, do: (s) => { s.hide("small"); s.cam(); s.show("n0", "n1", "n2"); } },
          { by: "tanvi", say: "And what will a curious visitor try after link three?", cap: "And what will a curious visitor try after link 3?", gap: 0.9, do: (s) => { s.cam(); s.show("nq"); } },
          { by: "ira", say: "So how do we make a code that's short, new, and hard to guess?", gap: 0.9, do: (s) => { s.hide("n0", "n1", "n2", "nq"); s.show("want"); s.cam(340, 190, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 0, "Monday, 10:00. The plan is due on Thursday"),
        lines: [
          { say: "Now you. Every link needs its own short code. Where does the code come from?", gap: 0.2, ask: [
            { l: "A", t: "Count up: 1, 2, 3" },
            { l: "B", t: "Draw seven random letters and numbers" },
            { l: "C", t: "Calculate it from the long address" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It's tidy, and no number comes twice. But a visitor tries the next number, and finds every link. B is better: nobody can guess it.",
            B: { say: "Good choice! It's like a ticket from a huge drum. If it's taken, draw again. That almost never happens.", cap: "Good choice! Draw 7 random letters and numbers. It's like a ticket from a huge drum. If it's taken, draw again." },
            C: "It works, until two addresses give the same code. Then you calculate again. B is simpler: just draw a new ticket." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}
          ${d.g("lpart", 0, 0, `${scarf("M-30 210H170", 56)}${d.text(84, 216, "…video?", { size: 18, w: 800, fill: "#3a1c08" })}`)}
          ${d.g("rpart", 0, 0, `${scarf("M170 210H670", 56)}${["which video", "from where", "which phone", "which creator"].map((t, k) => d.g("p" + k, 232 + k * 114, 210, `<rect x="-54" y="-20" width="108" height="40" rx="8" fill="${["#cfe6ff", "#c9f2d6", "#e7d6ff", "#fff1cf"][k]}"/>${d.text(0, 6, t, { size: 16, w: 800 })}`, { c: "h" })).join("")}`, { c: "slow" })}
          ${d.g("q", 170, 128, d.text(0, 0, "?", { size: 56, w: 800, fill: "#a6583c" }), { c: "h" })}
          ${d.g("sci", 170, 320, scissors, { c: "h" })}
          ${d.rule("Keep the long address at home.", "Send out a small ticket.")}`,
        lines: [
          { say: "The old link carried all its luggage: the video, the phone, the creator.", gap: 0.7, do: (s) => s.show("p0", "p1", "p2", "p3") },
          { say: "Other apps had no room, so they cut it at the question mark.", gap: 0.8, do: (s) => { s.show("q", "sci"); s.move("sci", 0, -66); s.move("rpart", 0, 110); } },
          { say: "Keep the long address at home. Send out a small ticket.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ maker: [1, 1, "Creator", "🎬"], shop: [3, 1, "Link shop", "🏪"], links: [4, 1, "Links", "", { drum: true }], viewer: [1, 3, "Viewer", "📱"], copy: [2, 2, "Nearby copy", "", { fill: "#ffd54a", c: "h" }], count: [4, 3, "Click counter", "", { c: "h" }] }, ["maker>shop", "shop>links", "viewer>copy", "copy>shop", "shop>count"], `
          ${d.g("drum", 320, 268, `<path d="M-90 100L-52 20M90 100L52 20" stroke="#7a4b2a" stroke-width="9" stroke-linecap="round"/><circle r="84" fill="#fff8e8" stroke="#a8743f" stroke-width="9"/>${Array.from({ length: 26 }, (_, k) => `<rect x="${(k * 47) % 110 - 62}" y="${(k * 29) % 108 - 58}" width="18" height="11" rx="2" fill="${["#ffd54a", "#c9f2d6", "#cfe6ff"][k % 3]}" transform="rotate(${k * 37 % 60 - 30} ${(k * 47) % 110 - 53} ${(k * 29) % 108 - 52})"/>`).join("")}`, { c: "h" })}
          ${d.sign("way", 92, 308, "This way", { fill: "#c9f2d6" })}
          ${d.g("off", 548, 166, `<rect x="-52" y="-20" width="104" height="40" rx="20" fill="#59616d"/><circle cx="-30" r="14" fill="#fff"/>${d.text(14, 7, "Off", { size: 19, w: 800, fill: "#fff" })}`, { c: "h" })}
          ${d.then("Before: 4 lines, cut off", "Now: pls.to and 7 characters", 366)}`),
        lines: [
          { say: "There are three and a half trillion tickets in the drum. That's enough for years.", cap: "There are 3.5 trillion tickets in the drum. That's enough for years.", do: (s) => { s.show("drum"); s.send([[320, 268], [548, 70]], { t: "k7Qm2xA", fill: "#fff1cf", wait: 1500, ms: 1500 }); } },
          { say: "Fifty-eight thousand clicks a second? Most get their answer from a copy nearby.", cap: "58,000 clicks a second? Most get their answer from a copy nearby.", gap: 0.7, do: (s) => { s.hide("drum"); s.show("copy"); [0, 500, 1000, 1500, 2000].forEach((w) => s.send([[92, 246], [244, 158], [92, 246]], { w: 16, wait: w, ms: 500 })); s.send([[92, 246], [244, 158], [396, 70]], { w: 16, wait: 2600, ms: 700 }); } },
          { say: "The clicks are counted later, in the background. Nobody waits for that.", gap: 0.6, do: (s) => { s.show("count", "way"); s.go("shop", "count", { t: "click", wait: 500, ms: 2600 }); } },
          { say: "The price: a link never gets a new address. We can only switch it off.", gap: 0.8, do: (s) => { s.hide("way"); s.show("before", "after", "off"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["Draw a random code,", "and check that it's new."], "Keep copies near the people who click.", "Count the clicks later.", `
          <path d="M40 90h120" stroke="#7a4b2a" stroke-width="12" stroke-linecap="round"/><path d="M100 90v34q0 20 20 10" stroke="#b0812f" stroke-width="8" fill="none" stroke-linecap="round"/>
          <circle cx="100" cy="180" r="48" fill="#e2703a"/><path d="M100 148a32 32 0 1 1 -30 34a20 20 0 1 1 34 6" stroke="#ffd98a" stroke-width="7" fill="none" stroke-linecap="round"/>
          ${d.g("tail", 100, 220, `${scarf("M20 0Q34 50 8 96", 24)}<path d="M-2 98l-4 14M8 102v14M18 100l4 14" stroke="#e2703a" stroke-width="4" stroke-linecap="round"/>`, { c: "h" })}`),
        lines: [
          { by: "tanvi", say: "Draw a random code, and check that it's new.", do: (s) => s.show("l1") },
          { by: "sid", say: "Keep copies near the people who click.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "ishaan", say: "And the scarf stays on its hook. It's warm, but it's not a link.", gap: 0.9, do: (s) => { s.show("l3", "tail"); s.on("tail", "shake"); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => { s.cam(); s.off("tail", "shake"); } },
        ] },
    ] };
})();
