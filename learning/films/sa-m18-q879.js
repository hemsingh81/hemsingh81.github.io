/* The interview film sa-m18-q879: the house keys are inside the house */
(() => {
  const T = window.LabFilm.team;
  // The interview room: the same in every interview film
  const plant = `<g transform="translate(46 300)"><path d="M0 -40C-34 -60 -36 -100 -20 -112C-6 -90 0 -70 0 -40C0 -82 8 -110 24 -124C36 -100 26 -62 0 -40C16 -62 34 -74 44 -70C40 -50 22 -40 0 -40Z" fill="#4f8a5b"/><path d="M-20 -42H20L15 28H-15Z" fill="#b8694a"/></g>`;
  const interview = (d, extra = "", more = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 180, 262, 1.3)}${d.who("tanay", 462, 262, 1.3)}${more}${d.table()}${d.cups(276, 350)}${extra}`;
  const pocket = `<path d="M-22 -26Q-6 -14 -12 12" stroke="#1f4a40" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-18 -22Q22 -26 44 -6Q56 14 36 22Q20 26 14 8Q4 -4 -14 2Z" fill="#fdfaf2" stroke="#6b6456" stroke-width="2.5"/><path d="M-4 -12Q22 -12 36 6M30 14l8 -4" stroke="#b9b2a2" stroke-width="2" fill="none" stroke-dasharray="4 4"/>`;
  const key = (s = 1) => `<g transform="scale(${s})"><circle cy="-12" r="9" fill="none" stroke="#e0a526" stroke-width="5"/><path d="M0 -3V24M0 14h9M0 22h9" stroke="#e0a526" stroke-width="5" fill="none"/></g>`;
  const ring = (s = 1) => `<g transform="scale(${s})"><path d="M0 -26v8" stroke="#6b4a2a" stroke-width="4" stroke-linecap="round"/><circle cy="-10" r="9" fill="none" stroke="#8a8f99" stroke-width="3"/><g transform="translate(-6 8) rotate(16)">${key(0.65)}</g><g transform="translate(8 8) rotate(-18)">${key(0.65)}</g></g>`;
  const house = (lit = "#ffd98a", inside = "") => `<path d="M-130 -60L0 -150L130 -60Z" fill="#9c4a3a"/><rect x="-112" y="-62" width="224" height="152" fill="#e8c9a0"/><rect x="-82" y="-24" width="62" height="114" rx="4" fill="#6b4a2a"/><circle cx="-32" cy="36" r="5" fill="#f1cf6a"/><rect x="16" y="-30" width="80" height="72" rx="4" fill="${lit}" stroke="#6b4a2a" stroke-width="6"/>${inside}<rect x="-96" y="90" width="90" height="12" fill="#a89a8a"/>`;
  const small = (roof = "#9c4a3a") => `<path d="M-52 -14L0 -52L52 -14Z" fill="${roof}"/><rect x="-44" y="-15" width="88" height="58" fill="#e8c9a0"/><rect x="-30" y="6" width="22" height="37" fill="#6b4a2a"/><rect x="6" y="-2" width="28" height="26" fill="#ffd98a" stroke="#6b4a2a" stroke-width="3"/>`;
  const cat = `<ellipse cx="0" cy="0" rx="22" ry="16" fill="#d98a3e"/><circle cx="6" cy="-22" r="13" fill="#d98a3e"/><path d="M-4 -30l1 -13l9 8M10 -35l10 -6l-2 13" fill="#d98a3e"/><path d="M-20 4Q-44 6 -36 -20" stroke="#d98a3e" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M1 -23h3M10 -23h3" stroke="#3b2416" stroke-width="3" stroke-linecap="round"/>`;
  const safe = (keys = 1) => `<rect x="-30" y="-30" width="60" height="56" rx="5" fill="#5a6673" stroke="#2f3944" stroke-width="3"/>${keys === 2 ? `<g transform="translate(-12 -2)">${key(0.75)}</g><g transform="translate(10 -2)">${key(0.75)}</g>` : `<circle r="11" fill="#c8d0d8"/><path d="M0 -10v20M-10 0h20" stroke="#2f3944" stroke-width="3"/>`}<path d="M-22 26v7M22 26v7" stroke="#2f3944" stroke-width="7"/>`;
  const closed = (d) => `<path d="M-62 -34L0 -66L62 -34Z" fill="#2f3944"/><rect x="-54" y="-35" width="108" height="76" fill="#46586a"/><g transform="translate(0 6)">${safe()}</g>`;
  const tick = (d, id, x, y, c = "h") => d.g(id, x, y, `<circle r="15" fill="#2f9a5f"/><path d="M-7 0l5 6l10 -11" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`, { c });
  const cross = (d, id, x, y) => d.g(id, x, y, `<circle r="15" fill="#c8623f"/><path d="M-6 -6l12 12M6 -6l-12 12" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`, { c: "h" });
  const figure = (d, id, x, col, label) => d.g(id, x, 314, `<circle cy="-34" r="15" fill="#b97a4b"/><path d="M-28 22C-28 -18 28 -18 28 22Z" fill="${col}"/>${d.text(0, 46, label, { size: 17, w: 800 })}`);
  const boxes = (extra = {}) => ({ st: [1.2, 1, "Staff", "👥"], ad: [1.2, 2, "Administrators", "", { w: 200 }], em: [1.2, 3, "Emergency accounts", "", { w: 200 }], ...extra });

  window.LabFilm.films["sa-m18-q879"] = { title: "The house keys are inside the house", cast: { ...T },
    scenes: [
      { name: "The front door", draw: (d) => `${d.room("#4d4470", "#6f6a55", { sky: "", extra: `<circle cx="70" cy="190" r="26" fill="#ffb877"/>` })}${d.g("house", 320, 270, house("#ffd98a", `<g transform="translate(56 8)">${ring()}</g>`), { s: 1 })}${d.g("cat", 196, 350, cat)}${d.title("The house keys", "are inside the house", 56)}`,
        lines: [
          { say: "The door is closed very well. Only the keys are on the wrong side.", gap: 0.8, do: (s) => { s.cam(330, 185, 1.04); } },
        ] },
      { name: "The interview", draw: (d) => interview(d, `${d.g("pk", 512, 298, pocket)}${d.g("think", 330, 92, `<rect x="-96" y="-62" width="192" height="116" rx="30" fill="#fff"/><circle cx="62" cy="68" r="10" fill="#fff"/><circle cx="80" cy="88" r="6" fill="#fff"/>${d.text(0, -38, "Kitchen", { size: 19, w: 800 })}<g transform="translate(0 6)">${ring(1.1)}</g><path d="M-70 36H70" stroke="#a8743f" stroke-width="7"/>`)}${d.sign("thirty", 290, 54, "30 administrators outside", { fill: "#ffd54a", size: 21 })}`),
        lines: [
          { say: "Rohan's door closed behind him. His spare key hangs in the kitchen.", gap: 0.8 },
          { by: "madhavi", say: "A new sign-in rule locks out all thirty administrators of a company.", cap: "A new sign-in rule locks out all 30 administrators of a company.", gap: 0.4, do: (s) => { s.hide("think"); s.show("thirty"); s.cam(280, 180, 1.08); } },
          { by: "madhavi", say: "The emergency accounts are locked out too. How do you get back in?", gap: 0.8, do: (s) => { s.cam(); s.on("pk", "hop"); } },
        ] },
      { name: "Friday night", draw: (d) => `${d.room("#3f4666", "#5d5a6e", { sky: "", extra: `<g transform="translate(486 48)"><rect width="132" height="104" rx="6" fill="#1c2140" stroke="#7a4b2a" stroke-width="7"/><circle cx="106" cy="24" r="12" fill="#ffe9b0"/>${[8, 66].map((x, k) => `<g transform="translate(${x} ${64 + k * 8})"><rect width="34" height="22" fill="${k ? "#d08a3e" : "#cfd8e0"}"/><path d="M34 6h10l7 8v8H34Z" fill="#8fa8bf"/><circle cx="10" cy="24" r="6" fill="#111"/><circle cx="42" cy="24" r="6" fill="#111"/></g>`).join("")}</g><g transform="translate(62 96)"><path d="M-12 0h24" stroke="#c9a06a" stroke-width="6" stroke-linecap="round"/><path d="M-6 4L-30 30L-24 104H24L30 30L6 4L0 20Z" fill="#c2883c"/></g>` })}${d.who("chitralekha", 250, 262, 1.3)}${d.table()}${d.g("lap", 430, 270, "")}${d.laptop("screen", 430, 268, `${d.g("s0", 0, 0, d.text(0, 6, "New rule: on", { size: 22, w: 800, fill: "#fff" }))}${d.g("s1", 0, 0, `${d.text(0, -10, "Only checked", { size: 24, w: 800, fill: "#a9ecc4" })}${d.text(0, 24, "computers", { size: 24, w: 800, fill: "#a9ecc4" })}`, { c: "h" })}${d.g("s2", 0, 0, `${d.text(0, -10, "Sorry, not this", { size: 23, w: 800, fill: "#ffc4b8" })}${d.text(0, 24, "computer", { size: 23, w: 800, fill: "#ffc4b8" })}`, { c: "h" })}`)}`,
        lines: [
          { say: "It's Friday night at a freight company. The new rule is on.", gap: 0.4 },
          { by: "chitralekha", say: "It says: only computers that the company checks may sign in. That's a good rule!", gap: 0.8, do: (s) => { s.hide("s0"); s.show("s1"); s.cam(380, 230, 1.15); } },
          { by: "chitralekha", say: "But now it says no to me. And to everybody who could change it!", gap: 0.8, do: (s) => { s.hide("s1"); s.show("s2"); s.cam(400, 250, 1.3); } },
        ] },
      { name: "How it works", draw: (d) => d.system(boxes({ ru: [2.75, 2, "Sign-in rule"], sy: [3.95, 2, "Company systems", "", { w: 170 }] }), ["st>ru", "ad>ru", "em>ru", "ru>sy"], `${tick(d, "ok", 262, 92)}${cross(d, "no1", 256, 158)}${cross(d, "no2", 262, 224)}${d.g("blg", 330, 340, `${closed(d)}`, { s: 0.9, c: "h" })}${d.sign("cl", 450, 348, "Closed", { fill: "#ffd54a" })}${d.sign("qm", 358, 90, "?", { size: 34, fill: "#ffd54a" })}`),
        lines: [
          { say: "Everybody goes through the sign-in rule, also the emergency accounts.", gap: 0.4, do: (s) => { s.go("st", "ru", { t: "" }); s.go("ad", "ru", { t: "" }); s.go("em", "ru", { t: "" }); s.go("ru", "sy", { t: "", wait: 1700 }); s.show("ok", "no1", "no2"); } },
          { say: "The emergency accounts have special keys. They lie in a safe, in a closed office.", gap: 0.4, do: (s) => { s.show("blg", "cl"); } },
          { say: "The rule does exactly what it should. So why is the whole team outside?", gap: 0.8, do: (s) => { s.show("qm"); s.on("qm", "hop"); } },
        ] },
      { name: "The first idea", draw: (d) => interview(d, `${d.g("pk", 512, 298, pocket)}${d.g("sf", 366, 92, `<rect x="-58" y="-50" width="116" height="100" rx="26" fill="#fff"/><circle cx="44" cy="62" r="9" fill="#fff"/>${safe(2)}`, { c: "h" })}${d.sign("slow", 180, 54, "Slow...", { size: 22 })}`, `${d.g("hs", 0, 0, `<g transform="translate(262 80)">${small()}</g><g transform="translate(378 80)">${small("#3f6f8a")}</g>`, { c: "h" })}${d.g("k", 282, 90, key(0.8), { c: "h" })}`),
        lines: [
          { by: "tanay", say: "I'd fetch the keys from the safe.", gap: 0.4, do: (s) => { s.show("sf"); s.look("tanay", 1.15); } },
          { by: "madhavi", say: "That's slow. And would the emergency account pass the rule?", gap: 0.8, do: (s) => { s.show("slow"); s.cam(260, 195, 1.06); } },
          { by: "tanay", say: "No, the rule is for all! A spare key must hang outside, with a good neighbour.", gap: 0.4, do: (s) => { s.cam(); s.hide("sf", "slow"); s.show("hs", "k"); s.move("k", 116, 0); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(21, 30, "Friday night, and 30 administrators are outside"),
        lines: [
          { say: "Now you. Nobody can sign in to change the rule. What do you do first?", gap: 0.8, ask: [
            { l: "A", t: "Ask the support of the maker, and wait" },
            { l: "B", t: "Get the office opened, and take the keys" },
            { l: "C", t: "Let the approved release system set the rule to \"only report\"" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "Open a case, yes. But it can take days. C is better as the first step.",
            B: "Start this at the same time. But it's slow, and the rule covers these accounts too. C is better as the first step.",
            C: "Good choice! If you have such a system, rules for users don't stop it." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe0c4", "#c9b48f", { sky: "" })}${d.g("house", 320, 176, house("#ffd98a", `<g transform="translate(56 8)">${ring()}</g>`))}${figure(d, "f1", 180, "#3d6f8e", "Staff")}${figure(d, "f2", 320, "#c96f4a", "Administrator")}${figure(d, "f3", 470, "#4f7a55", "Emergency")}${d.g("blanket", 320, -150, `<path d="M-250 -110H250V120Q210 140 170 118Q120 142 70 120Q20 142 -40 120Q-100 142 -150 118Q-210 140 -250 120Z" fill="#8f7ab8" fill-opacity=".72"/>${d.text(0, -20, "For all", { size: 40, w: 800, fill: "#fff" })}`, { c: "h slow" })}${d.g("two", 320, 190, `<rect x="-124" y="-96" width="248" height="190" rx="14" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><g transform="scale(1.7)">${safe(2)}</g>${d.text(0, 80, "One building", { size: 25, w: 800 })}`, { c: "h" })}${d.rule("A rule for all needs a tested way around.", "Keep it outside the house.")}`,
        lines: [
          { say: "\"For all\" really means all. Also the people who repair the rule.", gap: 0.8, do: (s) => { s.show("blanket"); s.move("blanket", 0, 320); } },
          { say: "And both emergency keys were in one building.", gap: 0.4, do: (s) => { s.hide("blanket", "f1", "f2", "f3"); s.show("two"); } },
          { say: "A rule for everybody needs one tested way around it. Keep that way outside the house.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes({ rs: [2.75, 1, "Release system", "", { w: 160 }], ru: [2.75, 2, "Sign-in rule"], sy: [3.95, 2, "Company systems", "", { w: 170 }] }), ["st>ru", "ad>ru", "rs>ru", "ru>sy"], `${tick(d, "ok", 358, 114)}${d.sign("rep", 358, 214, "Only report", { fill: "#ffd54a", size: 19 })}${d.g("lap", 253, 154, `<rect x="-22" y="-18" width="44" height="30" rx="4" fill="#39434f"/><rect x="-17" y="-14" width="34" height="22" fill="#8fc1ff"/><path d="M-29 14H29L24 20H-24Z" fill="#aab4bf"/>`, { c: "h" })}${tick(d, "lt", 272, 134)}${d.g("own", 0, 0, `<path d="M222 254H540V188" stroke="#7df0a8" stroke-width="5" fill="none" stroke-linecap="round"/>`, { c: "h" })}${d.sign("acc", 420, 278, "2 accounts", { size: 19 })}${d.g("bell", 244, 290, `<path d="M-18 12Q-16 -20 0 -20Q16 -20 18 12Z" fill="#f1cf6a"/><path d="M-22 12h44" stroke="#c99a2e" stroke-width="6" stroke-linecap="round"/><circle cy="20" r="6" fill="#c99a2e"/>`, { c: "h" })}${d.sign("al", 122, 310, "Every use: alarm", { fill: "#ffd54a", size: 19 })}${d.then("Before: all keys in 1 building", "After: 2 keys each, 2 places", 350)}`),
        lines: [
          { by: "chitralekha", say: "The release system sets the rule to \"only report\". And we're in again!", gap: 0.8, do: (s) => { s.show("ok", "rep"); s.go("ad", "ru", { t: "admin" }); s.go("ru", "sy", { t: "admin", wait: 1500 }); } },
          { by: "chitralekha", say: "Without it, one checked staff laptop could help an administrator.", gap: 0.4, do: (s) => { s.show("lap", "lt"); s.on("lap", "hop"); } },
          { say: "Then the better design: two emergency accounts stay outside of all blocking rules.", gap: 0.4, do: (s) => { s.cam(); s.hide("lap", "lt"); s.show("own", "acc"); s.go("em", "sy", { t: "", wait: 700 }); } },
          { say: "Each has two keys, in two places. And the team practises every ninety days.", cap: "Each has 2 keys, in 2 places. And the team practises every 90 days.", gap: 0.4, do: (s) => { s.show("before", "after"); } },
          { say: "The price: these accounts are valuable. So every use gives an alarm.", gap: 0.4, do: (s) => { s.hide("before", "after"); s.show("bell", "al"); s.on("bell", "shake"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.g("les", 0, 0, d.lesson("Say it in one minute", ["A rule for everybody also stops", "the people who repair it."], "Emergency keys: outside, 2 places, practise.", "First report, then switch on", `<g transform="translate(100 130)">${small()}</g><g transform="translate(100 250)">${small("#3f6f8a")}<g transform="translate(20 8)">${key(0.6)}</g></g>`))}${d.g("back", 0, 0, interview(d, `${d.g("pk", 512, 298, pocket)}${d.g("cup", 0, 0, `${d.cups(420)}<path d="M470 392Q462 366 440 362" stroke="#2c6a5c" stroke-width="17" fill="none" stroke-linecap="round"/><path d="M444 354Q420 352 416 362Q420 372 444 368Z" fill="#b67a4c" stroke="#5a3420" stroke-width="2"/>`, { c: "slow" })}`), { c: "h" })}`,
        lines: [
          { by: "tanay", say: "A rule for everybody also stops the people who repair it.", gap: 0.4, do: (s) => { s.show("l1"); } },
          { by: "tanay", say: "So keep emergency accounts outside, with keys in two places, and practise.", gap: 0.4, do: (s) => { s.show("l2"); } },
          { by: "madhavi", say: "And first only report, then switch on. But never on a Friday evening!", gap: 0.8, do: (s) => { s.show("l3"); } },
          { by: "tanay", say: "Now my neighbour gets a key. When I'm inside again!", gap: 0.8, do: (s) => { s.hide("les"); s.show("back"); s.cam(400, 240, 1.15); s.move("cup", 0, -52); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => { s.cam(); } },
        ] },
    ] };
})();
