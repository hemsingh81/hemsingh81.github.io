/* War story film: the review queue that created the risk, told at the tea stall */
(() => {
  const T = window.LabFilm.people({});
  const W = ["raghunandan", "jyotsna", "phoolchand"];
  const goat = (d, id, x, y, { s = 1, c = "" } = {}) => d.g(id, x, y, `<path d="M-30 4v30M-12 8v28M14 8v28M28 2v30" stroke="#8a7a66" stroke-width="8" stroke-linecap="round"/><ellipse cy="-6" rx="42" ry="25" fill="#efe6d4" stroke="#8a7a66" stroke-width="3"/><path d="M38 -16q18 -10 12 -18" stroke="#efe6d4" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-30 -10L-46 -44" stroke="#efe6d4" stroke-width="20" stroke-linecap="round"/><ellipse cx="-52" cy="-48" rx="20" ry="16" fill="#efe6d4" stroke="#8a7a66" stroke-width="3" transform="rotate(-20 -52 -48)"/><path d="M-50 -62q4 -20 20 -18M-60 -62q-2 -22 14 -26" stroke="#8a6a3a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-42 -54q14 -2 14 10" stroke="#c9a98a" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="-57" cy="-52" r="3.500" fill="#222"/><path d="M-66 -36l-2 18l10 -14z" fill="#b9a88a"/><path d="M-70 -42q6 6 14 2" stroke="#7a5a45" stroke-width="2.500" fill="none"/>`, { s, c });
  const fence = (x1, x2, y, hole, col = "#b9824a") => { let o = [22, 70].map((r) => `<path d="${hole ? `M${x1} ${y + r}H${hole[0]}M${hole[1]} ${y + r}H${x2}` : `M${x1} ${y + r}H${x2}`}" stroke="#94643a" stroke-width="9"/>`).join(""); for (let x = x1; x < x2; x += 26) if (!hole || x + 20 < hole[0] || x > hole[1]) o += `<path d="M${x} ${y + 96}V${y + 8}l10 -12l10 12v88z" fill="${col}" stroke="#7a4b2a" stroke-width="2"/>`; return o; };
  const park = (d) => `<rect width="640" height="400" fill="#cfeaf5"/><circle cx="580" cy="150" r="24" fill="#ffe08a"/><path d="M0 250Q160 220 320 250T640 240V400H0Z" fill="#a9d08a"/><path d="M0 300H640V400H0Z" fill="#93bf72"/><circle cx="330" cy="176" r="42" fill="#6fa862"/><path d="M330 200v70" stroke="#7a4b2a" stroke-width="12"/>`;
  const small = (d, id, x, y, k, s = 0.46) => d.person(id, x, y, { s, style: ["short", "plait", "side", "bob", "curly", "old"][k % 6], cloth: ["#3d6f8e", "#a6583c", "#7d5a94", "#b0812f", "#94485f", "#5c6f9e"][k % 6], skin: ["#b97a4b", "#a96b3d", "#c58a5a"][k % 3] });
  const guard = (d, x, y, s) => d.person("guard", x, y, { s, style: "short", cloth: "#2f5d8c", moustache: "#2a211d", skin: "#a96b3d" }) + `<g transform="translate(${x} ${y - 104 * s}) scale(${s})"><path d="M-36 4q0 -34 36 -34t36 34z" fill="#1f3f63"/><rect x="-42" y="0" width="84" height="10" rx="5" fill="#132b45"/><circle cy="-12" r="7" fill="#ffd54a"/></g>`;
  const gatePosts = (x, y) => `<path d="M${x - 30} ${y + 96}V${y - 34}M${x + 30} ${y + 96}V${y - 34}" stroke="#7a4b2a" stroke-width="13" stroke-linecap="round"/><path d="M${x - 40} ${y - 34}H${x + 40}" stroke="#7a4b2a" stroke-width="12" stroke-linecap="round"/>`;
  const cal = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-25" y="-26" width="50" height="54" rx="6" fill="#fff" stroke="#0003" stroke-width="2"/><rect x="-25" y="-26" width="50" height="15" rx="6" fill="#d2452f"/><path d="M-15 0h30M-15 11h30M-15 20h20" stroke="#8793a0" stroke-width="3"/></g>`;
  const idcard = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-38" y="-25" width="76" height="50" rx="5" fill="#fffdf6" stroke="#8a93a0" stroke-width="2"/><rect x="-30" y="-16" width="24" height="30" rx="3" fill="#9fb3c4"/><path d="M2 -10h28M2 0h28M2 10h18" stroke="#8793a0" stroke-width="3.500"/></g>`;
  const flow = (d, extra, open = false) => d.system({ team: [1, 2, "Team", "👥"], rev: [2.5, 2, "Review", "🚪"], safe: [4, 2, "Safe storage", "🔒"], own: [4, 3.7, "Own storage", "", open ? {} : { c: "h" }] }, ["team>rev", "rev>safe", "team>own"], extra);
  const nightOffice = (d, extra) => d.room("#47466a", "#665b70", { sky: "#f0a868", extra });

  window.LabFilm.films["ea-what-is-war2"] = { title: "A long queue and a hole in the fence", cast: { ...T },
    scenes: [
      { name: "The hole in the fence", draw: (d) => `${park(d)}${fence(0, 640, 220, [420, 590])}<path d="M424 316l6 -52l12 18l6 34zM590 316l-2 -60l-16 30l-4 30z" fill="#b9824a" stroke="#7a4b2a" stroke-width="2"/><path d="M426 352l44 -14l5 12l-44 14zM552 366l46 6l-2 13l-46 -6z" fill="#b9824a" stroke="#7a4b2a" stroke-width="2"/>${""}${gatePosts(250, 220)}
          ${[0, 1, 2, 3, 4, 5].map((k) => small(d, "q" + k, 22 + k * 34, 300, k)).join("")}${[0, 1, 2, 3, 4].map((k) => small(d, "r" + k, 40 + k * 36, 352, k + 2)).join("")}${guard(d, 250, 300, 0.75)}
          ${goat(d, "goat", 562, 322, { s: 0.95 })}
          <rect x="70" y="10" width="500" height="112" rx="22" fill="#2f4a2aee"/>${d.title("A long queue", "and a hole in the fence", 56)}`,
        lines: [{ say: "Here is a very safe gate, with a very long queue. And here is a hole in the fence.", gap: 0.8, do: (s) => { s.move("goat", -34, -20); } }] },
      { name: "The stall", draw: (d) => d.talk(d.stall(), W, { extra: d.g("tea", 0, 0, `<path d="M436 270Q416 282 415 346" stroke="#b96a2c" stroke-width="6" fill="none" stroke-linecap="round"/>`, { c: "h" }) + d.kettle() + d.sign("meet", 320, 90, "Review meeting", { size: 24, fill: "#ffd54a" }) + d.g("date", 320, 358, `<rect x="-74" y="-32" width="148" height="66" rx="7" fill="#fffdf6" stroke="#8a93a0" stroke-width="2"/><rect x="-74" y="-32" width="148" height="12" rx="5" fill="#3b6ea5"/><circle cx="0" cy="-3" r="12" fill="none" stroke="#d2452f" stroke-width="5"/>${d.text(0, 27, "Partner starts", { size: 18, w: 800 })}`, { c: "h" }) }),
        lines: [
          { by: "raghunandan", say: "It was at a big company. New technology first had to go to a review meeting.", do: (s) => { s.cam(280, 220, 1.15); s.show("meet"); } },
          { by: "raghunandan", say: "One team needed a place in the cloud for documents. They had a date with a partner.", do: (s) => { s.cam(280, 240, 1.15); s.show("date"); } },
          { by: "phoolchand", say: "And the meeting had no time. I know such meetings.", gap: 0.8, do: (s) => { s.cam(400, 240, 1.2); s.move("kettle", -110, -38); s.show("tea"); } },
        ] },
      { name: "Seven weeks", draw: (d) => `${d.room("#e4e0d4", "#b9ab92", { sky: "" })}
          <rect x="44" y="96" width="120" height="234" rx="6" fill="#8a5a35"/><circle cx="144" cy="220" r="8" fill="#ffd54a"/>${d.sign("door", 104, 142, "Review", { size: 22, c: "" })}
          ${[250, 350, 450, 550].map((x, k) => `<rect x="${x - 40}" y="228" width="80" height="80" rx="10" fill="#6a7686"/>${small(d, "w" + k, x, 290, k, 0.8)}<rect x="${x - 44}" y="326" width="88" height="14" rx="5" fill="#59616d"/><path d="M${x - 34} 340v40M${x + 34} 340v40" stroke="#59616d" stroke-width="8"/><g transform="translate(${x} 320) rotate(${k * 5 - 8})"><rect x="-24" y="-20" width="48" height="40" rx="3" fill="#fffdf6" stroke="#8a93a0" stroke-width="2"/><path d="M-15 -8h30M-15 1h30M-15 10h18" stroke="#8793a0" stroke-width="3"/></g>`).join("")}
          ${[0, 1, 2, 3, 4, 5, 6].map((k) => d.g("c" + k, 222 + k * 62, 62, cal(0, 0), { c: "h" })).join("")}
          ${d.num("seven", 410, 142, "7", "weeks of waiting")}
          ${d.g("cloud", 0, 0, `<rect width="640" height="400" fill="#2c3b5c"/><g fill="#e8eef7"><circle cx="160" cy="230" r="90"/><circle cx="270" cy="160" r="116"/><circle cx="400" cy="180" r="106"/><circle cx="490" cy="244" r="76"/><rect x="150" y="220" width="350" height="100" rx="50"/></g>
              <rect x="230" y="128" width="180" height="194" rx="10" fill="#7a8796"/><rect x="242" y="140" width="156" height="170" rx="5" fill="#39434f"/>${idcard(282, 180, -8)}${idcard(358, 186, 7)}${idcard(286, 252, 6)}${idcard(356, 258, -9)}`, { c: "h" })}
          ${d.g("shut", 0, 0, `<rect x="242" y="140" width="156" height="170" rx="5" fill="#8c9aa8"/><circle cx="380" cy="226" r="9" fill="#39434f"/><path d="M262 168h116M262 186h116" stroke="#69778a" stroke-width="6"/>`, { c: "h" })}
          ${d.g("swing", 0, 0, `<path d="M398 140L470 118V300L398 310Z" fill="#8c9aa8" stroke="#59616d" stroke-width="3"/><circle cx="450" cy="214" r="8" fill="#39434f"/>`, { c: "h" })}
          ${d.sign("four", 320, 60, "Open for 4 months", { size: 30, fill: "#ffb3a7" })}`,
        lines: [
          { say: "They waited for seven weeks.", cap: "They waited for 7 weeks.", gap: 0.8, do: (s) => { s.show("c0", "c1", "c2", "c3", "c4", "c5", "c6", "seven"); } },
          { say: "Later, somebody found a cloud account that nobody knew about. Inside were scanned identity papers of business owners.", do: (s) => { s.hide("c0", "c1", "c2", "c3", "c4", "c5", "c6", "seven"); s.show("cloud"); } },
          { say: "And for four months, anyone could read them.", cap: "And for 4 months, anyone could read them.", gap: 0.8, do: (s) => { s.show("swing", "four"); s.cam(320, 190, 1.08); } },
        ] },
      { name: "How it works", draw: (d) => flow(d, d.text(548, 368, "🔓", { size: 34, id: "lock", c: "h" })),
        lines: [
          { say: "The safe way was simple. Ask the review, wait for a yes, and get safe storage.", do: (s) => { s.go("team", "rev", { t: "please", stop: true }); } },
          { say: "The review was there to stop risks. So why was the risk now bigger?", gap: 0.8, do: (s) => { s.show("own", "lock"); } },
        ] },
      { name: "Back at the stall", draw: (d) => d.talk(d.stall(), W, { extra: d.kettle() + d.bubble("where", 500, 88, "Where do they go in?", { fill: "#fff1cf" }) + d.bubble("hole", 300, 88, "The hole!", { w: 130 }) + d.g("cap", 58, 352, `<path d="M-36 4q0 -38 36 -38t36 38z" fill="#1f3f63"/><rect x="-44" y="0" width="92" height="11" rx="5" fill="#132b45"/><circle cy="-15" r="8" fill="#ffd54a"/>`, { c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "The team broke the rules. The rules must be stricter!", do: (s) => { s.look("jyotsna", 1.25); } },
          { by: "phoolchand", say: "At the park, the guard checks every bag. The queue goes round the corner. So where do people go in?", gap: 0.8, do: (s) => { s.cam(); s.show("where"); } },
          { by: "jyotsna", say: "Through the hole in the fence?", gap: 0.8, do: (s) => { s.show("hole"); } },
          { by: "phoolchand", say: "Even the guard, when he's late.", gap: 0.8, do: (s) => { s.show("cap"); s.cam(300, 260, 1.08); } },
        ] },
      { name: "You decide", draw: (d) => `${nightOffice(d, `<rect x="40" y="282" width="560" height="16" rx="5" fill="#7a5236"/><path d="M70 298v90M570 298v90" stroke="#7a5236" stroke-width="14"/>`)}<rect x="265" y="190" width="110" height="80" rx="8" fill="#39434f"/><rect x="273" y="198" width="94" height="64" rx="3" fill="#cfe3f5"/><path d="M320 270v12" stroke="#39434f" stroke-width="12"/>${idcard(320, 230, -5)}
          ${d.sign("any", 320, 100, "Anyone can read this", { size: 34, fill: "#ffd54a", c: "" })}`,
        lines: [
          { say: "Now you. This must not happen again. What do you do?", gap: 0.8, ask: [{ l: "A", t: "Block open storage automatically, everywhere" }, { l: "B", t: "Add a second review meeting" }, { l: "C", t: "Ask all teams for more patience" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! No cloud storage can be open to everyone. It works at once, and nobody waits.",
            B: "It feels safer. But the queue gets longer, and the hole more attractive. A is better: an automatic rule.",
            C: "That's friendly. But the next date with a partner comes soon. A is better: an automatic rule." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#a9d08a"/>
          <path d="M20 200C40 60 100 40 130 110S200 200 230 110S290 90 320 100S440 40 470 110S560 190 620 100" stroke="#e6cf9c" stroke-width="30" fill="none" stroke-linecap="round"/>
          <path d="M20 318H620" stroke="#e6cf9c" stroke-width="30" stroke-linecap="round"/>
          <path d="M320 0V66M320 138V282M320 354V400" stroke="#8a5a35" stroke-width="20"/><path d="M288 66h64M288 138h64" stroke="#7a4b2a" stroke-width="12" stroke-linecap="round"/>
          ${d.text(392, 36, "Gate", { size: 24, w: 800 })}${d.text(392, 374, "Hole", { size: 24, w: 800 })}
          ${d.g("turtle", 90, 62, `<path d="M-30 10v12M18 10v12" stroke="#5f7f3f" stroke-width="10" stroke-linecap="round"/><circle cx="38" cy="2" r="12" fill="#8fb35f"/><circle cx="42" cy="-1" r="2.500" fill="#222"/><path d="M-36 10Q-34 -30 -2 -30Q30 -30 32 10Z" fill="#4f7f45"/><path d="M-18 -18L-10 6M6 -22L14 4" stroke="#8fb35f" stroke-width="4"/>`, { c: "h" })}
          ${d.g("rabbit", 90, 310, `<ellipse cx="-8" cy="4" rx="28" ry="18" fill="#f4f1ea"/><circle cx="-36" cy="0" r="8" fill="#fff"/><circle cx="20" cy="-10" r="15" fill="#f4f1ea"/><path d="M16 -22q-14 -30 -2 -32q10 8 10 30M26 -22q0 -32 12 -28q4 14 -6 30" fill="#f4f1ea" stroke="#c9c0b0" stroke-width="2"/><circle cx="24" cy="-13" r="2.800" fill="#222"/><path d="M-20 20h16M8 18h16" stroke="#c9c0b0" stroke-width="7" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("now", 320, 248, "Only for now", { size: 22, fill: "#fff1cf" })}
          ${d.rule("Look at the risk a rule really removes.", "Not at the risk it talks about.")}`,
        lines: [
          { say: "Nobody wanted to do harm. The team wanted it only for a short time.", do: (s) => { s.show("now"); s.cam(320, 260, 1.15); } },
          { say: "But the unsafe way was fast, and the safe way was slow.", gap: 0.8, do: (s) => { s.cam(); s.show("turtle", "rabbit"); s.move("turtle", 56, 30); s.move("rabbit", 440, 0); } },
          { say: "Look at the risk a rule really removes. Not at the risk it talks about.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => flow(d, `${d.g("green", 0, 0, `<rect x="462" y="112" width="172" height="250" rx="16" fill="none" stroke="#35c46a" stroke-width="7"/>${[128, 166, 204, 242, 280, 318].map((y) => `<path d="M454 ${y + 22}v-30l8 -8l8 8v30z" fill="#35c46a"/>`).join("")}`, { c: "h" })}${d.text(548, 344, "🔓", { size: 30, id: "lock" })}${d.text(548, 344, "🔒", { size: 30, id: "shut", c: "h" })}${d.sign("once", 290, 322, "Stopped at once", { size: 26, fill: "#c8edb0" })}`, true),
        lines: [
          { say: "An automatic rule for all storage would have stopped this at once. No meeting, no queue.", gap: 0.8, do: (s) => { s.show("green", "shut", "once"); s.hide("lock"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Make the safe way the fast way.", "And let a rule close the hole for everybody.", "Only the goat is a little sad.",
          `<rect x="12" y="120" width="186" height="210" rx="16" fill="#cfeaf5"/><path d="M12 290h186v40H12z" fill="#93bf72"/>${goat(d, "goat", 154, 244, { s: 0.9 })}${fence(20, 76, 232)}${fence(130, 192, 232)}<path d="M76 240V330" stroke="#7a4b2a" stroke-width="10" stroke-linecap="round"/><path d="M80 250l40 -16v74l-40 18z" fill="#d8a566" stroke="#7a4b2a" stroke-width="4"/><path d="M128 240V330" stroke="#7a4b2a" stroke-width="10" stroke-linecap="round"/>`),
        lines: [
          { by: "raghunandan", say: "Make the safe way the fast way.", do: (s) => { s.show("l1"); } },
          { by: "jyotsna", say: "And let a rule close the hole for everybody.", do: (s) => { s.show("l2"); } },
          { by: "phoolchand", say: "Only the goat is a little sad.", gap: 0.8, do: (s) => { s.show("l3"); s.move("goat", 0, -14); } },
          { say: "That's the story in two minutes. The details are on the page.", do: (s) => { s.cam(320, 200, 1.04); } },
        ] },
    ] };
})();
