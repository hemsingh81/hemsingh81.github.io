/* Security Case Files, season 5, case 4: two cooks, one drum of rice */
(() => {
  const T = window.LabFilm.team;
  const jar = (d, id, x, y) => d.g(id, x, y, `<ellipse cy="46" rx="80" ry="9" fill="#0003"/><path d="M-74 -34Q-74 -44 -60 -46H60Q74 -44 74 -34V34Q74 46 60 46H-60Q-74 46 -74 34Z" fill="#c5ced6" stroke="#6f7c88" stroke-width="3"/><rect x="-50" y="-58" width="100" height="14" rx="5" fill="#dfe6ec" stroke="#6f7c88" stroke-width="3"/><path d="M-22 -52H22" stroke="#49545e" stroke-width="4" stroke-linecap="round"/><rect x="-68" y="-24" width="136" height="54" rx="6" fill="#fffdf6"/>${d.text(0, -3, "₹100:", { size: 19, w: 800 })}${d.text(0, 20, "It's one UPDATE", { size: 16, w: 800 })}`);
  const note = (d, id, x, y, c = "h") => d.g(id, x, y, `<rect x="-30" y="-17" width="60" height="34" rx="4" fill="#b7d8a8" stroke="#4f7d45" stroke-width="2"/>${d.text(0, 6, "₹100", { size: 17, w: 800, fill: "#27501f" })}`, { c });
  const book = (d, id, x, y, sub = "", c = "", s = 1) => d.g(id, x, y, `<rect x="-52" y="-24" width="104" height="${sub ? 56 : 40}" rx="6" fill="#8c3f4a"/><path d="M-42 -24v${sub ? 56 : 40}" stroke="#f0c75e" stroke-width="4"/>${d.text(5, 2, "Why Book", { size: 17, w: 800, fill: "#fff3d6" })}${sub ? d.text(5, 23, sub, { size: 16, w: 600, fill: "#fff3d6" }) : ""}`, { c, s });
  const pot = (full) => `<path d="M-26 -14Q-34 30 0 32Q34 30 26 -14Z" fill="#8d97a3"/><ellipse cy="-14" rx="27" ry="8" fill="#5d6772"/>${full ? `<path d="M-22 -14Q0 -38 22 -14Q0 -8 -22 -14Z" fill="#fff6e0"/>` : ""}`;
  const cook = (d, id, x, col, skin) => d.g(id, x, 0, `<path d="M-30 280H30L24 368H6L0 318L-6 368H-24Z" fill="#efe9dc"/>${d.person(id + "p", 0, 242, { style: "cap", hair: "#f7f7f2", cloth: col, skin, moustache: "#2a201c", s: 0.82 })}`
    + d.g(id + "e", 0, 292, pot(false)) + d.g(id + "f", 0, 292, pot(true), { c: "h" }));
  const door = (x) => `<rect x="${x}" y="110" width="124" height="260" rx="6" fill="#7a4b2a"/><rect x="${x + 10}" y="120" width="104" height="250" fill="#f7d9a0"/>`;
  const kitchen = (d, level) => `<rect width="640" height="400" fill="#e7bd8e"/><path d="M0 370H640V400H0Z" fill="#9c6b48"/>${door(8)}${door(508)}
      <path d="M20 74H150" stroke="#7a4b2a" stroke-width="8" stroke-linecap="round"/><path d="M38 70v-26q14 -10 28 0v26z" fill="#c9743f"/><path d="M90 70v-32q16 -10 32 0v32z" fill="#e8d9b4"/>
      ${d.g("drum", 320, 0, `<ellipse cy="368" rx="96" ry="10" fill="#0003"/><path d="M-82 208V350Q-82 368 0 370Q82 368 82 350V208Z" fill="#a9b4bf"/><ellipse cy="208" rx="82" ry="20" fill="#6f7c88" stroke="#dfe6ec" stroke-width="5"/>
        <rect x="-54" y="244" width="108" height="104" rx="10" fill="#4a545e"/>${level === 1 ? `<path d="M-50 344V318Q-20 304 4 316Q30 306 50 320V344Z" fill="#fff6e0"/>` : `<path d="M-50 344V296Q-22 278 4 292Q28 280 50 298V344Z" fill="#fff6e0"/>`}
        <rect data-id="rice0" class="h" x="-54" y="244" width="108" height="104" rx="10" fill="#4a545e"/><ellipse cx="-70" cy="186" rx="60" ry="11" fill="#c5ced6" stroke="#6f7c88" stroke-width="3" transform="rotate(-24 -70 186)"/>`)}
      ${cook(d, "ca", 70, "#3f7a78", "#b97a4b")}${cook(d, "cb", 570, "#9a5a86", "#a86c42")}`;
  const coin = `<circle r="17" fill="#f2c94c" stroke="#a9791c" stroke-width="3"/><circle r="9" fill="none" stroke="#a9791c" stroke-width="2"/>`;
  const env = (stamp, col) => `<rect x="-62" y="-40" width="124" height="80" rx="6" fill="#fffaf0" stroke="#a98b5c" stroke-width="2"/><path d="M-62 -38L0 -4L62 -38" fill="none" stroke="#a98b5c" stroke-width="2"/><rect x="28" y="-32" width="24" height="28" fill="${stamp}" stroke="#fff" stroke-width="3"/>${d0(col)}`;
  let D; const d0 = (t) => t ? D.text(0, 26, t, { size: 17, w: 800 }) : "";
  const hand = (x, y, sleeve, skin, bangle) => `<g transform="translate(${x} ${y})"><path d="M-34 190L-26 76H30L42 190Z" fill="${sleeve}"/><path d="M-30 84C-64 50 -62 10 -50 6L-40 50H42L54 20C70 24 58 70 30 84Z" fill="${skin}"/>${bangle ? `<path d="M-27 94H31M-28 106H32" stroke="#f2c94c" stroke-width="6"/>` : ""}</g>`;
  const phones = (d) => [["p1", 130, "#8b3f6b", "#b97a4b", true], ["p2", 510, "#3b6ea5", "#a86c42", false]].map(([id, x, sl, sk, b]) =>
    hand(x, 190, sl, sk, b) + d.phone(id, x, 190, d.g(id + "buy", 0, 18, `<rect x="-40" y="-18" width="80" height="36" rx="9" fill="#f2c94c"/>${d.text(0, 6, "Buy gold", { size: 17, w: 800 })}`, { c: "h" }) + d.g(id + "ok", 0, -38, `<circle r="22" fill="#35c46a"/><path d="M-10 0l7 8l14 -16" stroke="#fff" stroke-width="6" fill="none"/>`, { c: "h" }))).join("");
  const sys = (d, boxes, lines, extra) => d.system(boxes, lines, extra);
  const frame = (d) => d.g("frame", 0, 0, `<rect x="470" y="28" width="156" height="264" rx="14" fill="none" stroke="#f2c94c" stroke-width="3" stroke-dasharray="9 7"/>`, { c: "h" }) + d.sign("lab", 520, 326, "One limit: ₹50,000", { fill: "#f2c94c", size: 19 });
  const PH = { pa: [1, 1, "Phone A", "📱"], pb: [1, 3, "Phone B", "📱"], ko: [2.2, 2, "Kosh", ""] };
  const WA = (o) => ({ wa: [4, 1, "Wallet A", "", o], wb: [4, 3, "Wallet B", "", o] });

  window.LabFilm.films["sc-s5-c4"] = { title: "Two cooks, one drum of rice", cast: { ...T },
    scenes: [
      { name: "The kitchen", draw: (d) => `${kitchen(d, 2)}${d.sign("q", 320, 70, "Both look first", { size: 24, c: "h" })}`,
        lines: [
          { say: "Two cooks, two doors, one drum of rice. Both look inside first. So what can go wrong?", gap: 0.8, do: (s) => { s.move("ca", 62, 0); s.move("cb", -62, 0); s.show("q"); } },
        ] },
      { name: "The lucky morning", auto: true, draw: (d) => { const flower = Array.from({ length: 24 }, (_, k) => `<circle cx="${10 + k * 19.5}" cy="${8 + (k % 2) * 5}" r="7" fill="${k % 3 ? "#f29a3c" : "#f2d24c"}"/>`).join("");
          const diya = (x) => `<path d="M${x - 18} 372q18 18 36 0z" fill="#b5603a"/><path d="M${x} 352q10 13 0 18q-10 -5 0 -18z" fill="#ffd54a"/>`;
          return d.talk(d.room("#efe3d0", "#c9ab90", { extra: flower + `<g data-id="dusk" class="h"><rect x="500" y="24" width="112" height="96" rx="6" fill="#2f2a5cd9"/><circle cx="584" cy="48" r="11" fill="#ffe9b0"/></g>` }), ["arvind", "jaya", "mallika"], { tea: false,
            extra: diya(40) + diya(232) + diya(420) + diya(606)
              + d.g("scr", 230, 76, `<rect x="-136" y="-42" width="272" height="84" rx="10" fill="#20303f" stroke="#7a4b2a" stroke-width="6"/>`
                + d.g("s1", 0, 0, `<g transform="translate(-100 0)">${coin}</g>${d.text(22, 9, "Kosh Gold: 1:20", { size: 24, w: 800, fill: "#ffe08a" })}`, { c: "h" })
                + d.g("s2", 0, 0, `${d.text(0, -6, "3,317 families", { size: 27, w: 800, fill: "#ffb4a6" })}${d.text(0, 25, "over the limit", { size: 20, w: 700, fill: "#fff" })}`, { c: "h" }))
              + note(d, "note", 130, 268) + jar(d, "jar", 320, 324) }); },
        lines: [
          { say: "It's the luckiest shopping morning of the year. At ten, families buy gold together.", gap: 0.4, do: (s) => { s.show("s1"); s.cam(260, 150, 1.15); } },
          { by: "arvind", say: "Relax. Every payment is safe. It's one UPDATE.", gap: 0.7, do: (s) => { s.cam(260, 215, 1.1); s.move("arvind", -14, 0); } },
          { by: "jaya", say: "That's a hundred rupees, please.", cap: "That's ₹100, please.", gap: 0.8, do: (s) => { s.move("arvind", 0, 0); s.cam(200, 215, 1.12); s.move("jar", -190, 0); s.show("note"); s.move("note", 0, 26); } },
          { by: "mallika", say: "And now it's evening. Three thousand families have spent more than their limit!", cap: "And now it's evening. 3,317 families have spent more than their limit!", gap: 0.8, do: (s) => { s.cam(); s.show("dusk"); s.hide("s1"); s.show("s2"); } },
        ] },
      { name: "The puzzle", draw: (d) => `<rect width="640" height="400" fill="#e9e1d6"/><path d="M0 330H640V400H0Z" fill="#cdbba6"/>${phones(d)}
          <ellipse cx="320" cy="312" rx="66" ry="15" fill="#fff" stroke="#b9a88f" stroke-width="3"/><g transform="translate(320 300)">${coin}</g>${d.sign("over", 320, 200, "Limit passed", { fill: "#22303c", ink: "#ffd54a", size: 26 })}`,
        lines: [
          { say: "Here are two people with one shared limit. They paid in the same moment.", gap: 0.4, do: (s) => s.show("p1buy", "p2buy") },
          { say: "Kosh checked both payments, and every sum in the book is right. So what happened?", gap: 1, do: (s) => { s.show("p1ok", "p2ok", "over"); } },
        ] },
      { name: "How a family pays", draw: (d) => sys(d, { pa: [...PH.pa, { c: "h" }], pb: [...PH.pb, { c: "h" }], ko: [...PH.ko, { c: "h" }], ...WA({ c: "h" }) }, ["pa>ko", "pb>ko", "ko>wa", "ko>wb"],
          frame(d) + d.sign("m", 548, 114, "- 28,000", { fill: "#ffb4a6", size: 19 })),
        lines: [
          { say: "Each person has a wallet. Together, they may go fifty thousand rupees below zero.", cap: "Each person has a wallet. Together, they may go ₹50,000 below zero.", gap: 0.4, do: (s) => s.show("wa", "wb", "frame", "lab") },
          { say: "Before a payment, Kosh looks at both wallets.", gap: 0.4, do: (s) => { s.show("pa", "pb", "ko"); s.go("ko", "wa", { t: "enough?" }); s.go("ko", "wb", { t: "enough?" }); } },
          { say: "Then it takes the money from only one.", gap: 0.6, do: (s) => { s.go("ko", "wa", { t: "- 28,000", fill: "#ffb4a6" }); s.show("m"); s.on("wa", "hot"); } },
        ] },
      { name: "The team talks", draw: (d) => { D = d; return d.talk(d.room("#e6dbe0", "#b9a3ad", { sky: "#f3b98a" }), ["mallika", "vimala", "arvind", "subhash"], { tea: false,
          extra: d.cups(150, 470) + jar(d, "jar", 320, 330)
            + d.g("e1", 250, 346, env("#c9523f", "1,906"), { c: "h" }) + d.g("e2", 390, 346, env("#c9523f", "1,906"), { c: "h" })
            + d.sign("five", 320, 74, "₹5 crore, paid twice", { fill: "#22303c", ink: "#ffd54a", size: 24 })
            + book(d, "why", 548, 344, "", "h") }); },
        lines: [
          { by: "mallika", say: "Today a partner sent nineteen hundred payments twice. Is it that again?", cap: "Today a partner sent 1,906 payments twice. Is it that again?", gap: 0.8, do: (s) => { s.hide("jar"); s.show("e1", "e2"); s.cam(220, 260, 1.3); } },
          { by: "vimala", say: "No. They sent as agreed, and we checked as agreed. Two correct systems, five crore.", cap: "No. They sent as agreed, and we checked as agreed. Two correct systems, ₹5 crore.", gap: 0.8, do: (s) => { s.cam(300, 215, 1.08); s.show("five"); } },
          { by: "arvind", say: "And two payments can't change the same row together. I made sure of that.", gap: 0.6, do: (s) => { s.hide("five", "e1", "e2"); s.show("jar"); s.cam(396, 250, 1.2); } },
          { by: "subhash", say: "But why the same row? Don't they change two different rows?", gap: 1, do: (s) => { s.show("why"); s.move("mallika", 8, 0); s.move("vimala", 8, 0); s.move("arvind", 8, 0); s.cam(460, 250, 1.3); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 30, "18:30, and 3,317 families are over the limit"),
        lines: [
          { say: "Now you. How do you protect a limit that two people share?", gap: 0.2, ask: [
            { l: "A", t: "Switch the whole book to the strictest mode" },
            { l: "B", t: "Give each family one shared row that every payment must change" },
            { l: "C", t: "Send a report every evening" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It's correct, and the code stays the same. But on busy days, more payments are stopped and must start again. B is better: one shared row for each family.",
            B: "Good choice! Now the two payments meet. The second one looks again, and gets an honest answer.",
            C: "The report is right. But the money has already gone. B is better: one shared row for each family." } },
        ] },
      { name: "The cause", draw: (d) => `${kitchen(d, 1)}
          ${d.g("th1", 195, 110, `<ellipse rx="52" ry="38" fill="#fff"/><circle cx="-18" cy="48" r="7" fill="#fff"/><g transform="translate(0 6)">${pot(true)}</g>`, { c: "h" })}
          ${d.g("th2", 445, 110, `<ellipse rx="52" ry="38" fill="#fff"/><circle cx="18" cy="48" r="7" fill="#fff"/><g transform="translate(0 6)">${pot(true)}</g>`, { c: "h" })}
          ${d.sign("little", 320, 176, "Too little!", { fill: "#22303c", ink: "#ffd54a", size: 24 })}
          ${d.sign("w1", 182, 270, ["Wallet A", "- 28,000"], { size: 22 })}${d.sign("w2", 458, 270, ["Wallet B", "- 29,000"], { size: 22 })}
          ${d.sign("lim", 320, 90, "Limit: 50,000", { fill: "#f2c94c", size: 26 })}${d.who("vimala", 320, 300, 1.3, { c: "h" })}
          ${d.rule("One limit for two people?", "Then one row for both.")}`,
        lines: [
          { say: "Both cooks look at the same moment. Each one sees enough rice for one pot.", gap: 0.4, do: (s) => { s.move("ca", 122, 0); s.move("cb", -122, 0); s.show("th1", "th2"); } },
          { say: "Both take it. Each was right, and together they took too much.", gap: 0.8, do: (s) => { s.hide("th1", "th2", "cae", "cbe"); s.show("caf", "cbf", "rice0"); s.show("little"); } },
          { say: "The two payments did the same. They saw the same old picture, and changed two different wallets.", gap: 0.5, do: (s) => { s.hide("little", "ca", "cb"); s.show("drum", "w1", "w2", "lim"); } },
          { by: "vimala", say: "The database can protect the limit. If we tell it the rule.", gap: 0.8, do: (s) => { s.show("vimala"); s.cam(320, 220, 1.15); } },
          { say: "One limit for two people? Then one row for both.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => { D = d; return sys(d, { ...PH, fam: [3.2, 2, "Family row", "", { c: "h", fill: "#f2c94c" }], ...WA({}) }, ["pa>ko", "pb>ko", "ko>fam", "fam>wa", "fam>wb"],
          d.sign("m1", 396, 108, "- 28,000", { fill: "#b9e8c8", size: 19 }) + d.sign("no", 396, 210, "No", { fill: "#ffb4a6", size: 24 })
          + d.sign("price", 320, 340, "The price: 8 in 1,000 try again", { size: 22 })
          + d.then("Before: 3,317 families", "Test: 0 of 2 million")
          + d.g("e1", 190, 190, env("#c9523f", "Receipt 7731"), { c: "h", s: 1.4 }) + d.g("e2", 450, 190, env("#3b6ea5", "Receipt 7731"), { c: "h", s: 1.4 })
          + d.g("e2f", 450, 190, `<g opacity=".3">${env("#3b6ea5", "Receipt 7731")}</g>`, { c: "h", s: 1.4 })); },
        lines: [
          { say: "Now the family has a row of its own. Every payment must change it.", gap: 0.4, do: (s) => { s.show("fam"); s.go("ko", "fam", { t: "- 28,000", fill: "#b9e8c8" }); s.show("m1"); } },
          { say: "The second payment sees the first one, and gets a clear no.", gap: 0.6, do: (s) => { s.go("ko", "fam", { t: "- 29,000", fill: "#ffb4a6", stop: true }); s.show("no"); } },
          { say: "The price: sometimes a payment needs a second try. Eight in a thousand.", cap: "The price: sometimes a payment needs a second try. 8 in 1,000.", gap: 0.5, do: (s) => { s.hide("m1", "no"); s.show("price"); } },
          { say: "The test sends two million pairs of payments. Not one goes over the limit.", cap: "The test sends 2 million pairs of payments. Not one goes over the limit.", gap: 0.8, do: (s) => { s.hide("price"); s.show("before", "after"); } },
          { say: "And the partner's payments? Kosh now checks the receipt number. It stays the same every time.", gap: 0.8, do: (s) => { s.hide("pa", "pb", "ko", "fam", "wa", "wb", "before", "after"); s.show("e1", "e2"); s.hide("e2"); s.show("e2f"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("What we learned", ["One drum, one spoon.", "The second cook waits."], "Two wallets, one family row.", "One limit? Then one row.", `
          ${note(d, "note", 140, 160, "")}${jar(d, "jar", 104, 236)}
          ${d.g("spoon", 105, 100, `<path d="M-62 20L34 -6" stroke="#a9743f" stroke-width="13" stroke-linecap="round"/><ellipse cx="54" cy="-12" rx="30" ry="21" fill="#c08a4f" stroke="#8a5a2c" stroke-width="3" transform="rotate(-15 54 -12)"/>`)}
          ${book(d, "why", 106, 326, "Page 163")}`),
        lines: [
          { say: "One drum, one spoon. The second cook waits for it.", gap: 0.5, do: (s) => { s.show("l1"); s.move("spoon", 8, 8); } },
          { by: "arvind", say: "So it was only one row?", gap: 0.8, do: (s) => s.show("l2") },
          { by: "jaya", say: "That's a hundred rupees, please.", cap: "That's ₹100, please.", gap: 0.8, do: (s) => { s.show("l3"); s.move("note", -30, 40); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
