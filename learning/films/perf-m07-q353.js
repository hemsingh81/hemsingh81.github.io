/* The interview film perf-m07-q353: the half-closed shop door */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const tin = (d, id, x, y, open, c = "") => d.g(id, x, y, `${open ? `<path d="M-46 2Q-46 -30 0 -30T46 2Z" fill="#f2b6c6"/><path d="M-46 -6q12 10 23 0t23 0t23 0t23 0" stroke="#fffaf0" stroke-width="7" fill="none" stroke-linecap="round"/><circle cy="-34" r="7" fill="#d2452f"/><path d="M56 -6a20 20 0 0 1 36 0v30h-36z" fill="none"/><ellipse cx="86" cy="20" rx="34" ry="11" fill="#5f8fb0"/>` : `<ellipse cy="-20" rx="52" ry="13" fill="#7fb0cc"/><path d="M-52 -20v18H52v-18" fill="#5f8fb0"/><ellipse cy="-22" rx="14" ry="4" fill="#f1cf6a"/>`}<path d="M-52 0H52V20Q52 34 0 34T-52 20Z" fill="#4a7a9c"/><ellipse cy="0" rx="52" ry="${open ? 10 : 5}" fill="#8fc0da"/>${open ? `<path d="M-42 0Q-42 -30 0 -30T42 0Z" fill="#f2b6c6"/><path d="M-40 -10q10 9 20 0t20 0t20 0t20 0" stroke="#fffaf0" stroke-width="7" fill="none" stroke-linecap="round"/><circle cy="-34" r="7" fill="#d2452f"/>` : ""}`, { c });
  const shopper = (d, id, x, y, col, s = 1, c = "") => d.g(id, x, y, `<path d="M-15 40V-6Q-15 -20 0 -20T15 -6V40Z" fill="${col}"/><circle cy="-33" r="12" fill="#b97a4b"/><path d="M-12 -35Q-10 -49 4 -46Q13 -43 12 -33Q4 -40 -12 -35Z" fill="#2a211d"/><rect x="10" y="-2" width="11" height="18" rx="3" fill="#23282f"/>`, { s, c });
  const C = ["#5c6f9e", "#c96f4a", "#3c8a78", "#8a5a94", "#b08a3a"];
  const door = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-46" y="-166" width="92" height="166" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="8"/><path d="M-46 -166H2V0H-46Z" fill="#96643c"/><circle cx="-8" cy="-80" r="5" fill="#f1cf6a"/></g>`;
  const till = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-38" y="0" width="76" height="66" rx="6" fill="#56657a"/><rect x="-26" y="-30" width="52" height="30" rx="5" fill="#39434f"/><circle cx="24" cy="14" r="5" fill="#7df0a8"/></g>`;
  const shelves = `<g transform="translate(150 60)">${[0, 1].map((r) => `<path d="M0 ${44 + r * 54}H190" stroke="#8a5a35" stroke-width="7"/>${[0, 1, 2, 3, 4, 5].map((k) => `<rect x="${8 + k * 30}" y="${14 + r * 54}" width="22" height="28" rx="4" fill="${["#e7a58c", "#f0c75e", "#b9dba8", "#cfe8ef"][(k + r) % 4]}"/>`).join("")}`).join("")}</g>`;
  const boxes = (row) => ({ sh: [1, row, "Shopper", "", { w: 124 }], fi: [2.5, row, "Filter", "", { w: 116 }], gw: [4, row, "Gateway", "", { w: 124 }], co: [4, row + 1.6, "Checkout", "", { w: 130 }], pa: [2.5, row + 1.6, "Payment", "", { w: 126 }] });
  const wires = ["sh>fi", "fi>gw", "gw>co", "co>pa"];

  window.LabFilm.films["perf-m07-q353"] = { title: "No queue today! How wonderful?", cast: { ...T },
    scenes: [
      { name: "The supermarket", draw: (d) => `${d.room("#eef0e2", "#d3c9b0", { extra: shelves })}${d.person("boss", 318, 232, { style: "side", hair: "#2a211d", moustache: "#2a211d", cloth: "#3f9a68", skin: "#b97a4b", s: 1.15 })}${d.table(300, "#c89a63")}${till(470, 270)}${till(566, 270)}${door(66, 326)}<rect x="116" y="6" width="408" height="100" rx="18" fill="#2a2350"/>${d.title("No queue today!", "How wonderful?", 48)}`,
        lines: [
          { say: "The manager is happy. There's no queue, and every card works. But look at the door.", gap: 0.8 },
        ] },
      { name: "The interview room", draw: (d) => interview(d, `${tin(d, "tc", 462, 322, false)}${tin(d, "to", 462, 322, true, "h")}${d.sign("q", 260, 70, "Orders: 30% too low", { size: 21 })}`),
        lines: [
          { by: "madhavi", say: "It's sale day. Checkout is fast, with nearly no errors. But orders are thirty percent too low. Why?", cap: "It's sale day. Checkout is fast, with nearly no errors. But orders are 30% too low. Why?", gap: 0.8, do: (s) => { s.cam(270, 200, 1.14); s.show("q"); } },
          { by: "tanay", say: "May I offer cake first? I baked it myself. Zero complaints so far!", gap: 0.4, do: (s) => { s.hide("q", "tc"); s.show("to"); s.cam(400, 240, 1.2); } },
          { by: "madhavi", say: "And how many people have tried it?", gap: 0.8, do: (s) => { s.cam(330, 250, 1.25); } },
          { by: "tanay", say: "Also zero.", gap: 0.4, do: (s) => { s.cam(); s.hide("to"); s.show("tc"); s.on("tc", "hop"); } },
        ] },
      { name: "The sale", draw: (d) => `${d.room("#e8e2d6", "#c6b69c", { sky: "" })}${[0, 1].map((k) => `<g transform="translate(${30 + k * 92} ${44 + k * 26}) rotate(${k ? 5 : -5})"><rect width="80" height="104" rx="6" fill="${k ? "#f0c75e" : "#e7a58c"}"/>${d.text(40, 46, "SALE", { size: 24, w: 800 })}<path d="M16 66h48M22 82h36" stroke="#22303c" stroke-width="5" stroke-linecap="round"/></g>`).join("")}<rect x="366" y="40" width="244" height="170" rx="12" fill="#39434f"/><rect x="376" y="50" width="224" height="150" rx="6" fill="#20303f"/>${d.g("er", 488, 96, `<circle cx="-92" cy="-6" r="9" fill="#35c46a"/>${d.text(10, 0, "Errors 0.1%", { size: 23, w: 800, fill: "#fff" })}`, { c: "h" })}${d.g("sp", 488, 154, `<circle cx="-92" cy="-6" r="9" fill="#35c46a"/>${d.text(10, 0, "Speed 350 ms", { size: 23, w: 800, fill: "#fff" })}`, { c: "h" })}${d.who("chitralekha", 260, 254, 1.2)}${d.table(316)}${d.sign("open", 490, 270, "Are we open?", { size: 24 })}`,
        lines: [
          { say: "Chitralekha watches the sale. Errors: one in a thousand. Speed: good. Everything is green.", cap: "Chitralekha watches the sale. Errors: 1 in 1,000. Speed: good. Everything is green.", gap: 0.4, do: (s) => { s.show("er", "sp"); } },
          { by: "chitralekha", say: "All green, and no alarm. But the warehouse asks if we forgot to open.", gap: 0.4, do: (s) => { s.show("open"); s.cam(360, 220, 1.04); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system(boxes(1.4), wires, `${d.lamp("green", 548, 280, true, 14)}${d.g("qm", 168, 128, d.text(0, 0, "?", { size: 52, w: 800, fill: "#ffd54a" }), { c: "h" })}`),
        lines: [
          { say: "An order has a long way. First a filter stops bad visitors. Then comes the gateway.", gap: 0.4, do: (s) => { s.go("sh", "fi", { t: "order" }); s.go("fi", "gw", { t: "order", wait: 1600 }); } },
          { say: "Then checkout, and then payment. The green lamps look only at checkout.", gap: 0.4, do: (s) => { s.go("co", "pa", { t: "order" }); s.on("co", "hot"); } },
          { say: "Checkout does everything right. So where are the missing orders?", gap: 0.8, do: (s) => { s.off("co", "hot"); s.show("qm"); s.move("qm", 300, 0); } },
        ] },
      { name: "Back in the room", draw: (d) => interview(d, `${tin(d, "tc", 462, 322, false)}${d.g("sale", 320, 60, `<rect x="-150" y="-56" width="300" height="112" rx="20" fill="#fff"/><rect x="40" y="-40" width="70" height="80" rx="6" fill="#e7a58c"/>${d.text(75, 8, "SALE", { size: 22, w: 800 })}`, { c: "h" })}${shopper(d, "walk", 220, 70, C[0], 0.9, "h")}${d.g("out", 320, 60, `<rect x="-150" y="-56" width="300" height="112" rx="20" fill="#fff"/><g transform="translate(-96 48) scale(.55)">${door(0, 0)}</g>${[0, 1, 2, 3].map((k) => `<g transform="translate(${-30 + k * 40} 18) scale(.75)"><path d="M-15 40V-6Q-15 -20 0 -20T15 -6V40Z" fill="${C[k]}"/><circle cy="-33" r="12" fill="#b97a4b"/></g>`).join("")}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "Maybe people just don't like the sale?", gap: 0.8, do: (s) => { s.show("sale", "walk"); s.move("walk", 110, 0); } },
          { by: "madhavi", say: "Maybe. Who counts the people who never reach the checkout?", gap: 0.8, do: (s) => { s.hide("sale", "walk"); s.show("out"); } },
          { by: "tanay", say: "Nobody! The checkout knows only its own guests. Like my cake.", gap: 0.4, do: (s) => { s.hide("out"); s.look("tanay", 1.3); s.on("tc", "hop"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 15, "11:15, and the sale is running"),
        lines: [
          { say: "Now you. Checkout is green, and three in ten orders are missing. What do you do?", gap: 0.8, ask: [
            { l: "A", t: "Add more servers, so that checkout gets even faster" },
            { l: "B", t: "Set a stricter alarm for errors in checkout" },
            { l: "C", t: "Count the orders at every step, and compare with last week" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The shoppers who arrive are already happy. The others still don't arrive. C is better: count at every step.",
            B: "That finds a few failed orders. A request that never came isn't an error there. C is better: count at every step.",
            C: "Good choice! At one step, the number suddenly drops. That's where the door is half closed." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#cfe3ee"/><rect x="0" y="60" width="640" height="220" fill="#e7d3b4"/><rect x="0" y="60" width="640" height="34" fill="#3f9a68"/>${d.text(320, 84, "SUPERMARKET", { size: 22, w: 800, fill: "#fff" })}<path d="M0 280H640V400H0Z" fill="#a9a6a0"/>${door(320, 280)}${[0, 1, 2, 3, 4].map((k) => shopper(d, "s" + k, 40 + k * 46, 318 + (k % 2) * 14, C[k])).join("")}${d.g("rope", 320, 236, `<path d="M-70 -14Q0 26 70 -14" stroke="#c0392b" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-70 -20V44M70 -20V44" stroke="#8a6a3a" stroke-width="9" stroke-linecap="round"/>`)}${d.sign("blk", 320, 348, "One mobile network: blocked", { size: 20, fill: "#ffd54a" })}${d.g("cmp", 0, 0, `<rect x="90" y="132" width="460" height="210" rx="18" fill="#152a40"/>${d.text(120, 170, "Missing: 3,000", { size: 22, w: 800, a: "start", fill: "#fff" })}<rect x="120" y="184" width="400" height="40" rx="10" fill="#ff8f8f"/>${d.text(120, 270, "Errors we see: 7", { size: 22, w: 800, a: "start", fill: "#ffd54a" })}<rect x="120" y="284" width="5" height="40" rx="2" fill="#ffd54a"/>`, { c: "h" })}${d.rule("Errors count only the people who came.", "Count also the people who should come.").replace(/font-size="30"/g, 'font-size="27"')}`,
        lines: [
          { say: "Here's the door. A rule in the filter blocked all shoppers of one mobile network.", gap: 0.4, do: (s) => { s.on("rope", "shake"); s.show("blk"); } },
          { say: "Say we expect ten thousand orders a minute. Three thousand are missing, but we see only seven errors.", cap: "Say we expect 10,000 orders a minute. 3,000 are missing, but we see only 7 errors.", gap: 0.4, do: (s) => { s.off("rope", "shake"); s.hide("blk"); s.show("cmp"); } },
          { say: "Errors count only the people who came. Count also the people who should come.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(1), wires, `${d.who("chitralekha", 70, 290, 0.9)}${d.g("block", 244, 112, `<rect x="-42" y="-11" width="84" height="22" rx="6" fill="#e5484d"/>${d.text(0, 6, "Blocked", { size: 16, w: 800, fill: "#fff" })}`)}${[["n1", 92, 120], ["n2", 244, 120], ["n3", 548, 120], ["n4", 548, 261], ["n5", 244, 261]].map(([id, x, y]) => d.g(id, x, y, `<rect x="-30" y="-13" width="60" height="26" rx="7" fill="#0f1d30"/>${d.text(0, 6, "10,000", { size: 16, w: 800, fill: "#a9ecc4" })}`, { c: "h" })).join("")}${d.sign("plan", 370, 352, "Real orders / Planned orders", { size: 21, fill: "#ffd54a" })}${d.then("Before: no alarm", "Now: below 80%, 10 minutes", 356)}${d.g("night", 262, 344, `<path d="M-52 40H52V54H-52Z" fill="#a8743f"/><g transform="translate(0 0)"><path d="M-30 40V4Q-30 -14 0 -14T30 4V40Z" fill="#c96f4a"/><circle cy="-32" r="20" fill="#a9713f"/><path d="M-21 -40Q-8 -72 30 -54Q42 -46 44 -30Q30 -48 20 -42Z" fill="#5a6fa8"/><circle cx="45" cy="-28" r="7" fill="#fff"/><path d="M-12 -32q5 4 10 0M4 -32q5 4 10 0" stroke="#2a211d" stroke-width="2.5" fill="none"/><rect x="24" y="-2" width="20" height="34" rx="4" fill="#23282f"/></g>`, { c: "h" })}${d.sign("false", 460, 362, "The price: false alarms", { size: 20, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "I take the rule away. Good morning, dear shoppers!", gap: 0.4, do: (s) => { s.hide("block"); s.go("sh", "fi", { t: "order" }); s.go("fi", "gw", { t: "order", wait: 1400 }); s.go("gw", "co", { t: "order", wait: 2800 }); s.go("co", "pa", { t: "order", wait: 4200 }); } },
          { by: "chitralekha", say: "Now we count at every step, and compare orders with the plan.", gap: 0.4, do: (s) => { s.show("n1", "n2", "n3", "n4", "n5", "plan"); } },
          { say: "Before, no alarm came. Now it rings after ten minutes below eighty percent of the plan.", cap: "Before, no alarm came. Now it rings after 10 minutes below 80% of the plan.", gap: 0.4, do: (s) => { s.hide("plan", "chitralekha"); s.show("before", "after"); } },
          { say: "The price: if the plan is wrong, somebody wakes up for nothing.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("chitralekha", "night", "false"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["Green lamps say nothing about", "people who never arrive."], "So compare the orders with what you expect.", "Count at every step.", `${d.who("tanay", 100, 250, 1.1)}${d.table(318)}${tin(d, "lt", 100, 348, false)}`))}${d.g("back", 0, 0, interview(d, `${tin(d, "bt", 462, 322, true)}${d.g("slice", 420, 320, `<path d="M-22 10L22 -4V14L-22 24Z" fill="#f2b6c6"/><path d="M-22 10L22 -4L8 -12Z" fill="#fffaf0"/>`, { c: "h" })}`), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "Green lamps say nothing about people who never arrive.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So compare the orders with what you expect.", gap: 0.4, do: (s) => { s.show("l2", "l3"); } },
          { by: "madhavi", say: "Then let me correct your numbers. One guest, and no complaints.", gap: 0.8, do: (s) => { s.hide("les"); s.show("back", "slice"); s.cam(300, 230, 1.12); s.move("slice", -195, -8); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); s.on("tanay", "hop"); } },
        ] },
    ] };
})();
