/* War story film: sixty-four knocks on one door (HTTP resilience) */
(() => {
  const T = window.LabFilm.people({});
  const STALL = ["raghunandan", "jyotsna", "phoolchand"];
  // one of the three grandsons, feet at 0,0
  const boy = (d, id, x, y, k, o = {}) => d.g(id, x, y, `<path d="M-14 -44V0M14 -44V0" stroke="#3b3560" stroke-width="24" stroke-linecap="round"/>${d.person(id + "-p", 0, -100, { style: ["curly", "short", "side"][k], cloth: ["#e2703a", "#2f8f6b", "#3f74a8"][k], skin: "#c58a5a", s: 0.85 })}${o.hand ? `<path d="M36 -96Q62 -100 66 -138" stroke="#e2703a" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="66" cy="-146" r="10" fill="#c58a5a"/>` : ""}${o.back ? `<circle cx="0" cy="-158" r="29" fill="#2a211d"/>` : ""}`, { c: o.c || "" });
  const door = (x, y, inner = "") => `<g transform="translate(${x} ${y})"><path d="M-82 0V-170Q-82 -232 0 -232Q82 -232 82 -170V0Z" fill="#6b4329"/><path d="M-70 0V-168Q-70 -220 0 -220Q70 -220 70 -168V0Z" fill="#9a6439"/><path d="M-35 -214V0M0 -220V0M35 -214V0" stroke="#7d4f2d" stroke-width="3"/><circle cy="-126" r="13" fill="#e8b64a"/><path d="M-16 -122a16 18 0 0 0 32 0" stroke="#e8b64a" stroke-width="7" fill="none"/><circle cx="52" cy="-86" r="7" fill="#e8b64a"/>${inner}</g>`;
  // the brother at his window, in a nightcap; (x, y) is the middle of the window
  const brother = (d, id, x, y, smile) => `<g transform="translate(${x} ${y})"><rect x="-58" y="-66" width="116" height="126" rx="8" fill="#ffdc8a"/>${d.person(id, 0, 56, { style: "old", hair: "#d9d9d9", moustache: "#d9d9d9", cloth: "#7d8fb5", skin: "#a96b3d", tired: !smile, s: 0.8 })}<path d="M-28 -30Q-20 -70 14 -60Q44 -52 50 -18Q34 -40 26 -32Q0 -44 -28 -30Z" fill="#5b6fb0"/><circle cx="50" cy="-16" r="9" fill="#fff"/><rect x="-58" y="-66" width="116" height="126" rx="8" fill="none" stroke="#7a4b2a" stroke-width="9"/><rect x="-66" y="58" width="132" height="14" rx="4" fill="#7a4b2a"/></g>`;
  const eve = (d) => `<rect width="640" height="400" fill="#8a5a72"/><rect y="150" width="640" height="220" fill="#c98a6a"/><rect y="370" width="640" height="30" fill="#7d5a4a"/><circle cx="300" cy="230" r="190" fill="#ffcf7a" opacity=".22"/>`;
  const plane = (x, y, r = 0, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-18 -9L20 0L-18 9L-9 0Z" fill="#fffdf6" stroke="#8793a0" stroke-width="1.5"/><path d="M-9 0H20" stroke="#8793a0" stroke-width="1.5"/></g>`;
  const round = (d, id, x, y) => d.g(id, x, y, `<path d="M15 -13A20 20 0 1 0 20 4" stroke="#ffd54a" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M5 -17L24 -22L20 -3Z" fill="#ffd54a"/>`, { c: "h" });
  const boxes = { a: [1, 2, "Layer 1"], b: [2, 2, "Layer 2"], c: [3, 2, "Layer 3"], car: [4, 2, "Carrier", "🚚"] };
  const wires = ["a>b", "b>c", "c>car"];
  const card = (d, id, inner) => d.g(id, 418, 86, `<rect x="-86" y="-32" width="172" height="66" rx="14" fill="#fffdf6" stroke="#0002" stroke-width="2"/><path d="M40 33l26 18l-2 -18Z" fill="#fffdf6"/>${inner}`, { c: "h" });
  const stall = (d, extra = "") => d.talk(d.stall(), STALL, { extra: d.kettle() + extra });

  window.LabFilm.films["net-http-resilience-war1"] = { title: "Sixty-four knocks on one door", cast: { ...T },
    scenes: [
      { name: "The door", draw: (d) => `${eve(d)}${door(324, 370)}${d.title("Sixty-four knocks", "on one door")}${boy(d, "b1", 180, 370, 0, { hand: true })}${boy(d, "b2", 112, 370, 1)}${boy(d, "b3", 46, 370, 2)}${brother(d, "bro", 520, 248)}
        ${d.g("knock", 324, 244, `<path d="M-40 -8l-22 -8M-40 10l-24 6M40 -8l22 -8M40 10l24 6" stroke="#fff3c9" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })}${d.sign("q", 520, 156, "How many next?", { c: "h", size: 20 })}`,
        lines: [ { say: "Somebody knocks, and nobody opens at once. How many knocks come next?", gap: 0.8, do: (s) => { s.show("knock", "q"); s.on("b1", "hop"); } } ] },
      { name: "The tea stall", draw: (d) => stall(d, d.sign("eight", 172, 90, "One answer: 8 seconds")),
        lines: [
          { by: "raghunandan", say: "It was at a parcel company, on the first evening of the busiest week." },
          { by: "raghunandan", say: "A carrier, a partner who drives the parcels, became slow. Each answer took eight seconds.", cap: "A carrier, a partner who drives the parcels, became slow. Each answer took 8 seconds.", do: (s) => { s.cam(250, 230, 1.08); s.show("eight"); } },
          { by: "phoolchand", say: "Eight seconds? My tea needs longer.", gap: 0.8, do: (s) => { s.hide("eight"); s.cam(460, 250, 1.4); } } ] },
      { name: "One tap", draw: (d) => `${d.room("#efe0cc", "#c7a88a", { sky: "#4a4f80" })}<path d="M70 340V190" stroke="#6b4329" stroke-width="8"/><path d="M38 192L52 140H90L104 192Z" fill="#ffd98a"/><ellipse cx="71" cy="342" rx="30" ry="7" fill="#6b4329"/><circle cx="71" cy="190" r="52" fill="#ffe3a0" opacity=".25"/>
        <rect x="430" y="300" width="180" height="16" rx="4" fill="#8a5a35"/><path d="M445 316V390M595 316V390" stroke="#8a5a35" stroke-width="10"/><g transform="translate(540 300)"><path d="M-34 0L-24 -30H24L34 0Z" fill="#b9402f"/><path d="M-36 -34Q0 -62 36 -34L28 -26Q0 -42 -28 -26Z" fill="#8c2f22"/><circle cy="-14" r="11" fill="#fff3c9"/></g>${d.text(520, 344, "Carrier's office", { size: 18, w: 700, fill: "#fff" })}
        ${d.phone("ph", 250, 222, `<rect x="-42" y="-20" width="84" height="36" rx="9" fill="#2f8f6b"/>${d.text(0, 3, "Book delivery", { size: 12.5, w: 800, fill: "#fff" })}<path d="M-20 -55h40v26h-40zM-20 -46h40" fill="#c48d4c" stroke="#8a5a35" stroke-width="2"/>`, { s: 1.4 })}
        ${d.g("tap", 250, 219, `<ellipse rx="72" ry="36" fill="none" stroke="#e8a33d" stroke-width="5"/>`, { c: "h" })}
        ${d.g("finger", 320, 366, `<path d="M-6 -4Q-10 -14 0 -14Q9 -14 10 -2L14 30L36 40Q44 70 30 100L-6 100L-18 60Q-22 44 -8 46Z" fill="#c58a5a" stroke="#7a4b2a" stroke-width="2.5"/>`)}
        ${d.g("planes", 0, 0, [[345, 170, -14], [392, 140, -6], [440, 150, 12], [400, 200, 8], [455, 205, 26], [360, 232, 14], [430, 250, 30]].map((p) => plane(...p)).join("") + [[470, 292, 30], [488, 280, -20], [505, 294, 160], [495, 264, 40], [478, 270, 200], [580, 292, -40], [598, 280, 20], [588, 264, 150], [462, 296, 0], [600, 296, 190], [515, 296, 15]].map((p) => plane(...p, 1.1)).join(""), { c: "h" })}
        ${d.num("n1", 500, 120, "64", "calls for one tap")}${d.num("n2", 500, 120, "41", "double bookings", { fill: "#ffe0d6" })}`,
        lines: [
          { say: "A customer taps once, to book a delivery.", do: (s) => { s.move("finger", -62, -124); s.show("tap"); } },
          { say: "But the carrier gets up to sixty-four calls.", cap: "But the carrier gets up to 64 calls.", gap: 0.8, do: (s) => { s.hide("tap"); s.move("finger", 0, 90); s.show("planes", "n1"); s.send([[260, 220], [420, 130], [500, 285]], {}); s.send([[260, 220], [400, 220], [590, 285]], { wait: 400 }); } },
          { say: "And at the end of the evening, there are forty-one double bookings.", cap: "And at the end of the evening, there are 41 double bookings.", gap: 0.8, do: (s) => { s.hide("n1"); s.show("n2"); } } ] },
      { name: "Three layers", draw: (d) => d.system(boxes, wires, `${round(d, "r1", 92, 100)}${round(d, "r2", 244, 100)}${round(d, "r3", 396, 100)}${d.g("bk", 92, 214, `<rect x="-34" y="-17" width="68" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 6, "book", { size: 18, w: 800 })}`, { c: "h slow2" })}${d.sign("why", 548, 224, "64?", { size: 40 })}`),
        lines: [
          { say: "A call goes through three layers, three programs in a row.", do: (s) => { s.show("bk"); s.move("bk", 456, 0); s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "book" }); } },
          { say: "No answer? Then each layer politely tries again. That's called a retry.", gap: 0.8, do: (s) => { s.hide("bk"); s.show("r1", "r2", "r3"); } },
          { say: "Every layer made a sensible choice. So why sixty-four?", cap: "Every layer made a sensible choice. So why 64?", gap: 0.8, do: (s) => { s.cam(410, 190, 1.33); s.show("why"); } } ] },
      { name: "Back at the stall", draw: (d) => stall(d, card(d, "boys", [0, 1, 2].map((k) => d.person("s" + k, -50 + k * 50, 18, { style: ["curly", "short", "side"][k], cloth: ["#e2703a", "#2f8f6b", "#3f74a8"][k], skin: "#c58a5a", s: 0.36 })).join("")) + card(d, "tired", `${d.person("tm", 0, 22, { style: "old", hair: "#d9d9d9", moustache: "#d9d9d9", cloth: "#7d8fb5", skin: "#a96b3d", tired: true, s: 0.4 })}<path d="M-13 -13Q-8 -31 8 -27Q22 -22 24 -5Q14 -19 0 -15Z" fill="#5b6fb0"/><circle cx="24" cy="-4" r="4.5" fill="#5b6fb0"/>${d.text(52, -2, "zz?", { size: 18, w: 800, fill: "#5b6fb0" })}`)),
        lines: [
          { by: "jyotsna", say: "The carrier was slow. So trying again was right, wasn't it?", gap: 0.8, do: (s) => s.cam(320, 230, 1.08) },
          { by: "phoolchand", say: "My three grandsons wake my brother like that. Each one sends the next one, four times.", do: (s) => { s.cam(390, 215, 1.08); s.show("boys"); } },
          { by: "raghunandan", say: "And only the last one knocks?", do: (s) => s.cam(250, 230, 1.08) },
          { by: "phoolchand", say: "Yes. My brother doesn't sleep any more.", gap: 0.8, do: (s) => { s.cam(390, 215, 1.08); s.hide("boys"); s.show("tired"); s.look && s.on("tired", "talk"); } } ] },
      { name: "You decide", draw: (d) => `${d.room("#4a4466", "#35304d", { sky: "#232850" })}<rect x="60" y="270" width="520" height="16" rx="4" fill="#6b4a38"/><path d="M80 286V400M560 286V400" stroke="#6b4a38" stroke-width="12"/><g transform="translate(150 270)"><path d="M-34 0L-24 -30H24L34 0Z" fill="#8c3b2e"/><path d="M-36 -34Q0 -62 36 -34L28 -26Q0 -42 -28 -26Z" fill="#6b2a22"/></g><g transform="translate(470 270)"><rect x="-44" y="-30" width="50" height="30" fill="#a97a46"/><rect x="10" y="-48" width="40" height="48" fill="#8a6238"/></g>${d.sign("big", 320, 150, "One tap, up to 64 calls", { c: "", size: 32 })}`,
        lines: [
          { say: "Now you. The carrier is slow, and the calls multiply. What do you do?", ask: [ { l: "A", t: "Give the retries to one layer" }, { l: "B", t: "Let every layer wait longer" }, { l: "C", t: "Try again faster in every layer" } ] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! One owner tries again, with a small limit. The carrier gets far fewer calls.",
            B: "Then the calls stay open longer, and new ones come on top. And the three layers still multiply. A is better: one owner for all retries.",
            C: "That sounds helpful. But a partner in trouble then gets even more calls. A is better: one owner for all retries." } } ] },
      { name: "The cause", draw: (d) => `${eve(d)}${door(390, 370, d.g("small", 0, -60, `<rect x="-20" y="-24" width="40" height="48" rx="3" fill="#fffdf6"/><path d="M-12 -12h24M-12 -2h24M-12 8h16" stroke="#9fb3c4" stroke-width="3"/>`))}${boy(d, "b1", 240, 370, 0, { hand: true })}${boy(d, "b2", 154, 370, 1)}${boy(d, "b3", 68, 370, 2)}${boy(d, "b3b", 68, 370, 2, { back: true, c: "h" })}${brother(d, "bro", 560, 248)}
        ${[["x1", 68, "4"], ["x2", 154, "x 4"], ["x3", 240, "x 4"]].map(([id, x, t]) => d.g(id, x, 140, d.text(0, 0, t, { size: 38, w: 800, fill: "#fff" }), { c: "h" })).join("")}${d.g("x4", 390, 92, d.text(0, 0, "= 64", { size: 48, w: 800, fill: "#ffd54a" }), { c: "h" })}
        ${d.sign("wait", 390, 290, "Please wait", { size: 28, fill: "#fffdf6" })}${d.rule("Retries multiply.", "They belong to the whole chain.")}`,
        lines: [
          { say: "Here's the cause. Four times four times four is sixty-four.", cap: "Here's the cause. 4 x 4 x 4 = 64.", gap: 0.8, do: (s) => s.show("x1", "x2", "x3", "x4") },
          { say: "The carrier also said: please wait. One layer didn't know that message.", cap: "The carrier also said: please wait. One layer didn't know that message. Its name: Retry-After.", gap: 0.8, do: (s) => { s.hide("small", "b3"); s.show("wait", "b3b"); } },
          { say: "Retries multiply. They belong to the whole chain.", gap: 1.1, do: (s) => s.show("rule") } ] },
      { name: "The repair", draw: (d) => d.system(boxes, wires, `${round(d, "r1", 92, 100)}${d.sign("owner", 92, 214, "Owner", { c: "", fill: "#ffd54a" })}${d.g("bk", 244, 214, `<rect x="-34" y="-17" width="68" height="34" rx="9" fill="#ffd54a"/>${d.text(0, 6, "book", { size: 18, w: 800 })}`, { c: "h" })}${d.sign("twice", 514, 280, ["Came twice?", "Book once."])}${d.sign("track", 320, 348, "Tracking page: quick all evening", { fill: "#dff5e3", size: 22 })}`).replace('data-id="r1" class="h"', 'data-id="r1" class=""')
          + d.g("les", 0, 0, d.lesson("Told at the tea stall", "Name one owner for the retries.", "Give all the others a small limit.", "Knock once.", `<g transform="translate(72 318) scale(.72)">${door(0, 0, `<rect x="-60" y="-86" width="120" height="36" rx="4" fill="#fffdf6"/>${d.text(0, -62, "Please wait", { size: 21, w: 800 })}`)}</g>${d.g("sad", 0, 0, `<g transform="translate(132 108) scale(.72)">${brother(d, "bro1", 0, 0, false)}</g>`)}${d.g("glad", 0, 0, `<g transform="translate(132 108) scale(.72)">${brother(d, "bro2", 0, 0, true)}</g>`, { c: "h" })}`), { c: "h" }),
        lines: [
          { say: "Now one layer owns the retries. And every booking has a plan for coming twice.", do: (s) => { s.show("bk"); s.move("bk", 236, 0); s.show("twice"); s.send([[92, 158], [244, 158], [396, 158], [548, 158]], { t: "book" }); } },
          { say: "The tracking page already had a short time limit and a saved answer. It stayed quick all evening.", do: (s) => { s.hide("bk"); s.show("track"); } },
          { by: "raghunandan", say: "Name one owner for the retries.", do: (s) => { s.hide("twice", "track", "a", "b", "c", "car", "owner", "r1"); s.show("les", "l1"); } },
          { say: "Give all the others a small limit.", do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And knock once. My brother says thank you.", gap: 0.8, do: (s) => { s.show("l3"); s.hide("sad"); s.show("glad"); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => s.cam(320, 200, 1.04) } ] },
    ] };
})();
