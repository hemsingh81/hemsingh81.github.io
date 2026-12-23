/* The film of a war story of React effects: thirty alarm clocks in one drawer */
(() => {
  const T = window.LabFilm.team;
  const COL = ["#e8735a", "#4aa89a", "#e8b04a", "#7b8fd0", "#d67ba8", "#8ab55a"];
  // a round alarm clock; photo = a small creator's face on the dial
  const clock = (d, id, x, y, s, k = 0, c = "", photo = false, grey = false) => d.g(id, x, y, `
    <path d="M-20 26l-9 12M20 26l9 12" stroke="#5a4336" stroke-width="6" stroke-linecap="round"/>
    <circle cx="-21" cy="-27" r="12" fill="${grey ? "#9a9a9a" : "#e9c46a"}"/><circle cx="21" cy="-27" r="12" fill="${grey ? "#9a9a9a" : "#e9c46a"}"/><path d="M-8 -36h16" stroke="#5a4336" stroke-width="5" stroke-linecap="round"/>
    <circle r="31" fill="${grey ? "#a9a9a9" : COL[k % 6]}"/><circle r="23" fill="${grey ? "#e4e4e4" : "#fffaf0"}"/>
    ${photo ? `<circle cy="3" r="11" fill="#b97a4b"/><path d="M-12 1C-12 -16 12 -16 12 1C6 -6 -6 -6 -12 1Z" fill="#2a211d"/><circle cx="-4" cy="3" r="1.8" fill="#1d1a19"/><circle cx="4" cy="3" r="1.8" fill="#1d1a19"/><path d="M-4 8q4 4 8 0" stroke="#1d1a19" stroke-width="2" fill="none"/>`
      : `<path d="M0 0V-16M0 0L11 6" stroke="#333" stroke-width="3.5" stroke-linecap="round"/><circle r="3" fill="#c0392b"/>`}`, { s, c });
  const win = (x, y) => `<rect x="${x}" y="${y}" width="104" height="92" rx="6" fill="#27335e" stroke="#7a5a45" stroke-width="7"/><path d="M${x + 52} ${y}v92M${x} ${y + 46}h104" stroke="#7a5a45" stroke-width="4"/><circle cx="${x + 76}" cy="${y + 24}" r="13" fill="#ffe9b0"/>`;
  const tick = (d, id, x, y) => d.g(id, x, y, d.text(0, 0, "tick", { size: 19, w: 800, fill: "#ffe3a0" }), { c: "h" });
  const sofa = (col = "#6f8f86") => `<rect x="30" y="210" width="190" height="130" rx="28" fill="${col}"/><rect x="18" y="292" width="214" height="62" rx="18" fill="${col}"/><rect x="18" y="292" width="214" height="62" rx="18" fill="#0002"/><path d="M44 354v16M206 354v16" stroke="#5a4336" stroke-width="10"/>`;
  const lampPlant = () => `<path d="M270 372V128" stroke="#5a4336" stroke-width="5"/><path d="M244 132l12 -42h28l12 42z" fill="#ffd98a"/><ellipse cx="270" cy="374" rx="24" ry="6" fill="#5a4336"/>
    <path d="M578 318c-44 -20 -44 -66 -22 -78c4 30 16 36 22 56c-2 -44 8 -76 30 -84c10 40 -6 62 -24 84c14 -18 30 -26 44 -22c-6 26 -24 40 -46 44z" fill="#5f9460"/><path d="M556 316h50l-8 50h-34z" fill="#b9603f"/>`;
  const viewer = (d, s = 1.05) => d.person("viewer", 122, 270, { style: "long", hair: "#231a18", cloth: "#a5557c", skin: "#b97a4b", bindi: true, s });
  const face = (d, id, x, y, k) => d.g(id, x, y, `<circle r="17" fill="${COL[k % 6]}"/><circle cy="1" r="10" fill="#c58a5a"/><path d="M-11 0C-11 -15 11 -15 11 0C5 -6 -5 -6 -11 0Z" fill="#2a211d"/><circle cx="-3.5" cy="1" r="1.6"/><circle cx="3.5" cy="1" r="1.6"/>`, { c: "h" });
  const chest = (d, q = "") => `<ellipse cx="320" cy="388" rx="230" ry="10" fill="#0004"/>
    <path d="M140 226H500V382H140Z" fill="#96603a"/><path d="M128 214H512V230H128Z" fill="#b67c4c"/>
    <path d="M160 230H480V290H160Z" fill="#4a2c1b"/>`;
  const front = (d) => `<path d="M148 280H492V332H148Z" fill="#b67c4c"/><path d="M148 280H492V290H148Z" fill="#fff3"/><circle cx="320" cy="308" r="10" fill="#f1cf6a"/><path d="M162 344H478V374H162Z" fill="#a86e42"/><circle cx="320" cy="359" r="7" fill="#f1cf6a"/>`;
  const stall = (d, extra = "") => d.talk(d.stall(), ["raghunandan", "jyotsna", "phoolchand"], { extra: d.kettle() + extra });
  const phoneFace = (d) => d.phone("ph", 320, 330, `<circle cy="-36" r="30" fill="#4aa89a"/><circle cy="-34" r="18" fill="#c58a5a"/><path d="M-19 -36C-19 -62 19 -62 19 -36C9 -46 -9 -46 -19 -36Z" fill="#2a211d"/><circle cx="-6" cy="-34" r="2.6"/><circle cx="6" cy="-34" r="2.6"/><path d="M-6 -25q6 5 12 0" stroke="#1d1a19" stroke-width="2.5" fill="none"/><path d="M-30 12h60M-24 28h48" stroke="#b9c8dd" stroke-width="7" stroke-linecap="round"/>`, { s: 0.75, c: "h" });
  const boxes = (h) => ({ profile: [1, 2, "Profile", "👤", { c: h }], badge: [2, 2, "Badge", "", { c: h }], timer: [3, 2, "Timer", "⏰", { c: h }], server: [4, 2, "Server", "🖥️", { c: h }] });
  const links = ["profile>badge", "badge>timer", "timer>server"];
  // the chest with one clock on top, small, for the lesson page
  const thing = (d) => `${clock(d, "top", 104, 160, 1.15, 0)}
    <path d="M26 204H184V334H26Z" fill="#96603a"/><path d="M20 196H190V210H20Z" fill="#b67c4c"/><path d="M38 220H172V256H38Z" fill="#4a2c1b"/>
    ${[0, 1, 2, 3].map((k) => clock(d, "in" + k, 58 + k * 31, 250, 0.48, k + 1)).join("")}
    <path d="M32 252H178V286H32Z" fill="#b67c4c"/><circle cx="105" cy="269" r="7" fill="#f1cf6a"/><path d="M40 296H170V324H40Z" fill="#a86e42"/><circle cx="105" cy="310" r="5" fill="#f1cf6a"/>
    ${d.g("zz", 160, 108, d.text(0, 0, "Z z z", { size: 24, w: 800, fill: "#8a6a3a" }), { c: "h" })}`;

  window.LabFilm.films["react-effects-war2"] = { title: "Thirty alarm clocks in one drawer", cast: { ...T },
    scenes: [
      { name: "The drawer", draw: (d) => `<rect width="640" height="400" fill="#4a5688"/><path d="M0 320H640V400H0Z" fill="#6a5570"/>${win(20, 36)}
          <circle cx="320" cy="260" r="215" fill="#ffb45a" opacity=".3"/><g transform="translate(320 388) scale(1.18) translate(-320 -388)">${chest(d)}
          ${clock(d, "c0", 320, 252, 1.45, 0)}
          ${[[238, 1], [402, 2], [197, 3], [443, 4], [280, 5], [360, 3]].map(([x, k], i) => clock(d, "c" + (i + 1), x, i > 3 ? 222 : 258, i > 3 ? 1 : 1.2, k, "h")).join("")}
          ${front(d)}</g>
          ${tick(d, "t_a", 150, 180)}${tick(d, "t_b", 500, 172)}${tick(d, "t_c", 562, 240)}
          ${d.title("Thirty alarm clocks", "in one drawer", 60)}`,
        lines: [
          { say: "Every evening, one more clock goes into this drawer. And nobody takes one out.", gap: 0.8, do: (s) => { s.show("c1", "c2", "c3", "c4", "c5", "c6", "t_a", "t_b", "t_c"); s.cam(320, 215, 1.04); } },
        ] },
      { name: "The stall", draw: (d) => stall(d, `${phoneFace(d)}
          ${d.sign("live", 372, 250, "Live viewers", { fill: "#e5484d", ink: "#fff", size: 19 })}
          ${d.sign("five", 225, 100, "Every 5 seconds", { fill: "#fff1cf", size: 20 })}`),
        lines: [
          { by: "raghunandan", say: "It was at a site where creators have profiles.", gap: 0.4, do: (s) => { s.show("ph"); s.cam(300, 250, 1.12); } },
          { by: "raghunandan", say: "Each had a small badge: how many people are watching?", gap: 0.8, do: (s) => { s.show("live", "five"); s.cam(330, 220, 1.1); } },
          { by: "jyotsna", say: "And it asks the server every five seconds? That's not much!", cap: "And it asks the server every 5 seconds? That's not much!", gap: 0.8, do: (s) => s.cam(320, 240, 1.18) },
        ] },
      { name: "The empty battery", draw: (d) => `${d.room("#e6ddd0", "#bca58c", { sky: "" })}${win(470, 30).replace("#27335e", "#e9a879")}
          ${lampPlant()}${sofa()}${viewer(d)}
          <path d="M296 334H408V346H296ZM306 346V386M398 346V386" stroke="#8a5a35" stroke-width="8" fill="#8a5a35"/>
          ${d.g("cup", 176, 300, `<path d="M-16 -14h32l-5 34h-22z" fill="#fff"/><path d="M-13 -8h26l-1 9h-24z" fill="#a85f2c"/><path d="M-4 -20q-7 -9 0 -18M8 -20q-7 -9 0 -18" stroke="#fff" stroke-width="3" fill="none"/><circle cx="-16" cy="6" r="9" fill="#b97a4b"/>`, { c: "h" })}
          ${d.phone("big", 390, 208, `${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => face(d, "f" + k, -26 + (k % 3) * 26, -36 + Math.floor(k / 3) * 38, k).replace('scale(1)', 'scale(.7)')).join("")}
            <rect x="-30" y="-74" width="56" height="18" rx="4" fill="#fff" stroke="#46586a" stroke-width="2"/><rect x="26" y="-69" width="5" height="8" fill="#46586a"/>
            <g data-id="full"><rect x="-27" y="-71" width="50" height="12" rx="2" fill="#35c46a"/></g><g data-id="low" class="h"><rect x="-27" y="-71" width="10" height="12" rx="2" fill="#e5484d"/></g>`, { s: 1.5 })}
          ${d.sign("thirty", 390, 40, "30 profiles", { size: 22, fill: "#fff1cf" })}
          ${d.bubble("b1", 220, 62, "My battery!", { fill: "#fff" })}${d.bubble("b2", 196, 120, "Mine too!", { fill: "#fff" })}
          ${d.sign("alarms", 530, 190, ["🔕 Company", "alarms: quiet"], { size: 18 })}`,
        lines: [
          { say: "A viewer looks at thirty profiles, one after the other. Then she drinks her tea.", cap: "A viewer looks at 30 profiles, one after the other. Then she drinks her tea.", gap: 0.4, do: (s) => { s.show("thirty", "f0", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "cup"); s.move("big", -25, 22, 0.75); } },
          { say: "The phone just lies there. But its battery gets empty.", gap: 0.6, do: (s) => { s.hide("thirty", "full"); s.show("low"); s.cam(345, 240, 1.4); } },
          { say: "Many people wrote about their batteries. The company's own alarms were still quiet.", gap: 0.6, do: (s) => { s.cam(); s.show("b1", "b2", "alarms"); } },
        ] },
      { name: "How the badge works", draw: (d) => d.system(boxes("h"), links, `
          ${clock(d, "tc", 396, 92, 0.95, 0, "h")}
          ${d.sign("count", 244, 226, "👀 12", { size: 22, fill: "#ffd54a" })}
          ${[0, 1, 2, 3, 4, 5].map((k) => d.g("q" + k, 440 + (k % 3) * 54, 232 + Math.floor(k / 3) * 46, `<circle r="19" fill="#ffd54a"/>${d.text(0, 8, "?", { size: 24, w: 800 })}`, { c: "h" })).join("")}
          ${d.num("six", 230, 306, "6", "questions a second")}`),
        lines: [
          { say: "You open a profile. Its badge starts a timer, a small clock.", gap: 0.4, do: (s) => s.show("profile", "badge", "timer", "tc") },
          { say: "The timer asks the server, and the badge shows the number.", gap: 0.4, do: (s) => { s.show("server"); s.go("timer", "server", { t: "how many?" }); s.show("count"); } },
          { say: "There's one badge on the screen. So why does the server get six questions a second?", cap: "There's one badge on the screen. So why does the server get 6 questions a second?", gap: 1, do: (s) => { s.hide("count"); s.show("q0", "q1", "q2", "q3", "q4", "q5", "six"); [0, 300, 600, 900].forEach((w) => s.go("timer", "server", { t: "?", wait: w })); } },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => stall(d, `
          ${d.sign("minute", 320, 345, "Once a minute?", { size: 21, fill: "#fff1cf" })}
          ${d.g("drawer", 322, 100, `<rect x="-112" y="-36" width="224" height="68" rx="8" fill="#96603a"/><rect x="-102" y="-28" width="204" height="40" fill="#4a2c1b"/>
            <g data-id="ticks">${[0, 1, 2, 3, 4].map((k) => clock(d, "d" + k, -76 + k * 38, -6, 0.62, k)).join("")}</g>
            <rect x="-112" y="8" width="224" height="26" rx="6" fill="#b67c4c"/><circle cy="21" r="6" fill="#f1cf6a"/>`, { c: "h" })}
          ${d.g("sing", 322, 46, d.text(-150, 40, "♪", { size: 34, w: 800, fill: "#ffd54a" }) + d.text(148, 30, "♫", { size: 34, w: 800, fill: "#ffd54a" }) + d.text(166, 76, "♪", { size: 28, w: 800, fill: "#ffd54a" }), { c: "h" })}`),
        lines: [
          { by: "jyotsna", say: "Then let's ask only once a minute!", gap: 0.4, do: (s) => { s.show("minute"); s.look("jyotsna", 1.25); } },
          { by: "phoolchand", say: "My uncle loves alarm clocks. For every new one, the old one goes into the drawer.", gap: 0.4, do: (s) => { s.hide("minute"); s.show("drawer"); s.cam(360, 200, 1.1); } },
          { by: "phoolchand", say: "Tell me, does he switch the old one off first?", gap: 0.8, do: (s) => { s.on("ticks", "shake"); s.cam(360, 195, 1.12); } },
          { by: "jyotsna", say: "No! And at six in the morning, the whole drawer sings!", gap: 0.8, do: (s) => { s.off("ticks", "shake"); s.on("drawer", "hop"); s.show("sing"); s.cam(320, 200, 1.15); } },
        ] },
      { name: "You decide", draw: (d) => `<rect width="640" height="400" fill="#262c4c"/><path d="M0 320H640V400H0Z" fill="#3a3352"/>${win(506, 36)}
          ${lampPlant().replace("#ffd98a", "#8d7a54")}${sofa("#4c6660")}
          <path d="M340 320H470V332H340ZM352 332V376M458 332V376" stroke="#6b4a35" stroke-width="8" fill="#6b4a35"/>
          <circle cx="405" cy="296" r="50" fill="#bfe0f2" opacity=".18"/>${d.phone("p", 405, 292, "", { s: 0.34, glass: "#cfe6ff" })}
          ${d.sign("six", 350, 140, ["6 questions", "a second"], { size: 34, c: "", fill: "#fff1cf" })}`,
        lines: [
          { say: "Now you. One quiet page asks and asks. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Ask only once a minute" }, { l: "B", t: "Stop the old clock first" }, { l: "C", t: "Buy a stronger server" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "That helps the battery a little. But each new profile still adds one more clock. B is better: stop the old clock first.",
            B: "Good choice! Then there's only one.",
            C: "Then the server is fine. But the phone still works all the time, and the battery gets empty. B is better: stop the old clock first." } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e9d3b0"/><path d="M0 330H640V400H0Z" fill="#b98a5c"/>
          <path d="M40 130H600V380H40Z" fill="#96603a"/><path d="M60 146H580V330H60Z" fill="#4a2c1b"/>
          ${Array.from({ length: 18 }, (_, k) => clock(d, "k" + k, 108 + (k % 6) * 85, 186 + Math.floor(k / 6) * 62, 0.95, k + Math.floor(k / 6), "h", true)).join("")}
          <path d="M28 330H612V384H28Z" fill="#b67c4c"/><path d="M28 330H612V340H28Z" fill="#fff3"/><circle cx="320" cy="360" r="11" fill="#f1cf6a"/>
          ${d.num("thirty", 320, 72, "30", "timers in one page")}
          ${d.rule("If you start it, stop it too.", "It won't stop alone.")}`,
        lines: [
          { say: "Each new profile started a new timer. And the old one never stopped.", gap: 0.4, do: (s) => s.show("k0", "k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8") },
          { say: "Thirty profiles, thirty timers. And all of them asked.", cap: "30 profiles, 30 timers. And all of them asked.", gap: 0.6, do: (s) => s.show("k9", "k10", "k11", "k12", "k13", "k14", "k15", "k16", "k17", "thirty") },
          { say: "If you start something, stop it too. It won't stop alone.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system(boxes(""), links, `
          ${clock(d, "old", 396, 92, 0.95, 0)}${clock(d, "off", 334, 92, 0.85, 0, "h", false, true)}${clock(d, "new", 446, 92, 0.95, 1, "h")}
          ${d.g("hand", 300, 62, `<path d="M-60 -34L-6 -6" stroke="#8c6a52" stroke-width="20" stroke-linecap="round"/><circle r="15" fill="#c58a5a"/><path d="M4 0L24 8" stroke="#c58a5a" stroke-width="10" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("clean", 320, 246, "Cleanup: stop the old timer", { size: 22, fill: "#a9ecc4" })}
          ${d.sign("strict", 320, 300, "Strict Mode: 2 questions?", { size: 22, fill: "#fff1cf" })}
          ${d.then("Before: 30 timers", "Now: 1 timer", 340)}`),
        lines: [
          { say: "One line of code repaired it: a cleanup, a stop for every start.", gap: 0.5, do: (s) => { s.hide("old"); s.show("off", "hand", "new", "clean", "before", "after"); } },
          { say: "Strict Mode, a helper for developers, could have shown it early: two questions, not one.", cap: "Strict Mode, a helper for developers, could have shown it early: 2 questions, not 1.", gap: 0.6, do: (s) => { s.hide("before", "after", "clean", "off", "hand"); s.show("strict"); s.go("timer", "server", { t: "?" }); s.go("timer", "server", { t: "?", wait: 500 }); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", "Every start needs its stop.", "Look what a quiet page asks", "One clock is enough", thing(d)),
        lines: [
          { by: "raghunandan", say: "Every start needs its stop.", gap: 0.5, do: (s) => s.show("l1") },
          { say: "And look sometimes at what a quiet page asks.", gap: 0.5, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "Tomorrow I'll visit that drawer. With cotton in my ears!", gap: 0.8, do: (s) => { s.show("l3", "zz"); s.cam(300, 210, 1.04); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
