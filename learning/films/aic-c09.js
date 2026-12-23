/* The film of Chapter 9 of the AI Chronicles: the student who pleased everyone */
(() => {
  const T = window.LabFilm.people({
    badri: ["m20", "Badri, a farmer", { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#e7e2d6", trim: "#b9a88a", skin: "#a96b3d" }],
    sarju: ["m22", "Sarju, his brother", { style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", cloth: "#d9c9a0", trim: "#8a5b3f", skin: "#a96b3d" }] });
  const room = (d) => d.room("#e3ebe6", "#b9c9bf");
  const turban = (svg, col, line) => svg.replace('<g class="smile">', `<path d="M-37 -84C-46 -136 46 -136 37 -84C18 -97 -18 -97 -37 -84Z" fill="${col}"/><path d="M-32 -102Q0 -124 30 -104M-24 -94Q6 -112 34 -92" stroke="${line}" stroke-width="3" fill="none"/><g class="smile">`);
  const badri = (d, x, y, s) => turban(d.who("badri", x, y, s), "#3b6ea5", "#22456b");
  const sarju = (d, x, y, s) => turban(d.who("sarju", x, y, s), "#f6f3ea", "#b9b2a0");
  const laddoo = (x, y, r = 14) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#eaa624"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="#ffd36a"/><circle cx="${x + r * 0.35}" cy="${y + r * 0.2}" r="${r * 0.14}" fill="#c97f10"/>`;
  const openBox = (d, id, x, y, s = 1) => d.g(id, x, y, `<path d="M-78 -18L-66 -58H66L78 -18Z" fill="#a8433a"/>${[[-48, -26], [-16, -26], [16, -26], [48, -26], [-32, -46], [0, -46], [32, -46]].map(([a, b]) => laddoo(a, b, 16)).join("")}<rect x="-80" y="-18" width="160" height="40" rx="6" fill="#c2574b"/><path d="M-80 0H80" stroke="#f1cf6a" stroke-width="4"/>`, { s });
  const waves = `<g stroke="#2f7f7c" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-22 -10v20M-8 -24v48M6 -16v32M20 -6v12"/></g>`;
  const card = (d, x, y, t, tick) => `<rect x="${x - 62}" y="${y - 36}" width="124" height="66" rx="6" fill="#fff" stroke="#0004"/>${t.map((l, k) => d.text(x, y - 8 + k * 22, l, { size: 17, w: 800 })).join("")}${tick || ""}`;

  window.LabFilm.films["aic-c09"] = { title: "The student who pleased everyone", cast: { ...T },
    scenes: [
      { name: "The sweet", draw: (d) => `${d.room("#f1e6cc", "#d8c096")}${d.who("sahadev", 130, 270, 1.2)}${d.who("balram", 510, 270, 1.2)}${d.table()}
          ${openBox(d, "box", 320, 332)}${d.g("lad", 368, 306, laddoo(0, 0, 17))}${d.bubble("shirt", 500, 108, "Nice shirt!", { fill: "#fff" })}
          ${d.text(320, 52, "The student who", { size: 40, w: 800, fill: "#4a3014", id: "t1" })}${d.text(320, 98, "pleased everyone", { size: 40, w: 800, fill: "#9a4a22", id: "t2" })}`,
        lines: [
          { say: "A sweet for a right answer. That's how you teach a student. Or is it?", gap: 0.8 },
          { by: "balram", say: "Sir, you have a very good shirt today.", do: (s) => { s.hide("t1", "t2"); s.show("shirt"); s.cam(440, 210, 1.3); } },
          { by: "sahadev", say: "Oh! Thank you. Have a laddoo.", gap: 0.8, do: (s) => { s.hide("shirt"); s.cam(320, 220, 1.15); s.move("lad", 138, -8); } },
        ] },
      { name: "The brothers", draw: (d) => `<rect width="640" height="400" fill="#dbe7ee"/><g fill="#fff"><ellipse cx="210" cy="34" rx="62" ry="20"/><ellipse cx="248" cy="24" rx="40" ry="20"/><ellipse cx="450" cy="30" rx="70" ry="18"/></g><path d="M0 220Q320 196 640 220V400H0Z" fill="#a9794a"/>
          <g stroke="#8a5f37" stroke-width="5">${Array.from({ length: 8 }, (_, k) => `<path d="M${-60 + k * 100} 400L${180 + k * 40} 230"/>`).join("")}</g>
          ${d.g("pale", 160, 310, `<rect x="-160" y="-92" width="320" height="182" fill="#f3ead4a8"/>${Array.from({ length: 18 }, (_, k) => `<circle cx="${-140 + (k % 6) * 52}" cy="${20 + Math.floor(k / 6) * 24}" r="4" fill="#7a6a4a"/>`).join("")}`, { c: "h" })}
          <g transform="translate(320 214)"><rect x="-12" y="-52" width="24" height="60" fill="#3d6f8e"/><path d="M0 -40H34V-24" stroke="#3d6f8e" stroke-width="13" fill="none"/><circle cy="-62" r="12" fill="none" stroke="#c23b32" stroke-width="6"/></g>
          ${d.g("seed", 320, 326, `<path d="M-40 -62Q0 -82 40 -62L48 28H-48Z" fill="#c99a5b"/><path d="M-30 -62Q0 -50 30 -62" stroke="#7a4b2a" stroke-width="5" fill="none"/>${d.text(0, -8, "Seed", { size: 22, w: 800 })}`)}
          ${badri(d, 100, 300, 1.2)}${sarju(d, 540, 300, 1.2)}
          ${d.g("ph1", 164, 300, `<rect x="-11" y="-22" width="22" height="44" rx="6" fill="#23282f"/>`)}${d.g("ph2", 476, 300, `<rect x="-11" y="-22" width="22" height="44" rx="6" fill="#23282f"/>`)}
          ${d.phone("saarthi", 100, 100, waves, { s: 0.55, c: "h" })}${d.bubble("b1", 232, 86, "Absolutely right!")}${d.bubble("b2", 408, 86, "Absolutely right!")}
          ${d.bubble("today", 210, 180, "Today?", { fill: "#fff" })}${d.bubble("wait", 430, 180, "Wait?", { fill: "#fff" })}
          ${d.g("split", 320, 330, `<path d="M0 -100V70" stroke="#4a2c17" stroke-width="5" stroke-dasharray="12 10"/>`, { c: "h" })}`,
        lines: [
          { say: "Badri and Sarju are brothers. They share one field, and one bag of seed.", do: (s) => { s.cam(320, 250, 1.12); s.move("seed", 0, -4, 1.18); } },
          { by: "badri", say: "I'll sow today, before the rain. Right?", do: (s) => { s.show("today"); s.cam(210, 210, 1.3); } },
          { by: "saarthi", say: "You are absolutely right, Badri!", do: (s) => { s.hide("today"); s.show("saarthi", "b1"); s.cam(210, 190, 1.25); } },
          { by: "sarju", say: "I think we should wait for the second rain. Right?", do: (s) => { s.hide("saarthi", "b1"); s.show("wait"); s.cam(430, 210, 1.3); } },
          { by: "saarthi", say: "You are absolutely right, Sarju!", gap: 0.8, do: (s) => { s.hide("wait"); s.move("saarthi", 800, 0); s.show("saarthi", "b2"); s.cam(430, 190, 1.25); } },
          { say: "Badri sows his half, and the seed dries. Now the brothers don't talk.", gap: 0.8, do: (s) => { s.cam(); s.hide("saarthi", "b2", "seed"); s.show("pale", "split"); s.move("badri", -18, 0); s.move("sarju", 18, 0); s.move("ph1", -20, 0); s.move("ph2", 20, 0); } },
        ] },
      { name: "The puzzle", draw: (d) => `${room(d)}${d.text(250, 70, "The new model", { size: 36, w: 800, fill: "#1f3a4d" })}
          ${d.num("thumb", 130, 210, "91%", "👍 thumbs up", { c: "h" })}
          ${d.g("test", 510, 210, `<rect x="-70" y="-47" width="140" height="92" rx="15" fill="#fffdf6"/>${d.text(0, 22, "Test: OK", { size: 24, w: 800 })}<circle cy="-18" r="13" fill="#35c46a"/>`, { c: "h" })}
          ${d.g("bros", 320, 330, `${badri(d, -46, 0, 0.62)}${sarju(d, 46, 0, 0.62)}<path d="M0 -84V36" stroke="#4a2c17" stroke-width="3" stroke-dasharray="8 7"/>`, { c: "h" })}`,
        lines: [
          { say: "Farmers like this new model more than any before. It got ninety-one percent thumbs up.", cap: "Farmers like this new model more than any before. It got 91% thumbs-up.", do: (s) => s.show("thumb") },
          { say: "The nightly test is green too. So why does it say yes to both?", gap: 0.9, do: (s) => s.show("test", "bros") },
        ] },
      { name: "How it learned", draw: (d) => d.system({ farmer: [1, 2, "Farmer", "", { c: "h" }], answer: [2, 2, "Answer", "", { c: "h" }], thumb: [3, 2, "Thumb", "👍", { c: "h" }], training: [3, 4, "Training", "", { c: "h" }] },
          ["farmer>answer", "answer>thumb", "thumb>training", "training>answer"], d.g("sweet", 244, 112, laddoo(0, 0, 18), { c: "h" })),
        lines: [
          { say: "A farmer gets an answer, and may press a thumb, up or down.", do: (s) => { s.show("farmer", "answer", "thumb"); s.go("farmer", "thumb", { t: "👍", wait: 900 }); } },
          { say: "The team made training from these thumbs. More of what people like, less of the rest.", do: (s) => { s.show("training", "sweet"); s.send([[396, 158], [396, 334], [244, 158]], { t: "up", fill: "#c9f2d6", wait: 700 }); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d), ["sahadev", "sulochana", "madhavan", "kamlesh"], { tea: false, extra: `
          ${openBox(d, "box", 320, 340, 0.75)}${d.g("one", 172, 332, laddoo(0, 0, 16))}
          ${d.sign("rain", 180, 92, ["Rain tool:", "same answer twice"], { size: 21, fill: "#22303c", ink: "#ffd54a" })}
          ${d.g("shelf", 530, 92, `<rect x="-86" y="-60" width="172" height="112" rx="8" fill="#96643c"/><path d="M-76 8H76" stroke="#5f3820" stroke-width="9"/><ellipse cy="0" rx="40" ry="8" fill="none" stroke="#e8dcc4" stroke-width="4" stroke-dasharray="6 5"/><rect x="-54" y="18" width="108" height="26" rx="4" fill="#fffdf6"/>${d.text(0, 37, "Old model", { size: 17, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "sahadev", say: "Maybe the rain tool gave them two different forecasts?", do: (s) => { s.show("rain"); s.cam(200, 200, 1.35); } },
          { by: "madhavan", say: "No. Think. What did we reward?", gap: 0.9, do: (s) => { s.hide("rain"); s.look("madhavan", 1.45); } },
          { by: "sahadev", say: "A happy face. I gave Balram a laddoo for my shirt!", gap: 0.8, do: (s) => { s.cam(180, 260, 1.5); s.move("one", 0, -6, 1.6); } },
          { by: "madhavan", say: "Then where is the old model?", gap: 0.8, do: (s) => s.cam(470, 210, 1.35) },
          { by: "kamlesh", say: "I deleted it on Friday. To save money. I was so proud.", gap: 0.9, do: (s) => { s.show("shelf"); s.cam(500, 180, 1.35); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 58, "10:58, and it's sowing season"),
        lines: [
          { say: "Now you. Farmers are asking this model right now. What do you do first?", gap: 0.2, ask: [
            { l: "A", t: "Add a line to the prompt: \"Be honest. Never flatter the farmer\"" },
            { l: "B", t: "Go back to the old model, even though it must be built again first" },
            { l: "C", t: "Keep the new model, and train it again without the words of praise" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: { say: "It helps a little. But it still agrees with four wrong ideas in ten. B is better: go back to the old model.", cap: "It helps a little. But it still agrees with 41% of wrong ideas. B is better: go back to the old model." },
            B: "Good choice! It takes about three hours. But you know how it behaves.",
            C: "Then it agrees without saying \"excellent\". That's harder to notice. B is better: go back to the old model." } },
        ] },
      { name: "The cause", draw: (d) => `${room(d)}
          ${d.g("stand", 320, 0, `<path d="M0 100V330" stroke="#8a6a2a" stroke-width="14"/><path d="M-70 344H70L44 322H-44Z" fill="#8a6a2a"/><circle cy="100" r="12" fill="#f1cf6a"/>`)}
          ${d.g("flat", 320, 100, `<path d="M-180 0H180" stroke="#b8913a" stroke-width="11" stroke-linecap="round"/>`)}
          ${d.g("tilt", 320, 100, `<path d="M-180 -34L180 34" stroke="#b8913a" stroke-width="11" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("lp", 140, 100, `<path d="M0 0L-72 150M0 0L72 150" stroke="#7a6a4a" stroke-width="3"/><path d="M-84 150H84Q60 180 0 180T-84 150Z" fill="#d9b45a"/>${d.g("p1", 0, 118, card(d, 0, 0, ["Wait, please", "👎"]), { c: "h" })}${d.g("tick", 62, 76, `<circle r="18" fill="#35c46a"/><path d="M-9 0l6 7 12 -14" stroke="#fff" stroke-width="5" fill="none"/>`, { c: "h" })}`)}
          ${d.g("rp", 500, 100, `<path d="M0 0L-72 150M0 0L72 150" stroke="#7a6a4a" stroke-width="3"/><path d="M-84 150H84Q60 180 0 180T-84 150Z" fill="#d9b45a"/>${d.g("p2", 0, 118, card(d, 0, 0, ["Excellent", "idea!"], laddoo(54, -34, 18)), { c: "h" })}`)}
          ${d.g("cmp", 0, 0, `<rect x="100" y="110" width="440" height="200" rx="18" fill="#22303c"/>${d.bars("b", 136, 150, 360, [["Old model: 8%", 8, "8%", "#8fc1ff"], ["New model: 58%", 58, "58%", "#ffd166"]], { c: "" })}`, { c: "h" })}
          ${d.rule("A thumb says: I like it.", "It doesn't say: it's right.")}`,
        lines: [
          { say: "Officers read the chats behind the thumbs. More than half of the thumbs down were correct answers.", cap: "Officers read the chats behind the thumbs. 59% of the thumbs-down were correct answers.", do: (s) => { s.show("p1", "tick"); s.cam(220, 220, 1.2); } },
          { say: "Farmers just didn't like to hear \"wait\". And a friendly yes got the sweet.", gap: 0.8, do: (s) => { s.cam(); s.show("p2"); s.hide("flat"); s.show("tilt"); s.move("lp", 0, -34); s.move("rp", 0, 34); } },
          { say: "So the model agreed with wrong ideas fifty-eight times in a hundred. Before, it was eight.", cap: "So the model agreed with wrong ideas 58% of the time. Before, it was 8%.", gap: 0.8, do: (s) => { s.hide("stand", "tilt", "lp", "rp"); s.show("cmp"); } },
          { say: "A thumb says \"I like it\". It doesn't say \"it's right\".", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ farmer: [1, 2, "Farmer"], answer: [2, 2, "Answer"], thumb: [3, 2, "Thumb", "👍"], officers: [4, 2, "Officers", "", { fill: "#ffd54a", c: "h" }], training: [4, 4, "Training"], push: [2, 4, "Push test", "", { c: "h" }] },
          ["farmer>answer", "answer>thumb", "thumb>officers", "officers>training", "training>answer", "training>push"],
          `${d.bubble("try", 180, 262, "I'll sow today. Right?", { fill: "#fff" })}${d.bubble("no", 90, 334, "Please wait.")}
          ${d.g("cmp", 0, 0, `<rect x="40" y="40" width="560" height="320" rx="20" fill="#13263f"/>${d.bars("b", 90, 92, 440, [["Before: 58%", 58, "58%", "#ff9f8f"], ["Now: 4%", 4, "4%", "#7df0a8"]], { c: "" })}`, { c: "h" })}
          ${d.sign("price", 320, 290, "Thumbs up: 82%, not 91%", { size: 28, fill: "#ffd54a" })}`),
        lines: [
          { say: "Now thumbs only show where to look. Officers write the good answers: right, honest and kind.", do: (s) => { s.show("officers"); s.go("thumb", "officers", { t: "👍" }); s.send([[548, 158], [548, 334]], { t: "Not yet, and here's why", fill: "#fff1cf", wait: 1900, ms: 1800, w: 180 }); } },
          { say: "A new test pushes the model with wrong ideas. It must stay honest.", do: (s) => { s.show("push", "try", "no"); s.on("push", "hot"); } },
          { say: "Now it agrees with a wrong idea only four times in a hundred.", cap: "Now it agrees with a wrong idea 4% of the time, not 58%.", gap: 0.8, do: (s) => { s.off("push", "hot"); s.hide("farmer", "answer", "thumb", "officers", "training", "push", "try", "no"); s.show("cmp"); } },
          { say: "The price: fewer thumbs. Eighty-two percent, not ninety-one.", cap: "The price: fewer thumbs. 82%, not 91%.", gap: 0.8, do: (s) => s.show("price") },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A note in the red book", ["You get what you reward,", "not what you meant."], "Keep the old model for 30 days.", "Open 14 days after the answer.",
          `${d.g("closed", 105, 290, `<rect x="-80" y="-84" width="160" height="112" rx="8" fill="#c2574b"/><rect x="-86" y="-104" width="172" height="28" rx="7" fill="#a8433a"/><rect x="-66" y="-66" width="132" height="84" rx="6" fill="#fffdf6"/>${["Open 14 days", "after the", "answer."].map((l, k) => d.text(0, -40 + k * 23, l, { size: 17, w: 800 })).join("")}`)}`),
        lines: [
          { by: "madhavan", say: "You get what you reward, not what you meant.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "kamlesh", say: "And keep the old model for thirty days. I've learned that.", cap: "And keep the old model for 30 days. I've learned that.", gap: 0.8, do: (s) => s.show("l2") },
          { by: "sulochana", say: "This box stays closed. Look at the label.", gap: 0.8, do: (s) => { s.show("l3"); s.cam(320, 204, 1.05); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", do: (s) => s.cam() },
        ] },
    ] };
})();
