/* War story: the enum that became free text. The traffic light has a new colour */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const stall = (d, extra = "") => d.talk(d.stall(), WHO, { extra: d.kettle() + extra });
  const lamps = (cols) => cols.map((c, k) => `<circle cy="${k * 44}" r="18" fill="${c}"/><circle cy="${k * 44}" r="18" fill="url(#fl-down)"/>`).join("");
  const light = (x, y, purple = "") => `<path d="M${x} ${y + 100}V350" stroke="#3a3f4a" stroke-width="14"/><rect x="${x - 30}" y="${y - 28}" width="60" height="${purple ? 188 : 144}" rx="16" fill="#2b3038"/><g transform="translate(${x} ${y})">${lamps(["#c9564b", "#d9a93a", "#4fae74"])}${purple}</g>`;
  const car = (x, y, col, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-44 0V-20H-28L-16 -42H20L32 -20H44V0Z" fill="${col}"/><path d="M-12 -37H0V-22H-20ZM5 -37H17L26 -22H5Z" fill="#dff0fa"/><circle cx="-26" cy="0" r="10" fill="#23282f"/><circle cx="26" cy="0" r="10" fill="#23282f"/><circle cx="-26" cy="0" r="4" fill="#c9d0d8"/><circle cx="26" cy="0" r="4" fill="#c9d0d8"/></g>`;
  const cow = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-26 -8V20M-10 -8V20M22 -8V20M36 -8V20" stroke="#e9e0d2" stroke-width="9"/><path d="M-34 -36Q4 -52 44 -36Q52 -4 30 0H-26Q-42 -8 -34 -36Z" fill="#f4ece0"/><path d="M0 -42q24 4 16 22q-20 6 -16 -22Z" fill="#a0765a"/><path d="M44 -32q16 12 8 32" stroke="#a0765a" stroke-width="4" fill="none"/><g transform="translate(-42 -40)"><path d="M-10 -16l-8 -12M10 -16l8 -12" stroke="#cbb28a" stroke-width="5" stroke-linecap="round"/><ellipse rx="17" ry="21" fill="#f4ece0"/><ellipse cy="12" rx="13" ry="10" fill="#e8b4a8"/><circle cx="-7" cy="-5" r="2.500" fill="#222"/><circle cx="7" cy="-5" r="2.500" fill="#222"/></g></g>`;
  const ware = (d, wall, floor, sky) => d.room(wall, floor, { sky: "" }) + `${[70, 140].map((y) => `<path d="M186 ${y}H456" stroke="#8a5a35" stroke-width="8"/>${[206, 256, 320, 376, 420].map((x, k) => `<rect x="${x - 18}" y="${y - 34 - (k % 2) * 8}" width="36" height="${30 + (k % 2) * 8}" rx="3" fill="${k % 2 ? "#c48d4c" : "#d8a566"}"/>`).join("")}`).join("")}<rect x="34" y="118" width="110" height="196" rx="8" fill="#7a4b2a"/><rect x="46" y="130" width="86" height="184" fill="${sky}"/>`;
  const sys = (d, boxes, lines, extra) => d.system({ ord: [1, 2, "Orders"], chk: [2, 2, "Check"], six: [3, 2, "Six readers"], shp: [4, 2, "Shipping"], ...boxes }, ["ord>chk", "chk>six", "six>shp", ...lines], extra);
  const note = (d, x, l, size) => `<g transform="translate(${x} 210)"><rect x="-108" y="-78" width="216" height="156" rx="6" fill="#fff6c9"/><rect x="-108" y="-78" width="216" height="18" fill="#f0dd8a"/>${l.map((t, k) => d.text(0, 12 + (k - (l.length - 1) / 2) * 34, t, { size, w: 800 })).join("")}</g>`;

  window.LabFilm.films["messaging-schemas-war1"] = { title: "The traffic light has a new colour", cast: { ...T }, scenes: [
    { name: "The crossing", draw: (d) => `<rect width="640" height="400" fill="#4a4674"/><path d="M0 190H640V400H0Z" fill="#c9807a"/><g fill="#383660"><path d="M0 320V230H80V205H140V320ZM500 320V215H560V240H640V320Z"/></g><g fill="#ffd98a">${[[20, 250], [50, 250], [100, 226], [520, 238], [590, 262], [610, 290]].map(([x, y]) => `<rect x="${x}" y="${y}" width="13" height="15" rx="2"/>`).join("")}</g><path d="M0 320H640V400H0Z" fill="#5a5560"/><path d="M20 374H620" stroke="#f3e2c4" stroke-width="5" stroke-dasharray="30 24"/>
      ${light(320, 164, `<circle cy="132" r="18" fill="#59505f"/>` + d.g("pur", 0, 132, `<circle r="34" fill="#c77dff" opacity=".35"/><circle r="18" fill="#c77dff"/>`, { c: "h" }))}${car(90, 356, "#4cc3b0", 1.2)}${car(206, 356, "#e8a33d")}${car(430, 356, "#5c8fd1", 1.1)}${cow(558, 340, 1)}
      ${[90, 206, 430, 540].map((x, k) => d.g("q" + k, x, k === 3 ? 254 : 280, `<circle r="19" fill="#fff"/>${d.text(0, 9, "?", { size: 26, w: 800 })}`, { c: "h" })).join("")}${d.title("The traffic light", "has a new colour")}`,
      lines: [ { say: "One morning, the traffic light shows a fourth colour: purple. What should the drivers do?", gap: 0.8, do: (s) => { s.show("pur", "q0", "q1", "q2", "q3"); } } ] },
    { name: "At the stall", draw: (d) => stall(d, d.g("par", 0, 0, d.parcel("box", 320, 390, { s: 0.85, label: "" }) + d.sign("st", 320, 370, "Status", { size: 19, fill: "#ffd54a", c: "" }), { c: "h" }) + d.sign("s1", 130, 96, "Placed", { size: 26 }) + d.sign("s2", 320, 96, "Paid", { size: 26 }) + d.sign("s3", 510, 96, "Shipped", { size: 26 }) + d.g("pour", 438, 300, `<path d="M-14 8Q-26 22 -24 42" stroke="#a85f2c" stroke-width="5" fill="none" stroke-linecap="round"/><g transform="rotate(-32)"><path d="M-6 14Q-12 -18 18 -20Q48 -18 42 14Z" fill="#b9bfc6"/><path d="M-5 4L-24 -6l6 -5L-2 -6Z" fill="#a5acb4"/><path d="M2 -20Q18 -44 34 -20" fill="none" stroke="#4a3020" stroke-width="5"/></g>`, { c: "h" })),
      lines: [
        { by: "raghunandan", say: "At a shop, every order carried one word, its status: how far is it?", do: (s) => { s.look("raghunandan", 1.15); s.show("par"); } },
        { by: "raghunandan", say: "There was a fixed list of three: placed, paid, shipped.", do: (s) => { s.cam(); s.show("s1", "s2", "s3"); } },
        { by: "phoolchand", say: "I have two: tea, and no tea.", gap: 0.8, do: (s) => { s.hide("s1", "s2", "s3", "par"); s.look("phoolchand", 1.25); s.show("pour"); } } ] },
    { name: "The new market", draw: (d) => ware(d, "#e8e0d0", "#c4b095", "#bfe0f2") + `<path d="M250 300H630V318H250Z" fill="#a8743f"/><path d="M270 318V392M610 318V392" stroke="#8a5a35" stroke-width="12"/>` + [306, 396, 486, 576].map((x, k) => d.parcel("p" + k, x, 300, { s: 0.6, label: "" })).join("")
        + d.g("newm", 89, 92, `<rect x="-78" y="-22" width="156" height="44" rx="10" fill="#ffd54a" stroke="#7a4b2a" stroke-width="3"/>${d.text(0, 7, "New market", { size: 20, w: 800 })}`, { c: "h" })
        + d.g("tag", 396, 208, `<path d="M0 20V50" stroke="#7a4b2a" stroke-width="3"/><rect x="-118" y="-20" width="236" height="40" rx="9" fill="#fff" stroke="#7a4b2a" stroke-width="3"/>${d.text(0, 7, "Paid (pending review)", { size: 19, w: 800 })}`, { c: "h" })
        + d.sign("ok", 540, 120, "All checks OK", { size: 22, fill: "#c9efd5" }) + d.g("web", 576, 250, `<g stroke="#fff" stroke-width="2" fill="none"><path d="M0 0L-38 -30M0 0L36 -34M0 0L40 10M0 0L-30 18M0 0V-40"/><path d="M-19 -15L0 -20L18 -17L20 5L-15 9ZM-30 -24L0 -32L28 -27L31 8L-23 14Z"/></g><circle r="6" fill="#33302c"/><path d="M-10 -6L10 6M10 -6L-10 6" stroke="#33302c" stroke-width="2"/>`, { c: "h" }),
      lines: [
        { say: "A new market came. There, some payments needed a second look.", do: (s) => { s.show("newm"); } },
        { say: "So a team allowed any text. The new words were: paid, pending review.", cap: "So a team allowed any text. The new words were: Paid (pending review).", do: (s) => { s.show("tag"); s.cam(410, 240, 1.45); } },
        { say: "Every check was green. But orders in the new market were never shipped.", gap: 0.8, do: (s) => { s.cam(); s.show("ok", "web"); } } ] },
    { name: "How the word travels", draw: (d) => sys(d, {}, [], d.sign("tick", 244, 96, "✓", { size: 30, fill: "#c9efd5" }) + d.sign("stuck", 396, 240, "Paid (pending review)", { size: 19 }) + d.sign("q", 396, 92, "?", { size: 34, fill: "#ffd54a" })),
      lines: [
        { say: "The order service sends the word. A check looks at its form, the schema.", do: (s) => { s.go("ord", "chk", { t: "Paid" }); s.show("tick"); } },
        { say: "Then six other programs read it.", do: (s) => { s.go("chk", "six", { t: "Paid" }); s.go("six", "shp", { t: "ship it", wait: 1500 }); } },
        { say: "The check said yes to the new words. So why did nothing move?", gap: 0.8, do: (s) => { s.cam(); s.go("chk", "six", { t: "Paid (pending review)", stop: true }); s.show("stuck", "q"); } } ] },
    { name: "A question about sugar", draw: (d) => stall(d, d.bubble("sw", 396, 96, "Sweet, but later", { fill: "#fff6e4" }) + d.g("spoon", 420, 386, `<path d="M-24 -44h48l-6 44h-36z" fill="#fff" fill-opacity=".75" stroke="#fff" stroke-width="3"/><path d="M-19 -26h38l-4 24h-30z" fill="#a85f2c"/><path d="M-2 -70L48 -100" stroke="#cfd5dc" stroke-width="7" stroke-linecap="round"/><ellipse cx="-6" cy="-68" rx="18" ry="9" fill="#cfd5dc"/><path d="M-20 -71q14 -18 28 0z" fill="#fff"/>`, { c: "h" })),
      lines: [
        { by: "jyotsna", say: "The check must be broken. It said yes to something new!", gap: 0.8, do: (s) => { s.look("jyotsna", 1.25); } },
        { by: "phoolchand", say: "My boy knows \"sweet\" and \"not sweet\". Once a guest said: \"sweet, but later\".", do: (s) => { s.cam(420, 180, 1.2); s.show("sw"); } },
        { by: "phoolchand", say: "The boy stood there with the spoon. Who told your six readers?", gap: 0.8, do: (s) => { s.show("spoon"); s.cam(430, 240, 1.25); } } ] },
    { name: "You decide", draw: (d) => ware(d, "#55507a", "#3d3859", "#2a2f55") + d.sign("big", 370, 250, ["A new word", "is coming"], { size: 34, c: "" }) + d.g("talkw", 370, 350, `<rect x="-130" y="-22" width="260" height="44" rx="10" fill="#c9efd5"/>${d.text(0, 7, "Sender  ✓  Reader", { size: 20, w: 800 })}`, { c: "h" }),
      lines: [
        { say: "Now you. The next new word will come. How do you make it safe?", ask: [{ l: "A", t: "Test readers with real words" }, { l: "B", t: "Make the form check stricter" }, { l: "C", t: "Send an email to all teams" }] },
        { best: "A", say: "", gap: 0.7, do: (s) => { s.show("talkw"); }, answers: { A: "Yes! That's a contract test: does the reader understand the sender?", B: "It can say that a word is a text. It can't say what each reader does with it. A is better: test the readers with real words.", C: "That's friendly, and it helps a little. But one team may be on holiday, and nobody notices. A is better: test the readers with real words." } } ] },
    { name: "The cause", draw: (d) => d.room("#e4ddd0", "#b8a488", { sky: "" }) + d.table(300) + note(d, 170, ["Paid"], 40) + note(d, 466, ["Paid", "(pending review)"], 24)
        + d.g("glass", 320, 90, `<path d="M58 58L104 104" stroke="#7a4b2a" stroke-width="18" stroke-linecap="round"/><circle r="80" fill="#bfe0f222" stroke="#4d5661" stroke-width="10"/><path d="M-56 -28Q-40 -58 -8 -64" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".8"/>`)
        + d.sign("tick", 170, 340, "✓", { size: 36, fill: "#c9efd5" }) + d.sign("not", 466, 340, "Not the same", { size: 24, fill: "#ffd9c9" })
        + d.rule("A check sees the form.", "It doesn't see the meaning."),
      lines: [
        { say: "Here's the cause. All six readers looked for exactly one word: paid.", cap: "Here's the cause. All six readers looked for exactly one word: \"Paid\".", do: (s) => { s.move("glass", -150, 120); s.show("tick"); } },
        { say: "The new words were still a text, so the check was happy. No reader knew them.", gap: 0.8, do: (s) => { s.move("glass", 146, 120); s.show("not"); } },
        { say: "A check sees the form. It doesn't see the meaning.", gap: 1.1, do: (s) => { s.show("rule"); } } ] },
    { name: "The repair", draw: (d) => sys(d, { real: [3, 3, "Real words", "", { c: "h", fill: "#c9efd5" }] }, ["real>six"], d.sign("found", 396, 90, "Found in the test", { size: 22, fill: "#ffd54a" })
        + d.g("list", 150, 298, `<rect x="-100" y="-76" width="200" height="164" rx="8" fill="#fffdf6"/>${["Placed", "Paid", "Shipped"].map((t, k) => d.text(-82, -46 + k * 30, t, { size: 19, a: "start" })).join("")}<path d="M-82 42H82" stroke="#9fb3c4" stroke-width="3"/>${d.text(0, 70, "New? Review first", { size: 18, w: 800, fill: "#8c3b2e" })}`, { c: "h" })),
      lines: [
        { say: "Now tests send real words to the readers. They caught the next problem.", do: (s) => { s.show("real"); s.go("real", "six", { t: "Paid (pending review)" }); s.show("found"); } },
        { say: "And a new word on the list needs a review first.", gap: 0.8, do: (s) => { s.show("list"); } } ] },
    { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "A new word is new for every reader.", ["Test the meaning, and not only the form."].join(""), "Ask before you add a colour.",
        light(74, 138) + `<path d="M122 226H196M132 226V250" stroke="#8a5a35" stroke-width="9"/>` + d.g("glow", 162, 200, `<circle r="46" fill="#c77dff" opacity=".3"/>`, { c: "h" }) + `<g transform="translate(162 204)"><path d="M-14 20h28l-4 -10h-20z" fill="#4a3020"/><circle r="19" cy="-4" fill="#c77dff"/><circle cx="-6" cy="-10" r="5" fill="#fff" opacity=".6"/></g>` + cow(148, 352, 0.8)),
      lines: [
        { by: "raghunandan", say: "A new word is new for every reader.", do: (s) => { s.show("l1"); } },
        { say: "So test the meaning, and not only the form.", do: (s) => { s.show("l2"); } },
        { by: "phoolchand", say: "And the purple light? I would like it for my stall.", gap: 0.8, do: (s) => { s.show("l3", "glow"); } },
        { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } } ] },
  ] };
})();
