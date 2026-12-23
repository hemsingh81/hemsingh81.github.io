/* One interview question as a film: performance, module 4, question 197: the bell that nobody hears */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const room = (d, extra = "", behind = "", front = "") => `${d.room("#e8e4ee", "#bcaec6")}
      <path d="M520 122h30l-4 -26h-22z" fill="#b9683f"/><path d="M535 98C520 92 514 76 520 68C532 72 536 84 535 98C536 80 546 66 558 68C560 84 548 94 535 98Z" fill="#5f9060"/>
      ${behind}${d.who("madhavi", 150, 262, 1.3)}${d.who("tanay", 490, 262, 1.3)}${extra}${d.table()}${d.cups(208, 410)}${front}`;
  const bellShape = `<path d="M-6 -30h12v8h-12z" fill="#8a5a22"/><path d="M-26 14C-20 6 -20 -24 0 -24C20 -24 20 6 26 14Z" fill="#d9a43b"/><path d="M-28 13h56v7h-56z" rx="3" fill="#b9832a"/><circle cy="26" r="6" fill="#8a5a22"/><path d="M-10 -14C-13 -4 -13 4 -15 9" stroke="#fff5" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const bell = (d, id, x, y, s = 1) => d.g(id, x, y, bellShape, { s });
  // Tanay's small school bell looks out of his shirt pocket
  const pocket = (d) => `${bell(d, "pbell", 522, 289, 0.62)}<path d="M502 298h40v28h-40z" fill="#2f6f60"/><path d="M502 298h40" stroke="#fff6" stroke-width="3"/>`;
  const stairs = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 150V125H34V100H68V75H102V50H136V25H170V0H200V150Z" fill="#a9754a"/><path d="M0 125H34M34 100H68M68 75H102M102 50H136M136 25H170M170 0H200" stroke="#e8c79b" stroke-width="5"/><path d="M6 92L176 -34" stroke="#6d4a30" stroke-width="6" stroke-linecap="round"/></g>`;
  const corridor = () => `<rect width="640" height="400" fill="#f1dfbe"/><path d="M0 300H640V400H0Z" fill="#c9a57a"/><path d="M0 300H640" stroke="#a9845c" stroke-width="4"/>
      ${[36, 150, 264].map((x) => `<path d="M${x} 236V132Q${x + 34} 96 ${x + 68} 132V236Z" fill="#cfe6f2" stroke="#8a5a35" stroke-width="7"/><path d="M${x + 34} 116V236M${x} 176h68" stroke="#8a5a35" stroke-width="4"/>`).join("")}
      <path d="M40 300L120 400H220L104 300ZM160 300L260 400H340L224 300Z" fill="#fff3c455"/>`;
  const pupil = (col, n = "") => `<circle cy="-30" r="11" fill="#b97a4b"/><path d="M-11 -33C-10 -46 10 -46 11 -33Z" fill="#2a211d"/><path d="M-15 16C-15 -10 -8 -18 0 -18C8 -18 15 -10 15 16Z" fill="${col}"/><path d="M-6 16v12M6 16v12" stroke="#3b2a20" stroke-width="4"/>`;
  const kid = (d, id, x, y, col, n = "", c = "slow") => d.g(id, x, y, pupil(col) + (n ? d.text(0, 6, n, { size: 20, w: 800, fill: "#fff" }) : ""), { c });
  const broom = (d, id, x, y, c = "h") => d.g(id, x, y, `<path d="M16 -40L-2 4" stroke="#8a5a35" stroke-width="7" stroke-linecap="round"/><path d="M-10 0L8 8L4 34Q-12 36 -26 26Z" fill="#e3b453"/><path d="M-16 14l-6 14M-6 16l-6 17M2 18l-2 16" stroke="#a97a2a" stroke-width="2.5"/>`, { c });
  const book = (d, id, x, y, s = 1, c = "h") => d.g(id, x, y, `<path d="M-26 -18Q-13 -24 0 -18V20Q-13 14 -26 20ZM0 -18Q13 -24 26 -18V20Q13 14 0 20Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="3"/><path d="M-19 -6h12M-19 3h12M7 -6h12M7 3h12" stroke="#a08a70" stroke-width="2.5"/>`, { c, s });
  const house = (x, y, c) => `<path d="M${x} ${y}l14 -13l14 13v18h-28z" fill="${c}"/><path d="M${x + 10} ${y + 18}v-10h8v10z" fill="#fff"/>`;
  const hills = (n) => { const w = 520 / n; return `M60 0` + Array.from({ length: n }, (_, k) => `H${60 + w * k + w / 2 - 9}l9 -30l9 30`).join("") + "H580"; };
  const svc = (d, x, y, c = "h") => [["s1", 244, "Service 1", "#c9f2d6"], ["s2", 396, "Service 2", "#ffe3a8"], ["s3", 548, "Service 3", "#e4d4f7"]].map(([id, px, l, f]) => d.node(id, px, y, l, { fill: f, w: 126, c })).join("");

  window.LabFilm.films["perf-m04-q197"] = { title: "The bell that nobody hears", cast: { ...T },
    scenes: [
      { name: "The bell", draw: (d) => `${corridor()}${stairs(420, 150)}
          <path d="M330 78h44" stroke="#6d4a30" stroke-width="8" stroke-linecap="round"/><g transform="translate(360 78)"><g><animateTransform attributeName="transform" type="rotate" values="9;-9;9" dur="3s" repeatCount="indefinite"/><g transform="translate(0 46) scale(1.5)">${bellShape}</g></g></g>
          <rect x="0" y="0" width="640" height="400" fill="#ffd98a" opacity=".12"/>
          ${d.g("t", 232, 340, `<rect x="-200" y="-34" width="400" height="84" rx="14" fill="#fffdf6ee"/>${d.text(0, 0, "The bell", { size: 34, w: 800, id: "t1" })}${d.text(0, 36, "that nobody hears", { size: 30, w: 800, fill: "#a4571f" })}`)}`,
        lines: [
          { say: "Once a minute, a bell rings in this story. But nobody hears it.", gap: 0.8 },
        ] },
      { name: "The question", draw: (d) => room(d, pocket(d), "", `${d.sign("q", 320, 90, ["Once a minute:", "slow payments"], { size: 24 })}${d.bubble("ding", 590, 232, "ding", { fill: "#fff1cf" })}`),
        lines: [
          { say: "Tanay has an interview today. In his pocket is a small bell from his mother's school.", gap: 0.4 },
          { by: "madhavi", say: "Once a minute, some payments get slow, in all services together. How do you find the reason?", gap: 0.8, do: (s) => { s.show("q"); s.look("madhavi", 1.15); } },
          { by: "tanay", say: "Once a minute? Sorry, that was me.", gap: 0.8, do: (s) => { s.hide("q"); s.look("tanay", 1.3); s.on("pbell", "shake"); s.show("ding"); } },
        ] },
      { name: "Every sixty seconds", draw: (d) => `${d.room("#f3dcc0", "#c99f7a", { sky: "" })}
          <rect x="300" y="24" width="96" height="86" rx="6" fill="#f2a65e" stroke="#7a4b2a" stroke-width="7"/><path d="M348 24v86M300 67h96" stroke="#7a4b2a" stroke-width="4"/>
          ${d.who("chitralekha", 100, 262, 1.2)}
          <rect x="424" y="66" width="200" height="270" fill="#b9683f"/><rect x="436" y="102" width="176" height="234" fill="#f7e6c8"/><path d="M416 66H632L620 102H428Z" fill="#d9695a"/><path d="M460 66l-6 36M504 66l-3 36M548 66v36M592 66l3 36" stroke="#fff6" stroke-width="12"/>
          ${d.person("cust", 540, 262, { style: "side", hair: "#332a26", cloth: "#5c6f9e", skin: "#94592f", moustache: "#332a26", s: 1.1 })}
          <path d="M0 326H640V400H0Z" fill="#a8743f"/><path d="M0 326H640" stroke="#fff5" stroke-width="6"/>
          ${d.laptop("lap", 268, 252, `<path d="M-90 26H-60l8 -34l8 34H-6l8 -34l8 34H48l8 -34l8 34H90" stroke="#7df0a8" stroke-width="4" fill="none"/>${d.text(0, -28, "1.5 s", { size: 24, w: 800, fill: "#ffd54a", id: "val" })}`, { s: 0.9 })}
          ${d.g("ph", 462, 284, `<rect x="-30" y="-48" width="60" height="96" rx="10" fill="#23282f"/><rect x="-24" y="-40" width="48" height="80" rx="4" fill="#eef4fa"/><g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.4s" repeatCount="indefinite"/><path d="M0 -14A14 14 0 1 1 -14 0" stroke="#3b6ea5" stroke-width="5" fill="none" stroke-linecap="round"/></g><ellipse cx="24" cy="30" rx="10" ry="14" fill="#94592f"/>`, { c: "h" })}
          ${d.bubble("again", 500, 128, "Pay again?")}
          ${broom(d, "br", 392, 298)}`,
        lines: [
          { say: "Chitralekha looks after payments. Normally, one takes thirty milliseconds.", cap: "Chitralekha looks after payments. Normally, one takes 30 milliseconds.", gap: 0.4 },
          { by: "chitralekha", say: "But look. Every sixty seconds, a few need one and a half seconds!", cap: "But look. Every 60 seconds, a few need 1.5 seconds!", gap: 0.5, do: (s) => s.cam(220, 220, 1.35) },
          { say: "This customer sees a loading circle. Should he pay again?", gap: 0.8, do: (s) => { s.show("ph", "again"); s.cam(500, 230, 1.4); } },
          { by: "chitralekha", say: "My team says it's the memory clean-up. Every program does that sometimes.", gap: 0.5, do: (s) => { s.hide("again"); s.show("br"); s.cam(230, 240, 1.45); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w0", 154, 170, 181, 170, "h")}${d.wire("w1", 307, 170, 333, 170, "h")}${d.wire("w2", 459, 170, 485, 170, "h")}
          ${d.node("cu", 92, 170, "Customer", { w: 124, c: "h" })}${svc(d, 0, 170)}
          ${broom(d, "b1", 244, 248)}${broom(d, "b2", 396, 248)}${broom(d, "b3", 548, 248)}
          ${d.g("langs", 320, 300, d.text(0, 0, "3 languages", { size: 24, w: 800, fill: "#cfe2f7" }), { c: "h" })}
          <g data-id="dim" class="h"><rect x="178" y="136" width="440" height="68" rx="12" fill="#0d1b2c" opacity=".7"><animate attributeName="opacity" values=".7;0;.7" dur="2.8s" repeatCount="indefinite"/></rect></g>
          ${d.g("who", 396, 90, `<circle r="34" fill="#ffd54a"/>${d.text(0, 14, "?", { size: 42, w: 800 })}`, { c: "h" })}`,
        lines: [
          { say: "A payment goes through several services. They're written in three languages.", cap: "A payment goes through several services. They're written in 3 languages.", gap: 0.4, do: (s) => { s.show("cu", "s1", "s2", "s3", "w0", "w1", "w2", "langs"); s.send([[92, 170], [244, 170], [396, 170], [548, 170]], { t: "pay", wait: 900 }); } },
          { say: "Each one cleans its memory when it likes.", gap: 0.5, do: (s) => { s.hide("langs"); s.show("b1"); s.show("b3"); s.show("b2"); } },
          { say: "But they all get slow in the same second. So who tells them?", gap: 1, do: (s) => { s.hide("b1", "b2", "b3"); s.show("dim", "who"); } },
        ] },
      { name: "Tanay thinks", draw: (d) => room(d, pocket(d), "", `
          ${d.g("srv", 320, 312, `<rect x="-42" y="-20" width="84" height="40" rx="5" fill="#46586a"/><circle cx="-28" cy="0" r="5" fill="#7df0a8"/>${d.text(10, 6, "server", { size: 16, w: 700, fill: "#fff" })}`, { c: "h" })}
          <g data-id="cor" class="h"><rect x="210" y="34" width="220" height="184" rx="14" fill="#f1dfbe" stroke="#8a5a35" stroke-width="5"/><path d="M213 182H427V204Q427 215 416 215H224Q213 215 213 204Z" fill="#c9a57a"/><g transform="translate(326 84) scale(.5)">${stairs(0, 0)}</g>
          ${Array.from({ length: 8 }, (_, k) => kid(d, "k" + k, 232 + (k % 4) * 22, 150 + Math.floor(k / 4) * 40, ["#3b6ea5", "#c96f4a", "#4f7a55", "#7d5a94"][k % 4])).join("")}</g>
          ${d.sign("share", 320, 90, ["Shared", "timer?"], { size: 28, fill: "#ffd54a" })}`),
        lines: [
          { by: "tanay", say: "Maybe the servers are too small?", gap: 0.4, do: (s) => { s.look("tanay", 1.15); s.show("srv"); } },
          { by: "madhavi", say: "And why are they fast for the rest of the minute?", gap: 0.8, do: (s) => s.look("madhavi", 1.25) },
          { by: "tanay", say: "Hm. At school, the corridor is empty. Then the bell rings, and a thousand pupils want one staircase!", cap: "Hm. At school, the corridor is empty. Then the bell rings, and 1,000 pupils want one staircase!", gap: 0.7, do: (s) => { s.cam(); s.hide("srv"); s.show("cor"); for (let k = 0; k < 8; k++) s.move("k" + k, 106 - (k % 4) * 2, -34 + (k % 4) * 8 - Math.floor(k / 4) * 6); } },
          { by: "madhavi", say: "So where's the bell here?", gap: 0.8, do: (s) => s.look("madhavi", 1.25) },
          { by: "tanay", say: "It's something they all share. Something with a timer!", gap: 0.7, do: (s) => { s.cam(); s.hide("cor"); s.show("share"); s.on("pbell", "shake"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(18, 1, "The next slow second is coming"),
        lines: [
          { say: "Now you. A job, an address book and a key all have a timer. How do you find the right one?", gap: 0.2, ask: [
            { l: "A", t: "Move one timer, and see if the slow second moves, too" },
            { l: "B", t: "Look at the average of every minute" },
            { l: "C", t: "Change all the timers together tonight" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! If it moves, you have proof. If not, test the next one.",
            B: "The average looks fine, because most payments are fast. A is better: move one timer.",
            C: "Maybe it helps, but you'll never know why. A is better: move one timer." } },
        ] },
      { name: "The staircase", draw: (d) => `${corridor()}${stairs(420, 160)}
          ${d.g("dns", 420, 92, `<path d="M-130 -56Q-65 -76 0 -56V56Q-65 36 -130 56ZM0 -56Q65 -76 130 -56V56Q65 36 0 56Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="6"/>${house(-105, -28, "#c96f4a")}${house(-55, -16, "#4f7a55")}${house(-95, 8, "#3b6ea5")}${house(28, -28, "#7d5a94")}${house(80, -16, "#c96f4a")}${house(40, 8, "#b0812f")}`, { c: "h" })}
          ${d.sign("name", 190, 200, ["Address book:", "the DNS"], { size: 24, fill: "#ffd54a" })}
          <path d="M372 34h-40" stroke="none"/>${bell(d, "bl", 110, 66, 1.1)}
          ${kid(d, "p1", 60, 330, "#3b6ea5", "1")}${kid(d, "p2", 120, 352, "#c96f4a", "2")}${kid(d, "p3", 180, 330, "#4f7a55", "3")}
          ${d.g("clk", 330, 196, `<circle r="30" fill="#fffdf6" stroke="#8a5a35" stroke-width="6"/><path d="M0 0V-19M0 0H12" stroke="#22303c" stroke-width="4" stroke-linecap="round"/>${d.text(0, 56, "1 second", { size: 20, w: 800 })}`, { c: "h" })}
          ${d.rule("All slow together?", "Look for a timer that they share.")}`,
        lines: [
          { say: "In our story, it's the address book, the DNS. It knows where every service lives.", gap: 0.4, do: (s) => { s.show("dns", "name"); } },
          { say: "Everybody remembers an address for sixty seconds. Then they all ask again together.", cap: "Everybody remembers an address for 60 seconds. Then they all ask again together.", gap: 0.5, do: (s) => { s.hide("name"); s.move("bl", 20, 0, 1.3); s.move("p1", 358, -30); s.move("p2", 340, -62); s.move("p3", 320, -60); } },
          { say: "A few questions get lost. They wait about a second, and ask again.", cap: "A few questions get lost. They wait about 1 second, and ask again.", gap: 0.5, do: (s) => { s.move("p1", 385, -58); s.move("p3", 365, -108); s.show("clk"); s.cam(440, 240, 1.3); } },
          { say: "All slow together? Look for a timer that they share.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w0", 154, 70, 181, 70)}${d.wire("w1", 307, 70, 333, 70)}${d.wire("w2", 459, 70, 485, 70)}
          ${d.wire("a1", 340, 153, 262, 99)}${d.wire("a2", 396, 153, 396, 99)}${d.wire("a3", 452, 153, 530, 99)}
          ${d.node("cu", 92, 70, "Customer", { w: 124 })}${svc(d, 0, 70, "")}${d.node("ab", 396, 182, "Address book", { w: 160, fill: "#fff1cf" })}
          ${d.sign("t60", 548, 182, "60 s", { c: "", size: 24, fill: "#ffd54a" })}${d.sign("t45", 548, 182, "45 s", { size: 24, fill: "#7df0a8" })}
          ${book(d, "o1", 244, 132)}${book(d, "o2", 396, 132)}${book(d, "o3", 548, 132)}
          <g data-id="hill" class="h"><g transform="translate(0 286)"><path d="${hills(5)}" stroke="#7df0a8" stroke-width="4" fill="none"/></g></g>
          <g data-id="hill2" class="h"><g transform="translate(0 286)"><path d="${hills(7)}" stroke="#ffd54a" stroke-width="4" fill="none"/></g>${bell(d, "hb", 180, 232, 0.9)}</g>
          ${d.then("Before: 1.5 s, every minute", "Goal: no more hills", 352)}
          ${d.sign("old", 320, 350, "Sometimes an old address", { size: 24 })}`,
        lines: [
          { by: "chitralekha", say: "I make a small test. Sixty seconds become forty-five.", cap: "I make a small test. 60 seconds become 45.", gap: 0.5, do: (s) => { s.hide("t60"); s.show("t45", "hill"); } },
          { by: "chitralekha", say: "And the slow second moves, too. There's our bell!", gap: 0.8, do: (s) => { s.hide("hill"); s.show("hill2"); } },
          { say: "Now every machine gets its own small address book. Nobody runs to one staircase.", gap: 0.4, do: (s) => { s.hide("hill2", "t45"); s.on("a1", "dead"); s.on("a2", "dead"); s.on("a3", "dead"); s.hide("a1", "a2", "a3"); s.show("o1", "o2", "o3"); } },
          { say: "So a payment doesn't have to wait for a lost question any more.", gap: 0.5, do: (s) => { s.show("before", "after"); s.send([[92, 70], [244, 70], [396, 70], [548, 70]], { t: "pay" }); } },
          { say: "The price: one more part on every machine. And an address can be old for a while.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("old"); s.cam(); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "Slow together? Shared timer", "Measure every second", "Move it to prove it", `
          <rect x="22" y="106" width="166" height="212" rx="8" fill="#e6cfa4"/><path d="M22 266H188V318H22Z" fill="#c9a57a"/><path d="M50 266V190Q105 140 160 190V266Z" fill="#cfe6f2" stroke="#8a5a35" stroke-width="6"/><path d="M105 168V266" stroke="#8a5a35" stroke-width="4"/>${bell(d, "lb", 105, 134, 1)}`)}
          <g data-id="back" class="h">${room(d, pocket(d).replace('data-id="pbell"', 'data-id="pbell2"'), "", `${d.g("tb", 320, 296, bellShape + `<ellipse cx="-27" cy="4" rx="11" ry="14" fill="#b67a4c"/><ellipse cx="27" cy="4" rx="11" ry="14" fill="#b67a4c"/>`, { c: "h" })}${d.bubble("ding2", 320, 222, "ding", { fill: "#fff1cf" })}`)}</g>`,
        lines: [
          { by: "tanay", say: "When everything gets slow together, I look for a shared timer.", gap: 0.4, do: (s) => s.show("l1") },
          { by: "tanay", say: "I measure every second, and not every minute. Then I move the timer, and I have proof.", gap: 0.5, do: (s) => s.show("l2", "l3") },
          { by: "madhavi", say: "And your own bell?", gap: 0.8, do: (s) => { s.hide("l1", "l2", "l3"); s.show("back"); s.look("madhavi", 1.2); } },
          { by: "tanay", say: "It goes back to school. Here, it only makes me nervous!", gap: 0.8, do: (s) => { s.cam(); s.hide("pbell2"); s.show("tb", "ding2"); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.hide("back"); s.show("l1", "l2", "l3"); s.cam(); } },
        ] },
    ] };
})();
