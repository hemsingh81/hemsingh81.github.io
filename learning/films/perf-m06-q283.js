/* The interview film perf-m06-q283: the pharmacist with a card for everything */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const card = (d, t, x = 0, y = 0, w = 150, fill = "#fffdf6") => `<rect x="${x - w / 2}" y="${y - 24}" width="${w}" height="48" rx="7" fill="${fill}" stroke="#8a5a35" stroke-width="3"/>${d.text(x, y + 6, t, { size: 18, w: 800 })}`;
  const jars = `<g transform="translate(24 70)">${[0, 1].map((r) => `<path d="M0 ${60 + r * 74}H180" stroke="#8a5a35" stroke-width="8"/>${[0, 1, 2, 3].map((k) => `<rect x="${10 + k * 44}" y="${16 + r * 74}" width="30" height="40" rx="7" fill="${["#cfe8ef", "#f0c75e", "#e7a58c", "#b9dba8"][(k + r) % 4]}"/><rect x="${14 + k * 44}" y="${9 + r * 74}" width="22" height="9" rx="2" fill="#7a4b2a"/>`).join("")}`).join("")}</g>`;
  const pharmacist = (d) => d.person("ph", 316, 244, { style: "knot", hair: "#a7a4a0", cloth: "#f6f5f0", shawl: "#3f9a68", skin: "#b97a4b", glasses: true, s: 1.2 });
  const drawer = (d) => d.g("drawer", 520, 268, `<rect x="-86" y="-14" width="172" height="58" rx="6" fill="#96643c"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${-74 + k * 21}" y="${-44 + (k % 3) * 5}" width="18" height="42" rx="3" fill="${k % 2 ? "#fff3c9" : "#fffdf6"}" stroke="#8a5a35" stroke-width="1.5"/>`).join("")}<rect x="-86" y="-4" width="172" height="48" rx="6" fill="#a8743f"/><rect x="-22" y="12" width="44" height="11" rx="5" fill="#f1cf6a"/>`);
  const pharmacy = (d, inner) => `${d.room("#f6dfbd", "#d9b98c", { sky: "#f6b77c" })}${jars}${inner}`;
  const yes = (d, id, x, y, c = "h") => d.g(id, x, y, card(d, "Yes, after food", 0, 0, 160), { c });
  const bubbleQ = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-24" y="-20" width="48" height="36" rx="12" fill="#fff"/><path d="M-8 14l-6 14l18 -14z" fill="#fff"/>${d.text(0, 6, "?", { size: 24, w: 800, fill: "#46586a" })}`, { c });
  const two = (d, id, a, b) => d.g(id, 320, 68, `<rect x="-160" y="-46" width="320" height="92" rx="20" fill="#fff"/>${card(d, a, -76, 0, 124)}${card(d, b, 76, 0, 124, "#ffe9a8")}`, { c: "h" });

  window.LabFilm.films["perf-m06-q283"] = { title: "The pharmacist with a card for everything", cast: { ...T },
    scenes: [
      { name: "The pharmacy", draw: (d) => pharmacy(d, `${pharmacist(d)}${d.table(300)}${drawer(d)}<rect x="40" y="6" width="560" height="96" rx="18" fill="#fff8ea"/>${d.title("The pharmacist", "with a card for everything", 40).replace(/#fff"/, '#3b2a1a"').replace("#ffd54a", "#a04a20")}`),
        lines: [
          { say: "This pharmacist has a ready card for every question. Well, nearly every question.", gap: 0.8 },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${yes(d, "yes", 452, 318)}${d.sign("q", 260, 70, "Similar question, wrong product", { size: 19 })}`),
        lines: [
          { by: "madhavi", say: "A shop's assistant reuses saved answers for similar questions. Some answers describe the wrong product. How do you repair it?", gap: 0.8, do: (s) => { s.cam(270, 200, 1.14); s.show("q"); } },
          { by: "tanay", say: "I brought a saved answer too. It fits everything!", gap: 0.8, do: (s) => { s.cam(); s.hide("q"); s.show("yes"); s.on("yes", "hop"); } },
          { by: "madhavi", say: "Tea or coffee, Tanay?", gap: 0.8, do: (s) => { s.off("yes", "hop"); s.cam(286, 214, 1.1); } },
          { by: "tanay", say: "Yes, after food.", gap: 0.4, do: (s) => { s.cam(440, 250, 1.3); s.move("yes", 0, -60, 1.1); } },
        ] },
      { name: "The electronics shop", draw: (d) => `${d.room("#e6ecef", "#c3ced4")}<g transform="translate(20 62)">${[0, 1].map((r) => `<path d="M0 ${70 + r * 82}H190" stroke="#8a5a35" stroke-width="8"/>${[0, 1].map((k) => `<rect x="${14 + k * 92}" y="${22 + r * 82}" width="70" height="40" rx="4" fill="#39434f"/><rect x="${20 + k * 92}" y="${27 + r * 82}" width="58" height="30" fill="#8fc1ff"/><rect x="${6 + k * 92}" y="${61 + r * 82}" width="86" height="6" rx="3" fill="#aab4bf"/>`).join("")}`).join("")}</g>${d.who("chitralekha", 302, 254, 1.2)}${d.person("cust", 540, 256, { style: "short", hair: "#2a211d", cloth: "#d08a3e", skin: "#b97a4b", s: 1.15 })}${d.table(314)}${d.laptop("lap", 300, 322, `<path d="M-60 -20h120M-60 4h90M-60 28h105" stroke="#8fc1ff" stroke-width="8" stroke-linecap="round"/>`, { s: 0.62 })}${d.g("cph", 548, 348, `<rect x="-17" y="-30" width="34" height="60" rx="7" fill="#23282f"/><rect x="-13" y="-23" width="26" height="44" fill="#eef4fa"/>`)}${d.num("day", 210, 66, "400,000", "questions a day")}${[0, 1, 2, 3, 4].map((k) => bubbleQ(d, "b" + k, 468 - k * 24, 124 - (k % 2) * 34 + k * 9)).join("")}${d.g("big", 496, 200, `<rect x="-132" y="-168" width="264" height="336" rx="30" fill="#23282f"/><rect x="-118" y="-146" width="236" height="290" rx="10" fill="#eef4fa"/><rect x="-60" y="-122" width="166" height="70" rx="14" fill="#c9e2ff"/>${d.text(23, -94, "Battery of the", { size: 19 })}${d.text(23, -68, "X300?", { size: 22, w: 800 })}`, { c: "h" })}${d.g("ans", 496, 222, `<rect x="-106" y="-52" width="170" height="120" rx="14" fill="#fff" stroke="#c3ced4" stroke-width="2"/>${d.text(-21, -16, "The X200 has", { size: 20, w: 800, fill: "#c0392b" })}${d.text(-21, 10, "a big battery.", { size: 18 })}${d.text(-21, 48, "Price: 499", { size: 21, w: 800 })}`, { c: "h" })}${d.sign("old", 502, 326, "Yesterday", { fill: "#ffd54a", size: 19 })}`,
        lines: [
          { say: "Chitralekha looks after the shopping assistant. It gets four hundred thousand questions a day.", cap: "Chitralekha looks after the shopping assistant. It gets 400,000 questions a day.", gap: 0.8, do: (s) => { s.show("day"); s.show("b0", "b1", "b2", "b3", "b4"); s.cam(330, 190, 1.04); } },
          { say: "A customer asks about the X three hundred. The answer describes the X two hundred.", cap: "A customer asks about the X300. The answer describes the X200.", gap: 0.4, do: (s) => { s.hide("day", "b0", "b1", "b2", "b3", "b4"); s.show("big", "ans"); s.hide("cust"); } },
          { by: "chitralekha", say: "And the price in it is from yesterday. Very polite, and very wrong.", gap: 0.4, do: (s) => { s.show("old"); s.cam(400, 220, 1.12); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ q: [1, 2, "Question", "❓"], sv: [2.5, 2, "Saved answers"], ai: [4, 2, "AI model", "🤖"] }, ["q>sv", "sv>ai"], `${d.sign("lim", 320, 232, "Limit 0.95: almost no hits", { fill: "#ffd54a", size: 19 })}${d.sign("lim2", 320, 232, "Limit 0.85: 38% hits", { fill: "#ffd54a", size: 19 })}${[0, 1, 2].map((k) => d.g("c" + k, 214 + k * 106, 318, `<rect x="-44" y="-30" width="88" height="60" rx="8" fill="#fffdf6"/><path d="M-28 -10h56M-28 6h40" stroke="#9fb3c4" stroke-width="6" stroke-linecap="round"/>`, { c: "h" })).join("")}${d.g("bad", 320, 318, `<rect x="-44" y="-30" width="88" height="60" rx="8" fill="#f2a9a0"/>${d.text(0, 7, "Wrong", { size: 20, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "The assistant first looks for a similar old question. Only then does it ask the model.", gap: 0.4, do: (s) => { s.go("q", "sv", { t: "question" }); s.go("sv", "ai", { t: "question", wait: 1800 }); } },
          { say: "With a strict limit, it almost never finds one.", cap: "With a strict limit, it almost never finds one.", gap: 0.4, do: (s) => { s.show("lim"); } },
          { say: "With a softer limit, it finds one thirty-eight percent of the time. But some are wrong.", cap: "With a softer limit, it finds one 38% of the time. But some are wrong.", gap: 0.4, do: (s) => { s.hide("lim"); s.show("lim2", "c0", "bad", "c2"); } },
        ] },
      { name: "Back in the room", draw: (d) => interview(d, `${yes(d, "yes", 452, 318, "")}${d.g("slide", 320, 68, `<rect x="-170" y="-46" width="340" height="92" rx="20" fill="#fff"/><path d="M-120 18H120" stroke="#9fb3c4" stroke-width="10" stroke-linecap="round"/><circle cy="18" r="13" fill="#3c8a78"/>${d.text(-120, -10, "0.95", { size: 22, w: 800 })}${d.text(120, -10, "0.85", { size: 22, w: 800 })}`, { c: "h" })}${two(d, "mg", "250 mg", "500 mg")}${d.sign("first", 320, 72, "Which tablet is it?", { size: 24 })}`),
        lines: [
          { by: "tanay", say: "So I'd take a limit in the middle! Not too strict, not too soft.", gap: 0.4, do: (s) => { s.show("slide"); } },
          { by: "madhavi", say: "Someone asks the pharmacist: is the five hundred one safe with coffee? Which card does she take?", cap: "Someone asks the pharmacist: is the 500 one safe with coffee? Which card does she take?", gap: 0.8, do: (s) => { s.hide("slide"); s.show("mg"); s.cam(); } },
          { by: "tanay", say: "They sound the same... Oh! First she must know which tablet it is.", gap: 0.4, do: (s) => { s.cam(); s.hide("mg"); s.show("first"); s.move("yes", 0, 10, 0.9); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, and the tea is still warm"),
        lines: [
          { say: "Now you. Saved answers are cheap, but some are wrong. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Go back to the strict limit of 0.95 for all questions" },
            { l: "B", t: "Find the product first, and search only in its own answers" },
            { l: "C", t: "Empty all saved answers each time a price changes" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "Wrong answers get rare. But the saved answers are almost never used. B is better: find the product first.",
            B: "Good choice! Now a similar question is about the same product. And the price comes live from the shop.",
            C: { say: "The price is right again. But the X two hundred still answers for the X three hundred. B is better: find the product first.", cap: "The price is right again. But the X200 still answers for the X300. B is better: find the product first." } } },
        ] },
      { name: "The cause", draw: (d) => pharmacy(d, `${d.table(296)}${d.g("scale", 320, 270, `<path d="M-9 26H9V-86H-9Z" fill="#8a6a3a"/><path d="M-40 26H40V36H-40Z" fill="#8a6a3a"/><path d="M-150 -80H150" stroke="#8a6a3a" stroke-width="9" stroke-linecap="round"/><path d="M-150 -80L-182 -26H-118ZM150 -80L118 -26H182Z" fill="none" stroke="#8a6a3a" stroke-width="3"/><path d="M-190 -26Q-150 -2 -110 -26ZM110 -26Q150 -2 190 -26Z" fill="#d9a94a"/>`)}${d.g("l", 170, 220, card(d, "X200", 0, 0, 96))}${d.g("r", 470, 220, card(d, "X300", 0, 0, 96, "#ffe9a8"))}${d.sign("same", 320, 130, "Nearly the same", { size: 26 })}${d.g("p1", 320, 342, card(d, "Price: 499", 0, 0, 170), { c: "h" })}${d.g("p2", 320, 342, card(d, "Price: 499", 0, 0, 170, "#b9b6b0"), { c: "h" })}${d.rule("Similar isn't the same.", "First the product, then the question.")}`),
        lines: [
          { say: "For the computer, the two questions mean nearly the same. One limit can't keep them apart.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.1); s.on("scale", "hop"); } },
          { say: "And a price on a card is wrong on the day it changes.", gap: 0.4, do: (s) => { s.cam(); s.hide("same"); s.show("p1"); s.hide("p1"); s.show("p2"); } },
          { say: "Similar isn't the same. First the product, then the question.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ q: [1, 1, "Question", "❓"], fp: [2.5, 1, "Find product"], sv: [2.5, 2.4, "Saved answers"], ai: [4, 2.4, "AI model", "🤖"] }, ["q>fp", "fp>sv", "sv>ai"], `${d.who("chitralekha", 70, 290, 0.9)}${d.g("d2", 210, 262, card(d, "X200 drawer", 0, 0, 140, "#e9c48f"), { c: "h" })}${d.g("d3", 390, 262, card(d, "X300 drawer", 0, 0, 140, "#ffd54a"), { c: "h" })}${d.g("pr", 300, 326, card(d, "Price: ____", 0, 0, 150), { c: "h" })}${d.node("live", 500, 326, "Live price", { icon: "🏷️", w: 146, c: "h" })}${d.g("bars", 0, 0, `<rect x="170" y="286" width="450" height="106" rx="12" fill="#152a40"/>${d.text(186, 310, "Before, if 1% is wrong", { size: 18, a: "start", fill: "#fff" })}<rect x="186" y="318" width="330" height="22" rx="7" fill="#ff8f8f"/>${d.text(566, 336, "1,520", { size: 20, w: 800, fill: "#fff" })}${d.text(186, 362, "Goal: near zero", { size: 18, a: "start", fill: "#a9ecc4" })}<rect x="186" y="370" width="10" height="16" rx="3" fill="#7df0a8"/>`, { c: "h" })}${d.sign("skip", 320, 350, "No product found? Skip the cache", { fill: "#ffd54a", size: 20 })}`),
        lines: [
          { by: "chitralekha", say: "Now each product has its own drawer. We search only in that one.", gap: 0.4, do: (s) => { s.show("d2", "d3"); s.send([[320, 70], [320, 193], [390, 262]], { t: "question", wait: 900 }); } },
          { by: "chitralekha", say: "And each card has an empty place for the live price.", gap: 0.4, do: (s) => { s.show("pr", "live"); s.send([[500, 326], [330, 326]], { t: "499", wait: 1200 }); } },
          { say: "If one percent is wrong, that's fifteen hundred and twenty a day. Our goal is nearly none.", cap: "If 1% is wrong, that's 1,520 a day. Our goal is nearly none.", gap: 0.4, do: (s) => { s.hide("d2", "d3", "pr", "live"); s.show("bars"); } },
          { say: "The cost is one more step. And if we don't find the product, we don't guess.", gap: 0.4, do: (s) => { s.hide("bars"); s.show("skip"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["Find the product first.", "Then look for a similar question."], "Save the words, but never the price.", "Similar isn't the same.", `${d.who("tanay", 100, 250, 1.1)}${d.table(318)}${yes(d, "tc", 100, 346, "")}`).replace('Similar isn\'t the same.', "First the product, then the question."))}${d.g("back", 0, 0, interview(d, yes(d, "yes2", 452, 318, "")), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "Find the product first. Then look for a similar question.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Save the words, but never the price.", gap: 0.4, do: (s) => { s.show("l2", "l3"); } },
          { by: "madhavi", say: "Lovely. Shall we have lunch now, or later?", gap: 0.8, do: (s) => { s.hide("les"); s.show("back"); s.cam(260, 230, 1.15); } },
          { by: "tanay", say: "Yes, after food.", gap: 0.8, do: (s) => { s.cam(420, 250, 1.3); s.move("yes2", 0, -60, 1.1); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); s.move("yes2", 0, 0); } },
        ] },
    ] };
})();
