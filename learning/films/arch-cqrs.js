/* The film of the CQRS talk: the bank vault that works as a noticeboard */
(() => {
  const T = window.LabFilm.team;
  const room = (d, extra = "") => d.room("#f0e3dc", "#cfae9f", { extra });
  const UMB = ["#c2572b", "#2a6f97", "#7a3fa0", "#2f8f6b", "#b0812f", "#94485f"];
  const fan = (x, y, k, s = 1, umb = true) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 34Q-14 6 0 6Q14 6 14 34Z" fill="${UMB[(k + 2) % 6]}"/><circle cy="-4" r="9" fill="#b97a4b"/><path d="M-9 -6Q0 -18 9 -6Z" fill="#1f1b1a"/>${umb ? `<path d="M-23 -18Q0 -44 23 -18Z" fill="${UMB[k % 6]}"/><path d="M0 -18V12" stroke="#e8eef7" stroke-width="2"/>` : ""}<rect x="6" y="9" width="9" height="14" rx="2" fill="#cfe6ff"/></g>`;
  const rain = `<g stroke="#cfe0ff" stroke-opacity=".28" stroke-width="1.5">${Array.from({ length: 70 }, (_, k) => `<path d="M${(k * 97) % 650} ${(k * 53) % 330}l-5 16"/>`).join("")}</g>`;
  const db = (d, x, y, c = "h") => d.g("db", x, y, `<path d="M-62 -52V52C-62 78 62 78 62 52V-52Z" fill="#dfe8f5"/><ellipse cy="-52" rx="62" ry="20" fill="#f7faff" stroke="#b9c8dd" stroke-width="3"/>${d.text(0, 18, "Database", { size: 21, w: 800 })}`, { c });
  const paths = (d, c) => `${d.wire("w1", 168, 130, 252, 130, c)}${d.wire("w2", 388, 130, 472, 130, c)}${d.node("fans", 104, 130, "Fans", { icon: "👥", w: 124, c })}${d.node("book", 320, 130, "Booking", { icon: "🎟️", w: 134, c })}${db(d, 536, 130, c)}`;
  const vault = (d, door) => `<circle r="140" fill="#8c97a6"/><circle r="124" fill="#5d6776"/><circle r="108" fill="#2a3140"/>${door}`;
  const wheel = `<circle r="26" fill="none" stroke="#e2c46a" stroke-width="7"/><path d="M-34 0H34M0 -34V34" stroke="#e2c46a" stroke-width="6" stroke-linecap="round"/>`;

  window.LabFilm.films["arch-cqrs"] = { title: "Fifty thousand people only want to look", cast: { ...T },
    scenes: [
      { name: "The arena", draw: (d) => `<rect width="640" height="400" fill="#2c2a55"/><path d="M0 250H640V400H0Z" fill="#3a3563"/>
          <ellipse cx="320" cy="212" rx="270" ry="104" fill="#6b5a86"/><rect x="50" y="160" width="540" height="56" fill="#6b5a86"/><ellipse cx="320" cy="160" rx="270" ry="66" fill="#9a84ab"/><ellipse cx="320" cy="162" rx="222" ry="46" fill="#3d2f57"/><ellipse cx="320" cy="170" rx="150" ry="28" fill="#ffd98a" fill-opacity=".75"/>
          <g fill="#ffd98a">${Array.from({ length: 13 }, (_, k) => `<rect x="${70 + k * 40}" y="${226 + Math.round(34 * Math.sin((k / 12) * Math.PI))}" width="15" height="24" rx="7"/>`).join("")}</g>
          ${Array.from({ length: 13 }, (_, k) => fan(30 + k * 48, 338 + (k % 3) * 8, k)).join("")}${Array.from({ length: 12 }, (_, k) => fan(52 + k * 49, 374 + (k % 2) * 8, k + 3, 1.1)).join("")}${rain}
          ${d.num("n", 320, 72, "50,000", "times a minute", { c: "" })}${d.bubble("q", 505, 118, "Seats left?", { fill: "#fff1cf" }).replace('class="h"', 'class=""')}`,
        lines: [{ say: "Fifty thousand times a minute, somebody asks: are there seats left?", cap: "50,000 times a minute, somebody asks: are there seats left?", gap: 0.8 }] },
      { name: "Three minutes after ten", auto: false, draw: (d) => `${room(d)}
          ${d.g("clock", 320, 70, `${d.clockFace(0, 0, 38, "#7a4b2a", 0).replace('class="hands"', 'class="nohands" transform="rotate(18)"')}${d.text(0, 68, "10:03", { size: 24, w: 800 })}`, { c: "h" })}
          ${d.who("rajendra", 76, 262, 1.15)}${d.who("milind", 564, 262, 1.15)}${d.table()}
          ${d.laptop("s1", 200, 290, `${d.g("flat", 0, 0, `<path d="M-84 40L-58 -30H84" stroke="#ff9f7a" stroke-width="6" fill="none" stroke-linejoin="round"/>${d.text(20, 14, "100%", { size: 34, w: 800, fill: "#fff" })}`, { c: "h" })}`, { s: 0.8 })}
          ${d.laptop("s2", 440, 290, `${d.g("mails", 0, 0, `<g stroke="#8fc1ff" stroke-width="5" stroke-linecap="round">${[-44, -28, -12, 4, 20, 36].map((y) => `<path d="M-84 ${y}h${60 + ((y + 44) % 50)}M30 ${y}h54"/>`).join("")}</g>`, { c: "h" })}`, { s: 0.8 })}
          ${d.g("oops", 440, 284, `<rect x="-112" y="-22" width="224" height="42" rx="9" fill="#fffdf6" stroke="#0003"/>${d.text(0, 6, "Something went wrong", { size: 18, w: 700 })}`, { c: "h" })}
          ${d.g("box", 320, 350, `<rect x="-24" y="-48" width="48" height="48" rx="6" fill="#46586a"/>${[0, 1, 2].map((k) => `<rect data-id="f${k}" class="h" x="-19" y="${-17 - k * 13}" width="38" height="12" rx="2" fill="#ffb13d"/>`).join("")}<path d="M-14 -36h28M-14 -24h28M-14 -12h28" stroke="#2c3947" stroke-width="3"/>`, { c: "h" })}
          ${d.sign("four", 320, 182, "4 minutes", { size: 24 })}`,
        lines: [
          { say: "At ten, the ticket sale opens. Three minutes later, Suresh's room is very quiet.", do: (s) => { s.show("clock"); s.cam(); } },
          { by: "rajendra", say: "The database is at a hundred percent. It doesn't come down.", cap: "The database is at 100%. It doesn't come down.", do: (s) => { s.show("flat"); s.cam(260, 182, 1.15); } },
          { by: "milind", say: "Listen. It took my money, and then said something went wrong.", cap: "Listen. “It took my money, and then said something went wrong.”", gap: 0.7, do: (s) => { s.show("mails", "oops"); s.cam(380, 182, 1.15); } },
          { by: "rajendra", say: "I'll give it a bigger machine.", do: (s) => { s.hide("oops"); s.cam(260, 182, 1.15); s.show("box"); s.move("box", 0, -14, 1.4); } },
          { say: "That helps for four minutes. Then it's full again.", cap: "That helps for 4 minutes. Then it's full again.", gap: 0.8, do: (s) => { s.cam(320, 200, 1.1); s.show("f0", "f1", "f2", "four"); } },
        ] },
      { name: "The puzzle", draw: (d) => { const P = []; [[74, 7], [110, 10], [146, 13]].forEach(([r, n]) => { for (let k = 0; k < n; k++) { const a = Math.PI * (0.06 + (k / (n - 1)) * 0.88); P.push([200 - Math.cos(a) * r, 90 + Math.sin(a) * r]); } });
          return `<rect width="640" height="400" fill="#e9dcd6"/><path d="M0 330H640V400H0Z" fill="#cfae9f"/><ellipse cx="200" cy="90" rx="46" ry="28" fill="#7d5a94"/>${d.text(200, 96, "Stage", { size: 17, w: 800, fill: "#fff" })}
          ${P.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="10" fill="#4f9a6a"/>${k % 2 ? `<circle data-id="o${(k - 1) / 2}" class="h" cx="${x}" cy="${y}" r="10" fill="#e8a33d"/>` : ""}`).join("")}
          ${d.sign("twice", 200, 288, "Sold twice: 0", { size: 26 })}
          <rect x="388" y="132" width="200" height="110" rx="16" fill="none" stroke="#8a6a5a" stroke-width="3" stroke-dasharray="9 9"/>${d.text(488, 200, "?", { size: 46, w: 800, fill: "#8a6a5a", id: "qm" })}
          ${d.num("nine", 488, 188, "9 seconds", "to save one order")}`; },
        lines: [
          { say: "No seat is sold twice. Taking a seat is still quick.", do: (s) => { s.show("twice", ...Array.from({ length: 15 }, (_, k) => "o" + k)); } },
          { say: "But saving a paid order takes nine seconds. So what keeps the database so busy?", cap: "But saving a paid order takes 9 seconds. So what keeps the database so busy?", gap: 0.9, do: (s) => { s.hide("twice", "qm"); s.show("nine"); s.cam(340, 200, 1.06); } },
        ] },
      { name: "How the site works", draw: (d) => `${d.grid()}${paths(d, "h")}
          ${d.phone("ph", 104, 286, `${d.text(0, -8, "Seats", { size: 20, w: 800 })}${d.text(0, 18, "left?", { size: 20, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "Some fans buy. Their paid orders go into the database.", do: (s) => { s.show("fans", "w1", "book", "w2", "db"); s.send([[104, 130], [320, 130], [536, 130]], { t: "order", fill: "#c9f2d6", wait: 900, ms: 1200 }); } },
          { say: "Most fans only look. How many seats are left? They ask the same database.", gap: 0.7, do: (s) => { s.show("ph"); [0, 700, 1400].forEach((w) => s.send([[104, 130], [320, 130], [536, 130]], { t: "seats left?", fill: "#ffd54a", wait: w })); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(room(d, `<rect x="126" y="14" width="346" height="100" rx="8" fill="#fffdf9" stroke="#8a6a5a" stroke-width="6"/>${d.g("q", 300, 72, d.text(0, 0, "How many seats are left?", { size: 23, w: 700 }), { c: "h" })}${["Look", "Buy"].map((t, k) => d.g("b" + k, 214 + k * 170, 64, `<rect x="-62" y="-32" width="124" height="64" rx="8" fill="none" stroke="#3b6ea5" stroke-width="4"/>${d.text(0, 8, t, { size: 24, w: 800 })}`, { c: "h" })).join("")}`), ["ganesh", "pournima", "milind", "sudhir"],
          { extra: `${d.g("huge", 320, 340, `<rect x="-33" y="-232" width="66" height="232" rx="9" fill="#46586a"/><g stroke="#2c3947" stroke-width="5">${Array.from({ length: 8 }, (_, k) => `<path d="M-23 ${-212 + k * 26}h46"/>`).join("")}</g><circle cx="19" cy="-12" r="5" fill="#7df0a8"/>`, { c: "h" })}${d.g("cal", 320, 340, `<rect x="-54" y="-40" width="108" height="78" rx="8" fill="#fffdf6"/><rect x="-54" y="-40" width="108" height="20" rx="8" fill="#c2572b"/>${d.text(0, 17, "6 weeks", { size: 22, w: 800 })}`, { c: "h" })}` }),
        lines: [
          { by: "ganesh", say: "I wrote that question for the seats. Was it wrong?", gap: 0.6, do: (s) => { s.show("q"); s.cam(300, 200, 1.06); } },
          { by: "sudhir", say: "It was right, for a few hundred views an hour. Nobody told it about today.", gap: 0.8, do: (s) => s.cam(340, 200, 1.06) },
          { by: "pournima", say: "Why don't we just buy a much bigger database?", do: (s) => { s.cam(); s.show("huge"); } },
          { by: "milind", say: "The next sale is in six weeks. Can we do something by then?", cap: "The next sale is in 6 weeks. Can we do something by then?", do: (s) => { s.hide("huge"); s.show("cal"); s.cam(320, 240, 1.12); } },
          { by: "sudhir", say: "First a question. Does looking need the same care as buying?", gap: 0.9, do: (s) => { s.hide("cal", "q"); s.show("b0", "b1"); s.cam(320, 180, 1.06); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 3, "It stopped at 10:03. The next sale: in 6 weeks"),
        lines: [
          { say: "Now you. The next crowd will be bigger. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Buy a very big database for all sales" },
            { l: "B", t: "Give every page its own copy of the data, right now" },
            { l: "C", t: "Separate looking from buying, first in the code, then with a copy for the busy page" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "It gives you a few more minutes. And you pay for it all month, even on a quiet Tuesday. C is better: give looking its own path.",
            B: "Then you look after many copies, also for pages that nobody visits. C is better: split only the busy page.",
            C: "Good choice! The small step helps this week. The copy is ready before the next sale." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#d9cbd6"/><path d="M0 320H640V400H0Z" fill="#a98f8a"/>
          ${d.g("vault", 462, 190, vault(d, `<rect x="-52" y="52" width="104" height="10" rx="3" fill="#8a5a35"/><path d="M-40 62v34M40 62v34" stroke="#8a5a35" stroke-width="7"/><path d="M-50 30Q-25 18 0 30Q25 18 50 30V52Q25 42 0 52Q-25 42 -50 52Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/>${d.text(0, 18, "Orders", { size: 18, w: 800, fill: "#fff" })}`))}
          <ellipse cx="594" cy="190" rx="38" ry="130" fill="#7d8898" stroke="#5d6776" stroke-width="8"/>
          ${[36, 90, 144, 252, 306, 356].map((x, k) => fan(x, 292, k, 1.35)).join("")}
          ${d.g("buyer", 198, 292, `${fan(0, 0, 3, 1.35)}<g transform="translate(20 4) rotate(8)"><rect x="-4" y="-2" width="52" height="30" rx="4" fill="#fffdf6" stroke="#0003"/>${d.text(22, 19, "Paid", { size: 17, w: 800, fill: "#2f7d57" })}</g>`)}
          ${[[70, 214], [200, 176], [330, 214]].map(([x, y], k) => d.bubble("a" + k, x, y, "Seats left?", { fill: "#fff1cf" })).join("")}
          ${d.g("count", 462, 126, `<rect x="-88" y="-24" width="176" height="44" rx="8" fill="#0f1d30"/>${d.text(0, 7, "20,000 seats", { size: 22, w: 800, fill: "#7df0a8" })}`, { c: "h" })}
          ${d.sign("paper", 572, 92, ["Seats", "left?"], { fill: "#fff1cf", size: 20 })}
          ${d.who("sudhir", 92, 340, 1, { c: "h" })}
          ${d.rule("Looking must be fast.", "Buying must be correct.")}`,
        lines: [
          { say: "Here's the queue. Nearly everybody only wants to look.", do: (s) => { s.cam(280, 240, 1.15); s.show("a0", "a1", "a2"); } },
          { say: "Each time, the database counts twenty thousand seats again.", cap: "Each time, the database counts 20,000 seats again.", do: (s) => { s.hide("a0", "a1", "a2"); s.cam(462, 165, 1.75); s.show("count"); s.on("count", "hop"); } },
          { say: "And the one who has paid must wait behind them.", gap: 0.8, do: (s) => { s.off("count", "hop"); s.cam(220, 290, 1.7); } },
          { by: "sudhir", say: "We use a bank vault as a noticeboard.", gap: 0.9, do: (s) => { s.cam(); s.hide("count"); s.show("sudhir", "paper"); } },
          { say: "Looking must be fast. Buying must be correct.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}${d.wire("w3", 104, 158, 244, 262, "h")}${d.wire("w4", 320, 158, 320, 242, "h")}${paths(d, "")}
          ${d.node("nb", 320, 272, "Noticeboard", { icon: "📌", w: 172, fill: "#ffd54a", c: "h" })}
          ${d.sign("late", 320, 350, "1 or 2 seconds late", { size: 22 })}
          ${d.g("tick", 536, 242, `<circle r="24" fill="#35c46a"/><path d="M-11 0L-3 9L12 -8" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, { c: "h" })}
          ${d.then("Before: 9 seconds", "Now: 0.35 seconds", 356)}`,
        lines: [
          { say: "Now there are two paths. Buying goes to the database, as before.", do: (s) => s.send([[104, 130], [320, 130], [536, 130]], { t: "order", fill: "#c9f2d6", wait: 900, ms: 1300 }) },
          { say: "Looking goes to a noticeboard with the answer ready.", do: (s) => { s.show("w3", "nb"); [800, 1250, 1700, 2150, 2600].forEach((w) => s.send([[104, 130], [320, 272]], { t: "seats left?", wait: w, ms: 700 })); } },
          { say: "When a seat changes, the board gets the news.", do: (s) => { s.show("w4"); s.send([[320, 130], [320, 272]], { t: "seat taken", fill: "#ffc1b8", wait: 800, ms: 1400 }); } },
          { say: "At the next sale, more people came. Nine seconds became a third of a second.", cap: "At the next sale, more people came. 9 seconds became 0.35 seconds.", gap: 0.8, do: (s) => s.show("before", "after") },
          { say: "The price: the board is a second or two late. So before you buy, the real data is checked again.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("late"); s.on("nb", "hot"); s.send([[104, 130], [320, 130], [536, 130]], { t: "Buy", fill: "#c9f2d6", wait: 2500 }); s.show("tick"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("When to use it", ["Many look, few change:", "two paths."], "But only for the busy pages.", "Looking fast. Buying correct.", `
          <g transform="translate(70 252) scale(.48)">${vault(d, `<ellipse cx="132" cy="0" rx="38" ry="124" fill="#7d8898" stroke="#5d6776" stroke-width="8"/>`)}</g>
          ${d.g("shut", 70, 252, `<circle r="55" fill="#7d8898" stroke="#5d6776" stroke-width="5"/><g transform="scale(.8)">${wheel}</g>`, { c: "h" })}
          ${d.g("umb", 112, 290, `<path d="M-22 -30Q4 -58 30 -30Z" fill="#2a6f97" transform="rotate(28)"/><path d="M-6 -30L2 28q2 8 -8 6" stroke="#46586a" stroke-width="3" fill="none"/>`, { c: "h" })}
          <path d="M60 160v60M150 160v160" stroke="#8a5a35" stroke-width="9"/><rect x="30" y="80" width="150" height="104" rx="8" fill="#a8743f"/><rect x="40" y="90" width="130" height="84" rx="4" fill="#fffdf6"/><ellipse cx="105" cy="134" rx="48" ry="26" fill="#9a84ab"/><ellipse cx="105" cy="128" rx="48" ry="17" fill="#c9b6d6"/><ellipse cx="105" cy="130" rx="28" ry="8" fill="#ffd98a"/>`),
        lines: [
          { by: "sudhir", say: "Do many look, and few change something? Then give each its own path.", do: (s) => s.show("l1") },
          { by: "pournima", say: "But only for the busy pages.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { say: "And the vault? It's a vault again.", gap: 0.9, do: (s) => { s.show("shut", "umb"); } },
          { say: "On the page, the noticeboard stops for five minutes. And the people who buy don't even notice.", do: (s) => s.cam() },
        ] },
    ] };
})();
