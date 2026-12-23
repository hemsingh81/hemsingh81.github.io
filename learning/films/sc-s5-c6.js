/* Security Case Files, season 5, case 6: the bell that rang twice */
(() => {
  const T = window.LabFilm.team;
  const jar = (d, id, x, y) => d.g(id, x, y, `<ellipse cy="46" rx="80" ry="9" fill="#0003"/><path d="M-74 -34Q-74 -44 -60 -46H60Q74 -44 74 -34V34Q74 46 60 46H-60Q-74 46 -74 34Z" fill="#c5ced6" stroke="#6f7c88" stroke-width="3"/><rect x="-50" y="-58" width="100" height="14" rx="5" fill="#dfe6ec" stroke="#6f7c88" stroke-width="3"/><path d="M-22 -52H22" stroke="#49545e" stroke-width="4" stroke-linecap="round"/><rect x="-68" y="-24" width="136" height="54" rx="6" fill="#fffdf6"/>${d.text(0, -3, "₹100:", { size: 19, w: 800 })}${d.text(0, 20, "It's one UPDATE", { size: 16, w: 800 })}`);
  const note = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-30" y="-17" width="60" height="34" rx="4" fill="#b7d8a8" stroke="#4f7d45" stroke-width="2"/>${d.text(0, 6, "₹100", { size: 17, w: 800, fill: "#27501f" })}`, { c });
  const book = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const safe = (d, id, x, y, c = "") => d.g(id, x, y, `<rect x="-36" y="-62" width="72" height="60" rx="8" fill="#c9a24a"/><rect x="-36" y="-62" width="72" height="60" rx="8" fill="url(#fl-down)"/><rect x="-28" y="-54" width="56" height="44" rx="4" fill="none" stroke="#8c6a22" stroke-width="3"/><circle cx="-8" cy="-32" r="11" fill="#f1d98c" stroke="#7a5a18" stroke-width="3"/><path d="M-8 -32v-8M14 -40v18" stroke="#7a5a18" stroke-width="4" stroke-linecap="round"/><path d="M-26 -2v6M26 -2v6" stroke="#7a5a18" stroke-width="8"/>`, { c });
  const SKIN = "#b97a4b";
  // closed eyes, over a person drawn at the same x, y and scale
  const shut = (id, x, y, s, c = "") => `<g transform="translate(${x} ${y}) scale(${s})"><g data-id="${id}" class="${c}"><ellipse cx="-12" cy="-70" rx="9" ry="7" fill="${SKIN}"/><ellipse cx="12" cy="-70" rx="9" ry="7" fill="${SKIN}"/><path d="M-19 -69q7 5 14 0M5 -69q7 5 14 0" stroke="#3b2416" stroke-width="2.4" fill="none"/></g></g>`;
  const man = (d, id, x, y, s, o) => `<path d="M${x - 32 * s} ${y + 55 * s}H${x + 32 * s}L${x + 26 * s} ${y + 140 * s}H${x + 6 * s}L${x} ${y + 85 * s}L${x - 6 * s} ${y + 140 * s}H${x - 26 * s}Z" fill="#efe6d2"/>${d.person(id, x, y, { style: "short", skin: SKIN, s, ...o })}`;
  const bell = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M0 -26V0" stroke="#5a4522" stroke-width="9"/><path d="M-30 0Q0 -16 30 0C40 34 40 66 62 84H-62C-40 66 -40 34 -30 0Z" fill="#c8962f" stroke="#7a5512" stroke-width="3"/><path d="M-20 12C-26 40 -26 58 -34 72" stroke="#f4d37a" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="-66" y="80" width="132" height="13" rx="6" fill="#a87a22"/><circle cy="101" r="10" fill="#7a5512"/>`, { s });
  const lamps = (xs, y) => xs.map((x) => `<path d="M${x - 14} ${y}q14 14 28 0z" fill="#b5603a"/><path d="M${x} ${y - 18}q8 11 0 16q-8 -5 0 -16z" fill="#ffd54a"/>`).join("");
  const temple = (d) => `${d.night()}<path d="M0 340H640V400H0Z" fill="#4a3f55"/><rect x="220" y="62" width="200" height="18" rx="5" fill="#6b4630"/><rect x="232" y="72" width="16" height="268" fill="#6b4630"/><rect x="392" y="72" width="16" height="268" fill="#6b4630"/>${lamps([40, 100, 270, 370, 600], 372)}`;
  const rope = (id, x, c = "") => `<path data-id="${id}" class="${c}" d="M320 212Q${(320 + x) / 2} 300 ${x} 262" stroke="#d8c08a" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  const back = (d, id, x, y) => d.g(id, x, y, `<path d="M-60 80C-60 20 -40 4 0 0C40 4 60 20 60 80Z" fill="#56657a"/><circle cy="-30" r="33" fill="#2a2220"/><circle cx="-33" cy="-26" r="7" fill="${SKIN}"/><circle cx="33" cy="-26" r="7" fill="${SKIN}"/><path d="M52 40L84 -6" stroke="#ffd54a" stroke-width="9" stroke-linecap="round"/><circle cx="54" cy="38" r="12" fill="${SKIN}"/>`, { c: "h" });
  const night = (d, extra = "") => d.room("#2f3a52", "#3f4a63", { sky: "#1a2244", extra });
  const openBook = (d, id, x, y, lamp = true) => d.g(id, x, y, `<path d="M-140 -70Q-70 -86 0 -64Q70 -86 140 -70V60Q70 46 0 70Q-70 46 -140 60Z" fill="#fffdf6" stroke="#7a4b2a" stroke-width="8"/><path d="M0 -64V70" stroke="#c9b48f" stroke-width="3"/>${[-40, -16, 8, 32].map((v) => `<path d="M-118 ${v}H-24M24 ${v}H118" stroke="#cbbf9f" stroke-width="4"/>`).join("")}${lamp ? `<circle cx="124" cy="-78" r="12" fill="#35c46a" stroke="#fff" stroke-width="3"/>` : ""}`);
  const slip = (d, id, x, y, t, c = "", w = 176) => d.g(id, x, y, `<rect x="${-w / 2}" y="-18" width="${w}" height="36" rx="5" fill="#fff" stroke="#8793a0" stroke-width="2"/>${d.text(0, 6, t, { size: 17, w: 700 })}`, { c });
  const BOX = (c) => ({ t1: [1, 1, "Timer 1", "⏰", { c }], t2: [1, 3, "Timer 2", "⏰", { c }], pm: [2.4, 2, "Permit", "🎫", { c }], bk: [4, 2, "Book", "", { drum: true, c }] });
  const WIRES = ["t1>bk", "pm>t1", "pm>t2", "t2>bk"];
  const grey = (d) => d.g("off", 92, 70, `<rect x="-66" y="-29" width="132" height="58" rx="12" fill="#3a4354c4"/>`, { c: "h" });

  window.LabFilm.films["sc-s5-c6"] = { title: "The bell that rang twice", cast: { ...T },
    scenes: [
      { name: "The bell", draw: (d) => `${temple(d)}${bell(d, "bell", 320, 106)}${rope("r1", 462)}
          ${man(d, "r", 480, 254, 0.95, { cloth: "#a8563f", moustache: "#2a201c" })}${shut("eyes", 480, 254, 0.95)}
          ${d.g("z", 556, 148, d.text(0, 0, "Z z z", { size: 34, w: 800, fill: "#fff" }), { c: "h" })}`,
        lines: [
          { say: "At midnight, this bell must ring exactly once. But the man at the rope has fallen asleep.", gap: 0.8, do: (s) => { s.show("z"); s.cam(380, 220, 1.15); } },
        ] },
      { name: "The big test", draw: (d) => d.talk(night(d), ["mallika", "arvind", "jaya"], { tea: false,
          extra: d.g("insp", 0, 0, [44, 100, 156].map((x, k) => `${d.person("i" + k, x, 100, { style: k === 1 ? "bun" : "short", cloth: "#6b7280", glasses: true, s: 0.46 })}<rect x="${x - 19}" y="108" width="38" height="24" rx="3" fill="#9aa6b5"/>`).join("") + `<rect x="14" y="132" width="172" height="8" rx="3" fill="#8a6a4a"/>`)
            + d.wallClock(460, 56, 23, 50)
            + d.g("map", 0, 0, `<rect x="196" y="14" width="222" height="124" rx="10" fill="#16202e" stroke="#76839a" stroke-width="4"/><path d="M300 22L318 32L316 46L344 58L370 54L364 70L342 72L336 88L318 102L308 128L296 106L286 88L268 78L258 66L276 60L288 44L286 30Z" fill="#46586a"/>
              <circle cx="313" cy="62" r="9" fill="#35c46a"/>${d.text(380, 42, "Central", { size: 17, fill: "#fff" })}<circle cx="278" cy="72" r="9" fill="#35c46a"/>${d.text(232, 56, "West", { size: 17, fill: "#fff" })}<circle cx="308" cy="102" r="9" fill="#35c46a"/>${d.text(372, 118, "South", { size: 17, fill: "#fff" })}
              <g data-id="cout" class="h"><circle cx="313" cy="62" r="11" fill="#1b222c" stroke="#c9523f" stroke-width="3"/></g><g data-id="up" class="h"><circle cx="278" cy="72" r="17" fill="#35c46a66"/><circle cx="308" cy="102" r="17" fill="#35c46a66"/></g>`, { c: "h" })
            + jar(d, "jar", 320, 328)
            + d.g("zero", 510, 336, `<rect x="-66" y="-38" width="132" height="76" rx="7" fill="#fffdf6"/>${d.text(0, -5, "Missing:", { size: 20, w: 700 })}${d.text(0, 28, "0", { size: 32, w: 800, fill: "#1d7a45" })}`, { c: "h" }) }),
        lines: [
          { say: "Kosh is five years old now. Tonight, inspectors watch a very hard test.", cap: "Kosh is 5 years old now. Tonight, inspectors watch a very hard test.", gap: 0.4, do: (s) => s.cam(150, 130, 1.5) },
          { by: "mallika", say: "I'm switching off our main region. Now.", gap: 0.8, do: (s) => { s.cam(300, 200, 1.05); s.show("map", "cout"); } },
          { by: "arvind", say: "And I may not say \"it's one\" anything until one o'clock.", cap: "And I may not say \"it's one\" anything until 1 o'clock.", gap: 0.8, do: (s) => { s.cam(320, 270, 1.45); s.move("arvind", 0, 7); } },
          { by: "jaya", say: "The others took over in two seconds. Missing payments: zero. I'll say it again. Zero!", cap: "The others took over in 2.4 seconds. Missing payments: 0. I'll say it again. 0!", gap: 0.8, do: (s) => { s.move("arvind", 0, 0); s.show("up", "zero"); s.cam(); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9e1d6"/><path d="M0 330H640V400H0Z" fill="#cdbba6"/>${openBook(d, "bk", 320, 246)}
          ${[0, 1, 2, 3].map((k) => slip(d, "p" + k, 76, 300 - k * 14, "", "", 90)).join("")}
          ${d.bubble("have", 320, 118, "I already have this", { fill: "#fff" })}
          ${d.g("bar", 320, 46, `<rect x="-130" y="-8" width="260" height="22" rx="9" fill="#fff"/><rect x="-130" y="-8" width="125" height="22" rx="9" fill="#f29a3c"/>${d.text(0, 40, "48 of 100 answers", { size: 22, w: 800 })}`, { c: "h" })}
          ${back(d, "insp", 530, 320)}${d.who("arvind", 320, 320, 1.3, { c: "h" })}`,
        lines: [
          { say: "After midnight, the book gives a strange answer. Again and again: \"I already have this.\"", gap: 0.5, do: (s) => { [0, 600, 1200].forEach((w) => s.send([[76, 260], [240, 230]], { t: "pay", fill: "#fff", wait: w })); s.show("have", "bar"); } },
          { say: "An inspector asks: is that expected?", gap: 0.8, do: (s) => { s.show("insp"); s.cam(420, 250, 1.3); } },
          { by: "arvind", say: "No.", gap: 1.1, do: (s) => { s.hide("have", "bar"); s.show("arvind"); s.cam(320, 250, 1.4); } },
        ] },
      { name: "The midnight job", draw: (d) => d.system(BOX("h"), WIRES, grey(d) + d.sign("thirty", 320, 340, "30 seconds at a time", { size: 22 })),
        lines: [
          { say: "Every midnight, a timer starts a job. All savers get their interest.", gap: 0.4, do: (s) => { s.show("t1", "bk"); s.go("t1", "bk", { t: "interest", fill: "#b9e8c8" }); } },
          { say: "Only one timer may work. It gets a permit, for thirty seconds at a time.", cap: "Only one timer may work. It gets a permit, for 30 seconds at a time.", gap: 0.4, do: (s) => { s.show("pm", "thirty"); s.go("pm", "t1", { t: "yes, 30 seconds" }); } },
          { say: "If the first one goes silent, the second one takes over.", gap: 0.8, do: (s) => { s.show("off", "t2"); s.go("pm", "t2", { t: "yes" }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(d.room("#3a4560", "#515c76", { sky: "#1a2244" }), ["ketan", "mallika", "subhash", "jaya", "vimala"], { tea: false,
          extra: d.g("tea", 72, 340, `<path d="M-12 0h24l-3 30h-18z" fill="#fff"/><path d="M-10 8h20l-2 20h-16z" fill="#a85f2c"/><path d="M-4 -8q-6 -8 0 -16M6 -8q-6 -8 0 -16" stroke="#fff9" stroke-width="3" fill="none"/>`)
            + d.laptop("lap", 196, 350, d.text(0, -10, "Timer 1:", { size: 24, w: 800, fill: "#fff" }) + d.text(0, 24, "writing...", { size: 24, w: 800, fill: "#ffb4a6" }), { s: 0.72, c: "h" })
            + d.g("twice", 444, 348, `<rect x="-68" y="-34" width="136" height="70" rx="6" fill="#fffdf6"/>${d.text(0, -6, "Twice:", { size: 19, w: 700 })}${d.text(0, 22, "9,200 savers", { size: 19, w: 800, fill: "#b23b2e" })}`, { c: "h" })
            + book(d, "why", 320, 348, "", "h") }),
        lines: [
          { by: "ketan", say: "I was enjoying a boring night.", gap: 0.8, do: (s) => s.cam(110, 260, 1.7) },
          { by: "mallika", say: "The old timer is cut off. Nothing there should be writing. Oh. It is writing!", gap: 0.8, do: (s) => { s.show("lap"); s.cam(196, 270, 1.6); } },
          { by: "jaya", say: "Nine thousand savers got their interest twice.", cap: "9,200 savers got their interest twice: ₹17.6 lakh.", gap: 0.8, do: (s) => { s.hide("lap"); s.show("twice"); s.cam(444, 270, 1.5); } },
          { by: "vimala", say: "Twenty years of midnight jobs, and they still find a way to run twice.", cap: "20 years of midnight jobs, and they still find a way to run twice.", gap: 0.8, do: (s) => { s.hide("twice"); s.cam(530, 270, 1.6); } },
          { by: "subhash", say: "So who can see both timers?", gap: 1, do: (s) => { s.show("why"); s.move("ketan", 8, 0); s.move("mallika", 8, 0); s.move("jaya", -8, 0); s.move("vimala", -8, 0); s.cam(320, 260, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(0, 52, "0:52, and the inspectors are still here"),
        lines: [
          { say: "Now you. How do you make sure that an old timer can never write again?", gap: 0.2, ask: [
            { l: "A", t: "Number the permits, and let the book refuse an old number" },
            { l: "B", t: "Let the timer check its permit before every entry" },
            { l: "C", t: "Let the timer stop itself after a long sleep" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The book sees both timers. An old number gets a no, even if its owner feels wide awake.",
            B: "That helps. But it can fall asleep right after the check. A is better: the book itself refuses the old number.",
            C: "But first it must notice that it slept. Maybe it's already writing. A is better: the book itself refuses the old number." } },
        ] },
      { name: "The cause", draw: (d) => `${temple(d)}${bell(d, "bell", 320, 106)}${rope("r1", 462)}${rope("r2", 178, "h")}
          ${man(d, "pr", 62, 254, 0.85, { style: "old", hair: "#eeeeee", beard: "#e4e4e4", cloth: "#d9822b" })}${man(d, "two", 162, 254, 0.9, { style: "curly", cloth: "#3f7a78" })}
          ${man(d, "r", 480, 254, 0.95, { cloth: "#a8563f", moustache: "#2a201c" })}${shut("eyes", 480, 254, 0.95, "h")}
          ${d.g("perm", 552, 262, `<rect x="-42" y="-24" width="84" height="48" rx="5" fill="#fffdf6"/>${d.text(0, 6, "Permit", { size: 19, w: 800 })}`, { c: "h" })}
          ${d.sign("sec", 500, 130, "22 seconds", { fill: "#22303c", ink: "#ffd54a", size: 24 })}
          ${d.g("page", 0, 0, `<rect width="640" height="400" fill="#e9e1d6"/>${openBook(d, "bk", 320, 230, false)}${[0, 1, 2].map((k) => slip(d, "o" + k, 232, 176 + k * 46, "Interest, 1 January")).join("")}${slip(d, "n1", 404, 190, "x7k2", "h", 90)}${slip(d, "n2", 404, 240, "p9q4", "h", 90)}`, { c: "h" })}
          ${d.rule("A permit can end while you sleep.", "So the book must check.")}`,
        lines: [
          { say: "The first timer checked its permit. Then it fell asleep for twenty-two seconds.", cap: "The first timer checked its permit. Then it fell asleep for 22 seconds.", gap: 0.6, do: (s) => { s.cam(430, 200, 1.15); s.show("perm", "eyes", "sec"); } },
          { say: "So the second one got the permit, and began. That was correct.", gap: 0.6, do: (s) => { s.cam(230, 220, 1.2); s.hide("sec", "perm"); s.show("r2"); s.on("bell", "shake"); } },
          { say: "Then the first one woke up, and did the same job again.", gap: 0.8, do: (s) => { s.cam(); s.off("bell", "shake"); s.hide("eyes"); s.move("r", 8, 8); s.on("bell", "shake"); } },
          { say: "The book knew most entries by name. But one old part made up new names each time.", gap: 0.6, do: (s) => { s.off("bell", "shake"); s.show("page"); s.hide("o0", "o1", "o2"); s.show("n1", "n2"); } },
          { say: "A permit can end while you sleep. So the book must check.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(BOX(""), WIRES,
          d.sign("n41", 92, 126, "41", { fill: "#f2c94c", size: 24 }) + d.sign("n42", 92, 296, "42", { fill: "#f2c94c", size: 24 })
          + d.sign("h41", 540, 230, "Highest: 41", { size: 20 }) + d.sign("h42", 540, 230, "Highest: 42", { size: 20 })
          + d.bubble("no", 530, 84, "No, thank you", { fill: "#ffd7cf" })
          + d.sign("price", 320, 340, "The price: change every job", { size: 22 })
          + d.then("Before: 9,200 paid twice", "Now: 0")),
        lines: [
          { say: "Now every permit has a number, and each new one is higher.", gap: 0.4, do: (s) => { s.go("pm", "t1", { t: "41" }); s.show("n41", "h41"); s.go("pm", "t2", { t: "42", wait: 1200 }); s.show("n42"); s.hide("h41"); s.show("h42"); } },
          { say: "Number forty-one wakes up late. The book has seen forty-two, and says no.", cap: "Number 41 wakes up late. The book has seen 42, and says no.", gap: 0.8, do: (s) => { s.go("t1", "bk", { t: "41", stop: true }); s.show("no"); } },
          { say: "The price: every job must learn to show its number.", gap: 0.5, do: (s) => { s.hide("no"); s.show("price"); } },
          { say: "Two weeks later, the same test and the same inspectors. This time, nobody gets paid twice.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["Whose money is it, and", "where? Now we know."], "The database checks, if we tell it.", "The bell knows his number.", `
          <path d="M40 36H170" stroke="#6b4630" stroke-width="9" stroke-linecap="round"/>${bell(d, "bell", 105, 54, 0.6)}
          <path d="M105 116Q80 150 55 150M105 116Q130 150 155 150" stroke="#b69a6b" stroke-width="4" fill="none"/>
          ${d.g("one", 0, 0, d.person("a", 46, 154, { skin: SKIN, cloth: "#a8563f", s: 0.55 }) + shut("eyes", 46, 154, 0.55, "h"))}${d.person("b", 164, 154, { skin: SKIN, style: "curly", cloth: "#3f7a78", s: 0.55 })}
          ${d.sign("p41", 46, 180, "41", { fill: "#f2c94c", size: 18, c: "" })}${d.sign("p42", 164, 180, "42", { fill: "#f2c94c", size: 18, c: "" })}
          ${book(d, "why", 105, 228, "300 pages")}${note(d, "note", 156, 248)}${jar(d, "jar", 105, 328)}${safe(d, "safe", 228, 372)}`),
        lines: [
          { by: "padma", say: "Whose money is it, and where is it right now? Now we always know.", gap: 0.8, do: (s) => { s.show("l1"); s.cam(); } },
          { by: "arvind", say: "The database can do that. If we tell it the rule.", gap: 0.8, do: (s) => { s.show("l2", "note"); s.move("note", -36, 30); } },
          { say: "And the man at the rope? He may sleep. The bell knows his number.", gap: 0.8, do: (s) => { s.hide("note"); s.show("l3", "eyes"); s.move("one", 0, 6); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
