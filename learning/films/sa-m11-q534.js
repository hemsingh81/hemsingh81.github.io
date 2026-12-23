/* The film of sa-m11-q534: The board that was right */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<path d="M50 326l-8 -52h52l-8 52z" fill="#a8603f"/><path d="M68 276C40 250 30 212 42 190C66 208 72 244 68 276ZM68 276C62 232 74 192 96 176C108 208 94 252 68 276ZM68 276C84 244 108 232 124 236C116 262 94 276 68 276Z" fill="#5d8a5a"/>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(236, 384)}${extra}`;
  const arm = (d, id, sx, sy, hx, hy, held = "", c = "h") => d.g(id, 0, 0, `<path d="M${sx} ${sy}Q${(sx + hx) / 2 + (hx > sx ? 26 : -26)} ${Math.max(sy, hy) + 24} ${hx} ${hy}" stroke="#3c8a78" stroke-width="22" fill="none" stroke-linecap="round"/>${held}<circle cx="${hx}" cy="${hy}" r="12" fill="#b67a4c"/>`, { c });
  const cause = (d, ...l) => d.g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${l.map((t, k) => d.text(0, (k - (l.length - 1) / 2) * 52 + 10, t, { size: 30, w: 800, fill: k === l.length - 1 ? "#ffd54a" : "#fff" })).join("")}`, { c: "h" });
  const pair = (d, a, b) => `${d.who("madhavi", 62, 272, 0.66)}${d.who("tanay", 160, 272, 0.66)}${d.table(318)}${a || ""}${b || ""}`;
  const trav = (d, id, x, y, kind) => `<g transform="translate(${x} ${y})">${kind === 0 ? `<path d="M-20 62V8Q-20 -8 0 -8Q20 -8 20 8V62Z" fill="#7d5a94"/>` : kind === 1 ? `<path d="M-15 62V22Q-15 8 0 8Q15 8 15 22V62Z" fill="#3d8a9a"/>` : `<path d="M-20 62V8Q-20 -8 0 -8Q20 -8 20 8V62Z" fill="#8a5b3f"/>`}<g transform="translate(0 ${kind === 1 ? -4 : -22})"><circle r="${kind === 1 ? 12 : 15}" fill="#b97a4b"/>${kind === 0 ? `<path d="M-17 4Q-20 -22 0 -19Q20 -22 17 4Q10 -10 0 -10Q-10 -10 -17 4Z" fill="#2a211d"/>` : kind === 1 ? `<path d="M-12 -3Q-10 -17 3 -14Q14 -13 12 -2Q0 -9 -12 -3Z" fill="#1f1b1a"/>` : `<path d="M-22 -7H22M-12 -8V-22H12V-8Z" stroke="#4a3a2a" stroke-width="5" fill="#4a3a2a"/><path d="M-9 8Q0 3 9 8" stroke="#ddd" stroke-width="4" fill="none"/>`}<g data-id="${id}"><circle cx="-5" cy="-1" r="2.2" fill="#2a1a10"/><circle cx="5" cy="-1" r="2.2" fill="#2a1a10"/></g></g>${kind === 0 ? `<rect x="24" y="30" width="26" height="34" rx="5" fill="#d2452f"/><path d="M31 30V20h12v10" stroke="#8a2a1e" stroke-width="4" fill="none"/>` : kind === 1 ? `<ellipse cy="44" rx="21" ry="15" fill="#e8a33d" stroke="#8a5a20" stroke-width="3"/><path d="M-18 37L18 51M18 37L-18 51" stroke="#8a5a20" stroke-width="2"/>` : `<path d="M26 14V66" stroke="#5a3a20" stroke-width="5" stroke-linecap="round"/>`}</g>`;
  const three = (d, x, y, p = "e", gap = 70) => `${trav(d, p + 0, x, y, 0)}${trav(d, p + 1, x + gap, y, 1)}${trav(d, p + 2, x + gap * 2, y, 2)}`;
  const board = (d, x, y, a, b, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-108" y="-36" width="216" height="72" rx="8" fill="#14202e" stroke="#59616d" stroke-width="5"/>${d.text(0, -5, a, { size: 25, w: 800, fill: "#ffd54a" })}${d.text(0, 24, b, { size: 20, w: 700, fill: "#fff" })}</g>`;
  const rails = (y) => `<rect y="${y}" width="640" height="${400 - y}" fill="#5a4a44"/>${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 44 + 10} ${y + 14}l-10 66" stroke="#8a6a50" stroke-width="12"/>`).join("")}<path d="M0 ${y + 30}H640M0 ${y + 62}H640" stroke="#c9ced6" stroke-width="7"/>`;
  const platformSky = `<rect width="640" height="400" fill="#4c3f73"/><rect y="120" width="640" height="180" fill="#b5688a"/><rect y="190" width="640" height="110" fill="#eea46a"/><rect y="286" width="640" height="24" fill="#d8c3a2"/>`;
  const watch = (d, x, y) => `<rect x="${x - 12}" y="${y - 42}" width="24" height="84" rx="8" fill="#6b4327"/>${d.wallClock(x, y, 8, 30, 0.95)}`;
  const wrist = (d, id, c = "") => d.g(id, 0, 0, `<path d="M494 268Q580 320 532 300L470 292" stroke="#3c8a78" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="460" cy="290" r="12" fill="#b67a4c"/>${watch(d, 504, 296)}`, { c });
  const drawer = (d, x, y) => d.g("drawer", x, y, `<rect x="-66" y="-36" width="132" height="84" rx="8" fill="#a8743f"/><rect x="-54" y="-4" width="108" height="42" rx="5" fill="#c8955c"/><circle cy="17" r="5" fill="#f1cf6a"/>${d.text(0, -14, "Cache", { size: 20, w: 800, fill: "#fff" })}`);
  const sheetIn = (d, id, x, y, t) => d.g(id, x, y, `<rect x="-44" y="-17" width="88" height="34" rx="5" fill="#fffdf6" stroke="#22303c" stroke-width="2"/>${d.text(0, 6, t, { size: 17, w: 700 })}`, { c: "h" });

  window.LabFilm.films["sa-m11-q534"] = { title: "The board that was right", cast: { ...T },
    scenes: [
      { name: "The full platform", draw: (d) => `${platformSky}${rails(310)}
          ${board(d, 320, 168, "18:10", "Platform 4")}<path d="M230 132V118M410 132V118" stroke="#59616d" stroke-width="5"/>
          ${three(d, 80, 238)}${three(d, 410, 238, "f")}${trav(d, "g0", 285, 238, 0)}${trav(d, "g1", 345, 238, 1)}
          ${d.title("The board", "that was right", 72)}
          ${d.sign("empty", 320, 346, "no train", { size: 24, fill: "#fff" })}`,
        lines: [
          { say: "This board is right. It's only a little late. Like the train that never comes.", gap: 0.8, do: (s) => { s.cam(320, 240, 1.08); s.show("empty"); } },
        ] },
      { name: "The question", draw: (d) => interview(d, `${wrist(d, "watch")}${d.phone("ph", 320, 230, `${d.text(0, -20, "Keep for", { size: 17, w: 800 })}${d.text(0, 10, "30", { size: 34, w: 800, fill: "#d2452f" })}${d.text(0, 36, "minutes", { size: 17, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "Tanay has an interview today. His watch stopped this morning. He hasn't noticed.", gap: 0.5, do: (s) => s.cam(470, 250, 1.4) },
          { by: "madhavi", say: "A rail app keeps its timetable on the phone for thirty minutes. Then signals fail. What happens?", cap: "A rail app keeps its timetable on the phone for 30 minutes. Then signals fail. What happens?", gap: 0.8, do: (s) => { s.cam(); s.show("ph"); } },
        ] },
      { name: "The signal failure", draw: (d) => `${platformSky}${rails(326)}
          ${board(d, 130, 110, "18:10", "Platform 4", 0.95)}<path d="M556 96V300" stroke="#59616d" stroke-width="7"/><rect x="526" y="68" width="60" height="60" rx="10" fill="#1f5f9a"/>${d.text(556, 112, "4", { size: 40, w: 800, fill: "#fff" })}
          ${three(d, 80, 232, "e", 62)}${trav(d, "g0", 442, 232, 2)}${trav(d, "g1", 500, 232, 0)}
          ${d.who("chitralekha", 320, 276, 1.15)}
          ${d.phone("hand", 408, 300, `${d.text(0, 0, "📱", { size: 34 })}`, { s: 0.45 })}<circle cx="408" cy="338" r="11" fill="#a9713f"/>
          ${d.g("cancel", 320, 74, `<rect x="-90" y="-50" width="180" height="96" rx="10" fill="#fff"/>${d.text(0, -14, "Cancelled", { size: 26, w: 800 })}<circle cy="20" r="17" fill="#35c46a"/><path d="M-8 20l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.phone("run", 510, 108, `${d.text(0, -34, "18:10", { size: 24, w: 800 })}${d.text(0, 2, "Running", { size: 18, w: 800, fill: "#1f7a46" })}${d.text(0, 36, "platform 4", { size: 16, w: 700 })}`, { c: "h" })}`,
        lines: [
          { by: "chitralekha", say: "The signals have failed. Many trains are cancelled. We corrected the data at once.", gap: 0.4, do: (s) => s.show("cancel") },
          { by: "chitralekha", say: "But the phones say: your train is running!", gap: 0.7, do: (s) => s.show("run") },
          { by: "chitralekha", say: "So everybody stands here, and looks at nothing. Very patiently.", gap: 0.8, do: (s) => { s.hide("cancel", "run"); s.cam(200, 215, 1.4); ["e0", "e1", "e2", "g0", "g1"].forEach((k) => s.move(k, -4, 0)); } },
        ] },
      { name: "How the app gets its times", draw: (d) => `${d.grid()}
          ${d.wire("w1", 162, 100, 248, 100, "h")}${d.wire("w2", 392, 100, 478, 100, "h")}
          ${d.node("trains", 92, 100, "Trains", { icon: "🚆", w: 140, c: "h" })}${d.node("server", 320, 100, "Server", { icon: "🖥️", w: 144, c: "h" })}${d.node("phone", 548, 100, "Phone", { icon: "📱", w: 140, c: "h" })}
          ${d.g("dr", 0, 0, drawer(d, 548, 268), { c: "h" })}${sheetIn(d, "tt", 548, 232, "times")}
          ${d.g("ok", 454, 262, `<circle r="18" fill="#35c46a"/><path d="M-8 0l5 6l10 -12" stroke="#fff" stroke-width="4" fill="none"/>`, { c: "h" })}
          ${d.sign("can", 320, 164, "Cancelled", { size: 22, fill: "#ffd54a" })}${d.sign("runs", 548, 164, "Running", { size: 22 })}
          ${d.g("why", 434, 172, d.text(0, 18, "?", { size: 58, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "The server knows every train.", gap: 0.4, do: (s) => { s.show("trains", "server", "w1"); s.send([[92, 100], [320, 100]], { t: "cancelled", wait: 800, ms: 1300 }); } },
          { say: "The phone asks for the timetable, and puts it in a drawer, its cache.", gap: 0.4, do: (s) => { s.show("phone", "w2", "dr"); s.send([[320, 100], [548, 100], [548, 232]], { t: "timetable" }); } },
          { say: "That's fast, and the server has less work.", gap: 0.5, do: (s) => { s.show("tt", "ok"); s.move("tt", 0, -30); } },
          { say: "The server has the right data. So why do the phones show the wrong trains?", gap: 0.8, do: (s) => { s.hide("ok"); s.show("can", "runs", "why"); } },
        ] },
      { name: "First ideas", draw: (d) => interview(d, `${arm(d, "press", 404, 270, 340, 232, `<ellipse cx="316" cy="244" rx="30" ry="11" fill="#59616d"/><path d="M296 240q0 -24 20 -24q20 0 20 24z" fill="#d2452f"/>`)}${wrist(d, "watch", "h")}${d.sign("what", 320, 62, "What changes how fast?", { size: 25 })}`),
        lines: [
          { by: "tanay", say: "I'd empty all caches from the server. One button!", gap: 0.6, do: (s) => { s.cam(390, 225, 1.4); s.show("press"); } },
          { by: "madhavi", say: "The drawer is in the traveller's pocket. How long is your arm?", gap: 0.8, do: (s) => { s.hide("press"); s.cam(195, 210, 1.5); } },
          { by: "tanay", say: "Hmm. Too short. Then what did we tell the phone?", gap: 0.6, do: (s) => { s.cam(470, 255, 1.55); s.show("watch"); } },
          { by: "madhavi", say: "Good question. And does every part of a timetable change equally fast?", gap: 0.8, do: (s) => { s.cam(); s.show("what"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(16, 5, "16:05, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. The app must be fast and right. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Keep nothing on the phone, and load everything again each time" },
            { l: "B", t: "Push every change to the phones, and never ask" },
            { l: "C", t: "Keep the plan for long, but check the live trains at every opening" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "But every opening loads a plan that changes weekly. C is better: keep the plan, and check only the live part.",
            B: "Push is quick. But nobody promises that it arrives. C is better: the phone checks, and push is only a hint.",
            C: "Good choice! The plan stays fast, and the live part is always checked." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#e8e4ee", "#bcaec6", { sky: "" })}
          ${d.g("server", 325, 92, `<rect x="-38" y="-54" width="76" height="108" rx="8" fill="#46586a"/><path d="M-26 -34h52M-26 -12h52M-26 10h52" stroke="#2c3947" stroke-width="6"/><circle cx="20" cy="36" r="6" fill="#7df0a8"/>`)}
          ${d.g("paper", 138, 196, `<rect x="-112" y="-130" width="224" height="256" rx="8" fill="#fffdf6" stroke="#c9b48f" stroke-width="4"/>${d.text(0, -66, "Keep for", { size: 30, w: 800 })}${d.text(0, -20, "30 minutes.", { size: 34, w: 800, fill: "#d2452f" })}${d.text(0, 50, "Don't ask.", { size: 32, w: 800 })}`)}
          ${d.phone("ph", 505, 190, `<g data-id="age" class="h">${d.text(0, -24, "25", { size: 40, w: 800, fill: "#d2452f" })}${d.text(0, 8, "minutes", { size: 18, w: 800 })}${d.text(0, 34, "old", { size: 20, w: 800 })}</g>`, { s: 1.15 })}
          <path d="M424 244H586L578 372Q505 392 432 372Z" fill="#46698a"/><path d="M434 256H576" stroke="#f1cf6a" stroke-width="3" stroke-dasharray="7 6"/>
          ${d.g("plan", 138, 130, `<rect x="-118" y="-36" width="236" height="72" rx="14" fill="#c9f2d6"/>${d.text(0, 10, "Plan: weekly", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.g("live", 138, 262, `<rect x="-118" y="-36" width="236" height="72" rx="14" fill="#ffd54a"/>${d.text(0, 10, "Live: seconds", { size: 28, w: 800 })}`, { c: "h" })}
          ${cause(d, "Keep what changes slowly.", "Check what can change suddenly.")}`,
        lines: [
          { say: "The server told every phone: keep this for thirty minutes, and don't ask.", cap: "The server told every phone: keep this for 30 minutes, and don't ask.", gap: 0.5, do: (s) => { s.cam(330, 195, 1.06); s.send([[325, 92], [505, 130]], { t: "keep it", ms: 1400 }); } },
          { say: "Nobody can take such a promise back. So some boards were twenty-five minutes old.", cap: "Nobody can take such a promise back. So some boards were 25 minutes old.", gap: 0.6, do: (s) => { s.cam(320, 185, 1.07); s.show("age"); } },
          { say: "And one promise covered two things. The plan changes weekly. Live trains change in seconds.", gap: 0.5, do: (s) => { s.cam(); s.hide("paper"); s.show("plan", "live"); } },
          { say: "Keep what changes slowly. Check what can change suddenly.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 160, 100, 250, 66)}${d.wire("w2", 160, 108, 250, 162)}${d.wire("w3", 392, 66, 478, 90)}${d.wire("w4", 392, 162, 478, 108)}
          ${d.node("trains", 90, 100, "Trains", { icon: "🚆", w: 140 })}${d.node("plan", 320, 62, "Plan", { w: 144, fill: "#c9f2d6" })}${d.node("live", 320, 168, "Live", { w: 144, fill: "#ffd54a" })}${d.node("phone", 548, 100, "Phone", { icon: "📱", w: 140 })}
          ${drawer(d, 548, 240)}${sheetIn(d, "pl", 548, 182, "plan")}
          ${d.who("chitralekha", 66, 342, 0.82)}
          ${d.g("shows", 270, 272, `<rect x="-112" y="-34" width="224" height="68" rx="8" fill="#14202e" stroke="#59616d" stroke-width="5"/>${d.text(0, -4, "Updated 14:02:31", { size: 21, w: 800, fill: "#ffd54a" })}${d.text(0, 23, "Platform 4", { size: 18, w: 700, fill: "#8d97a5" })}`, { c: "h" })}
          ${d.g("before", 248, 374, `<rect x="-112" y="-21" width="224" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 6, "Up to 30 minutes old", { size: 18, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}
          ${d.g("after", 492, 374, `<rect x="-124" y="-21" width="248" height="42" rx="12" fill="#ffffff1c"/>${d.text(0, 6, "Checked at every opening", { size: 18, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}
          ${d.sign("price", 320, 272, ["The price:", "one trip each time"], { size: 21, fill: "#ffd54a" })}`,
        lines: [
          { by: "chitralekha", say: "I split it in two. The plan may stay on the phone for long.", gap: 0.4, do: (s) => { s.send([[320, 62], [548, 100], [548, 196]], { t: "plan" }); s.show("pl"); } },
          { by: "chitralekha", say: "For live trains, the phone asks: has it changed? Mostly, the answer is a tiny no.", gap: 0.6, do: (s) => { s.send([[548, 100], [320, 168]], { t: "changed?", ms: 1300 }); s.send([[320, 168], [548, 100]], { t: "no", wait: 2200, ms: 1300 }); } },
          { say: "The board also shows its age. Old platform numbers turn grey.", gap: 0.6, do: (s) => s.show("shows", "before", "after") },
          { say: "The price: one trip to the server at every look. A shared cache nearby carries most of it.", gap: 0.7, do: (s) => { s.hide("shows"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", ["A cache time is a promise.", "You can't take it back."], "Keep the plan. Check live. Show age.", "Right once isn't right now", pair(d,
          board(d, 108, 104, "18:10", "Platform 4", 0.76),
          d.g("big", 112, 334, watch(d, 0, 0)))),
        lines: [
          { by: "tanay", say: "A cache time is a promise. You can't take it back.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "So keep the plan, check the live trains, and show the age.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "madhavi", say: "Tanay, what time is it?", gap: 0.8, do: (s) => s.move("big", 0, -8, 1.2) },
          { by: "tanay", say: "Half past eight. Oh. It was right this morning!", gap: 0.8, do: (s) => { s.show("l3"); s.move("big", 0, -14, 1.35); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.move("big", 0, 0, 1) },
        ] },
    ] };
})();
