/* The interview film fin-interview-tier3-q54: three zeros too many */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${d.table()}${d.cups(276, 350)}${extra}`;
  const sweet = (x, y, r = 17) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f2bb3f"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.35}" fill="#ffe08a"/>`;
  const heap = (() => { let o = ""; for (let r = 0; r < 9; r++) for (let k = 0; k < 10 - r; k++) o += sweet(k * 30 + r * 15 - 135, -r * 26); return o; })();
  const mountain = (d, x) => d.g("mt", x, 334, heap, { c: "slow" });
  const shop = (d, man) => `<rect width="640" height="400" fill="#5d4a78"/><path d="M0 230H640V400H0Z" fill="#e39a6a" fill-opacity=".35"/><path d="M0 340H640V400H0Z" fill="#8a6650"/><rect x="262" y="236" width="330" height="106" fill="#f1d9b0"/><path d="M248 238L272 206H582L606 238Z" fill="#b8694a"/><rect x="292" y="258" width="80" height="84" rx="6" fill="#4a2f22"/><rect x="298" y="264" width="68" height="78" fill="#ffd98a"/>${man}<rect x="420" y="296" width="156" height="46" rx="4" fill="#96643c"/><rect x="414" y="288" width="168" height="12" rx="4" fill="#c48d4c"/>`;
  const sweetbox = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-44 -6H44L38 24H-38Z" fill="#c8555a"/><path d="M-44 -6L-52 -34H36L44 -6Z" fill="#e58a8e"/>${[-27, -9, 9, 27].map((k) => sweet(k, -6, 10)).join("")}</g>`;
  const man = (d, id, x, y, s, c = "") => d.person(id, x, y, { style: "side", hair: "#4a3f38", cloth: "#3f8a7a", skin: "#a96b3d", moustache: "#4a3f38", s, c });
  const lap = (d, id, x, y, inner, s = 1) => d.laptop(id, x, y, inner, { s });
  const papers = (d, pre, xs, y, c = "h") => xs.map((x, k) => d.g(pre + k, x, y, `<rect x="-16" y="-20" width="32" height="40" rx="3" fill="#fffdf6" stroke="#8a5a35" stroke-width="2"/><path d="M-9 -8h18M-9 2h14" stroke="#9fb3c4" stroke-width="3"/>`, { c })).join("");
  const sys = { tr: [1, 2, "Trader"], pr: [2, 2, "Program"], gw: [3, 2, "Gateway"], mk: [4, 2, "Market"] };
  const toggle = (d, id, x) => d.g(id, x, 136, `<rect x="-30" y="-16" width="60" height="32" rx="16" fill="#35c46a"/><circle cx="14" r="12" fill="#fff"/>`, { c: "h" });
  const hand = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-8" y="-4" width="16" height="30" rx="7" fill="#c58a5a"/><rect x="-18" y="18" width="36" height="28" rx="10" fill="#c58a5a"/></g>`;

  window.LabFilm.films["fin-interview-tier3-q54"] = { title: "An order with three zeros too many", cast: { ...T },
    scenes: [
      { name: "The sweets", draw: (d) => `${shop(d, "")}${sweetbox(498, 290, 0.8)}${mountain(d, 30)}${d.title("An order with", "three zeros too many", 44)}`,
        lines: [
          { say: "Somebody orders a thousand sweets. But a million arrive.", gap: 0.8, do: (s) => { s.move("mt", 150, 0); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${d.g("sb", 430, 338, sweetbox(0, 0))}${d.sign("k", 318, 78, "1,000", { size: 30 })}${d.sign("m", 318, 78, "1,000,000", { size: 38, fill: "#ffe9a8" })}`),
        lines: [
          { by: "madhavi", say: "Somebody wanted to buy a thousand shares. The order said one million.", cap: "Somebody wanted to buy 1,000 shares. The order said 1,000,000.", gap: 0.4, do: (s) => { s.show("k"); s.hide("k"); s.show("m"); } },
          { by: "madhavi", say: "How do you make sure that such an order is stopped?", gap: 0.8, do: (s) => { s.hide("m"); s.look("madhavi", 1.25); } },
          { by: "tanay", say: "A million? My box is full with four!", gap: 0.8, do: (s) => { s.cam(450, 270, 1.4); s.on("sb", "hop"); } },
        ] },
      { name: "The trading desk", draw: (d) => `${d.room("#eee3cf", "#cdb592", { sky: "#cfe8f5" })}${d.who("chitralekha", 566, 250, 1.1)}${d.person("yt", 78, 250, { style: "short", cloth: "#5c6f9e", skin: "#c58a5a", s: 1.1 })}${d.g("head", 330, 204, d.person("dh", 0, 0, { style: "old", hair: "#8d8681", cloth: "#7a6a55", skin: "#a96b3d", glasses: true, s: 1.05 }), { c: "h" })}${d.table(312)}${lap(d, "l1", 220, 268, `${d.g("o1", 0, -36, d.text(0, 8, "1,000", { size: 30, w: 800, fill: "#fff" }))}${d.g("sw", 0, 0, `<rect x="-86" y="-17" width="172" height="34" rx="8" fill="#ffd54a"/>${d.text(0, 7, "x Thousands", { size: 19, w: 800 })}`, { c: "h" })}${d.g("o2", 0, 36, `${d.text(0, 8, "= 1,000,000", { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" })}`)}${lap(d, "l2", 438, 278, `<path d="M-90 46H90M-90 -50V46" stroke="#8fa4b8" stroke-width="3"/>${d.g("line", 0, 0, `<path d="M-90 30L-50 28L-20 32L10 26L34 0L56 -16L86 -48" fill="none" stroke="#ffb454" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`, { c: "h" })}`, 0.86)}${papers(d, "p", [150, 196, 242, 288, 334], 362)}${d.num("big", 160, 62, "238,000", "shares, not 1,000")}`,
        lines: [
          { say: "A young trader types a thousand. But the form still counts in thousands.", gap: 0.4, do: (s) => { s.cam(210, 250, 1.3); s.show("sw", "o2"); } },
          { by: "chitralekha", say: "That's our order! And the price is jumping!", gap: 0.4, do: (s) => { s.cam(370, 250, 1.15); s.show("line"); } },
          { say: "A colleague cancels by hand, one small order after the other.", gap: 0.4, do: (s) => { s.cam(); s.show("head", "p0", "p1", "p2", "p3", "p4"); s.hide("p0", "p1", "p2"); s.move("p0", -60, -80); s.move("p1", -20, -100); } },
          { say: "After eleven and a half minutes, they own two hundred and thirty-eight thousand shares.", cap: "After 11.5 minutes, they own 238,000 shares.", gap: 0.8, do: (s) => { s.hide("p3", "p4"); s.show("big"); } },
        ] },
      { name: "The puzzle", draw: (d) => d.system({ tr: [1, 2, "Trader"], pr: [2, 2, "Program", "", { c: "h" }], gw: [3, 2, "Gateway", "", { c: "h" }], mk: [4, 2, "Market", "", { c: "h" }] }, ["tr>pr", "pr>gw", "gw>mk"], `${d.g("ord", 92, 236, `<rect x="-62" y="-20" width="124" height="40" rx="8" fill="#ffd54a"/>${d.text(0, 7, "1,000,000", { size: 20, w: 800 })}`, { c: "h" })}${papers(d, "a", [208, 244, 280], 236)}${papers(d, "b", [512, 548, 584], 236)}${d.g("q", 396, 250, `<circle r="34" fill="#ffd54a"/>${d.text(0, 14, "?", { size: 40, w: 800 })}`, { c: "h" })}`),
        lines: [
          { say: "The trader gives the order to a program. The program cuts it into small orders.", gap: 0.4, do: (s) => { s.show("pr", "ord"); s.go("tr", "pr", { t: "1,000,000" }); s.show("a0", "a1", "a2"); } },
          { say: "They go through a gateway, and out to the market.", gap: 0.4, do: (s) => { s.show("gw", "mk"); s.go("pr", "gw", { t: "order" }); s.go("gw", "mk", { t: "order", wait: 1600 }); s.show("b0", "b1", "b2"); } },
          { say: "Every part did its job. So why did nobody say stop?", gap: 0.8, do: (s) => { s.hide("a0", "a1", "a2", "b0", "b1", "b2", "ord"); s.show("q"); } },
        ] },
      { name: "Rohan thinks", draw: (d) => interview(d, `${d.g("btn", 420, 76, `<rect x="-70" y="-52" width="140" height="100" rx="30" fill="#fff"/><ellipse cy="18" rx="50" ry="14" fill="#8a5a55"/><path d="M-38 16C-38 -36 38 -36 38 16Z" fill="#e07a6e"/>`, { c: "h" })}${d.g("ask", 318, 104, `<rect x="-92" y="-72" width="184" height="142" rx="26" fill="#fff"/>${man(d, "am", -34, 34, 0.7)}<path d="M-55 -23q9 -9 20 -3" stroke="#24140d" stroke-width="3.5" fill="none"/>${d.text(38, 6, "Really?", { size: 24, w: 800 })}`, { c: "h" })}`),
        lines: [
          { by: "tanay", say: "One big red button, and the whole company stops!", gap: 0.4, do: (s) => { s.cam(430, 200, 1.2); s.show("btn"); } },
          { by: "madhavi", say: "And on a busy morning, who dares to press it?", gap: 0.8, do: (s) => { s.hide("btn"); s.look("madhavi", 1.25); } },
          { by: "tanay", say: "Nobody. But at the sweet counter, a man only has to ask: really?", gap: 0.8, do: (s) => { s.cam(390, 200, 1.15); s.show("ask"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 2, "10:02, and it's a busy morning"),
        lines: [
          { say: "Now you. The next wrong order will come one day. What do you build?", gap: 0.8, ask: [
            { l: "A", t: "One big stop button for the whole company" },
            { l: "B", t: "A limit and a stop at every step, from one order to the whole company" },
            { l: "C", t: "A switch inside the trading program, and one click to start again" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "It works. But it stops everybody, so nobody dares to press it. B is better: a limit and a stop at every step.",
            B: "Good choice! A wrong order is rejected at the first step. And you can stop one program, while the others work.",
            C: "If the program goes wrong, its switch can go wrong too. B is better: a limit and a stop at every step." } },
        ] },
      { name: "The cause", draw: (d) => `${shop(d, "")}${mountain(d, 40)}${d.sign("nl", 498, 270, "No limit", { size: 24, fill: "#ffe9a8" })}${d.rule("Stopping must be easy.", "Starting again needs more care.")}`,
        lines: [
          { say: "A hand can always type a wrong number. But here, no step had a limit.", gap: 0.4, do: (s) => { s.move("mt", 215, 0); s.cam(400, 270, 1.25); s.show("nl"); } },
          { say: "Stopping must be easy. Starting again needs more care.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ tr: [1, 1, "Trader"], pr: [2, 1, "Program"], gw: [3, 1, "Gateway"], mk: [4, 1, "Market"] }, ["tr>pr", "pr>gw", "gw>mk"], `${d.who("chitralekha", 56, 322, 0.75)}${d.sign("max", 92, 136, "Max 100,000", { size: 18, fill: "#ffd54a" })}${d.g("ord", 92, 194, `<rect x="-62" y="-19" width="124" height="38" rx="8" fill="#f2a9a0"/>${d.text(0, 7, "1,000,000", { size: 20, w: 800 })}`, { c: "h" })}${toggle(d, "t1", 244)}${toggle(d, "t2", 396)}${toggle(d, "t3", 548)}${d.sign("three", 396, 222, ["Block", "Cancel", "Disconnect"], { size: 19 })}${d.g("ks", 320, 332, `<rect x="-112" y="-30" width="224" height="60" rx="14" fill="#f4f7fb"/>${d.text(-20, 7, "Kill switch", { size: 21, w: 800 })}<circle cx="68" r="16" fill="#35c46a"/><path d="M60 0l6 7l11 -13" stroke="#fff" stroke-width="4" fill="none"/><circle cx="-150" r="20" fill="#ffd54a"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M-150 -26v-9" transform="rotate(${a} -150 0)" stroke="#ffd54a" stroke-width="4" stroke-linecap="round"/>`).join("")}`, { c: "h" })}${d.g("stop", 240, 214, `<rect x="-60" y="-24" width="120" height="44" rx="12" fill="#e8a59a"/>${d.text(0, 6, "Stop", { size: 22, w: 800 })}${hand(0, 24)}`, { c: "h" })}${d.g("start", 450, 214, `<rect x="-76" y="-24" width="152" height="44" rx="12" fill="#b9dba8"/>${d.text(0, 6, "Start", { size: 22, w: 800 })}${hand(-34, 24)}${hand(34, 24)}`, { c: "h" })}${d.g("bef", 250, 226, `<rect x="-106" y="-44" width="212" height="88" rx="14" fill="#fffdf6"/>${d.text(0, -10, "11.5 minutes,", { size: 22, w: 800, fill: "#a03a2a" })}${d.text(0, 22, "by hand", { size: 22, w: 800, fill: "#a03a2a" })}`, { c: "h" })}${d.g("aft", 490, 226, `<rect x="-106" y="-44" width="212" height="88" rx="14" fill="#fffdf6"/>${d.text(0, 8, "Microseconds", { size: 25, w: 800, fill: "#1f7a4a" })}`, { c: "h" })}${d.sign("price", 370, 234, ["The price:", "a false alarm sometimes"], { size: 22, fill: "#ffd54a" })}`),
        lines: [
          { by: "chitralekha", say: "One order may have a hundred thousand shares. A million? Rejected, at once!", cap: "One order may have 100,000 shares. A million? Rejected, at once!", gap: 0.4, do: (s) => { s.show("max", "ord"); s.send([[92, 260], [92, 172]], { t: "1,000,000", stop: true }); } },
          { say: "And every level has a kill switch: no new orders, cancel the open ones, disconnect.", gap: 0.4, do: (s) => { s.hide("ord"); s.show("t1", "t2", "t3", "three"); } },
          { say: "It runs on its own machines, and every morning somebody tests it.", gap: 0.4, do: (s) => { s.show("ks"); } },
          { say: "One person may stop. But two must agree to start again.", gap: 0.4, do: (s) => { s.hide("three"); s.show("stop", "start"); } },
          { say: "Before, stopping took minutes. Now, the first check does it in microseconds.", cap: "Before, stopping took minutes. Now, the first check does it in microseconds.", gap: 0.4, do: (s) => { s.hide("stop", "start"); s.show("bef", "aft"); } },
          { say: "The price: sometimes it's a false alarm, and a few minutes without trading.", gap: 0.4, do: (s) => { s.hide("bef", "aft"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", ["A limit and a stop at every step."], "Easy to stop. Two to start again.", "Ask: really?", `${man(d, "cm", 104, 236, 1.1)}<rect x="30" y="296" width="150" height="50" rx="4" fill="#96643c"/><rect x="22" y="286" width="166" height="14" rx="4" fill="#c48d4c"/>${d.g("brow", 104, 236, `<path d="M-22 -92q9 -7 19 -2" stroke="#24140d" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c: "h" })}${sweetbox(62, 278, 0.6)}${d.g("one", 214, 356, sweet(0, 0, 16), { c: "slow" })}`)}`,
        lines: [
          { by: "tanay", say: "Put a limit and a stop at every step, not only one big button.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "Make it easy to stop, and let two people start again.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { say: "And at the counter, somebody finally asks: a million sweets? Really?", gap: 0.8, do: (s) => { s.show("l3", "brow"); s.move("one", 400, 10); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
