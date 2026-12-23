/* War story film: the admin who left, and the app that stayed (the spare key under the flower pot) */
(() => {
  const T = window.LabFilm.team;
  // a golden key, middle of the ring at 0, the teeth to the right
  const key = (col = "#f0c14b") => `<g fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round"><circle r="13"/><path d="M13 0H62M48 0v15M61 0v12"/></g>`;
  // a clay flower pot, its bottom middle at 0
  const pot = (lean = 0) => `<g transform="rotate(${lean} 0 -90)"><path d="M0 -102Q-4 -130 2 -156" stroke="#4f7a46" stroke-width="7" fill="none"/><path d="M0 -116q-30 -4 -36 -24q26 -2 36 18M2 -126q30 -2 34 -24q-26 0 -34 18" fill="#5f9156"/><g fill="#d94a45"><circle cx="2" cy="-174" r="15"/><circle cx="-16" cy="-162" r="15"/><circle cx="20" cy="-162" r="15"/><circle cx="-9" cy="-145" r="15"/><circle cx="13" cy="-145" r="15"/></g><circle cx="2" cy="-159" r="10" fill="#f0c14b"/></g><path d="M-52 -82H52L38 0H-38Z" fill="#c4703f"/><rect x="-60" y="-104" width="120" height="26" rx="7" fill="#d98352"/><path d="M-44 -62H44" stroke="#f3c9a0" stroke-width="6"/>`;
  const sparkle = (x, y) => `<path d="M${x} ${y - 14}q2 12 14 14q-12 2 -14 14q-2 -12 -14 -14q12 -2 14 -14z" fill="#fff6c9"/>`;
  const house = (name) => `<rect width="640" height="400" fill="#4d5684"/><rect y="120" width="640" height="220" fill="#d9a878"/><path d="M0 120H640V138H0Z" fill="#a85f45"/><path d="M0 340H640V400H0Z" fill="#8d6a52"/><rect x="96" y="160" width="150" height="182" rx="8" fill="#6b4329"/><rect x="108" y="172" width="126" height="170" rx="4" fill="#85593b"/><circle cx="216" cy="262" r="7" fill="#f0c14b"/><rect x="286" y="180" width="96" height="76" rx="6" fill="#ffd98a" stroke="#6b4329" stroke-width="7"/><path d="M334 180V256M286 218H382" stroke="#6b4329" stroke-width="5"/><rect x="122" y="196" width="98" height="34" rx="6" fill="#fffdf1" stroke="#c9a86a" stroke-width="3"/>${name}`;
  const cake = `<rect x="-62" y="-4" width="124" height="10" rx="4" fill="#dfe4e8"/><rect x="-48" y="-44" width="96" height="42" rx="8" fill="#f2b8c6"/><path d="M-48 -34q12 14 24 0q12 14 24 0q12 14 24 0q12 14 24 0v-10h-96z" fill="#fff3e0"/><path d="M-20 -44v-18M4 -44v-18M28 -44v-18" stroke="#7c8cff" stroke-width="6"/><g fill="#ffb13d"><circle cx="-20" cy="-68" r="5"/><circle cx="4" cy="-68" r="5"/><circle cx="28" cy="-68" r="5"/></g>`;
  const flowers = `<path d="M-14 8H14L9 36H-9Z" fill="#7aa6c9"/><path d="M0 8L-16 -26M0 8V-34M0 8L16 -24" stroke="#4f7a46" stroke-width="4"/><g fill="#d94a45"><circle cx="-16" cy="-28" r="10"/><circle cx="16" cy="-26" r="10"/></g><circle cy="-38" r="11" fill="#f0c14b"/>`;
  const bag = (d) => `<path d="M-30 26Q-38 -20 -14 -24L-20 -38Q0 -30 20 -38L14 -24Q38 -20 30 26Z" fill="#f4ecd8" stroke="#a8916a" stroke-width="3"/>${d.text(0, 8, "Sugar", { size: 17, w: 800, fill: "#7a5a3c" })}`;
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle("kettle", 562, 322) + d.g("spot", 76, 368, `<g transform="scale(.46)">${pot()}</g>`) + extra });
  const head = (skin, hair) => `<circle cx="-30" cy="-60" r="8" fill="${skin}"/><circle cx="30" cy="-60" r="8" fill="${skin}"/><circle cy="-62" r="31" fill="${hair}"/>`;

  window.LabFilm.films["sec-entra-authz-war1"] = { title: "The spare key under the flower pot", cast: { ...T },
    scenes: [
      { name: "The flower pot", draw: (d) => `${house("")}
          ${d.title("The spare key", "under the flower pot", 52)}
          ${d.g("mat", 171, 356, `<rect x="-78" y="-14" width="156" height="32" rx="8" fill="#a8766f"/>`)}
          ${d.g("cat", 320, 352, `<path d="M-48 14Q-52 -34 0 -34Q44 -34 44 14Z" fill="#e2933f"/><circle cx="36" cy="-24" r="24" fill="#eba553"/><path d="M18 -40l2 -22l16 14zM42 -46l16 -14l1 22z" fill="#eba553"/><circle cx="31" cy="-26" r="3.5" fill="#2a1a10"/><circle cx="47" cy="-26" r="3.5" fill="#2a1a10"/><path d="M34 -15q5 5 10 0" stroke="#2a1a10" stroke-width="2.5" fill="none"/><path d="M-46 10Q-74 0 -62 -30" stroke="#e2933f" stroke-width="11" fill="none" stroke-linecap="round"/>`)}
          ${d.g("pot", 496, 354, pot(), { s: 1.15 })}
          ${d.g("key", 412, 346, key())}
          ${d.g("shine", 0, 0, sparkle(406, 318) + sparkle(470, 336) + sparkle(392, 364), { c: "h" })}`,
        lines: [
          { say: "The family moved away long ago. But what's under the flower pot?", gap: 0.8, do: (s) => { s.cam(440, 0, 1.1); s.show("shine"); } },
        ] },
      { name: "At the tea stall", draw: (d) => `${stall(d,
          d.g("app", 160, 100, `<rect x="-66" y="-30" width="132" height="60" rx="13" fill="#f4f7fb"/>${d.text(0, 9, "App", { size: 27, w: 800 })}`, { c: "h" }) +
          d.g("akey", 250, 92, `<g transform="scale(.85)">${key()}</g>${d.text(26, 36, "for testing", { size: 18, w: 800, fill: "#fff" })}`, { c: "h" }) +
          d.g("pour", 446, 290, `<path d="M-32 -22Q-38 -56 -6 -58Q26 -56 20 -22Z" fill="#b9bfc6" transform="rotate(-28 -6 -40)"/><path d="M-28 -34Q-40 -20 -40 40" stroke="#c9813f" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M14 -52Q40 -42 46 -12" stroke="#8c4a52" stroke-width="18" fill="none" stroke-linecap="round"/>`, { c: "h" }))}`,
        lines: [
          { by: "raghunandan", say: "It was at a software company. An engineer built a small app for its customers.", gap: 0.4, do: (s) => { s.cam(240, 190, 1.2); s.show("app"); } },
          { by: "raghunandan", say: "The app got a secret, a kind of password. Only for testing.", gap: 0.5, do: (s) => { s.show("akey"); } },
          { by: "phoolchand", say: "\"Only for testing.\" My cousin's wedding tent also stood for years.", gap: 0.8, do: (s) => { s.hide("app", "akey", "kettle"); s.cam(330, 250, 1.05); s.show("pour"); } },
        ] },
      { name: "The goodbye", draw: (d) => `${d.room("#f1e4cc", "#c9ab84", { sky: "#f6d9a8" })}
          ${d.person("c1", 82, 262, { style: "knot", bindi: true, cloth: "#7a5c8e", skin: "#b97a4b", s: 1.15 })}
          ${d.person("c2", 210, 262, { style: "short", moustache: "#221c1a", cloth: "#4f7d6b", skin: "#a96f45", s: 1.15 })}
          ${d.person("eng", 546, 262, { style: "side", hair: "#2b2320", glasses: true, cloth: "#46697f", skin: "#bd8050", s: 1.15 })}
          ${d.table()}
          ${d.g("box", 546, 326, `<path d="M-62 -36H62L54 26H-54Z" fill="#c79a62"/><rect x="-66" y="-46" width="132" height="14" rx="4" fill="#d9ae77"/><path d="M-34 -46v-24h26v24" fill="#7aa6c9"/><circle cx="24" cy="-58" r="14" fill="#5f9156"/>`)}
          ${d.g("cake", 356, 340, cake)}${d.g("fl", 450, 312, flowers)}
          ${d.sign("bye", 320, 66, "Goodbye and thank you!", { fill: "#fff1cf", size: 26, c: "" })}
          ${d.sign("year", 320, 122, "1 year later", { fill: "#22303c", ink: "#ffd54a", size: 20 })}
          ${d.laptop("lap", 368, 134, `${d.text(0, -12, "Account: off", { size: 25, w: 800, fill: "#fff" })}<circle cy="24" r="20" fill="#35c46a"/><path d="M-10 24l7 8l14 -17" stroke="#fff" stroke-width="6" fill="none"/>`, { s: 0.9, c: "h" })}
          ${d.g("dust", 350, 190, `<rect x="-150" y="-112" width="300" height="224" rx="10" fill="#efe6cf" stroke="#b9a67c" stroke-width="4"/>${d.text(0, -76, "Old settings", { size: 26, w: 800, fill: "#6b5a3a" })}<path d="M-118 -54H118M-118 66H118" stroke="#c9b98f" stroke-width="4"/><g transform="translate(-38 -2) scale(1.3)">${key()}</g>${d.text(0, 96, "for testing", { size: 24, w: 800, fill: "#8a3a22" })}<g fill="#b9a67c" opacity=".55"><circle cx="-124" cy="-88" r="6"/><circle cx="-108" cy="36" r="4"/><circle cx="116" cy="-20" r="7"/><circle cx="96" cy="44" r="4"/></g><path d="M150 -112l-44 0M150 -112l0 44M150 -112l-34 34" stroke="#c9bfa8" stroke-width="2" fill="none"/>`, { c: "h" })}`,
        lines: [
          { by: "raghunandan", say: "One year later, the engineer left. There was cake, and friendly words.", cap: "1 year later, the engineer left. There was cake, and friendly words.", gap: 0.4, do: (s) => { s.show("year"); } },
          { by: "raghunandan", say: "The account was switched off, as it should be.", gap: 0.4, do: (s) => { s.hide("year", "bye"); s.show("lap"); } },
          { by: "raghunandan", say: "Later, an internal check opened an old settings page. There was the secret.", gap: 0.8, do: (s) => { s.hide("lap", "cake", "fl"); s.show("dust"); s.cam(340, 190, 1.08); } },
        ] },
      { name: "How it works", draw: (d) => `${d.grid()}
          ${d.wire("w1", 180, 220, 252, 220)}${d.wire("w2", 388, 220, 442, 176, "h")}${d.wire("w3", 388, 220, 442, 220, "h")}${d.wire("w4", 388, 220, 442, 264, "h")}
          ${d.node("eng", 114, 220, "Engineer", { icon: "👤", w: 136 })}${d.node("engoff", 114, 220, "Engineer", { icon: "👤", w: 136, fill: "#77828f", c: "h" })}
          ${d.node("app", 320, 220, "App", { icon: "📱", w: 136 })}
          ${d.g("cust", 530, 220, `<rect x="-88" y="-62" width="176" height="124" rx="14" fill="#f4f7fb"/>${d.text(0, -28, "60 customers", { size: 21, w: 800 })}<g fill="#3b6ea5">${Array.from({ length: 60 }, (_, k) => `<rect x="${-68 + (k % 12) * 12}" y="${-8 + Math.floor(k / 12) * 12}" width="8" height="8" rx="2"/>`).join("")}</g>`, { c: "h" })}
          ${d.g("akey", 298, 148, key())}
          ${d.sign("off", 114, 290, "Account off", { fill: "#22303c", ink: "#ffb29c", size: 19 })}
          ${d.g("q", 320, 320, d.text(0, 0, "?", { size: 70, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "The engineer made the app. Sixty customer companies said: yes, it may work with us.", cap: "The engineer made the app. 60 customer companies said: yes, it may work with us.", gap: 0.4, do: (s) => { s.show("w2", "w3", "w4", "cust"); s.go("app", "cust", { t: "Yes?" }); } },
          { say: "Then the account of the engineer was switched off.", gap: 0.5, do: (s) => { s.hide("eng"); s.show("engoff", "off"); } },
          { say: "So why was the app still there, with its secret and all sixty permissions?", cap: "So why was the app still there, with its secret and all 60 permissions?", gap: 1, do: (s) => { s.on("app", "hot"); s.on("akey", "hop"); s.show("q"); } },
        ] },
      { name: "Back at the stall", draw: (d) => `${stall(d,
          d.bubble("fast", 320, 100, "Faster! The same day!", { fill: "#fff1cf" }) +
          d.g("b1", 272, 356, bag(d), { c: "h" }) + d.g("b2", 346, 356, bag(d), { c: "h" }) + d.g("b3", 420, 356, bag(d), { c: "h" }) +
          d.bubble("his", 320, 100, "It was only his.", { fill: "#c9f2d6" }))}`,
        lines: [
          { by: "jyotsna", say: "They must switch off accounts faster, on the same day!", gap: 0.4, do: (s) => { s.cam(300, 240, 1.15); s.show("fast"); } },
          { by: "phoolchand", say: "My helper went home to his village. The sugar that he ordered still comes every week. Who stops it?", gap: 0.8, do: (s) => { s.hide("fast"); s.cam(370, 260, 1.2); s.show("b1", "b2", "b3"); } },
          { by: "jyotsna", say: "Nobody. The order was only his.", gap: 0.8, do: (s) => { s.cam(320, 250, 1.15); s.show("his"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(17, 0, "Before the next goodbye"),
        lines: [
          { say: "Now you. Soon somebody else will leave the company. What do you do with their apps?", gap: 0.2, ask: [
            { l: "A", t: "Switch accounts off faster" }, { l: "B", t: "Hide the secret better" }, { l: "C", t: "Two owners, and no secret" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "The person is out sooner. But the app isn't the person, and it stays. C is better: every app needs two owners, and no secret.",
            B: "It's harder to find, for your own team too. And the app still has no owner. C is better: every app needs two owners, and no secret.",
            C: "Good choice! One owner can leave, and one still knows the app. And no secret can be forgotten." } },
        ] },
      { name: "The cause", draw: (d) => `${house(d.g("name", 171, 213, d.text(0, 6, "The owner", { size: 17, w: 800 })))}
          ${d.g("down", 496, 362, pot(), { s: 1.15 })}
          ${d.g("up", 500, 300, pot(14), { s: 1.15, c: "h" })}
          ${d.g("key", 450, 354, key(), { s: 1.25, c: "h" })}
          ${d.g("shine", 0, 0, sparkle(436, 326) + sparkle(544, 372), { c: "h" })}
          ${d.rule("A person leaves.", "What the person built stays.")}`,
        lines: [
          { say: "Here's the cause. The app had one owner, and the owner was gone.", gap: 0.8, do: (s) => { s.hide("name", "down"); s.show("up", "key", "shine"); s.cam(330, 250, 1.12); } },
          { say: "A person leaves. What the person built stays.", gap: 1.1, do: (s) => { s.cam(); s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => `${d.grid()}
          ${d.wire("w0", 168, 120, 262, 150, "h")}${d.wire("w1", 168, 196, 262, 166, "h")}${d.wire("w2", 388, 158, 442, 158)}
          ${d.node("o1", 108, 110, "Owner 1", { icon: "👤", w: 134, c: "h" })}${d.node("o2", 108, 206, "Owner 2", { icon: "👤", w: 134, c: "h" })}
          ${d.node("app", 326, 158, "App", { icon: "📱", w: 130 })}
          ${d.g("cust", 530, 158, `<rect x="-88" y="-34" width="176" height="68" rx="14" fill="#f4f7fb"/>${d.text(0, 7, "60 customers", { size: 21, w: 800 })}`)}
          ${d.g("akey", 306, 90, key())}
          ${d.g("handsA", 0, 0, `<g stroke="#b97a4b" stroke-width="18" stroke-linecap="round" fill="none"><path d="M70 400Q76 346 108 330M190 400Q184 346 152 330"/></g><g fill="#b97a4b"><circle cx="110" cy="329" r="15"/><circle cx="150" cy="329" r="15"/></g>`, { c: "h" })}
          ${d.g("handsB", 0, 0, `<g stroke="#9c6238" stroke-width="18" stroke-linecap="round" fill="none"><path d="M370 400Q376 346 408 330M490 400Q484 346 452 330"/></g><g fill="#9c6238"><circle cx="410" cy="329" r="15"/><circle cx="450" cy="329" r="15"/></g>`, { c: "h" })}
          ${d.g("list", 130, 304, `<rect x="-42" y="-48" width="84" height="96" rx="7" fill="#fffdf6"/>${d.text(0, -20, "Apps", { size: 20, w: 800 })}<path d="M-28 -4H28M-28 14H28M-28 32H18" stroke="#8a9bb0" stroke-width="5" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("price", 250, 304, "The price: one more list", { fill: "#fff1cf", size: 22 })}
          ${d.g("cake", 500, 330, cake, { c: "h" })}`,
        lines: [
          { by: "raghunandan", say: "Now every app needs two owners, and no secret.", gap: 0.5, do: (s) => { s.show("o1", "o2", "w0", "w1"); s.hide("akey"); } },
          { by: "raghunandan", say: "When somebody leaves, the team asks: what did you build, and who takes it?", gap: 0.5, do: (s) => { s.show("handsA", "handsB", "list"); s.move("list", 300, 0); } },
          { by: "raghunandan", say: "The price: a little more work at every goodbye. Do it before the cake.", gap: 0.8, do: (s) => { s.hide("handsA", "handsB", "list"); s.show("price", "cake"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Look under the flower pot.", "Whose key is it?", "What a person built needs an owner who stays.", `
          ${d.g("ph", 0, 0, `${d.who("phoolchand", 128, 262, 1)}<path d="M160 280Q198 262 182 208" stroke="#8c4a52" stroke-width="18" fill="none" stroke-linecap="round"/><circle cx="182" cy="200" r="11" fill="#9c6238"/><g transform="translate(182 130) rotate(90) scale(.9)">${key("#a8874a")}</g>`, { c: "h" })}
          ${d.g("pot", 66, 338, pot(), { s: 0.82 })}`),
        lines: [
          { by: "phoolchand", say: "When you say goodbye, look under the flower pot.", gap: 0.8, do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "What a person built needs an owner who stays.", gap: 0.5, do: (s) => { s.show("l3"); } },
          { by: "phoolchand", say: "I found a key under mine, too. Whose is it?", gap: 0.8, do: (s) => { s.show("ph", "l2"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
