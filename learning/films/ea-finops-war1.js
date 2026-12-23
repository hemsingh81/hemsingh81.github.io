/* War story film: the Reservation nobody could use, told at the tea stall */
(() => {
  const T = window.LabFilm.people({});
  const W = ["raghunandan", "jyotsna", "phoolchand"];
  const gymCard = (d, id, x, y, { s = 1, c = "" } = {}) => d.g(id, x, y, `<rect x="-78" y="-44" width="156" height="88" rx="12" fill="#f4c542" stroke="#a9781a" stroke-width="4"/><path d="M-64 -38l30 0l-40 46v-30z" fill="#fff6" /><circle cx="0" cy="-30" r="5" fill="#8a6010"/>${d.text(0, 0, "Gym,", { size: 26, w: 800, fill: "#4a3008" })}${d.text(0, 30, "3 years", { size: 26, w: 800, fill: "#4a3008" })}`, { s, c });
  const bell = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-52 0H52" stroke="#8c9aa8" stroke-width="12"/><g fill="#39434f"><rect x="-70" y="-30" width="20" height="60" rx="8"/><rect x="50" y="-30" width="20" height="60" rx="8"/><rect x="-86" y="-20" width="16" height="40" rx="7"/><rect x="70" y="-20" width="16" height="40" rx="7"/></g></g>`;
  const machine = (d, id, x, y, sleep) => d.g(id, x, y, `<rect x="-42" y="-106" width="84" height="106" rx="9" fill="${sleep ? "#76818d" : "#3f7f9a"}"/><path d="M-30 -84h60M-30 -62h60M-30 -40h60" stroke="#1f2d38" stroke-width="6" stroke-linecap="round"/><circle cx="24" cy="-16" r="6" fill="${sleep ? "#f0b13d" : "#35c46a"}"/>${sleep ? d.text(30, -118, "z z z", { size: 22, w: 800, fill: "#46586a" }) : ""}`);
  const bill = (d, x, y) => `<g transform="translate(${x} ${y})"><rect x="-86" y="-112" width="172" height="224" rx="6" fill="#fffdf6" stroke="#b9a88a" stroke-width="3"/>${d.text(0, -78, "Bill", { size: 30, w: 800 })}${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M-64 ${-50 + k * 24}h${70 + (k % 2) * 14}M36 ${-50 + k * 24}h28" stroke="#b9b09c" stroke-width="6" stroke-linecap="round"/>`).join("")}<path d="M-64 92h128" stroke="#d2452f" stroke-width="8"/></g>`;
  const box = (x, y, w = 56) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-40" width="${w}" height="40" rx="3" fill="#c48d4c"/><path d="M${-w / 2} -40l8 -12h${w - 16}l8 12z" fill="#d8a566"/><rect x="-6" y="-40" width="12" height="18" fill="#e7cc92"/></g>`;
  const plant = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 -26q-38 -20 -24 -52q22 6 24 40q2 -40 26 -48q16 30 -22 56" fill="#4f8a55"/><path d="M-20 -26h40l-6 30h-28z" fill="#b9543f"/></g>`;

  window.LabFilm.films["ea-finops-war1"] = { title: "Three years of gym in the wrong town", cast: { ...T },
    scenes: [
      { name: "The empty gym", draw: (d) => `${d.room("#e6f0f2", "#c3b8a6")}
          <g transform="translate(70 0)"><path d="M250 352h190l20 26H240z" fill="#46586a"/><path d="M262 364h170" stroke="#22303c" stroke-width="10"/><path d="M420 352l24 -148h-34" stroke="#59616d" stroke-width="12" fill="none" stroke-linecap="round"/><rect x="386" y="188" width="56" height="30" rx="7" fill="#39434f"/>
          <g stroke="#7d8892" stroke-width="1.6" fill="none"><path d="M440 208L520 170M440 208L524 226M440 208L500 280M440 208L476 154M474 193q16 12 8 29q-4 22 -18 30M497 182q22 20 11 40q-6 34 -28 48"/></g><circle cx="490" cy="242" r="6" fill="#39434f"/><path d="M482 238l-6 -6M498 238l6 -6M482 248l-6 6M498 248l6 6" stroke="#39434f" stroke-width="2"/></g>
          ${bell(120, 356, 1.15)}${bell(216, 300, 0.6)}
          <path d="M150 150v30" stroke="#7a4b2a" stroke-width="5"/><circle cx="150" cy="146" r="8" fill="#7a4b2a"/>${gymCard(d, "card", 150, 226, { s: 1.15 })}
          <rect x="40" y="10" width="560" height="112" rx="22" fill="#24404aee"/>${d.title("Three years of gym", "in the wrong town", 56)}
          ${d.visitor("man", 370, 286, 0.95)}`,
        lines: [{ say: "This gym card was a wonderful bargain. Only one thing is missing: the man.", gap: 0.8, do: (s) => { s.show("man"); s.move("card", 0, 6); } }] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), W, { extra: d.kettle("kettle", 590, 282) + d.sign("less", 320, 88, "3 years, 40% less", { fill: "#ffd54a", size: 24 }) + d.g("hand", 0, 0, `<path d="M548 262Q596 236 588 186" stroke="#8c4a52" stroke-width="22" fill="none" stroke-linecap="round"/><circle cx="588" cy="172" r="15" fill="#9c6238"/><path d="M578 166l-5 -20M586 160l-1 -22M594 162l5 -20M601 170l11 -12" stroke="#9c6238" stroke-width="7" stroke-linecap="round"/>`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "It was at a company that rents computers in the cloud.", do: (s) => { s.look("raghunandan", 1.25); } },
          { by: "raghunandan", say: "Someone promised to use one kind of machine for three years. For that, the price was forty percent lower.", cap: "Someone promised to use one kind of machine for 3 years. For that, the price was 40% lower.", do: (s) => { s.cam(); s.show("less"); } },
          { by: "phoolchand", say: "Forty percent! Where do I sign?", cap: "40%! Where do I sign?", gap: 0.8, do: (s) => { s.move("kettle", 0, 40); s.show("hand"); s.cam(400, 220, 1.2); } },
        ] },
      { name: "The bill", draw: (d) => `${d.room("#e9e4d6", "#c6b79b", { sky: "" })}${bill(d, 150, 178)}${d.table()}${plant(590, 340)}
          ${d.g("finger", 248, 118, `<path d="M62 24L8 4" stroke="#46698a" stroke-width="26" stroke-linecap="round"/><path d="M14 6L-22 -2" stroke="#b97a4b" stroke-width="15" stroke-linecap="round"/><circle cx="14" cy="8" r="16" fill="#b97a4b"/>`, { c: "h" })}
          ${d.bars("use", 300, 100, 250, [["Bought", 100, "", "#3b6ea5"], ["Used: 41%", 41, "", "#e8a33d"]], { ink: "#22303c" })}
          ${d.sign("save", 440, 280, "Saving", { size: 32, fill: "#c8edb0", c: "" })}${d.sign("loss", 440, 280, "Loss", { size: 32, fill: "#ffb3a7" })}`,
        lines: [
          { say: "Two years later, somebody read the bill slowly.", do: (s) => { s.show("finger"); s.move("finger", 0, 150); } },
          { say: "Of all they had bought, only forty-one percent was in use.", cap: "Of all they had bought, only 41% was in use.", do: (s) => { s.hide("finger"); s.show("use"); } },
          { say: "The famous saving was a loss.", gap: 0.8, do: (s) => { s.hide("save"); s.show("loss"); s.cam(320, 220, 1.08); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ fin: [1, 2, "Finance", "🧾"], pro: [2.2, 2, "Promise", "🤝"], old: [3.6, 1, "Old machines"], team: [3.6, 3, "Team", "👥"] }, ["fin>pro", "pro>old", "team>old"], d.sign("loss", 274, 300, "A loss?", { size: 30, fill: "#ffd54a" })),
        lines: [
          { say: "This promise is called a reservation. Finance pays for it, used or not.", do: (s) => { s.go("fin", "pro", { t: "money" }); } },
          { say: "The low price is only for this one kind of machine.", do: (s) => { s.cam(); s.go("pro", "old", { t: "40% less" }); } },
          { say: "The team worked well, and the price was good. So why was it a loss?", gap: 0.8, do: (s) => { s.show("loss"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), W, { extra: d.kettle() + gymCard(d, "card", 310, 352, { s: 0.85, c: "h" }) + d.g("flat", 310, 368, `<path d="M-70 -14h112l28 28h-112z" fill="#f4c542" stroke="#a9781a" stroke-width="4"/><path d="M-34 -2h60M-24 6h60" stroke="#8a6010" stroke-width="3"/>`, { c: "h" }) + d.bubble("once", 510, 90, "Once.", { fill: "#fff1cf", w: 100 }) }),
        lines: [
          { by: "jyotsna", say: "Maybe forty percent wasn't enough? They needed a better price!", cap: "Maybe 40% wasn't enough? They needed a better price!", do: (s) => { s.look("jyotsna", 1.25); } },
          { by: "phoolchand", say: "I bought a gym card for three years. Very cheap! Then I moved to another town.", cap: "I bought a gym card for 3 years. Very cheap! Then I moved to another town.", do: (s) => { s.cam(420, 250, 1.2); s.show("card"); } },
          { by: "raghunandan", say: "And how often did you go?", gap: 0.8, do: (s) => { s.cam(); } },
          { by: "phoolchand", say: "Once. To ask about going.", gap: 0.8, do: (s) => { s.show("once", "flat"); s.hide("card"); s.cam(400, 220, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => `${d.room("#4a4668", "#6a5a6a", { sky: "#f0a868" })}${box(96, 356, 100)}${box(108, 304, 72)}${box(520, 358, 112)}${box(420, 372, 80)}${box(532, 306, 66)}
          ${d.sign("new", 320, 196, ["New machines", "next week"], { size: 34, fill: "#ffd54a", c: "" })}`,
        lines: [
          { say: "Now you. Go back in time. Your team will move to another kind of machine. What do you do?", gap: 0.8, ask: [{ l: "A", t: "Move now, and tell them later" }, { l: "B", t: "Buy a second promise as well" }, { l: "C", t: "Tell Finance before you move" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Later is easily forgotten. The old promise goes on, and costs money every month. C is better: tell Finance before you move.",
            B: "Then the new machines are cheaper. But you still pay for the old, empty ones. C is better: tell Finance before you move.",
            C: "Good choice! Now both sides see the old promise in time. They can plan the move together." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9e1d0"/><rect x="232" width="408" height="400" fill="#dbe9e4"/><path d="M0 326H640V400H0Z" fill="#c2ae8a"/>
          ${d.text(100, 44, "Finance", { size: 26, w: 800 })}${d.text(440, 44, "Team", { size: 26, w: 800 })}
          <g transform="translate(62 138) scale(.5)">${bill(d, 0, 0)}</g>${d.person("finance", 130, 262, { style: "knot", cloth: "#7b2d52", glasses: true, s: 0.95 })}<rect x="0" y="300" width="232" height="26" fill="#a8743f"/>
          ${machine(d, "old", 320, 328, false)}${machine(d, "sleep", 320, 328, true).replace('class=""', 'class="h"')}${machine(d, "new", 568, 328, false)}
          ${d.person("mate", 444, 264, { style: "curly", cloth: "#e2703a", s: 0.9 })}${d.g("boxes", 392, 326, box(0, 0, 58) + box(0, -52, 44))}
          <rect x="224" y="0" width="16" height="400" fill="#8a7458"/>
          ${d.num("m18", 334, 116, "18", "months")}
          ${d.rule("A low price saves only if you use it.", "Plans change, promises don't.")}`,
        lines: [
          { say: "After six months, the team moved to other machines. It was a good step.", cap: "After 6 months, the team moved to other machines. It was a good step.", do: (s) => { s.move("boxes", 108, 0); s.hide("old"); s.show("sleep"); } },
          { say: "But nobody told Finance. So the company paid for eighteen more months.", cap: "But nobody told Finance. So the company paid for 18 more months.", gap: 0.8, do: (s) => { s.show("m18"); s.send([[140, 196], [232, 120], [320, 214]], { t: "money", ms: 900 }); s.send([[140, 196], [232, 120], [320, 214]], { t: "money", wait: 1300, ms: 900 }); } },
          { say: "A low price is only a saving if you use the thing. Plans change, promises don't.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "A better picture", draw: (d) => d.system({ fin: [1, 3, "Finance", "🧾"], team: [4, 3, "Team", "👥"], old: [2, 1, "Old machines"], now: [3.6, 1, "New machines"] }, ["team>old", "team>now"], d.wire("tf", 162, 246, 478, 246, "h") + d.page("plan", 310, 298, ["Old promise", "New move"], { head: "One plan", c: "h" })),
        lines: [
          { say: "A better picture: the team and Finance look at one plan, before anybody signs or moves.", gap: 0.8, do: (s) => { s.show("tf", "plan"); s.send([[92, 222], [548, 222]], { t: "our plan", ms: 2200 }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Before you promise,", "ask what will change."], "Before you change, ask what was promised.", "Does anyone need a gym card? Nearly new!",
          `${[[66, 300], [146, 318]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M-46 12q-2 -34 24 -34q12 20 40 18q28 4 28 16z" fill="#d2452f"/><path d="M-46 12h92v10h-92z" fill="#fffaf0"/><path d="M-12 -14l12 8M-2 -18l12 8" stroke="#fff" stroke-width="3"/></g>`).join("")}${gymCard(d, "card", 105, 250)}`),
        lines: [
          { by: "raghunandan", say: "Before you promise, ask what will change.", do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "Before you change, ask what was promised.", do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "And does anybody need a gym card? Nearly new!", gap: 0.8, do: (s) => { s.show("l3"); s.move("card", 8, -10); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
