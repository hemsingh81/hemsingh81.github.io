/* War story film: the guard that blocked the payouts (who stopped the bride) */
(() => {
  const T = window.LabFilm.team;
  const note = (x, y, col = "#ffd54a") => `<g fill="${col}" stroke="${col}" stroke-width="4"><ellipse cx="${x}" cy="${y}" rx="8" ry="6" stroke="none"/><path d="M${x + 7} ${y}V${y - 26}q10 2 12 12" fill="none"/></g>`;
  const bell = (x, y) => `<circle cx="${x}" cy="${y}" r="6" fill="#f7c948" stroke="#8a6a1a" stroke-width="2"/><path d="M${x - 3} ${y + 2}h6" stroke="#8a6a1a" stroke-width="2"/>`;
  const bells = (y = 0) => [-30, -19, -8, 8, 19, 30].map((x) => bell(x, y)).join("");
  // the guard and the bride, full size: 0,0 = shoulders, feet at y = 148
  const guard = (d, id) => d.g(id, 0, 0, `<path d="M-36 60L-38 140H-8L0 84L8 140H38L36 60Z" fill="#6b6a45"/><path d="M-42 146h36M6 146h36" stroke="#2a2118" stroke-width="13" stroke-linecap="round"/>${d.person(id + "-p", 0, 0, { style: "cap", hair: "#4c5538", cloth: "#8c8a56", trim: "#e8d9b8", skin: "#a96f45" })}<path d="M0 -55C-10 -62 -30 -56 -32 -42C-22 -48 -10 -44 0 -48C10 -44 22 -48 32 -42C30 -56 10 -62 0 -55Z" fill="#221a16"/><path d="M-52 62H52" stroke="#3d3a22" stroke-width="10"/><rect x="-9" y="56" width="18" height="13" rx="3" fill="#f0c14b"/>`);
  const bride = (d, id) => d.g(id, 0, 0, `<path d="M-38 58Q-52 100 -54 138H54Q52 100 38 58Z" fill="#c93a3f"/><path d="M-53 128H53" stroke="#f0c14b" stroke-width="9"/><path d="M-10 66Q-18 100 -16 122M14 66Q22 100 20 122" stroke="#9c262c" stroke-width="3" fill="none"/>${d.person(id + "-p", 0, 0, { style: "knot", hair: "#1f1a19", bindi: true, cloth: "#c93a3f", shawl: "#f0c14b", trim: "#f0c14b", skin: "#bd8050" })}<circle cx="-33" cy="-58" r="5" fill="#f7c948"/><circle cx="33" cy="-58" r="5" fill="#f7c948"/><path d="M-20 -97Q0 -86 20 -97" stroke="#f7c948" stroke-width="4" fill="none"/><path d="M-32 143h22M10 143h22" stroke="#bd8050" stroke-width="12" stroke-linecap="round"/>${bells(141)}`);
  const lamp = (x) => `<path d="M${x} 318V200" stroke="#3d2f28" stroke-width="7"/><circle cx="${x}" cy="190" r="34" fill="#ffd98a" opacity=".22"/><circle cx="${x}" cy="192" r="13" fill="#ffe3a0"/><path d="M${x - 16} 180h32l-6 -10h-20z" fill="#4a3020"/>`;
  const blooms = [[30, 300], [56, 280], [84, 306], [560, 302], [590, 278], [616, 306], [204, 312], [436, 312]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="17" fill="#4f7a46"/><circle cx="${x}" cy="${y - 4}" r="8" fill="${["#e8657a", "#f0c14b", "#f2f0e6"][k % 3]}"/>`).join("");
  const garden = () => `<rect width="640" height="400" fill="#454d80"/><rect y="170" width="640" height="150" fill="#8d7598"/><path d="M0 310H640V400H0Z" fill="#8a9a63"/><path d="M230 400L262 310H378L410 400Z" fill="#d9bd8c"/>${lamp(140)}${lamp(500)}<g stroke="#e8d9b8" stroke-width="7"><path d="M10 318V250M46 318V250M82 318V250M558 318V250M594 318V250M630 318V250M0 266H94M546 266H640"/></g>${blooms}`;
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle("kettle", 562, 322) + extra });
  const lock = `<path d="M-13 -6V-20a13 13 0 0 1 26 0V-6" stroke="#dfe4e8" stroke-width="7" fill="none"/><rect x="-24" y="-8" width="48" height="38" rx="7" fill="#f0c14b"/><circle cy="9" r="6" fill="#6b4329"/>`;
  const gate = (d, h, open) => `<path d="M${-h * 0.6} 0V${-h}M${h * 0.6} 0V${-h}" stroke="#c9a574" stroke-width="10" stroke-linecap="round"/>${open ? `<path d="M${-h * 0.6} ${-h * 0.75}l${h * 0.3} ${h * 0.14}v${h * 0.5}l${-h * 0.3} ${-h * 0.1}z" fill="#35c46a"/>` : `<path d="M${-h * 0.55} ${-h * 0.7}H${h * 0.55}M${-h * 0.55} ${-h * 0.35}H${h * 0.55}" stroke="#ffb29c" stroke-width="8"/>`}`;
  const coin = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#f7c948" stroke="#8a6a1a" stroke-width="3"/><circle cx="${x}" cy="${y}" r="8" fill="none" stroke="#8a6a1a" stroke-width="3"/>`;

  window.LabFilm.films["sec-zero-trust-war2"] = { title: "The strict guard: who stopped the bride", cast: { ...T },
    scenes: [
      { name: "The gate", draw: (d) => `${garden()}
          ${d.title("The strict guard", "who stopped the bride", 52)}
          ${d.g("br", 160, 236, bride(d, "bride"))}
          ${d.g("gd", 332, 236, guard(d, "guard"))}
          ${d.g("hand", 332, 236, `<path d="M-40 12Q-78 20 -84 -24" stroke="#8c8a56" stroke-width="20" fill="none" stroke-linecap="round"/><ellipse cx="-85" cy="-42" rx="13" ry="18" fill="#a96f45"/>`, { c: "h" })}
          <path d="M506 384V250" stroke="#6b4329" stroke-width="10"/>${d.sign("nb", 506, 240, "No bells!", { fill: "#fffdf1", ink: "#8a3a22", size: 28, c: "" })}
          ${d.g("notes", 0, 0, note(82, 362) + note(236, 348, "#fff6c9") + note(98, 318, "#ffb29c"), { c: "h" })}`,
        lines: [
          { say: "The guard has a rule: no sellers with bells. Then comes the bride, with bells on her feet.", gap: 0.8, do: (s) => { s.show("notes", "hand"); } },
        ] },
      { name: "At the tea stall", draw: (d) => `${stall(d,
          d.g("shop", 150, 100, `<rect x="-48" y="-20" width="96" height="56" fill="#f3e2c4"/><path d="M-58 -20L-44 -44H44L58 -20Z" fill="#4cc3b0"/><rect x="-14" y="0" width="28" height="36" fill="#85593b"/>${coin(82, 6)}`, { c: "h" }) +
          d.g("fw", 180, 114, `<rect x="-78" y="-14" width="156" height="34" rx="10" fill="#f4f7fb"/>${d.text(0, 10, "Web firewall", { size: 20, w: 800 })}<path d="M-34 -16Q-34 -38 0 -38Q34 -38 34 -16Z" fill="#4c5538"/><path d="M-42 -16H42" stroke="#33391f" stroke-width="8" stroke-linecap="round"/><circle cy="-26" r="5" fill="#f0c14b"/>`, { c: "h" }) +
          d.g("book", 350, 104, `<rect x="-86" y="-32" width="172" height="64" rx="8" fill="#85593b"/><path d="M-70 -32V32" stroke="#f0c14b" stroke-width="7"/><rect x="-58" y="-18" width="136" height="36" rx="6" fill="#fffdf6"/>${d.text(10, 7, "Only watching", { size: 18, w: 800 })}`, { c: "h" }) +
          d.sign("stop", 522, 100, ["From today:", "stop!"], { fill: "#e5484d", ink: "#fff", size: 20 }))}`,
        lines: [
          { by: "raghunandan", say: "It was at VaultPay, a company that pays money out to shops.", gap: 0.4, do: (s) => { s.cam(230, 200, 1.2); s.show("shop"); } },
          { by: "raghunandan", say: "A web firewall, a kind of guard, only watched at first. Then it was told: stop what looks bad.", gap: 0.8, do: (s) => { s.cam(); s.hide("shop"); s.show("fw", "book", "stop"); } },
        ] },
      { name: "The first hour", draw: (d) => `${d.room("#eef0e2", "#c9bf9a")}
          ${d.g("sg", 0, 0, d.person("sonal", 500, 262, { style: "long", hair: "#1f1a19", bindi: true, cloth: "#4f7d8e", skin: "#b97a4b", s: 1.25 }))}
          ${d.table()}
          ${d.phone("p1", 80, 320, `<circle r="14" fill="#35c46a"/>`, { s: 0.45 })}${d.phone("p2", 166, 320, `<circle r="14" fill="#e5484d"/>`, { s: 0.45 })}${d.phone("p3", 252, 320, `<circle r="14" fill="#e5484d"/>`, { s: 0.45 })}
          ${d.g("arm", 0, 0, `<path d="M548 300Q612 270 572 218" stroke="#4f7d8e" stroke-width="22" fill="none" stroke-linecap="round"/><rect x="554" y="164" width="30" height="54" rx="7" fill="#23282f"/><circle cx="570" cy="214" r="12" fill="#b97a4b"/>`, { c: "h" })}
          ${d.g("name", 500, 360, `<rect x="-92" y="-20" width="184" height="36" rx="8" fill="#fffdf6"/>${d.text(0, 5, "Sonal Gokhale", { size: 19, w: 800 })}`)}
          ${d.phone("msg", 280, 150, `${d.text(0, -8, "Payout:", { size: 17, w: 800, fill: "#b3261e" })}${d.text(0, 16, "not", { size: 17, w: 800, fill: "#b3261e" })}${d.text(0, 38, "possible", { size: 17, w: 800, fill: "#b3261e" })}`, { s: 1.25, c: "h" })}
          ${d.g("queue", 0, 0, `<rect width="640" height="400" fill="#dccfae"/><path d="M0 326H640V400H0Z" fill="#b49a6c"/>
              ${d.person("q1", 80, 260, { style: "side", hair: "#8d8681", moustache: "#8d8681", cloth: "#5c6f9e", skin: "#b97a4b" })}
              ${d.person("q2", 210, 260, { style: "knot", bindi: true, cloth: "#7a5c8e", skin: "#a96f45" })}
              ${d.person("q3", 340, 260, { style: "curly", cloth: "#c07a3e", skin: "#bd8050" })}
              <g stroke="#6b4329" stroke-width="13" fill="none"><path d="M440 390V120M620 390V120"/><path d="M440 170H620M440 320H620M470 170V320M500 170V320M530 170V320M560 170V320M590 170V320" stroke-width="8"/></g>
              <rect x="482" y="218" width="96" height="44" rx="9" fill="#e5484d"/>${d.text(530, 248, "Closed", { size: 23, w: 800, fill: "#fff" })}
              ${d.text(230, 76, "Honest shops", { size: 32, w: 800, fill: "#4a3020" })}`, { c: "h" })}`,
        lines: [
          { by: "raghunandan", say: "Within an hour, Sonal from the mobile team called. Payouts from Android phones failed.", cap: "Within 1 hour, Sonal from the mobile team called. Payouts from Android phones failed.", gap: 0.4, do: (s) => { s.show("arm", "msg"); } },
          { by: "raghunandan", say: "The guard had stopped honest shops!", gap: 0.8, do: (s) => { s.hide("msg", "arm", "sg", "name"); s.show("queue"); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 182, 150, 250, 150)}${d.wire("w2", 390, 150, 456, 150)}
          ${d.node("shops", 112, 150, "Shops", { icon: "🏪", w: 140 })}${d.node("gd", 320, 150, "Guard", { icon: "💂", w: 140 })}${d.node("pay", 528, 150, "Payouts", { icon: "💸", w: 144 })}
          <rect x="24" y="224" width="200" height="136" rx="8" fill="#fffdf6"/>${d.text(124, 254, "Reference", { size: 20, w: 800 })}<path d="M46 268H202" stroke="#c9bfa8" stroke-width="3"/>
          ${d.g("lines", 124, 300, `<path d="M-70 0H70M-70 24H40" stroke="#8a9bb0" stroke-width="6" stroke-linecap="round"/>`)}
          ${d.g("inv", 124, 308, d.text(0, 0, "INV-0042 OR 0043", { size: 18, w: 800, fill: "#8a3a22" }), { c: "h" })}
          ${d.g("glass", 196, 344, `<circle r="26" fill="#bfe0f255" stroke="#f0c14b" stroke-width="7"/><path d="M19 19l26 24" stroke="#85593b" stroke-width="12" stroke-linecap="round"/>`, { c: "h" })}
          ${d.g("stuck", 230, 200, `<rect x="-46" y="-17" width="92" height="34" rx="8" fill="#ffd54a"/>${d.text(0, 6, "payout", { size: 17, w: 800 })}`, { c: "h" })}
          ${d.g("q", 320, 266, d.text(0, 0, "?", { size: 74, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "A shop asks for its money, and types a short note.", gap: 0.4, do: (s) => { s.go("shops", "gd", { t: "payout", ms: 1500 }); s.on("shops", "hot"); } },
          { say: "The guard looks for words that sound like orders to the database.", gap: 0.4, do: (s) => { s.off("shops", "hot"); s.show("glass"); s.move("glass", -70, -44); } },
          { say: "This note only named two bills. So why did the guard say no?", gap: 1, do: (s) => { s.hide("glass", "lines"); s.show("inv", "stuck", "q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => `${stall(d,
          d.bubble("off", 320, 100, "Switch it off!", { fill: "#fff1cf" }) +
          d.g("tale", 222, 190, `<rect x="-192" y="-136" width="384" height="272" rx="34" fill="#fffdf6" stroke="#c9a86a" stroke-width="6"/><circle cx="208" cy="60" r="13" fill="#fffdf6"/><circle cx="234" cy="74" r="8" fill="#fffdf6"/>
              ${d.person("man", 80, 40, { style: "short", hair: "#2b2320", beard: "#2b2320", moustache: "#2b2320", cloth: "#46697f", skin: "#a96f45", s: 1.3 })}
              <rect x="-142" y="-8" width="92" height="112" rx="16" fill="#cfe6f0" stroke="#7aa6c9" stroke-width="4"/><rect x="-136" y="34" width="80" height="64" rx="10" fill="#fff"/><rect x="-148" y="-26" width="104" height="22" rx="8" fill="#d2452f"/>${d.text(-96, 76, "Sugar", { size: 22, w: 800 })}
              ${d.text(-96, -74, "No, baby!", { size: 28, w: 800, fill: "#d2452f" })}<g stroke="#d2452f" stroke-width="5" stroke-linecap="round"><path d="M22 -84l-10 -18M80 -96v-20M138 -84l10 -18"/></g>`, { c: "h" }) +
          d.bubble("ha", 320, 100, "Ha ha! One man!", { fill: "#c9f2d6" }))}`,
        lines: [
          { by: "jyotsna", say: "The rule is wrong. Switch it off!", gap: 0.4, do: (s) => { s.cam(300, 240, 1.15); s.show("off"); } },
          { by: "phoolchand", say: "My nephew gives no sugar to babies. Yesterday he stopped a grown man, whose friends call him Baby.", gap: 0.8, do: (s) => { s.hide("off"); s.cam(); s.show("tale"); } },
          { by: "jyotsna", say: "Then make one exception, for one man!", gap: 0.8, do: (s) => { s.hide("tale"); s.cam(300, 240, 1.2); s.show("ha"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 0, "The shops wait for their money"),
        lines: [
          { say: "Now you. The guard is too strict. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "One small exception" }, { l: "B", t: "Switch the rule off" }, { l: "C", t: "Tell shops to write differently" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The guard skips one rule, for one field, on one path.",
            B: "The payouts work again. But now the rule is missing everywhere else. A is better: one small exception, in one place.",
            C: "Honest shops must learn new words, and some will forget. A is better: one small exception, in one place." } },
        ] },
      { name: "The cause", draw: (d) => `${garden()}
          ${d.g("br", 160, 208, bride(d, "bride"), { s: 1.1 })}
          ${d.g("gd", 420, 208, guard(d, "guard"), { s: 1.1 })}
          ${d.g("paper", 0, 0, `<path d="M476 230Q540 220 524 160" stroke="#8c8a56" stroke-width="20" fill="none" stroke-linecap="round"/><rect x="466" y="96" width="116" height="90" rx="8" fill="#fffdf6" stroke="#c9a86a" stroke-width="3"/>${d.text(524, 122, "Rule", { size: 19, w: 800 })}<circle cx="522" cy="158" r="11" fill="#a96f45" opacity="0"/>`)}
          ${d.g("or", 524, 160, `<circle r="25" fill="#ffd54a"/>${d.text(0, 10, "OR", { size: 28, w: 800 })}`, { c: "h" })}
          ${d.g("notes", 0, 0, note(236, 330) + note(276, 262, "#fff6c9") + note(318, 190, "#ffb29c"), { c: "h" })}
          ${d.rule("A guard knows signs, not people.", "Test every rule with real guests first.")}`,
        lines: [
          { say: "Here's the cause. The little word \"or\" is also a database word.", gap: 0.5, do: (s) => { s.cam(400, 200, 1.12); s.show("or"); } },
          { say: "The guard heard the bell. It couldn't see the bride.", gap: 0.8, do: (s) => { s.hide("paper", "or"); s.cam(270, 180, 1.25); s.show("notes"); } },
          { say: "A guard knows signs, not people. So test every rule with real guests first.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w1", 182, 130, 250, 130)}${d.wire("w2", 390, 130, 456, 130)}
          ${d.node("shops", 112, 130, "Shops", { icon: "🏪", w: 140 })}${d.node("gd", 320, 130, "Guard", { icon: "💂", w: 140 })}${d.node("pay", 528, 130, "Payouts", { icon: "💸", w: 144 })}
          ${d.g("ticket", 320, 230, `<rect x="-106" y="-40" width="212" height="86" rx="10" fill="#fff1cf" stroke="#c9a86a" stroke-width="3" stroke-dasharray="9 6"/>${d.text(0, -8, "Only this field", { size: 21, w: 800 })}`)}
          ${d.g("owner", 320, 262, d.text(0, 0, "Owner: Revati", { size: 20, w: 800, fill: "#8a3a22" }), { c: "h" })}
          ${d.g("lock", 528, 214, lock, { c: "h" })}
          ${d.g("n1", 528, 286, `<circle r="21" fill="#ffd54a"/>${d.text(0, 9, "1", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.g("n2", 320, 66, `<circle r="21" fill="#ffd54a"/>${d.text(0, 9, "2", { size: 26, w: 800 })}`, { c: "h" })}
          ${d.g("cal", 132, 290, `<rect x="-90" y="-72" width="180" height="140" rx="12" fill="#fffdf6"/><rect x="-90" y="-72" width="180" height="36" rx="12" fill="#d2452f"/>${d.text(0, -47, "1 week", { size: 22, w: 800, fill: "#fff" })}${d.text(0, 8, "of notes", { size: 24, w: 800 })}<g fill="#8a9bb0">${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${-75 + k * 22}" y="30" width="15" height="15" rx="3"/>`).join("")}</g>`, { c: "h" })}
          ${d.g("g1", 310, 350, gate(d, 58, true), { c: "h" })}${d.g("g2", 424, 350, gate(d, 90), { c: "h" })}${d.g("g3", 560, 350, gate(d, 122), { c: "h" })}`,
        lines: [
          { by: "raghunandan", say: "The exception got a ticket, with Revati as owner.", gap: 0.5, do: (s) => { s.show("owner"); s.go("shops", "gd", { t: "payout" }); s.go("gd", "pay", { t: "payout", wait: 1600 }); } },
          { by: "raghunandan", say: "It was safe: the payouts never take a note as an order. The guard is only the second protection.", gap: 0.5, do: (s) => { s.show("lock", "n1", "n2"); s.on("pay", "hot"); } },
          { by: "raghunandan", say: "The price is patience. First read its notes for a week. Then switch on one route at a time.", cap: "The price is patience. First read its notes for 1 week. Then switch on one route at a time.", gap: 0.8, do: (s) => { s.off("pay", "hot"); s.hide("ticket", "owner", "lock", "n1", "n2"); s.show("cal", "g1", "g2", "g3"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Tell the guard about the bride.", "Small exception, one owner", "Make the exception small, and give it an owner.", `
          ${d.g("gate", 0, 0, `<path d="M14 320V150M196 320V150" stroke="#85593b" stroke-width="10" stroke-linecap="round"/><path d="M19 205l26 12v96l-26 -8z" fill="#c9a574"/>`)}
          ${d.g("gd", 70, 228, guard(d, "guard"), { s: 0.7 })}
          ${d.g("hold", 0, 0, `<path d="M48 250Q30 262 24 246" stroke="#8c8a56" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="24" cy="245" r="7" fill="#a96f45"/>`)}
          ${d.g("br", 154, 228, bride(d, "bride"), { s: 0.7 })}
          ${d.g("feet", 70, 330, `<g transform="scale(.8)">${bells()}</g>`, { c: "h" })}
          ${d.g("notes", 0, 0, note(28, 130, "#c9822a") + note(100, 118, "#d2452f") + note(170, 134, "#4f7a46"), { c: "h" })}`),
        lines: [
          { by: "phoolchand", say: "Don't send the guard home. Tell him about the bride.", gap: 0.8, do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "Make the exception small, and give it an owner.", gap: 0.5, do: (s) => { s.show("l3"); } },
          { say: "And the guard? Now he dances, with bells on his feet.", gap: 0.8, do: (s) => { s.show("l2", "feet", "notes"); s.on("gd", "hop"); s.on("feet", "hop"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.off("gd", "hop"); s.off("feet", "hop"); } },
        ] },
    ] };
})();
