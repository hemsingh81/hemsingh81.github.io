/* The film of security case 2: the key that nobody missed */
(() => {
  const T = window.LabFilm.team;
  const jar = (d, id, x, y, s = 1, level = true) => d.g(id, x, y, `<rect x="-32" y="-40" width="64" height="80" rx="12" fill="#eef5f0cc" stroke="#9db4a8" stroke-width="3"/><g data-id="${id}-in" class="slow"><rect x="-27" y="-20" width="54" height="55" rx="8" fill="#c8872f"/><g fill="#8aa84a"><circle cx="-12" cy="-4" r="8"/><circle cx="10" cy="10" r="9"/><circle cx="-6" cy="22" r="7"/></g></g><rect x="-26" y="-52" width="52" height="15" rx="5" fill="#b4473c"/>`, { s });
  const fridge = (d, x, y, s = 1, id = "fr", c = "") => d.g(id, x, y, `<rect x="-76" y="-150" width="152" height="300" rx="16" fill="#bcd8e4" stroke="#8aabbb" stroke-width="4"/><path d="M-76 -54H76" stroke="#8aabbb" stroke-width="4"/><rect x="50" y="-36" width="10" height="70" rx="5" fill="#7d9aaa"/><rect x="18" y="-34" width="26" height="42" rx="5" fill="#46586a"/><g fill="#dfe8f0">${[0, 1, 2].map((r) => [0, 1].map((k) => `<circle cx="${25 + k * 12}" cy="${-24 + r * 12}" r="4"/>`).join("")).join("")}</g><rect x="-48" y="-126" width="58" height="44" rx="3" fill="#dcecf3" stroke="#a5c2d0" stroke-dasharray="4 4" stroke-width="2"/>`, { s, c });
  const key = (d, id, x, y, s = 1, c = "") => d.g(id, x, y, `<circle cx="-16" r="12" fill="none" stroke="#f2c94c" stroke-width="7"/><path d="M-4 0H30M18 0v13M28 0v11" stroke="#f2c94c" stroke-width="7" fill="none" stroke-linecap="round"/>`, { s, c });
  const machines = (d) => [0, 1, 2, 3].map((r) => d.g("row" + r, 0, 0, Array.from({ length: 10 }, (_, k) => `<rect x="${44 + k * 56}" y="${150 + r * 56}" width="42" height="40" rx="5" fill="#5b78a8"/><path d="M${52 + k * 56} ${164 + r * 56}h26M${52 + k * 56} ${174 + r * 56}h26" stroke="#2b3550" stroke-width="3"/><circle cx="${75 + k * 56}" cy="${183 + r * 56}" r="3.5" fill="#9ff0bd"/>`).join(""), { c: "h" })).join("");
  const hall = () => `<rect width="640" height="400" fill="#1c2140"/><circle cx="560" cy="62" r="30" fill="#ffe9b0"/><circle cx="548" cy="55" r="26" fill="#1c2140"/><rect x="520" y="26" width="80" height="76" fill="none" stroke="#4a5484" stroke-width="6"/><path d="M0 132H640V400H0Z" fill="#252b52"/>${Array.from({ length: 40 }, (_, k) => `<rect x="${44 + (k % 10) * 56}" y="${150 + Math.floor(k / 10) * 56}" width="42" height="40" rx="5" fill="#333a63"/>`).join("")}`;

  window.LabFilm.films["lock-c02"] = { title: "The key that nobody missed", cast: { ...T },
    scenes: [
      { name: "The fridge", draw: (d) => `<rect width="640" height="400" fill="#eee3d0"/><path d="M0 326H640V400H0Z" fill="#c9a97e"/><rect x="28" y="56" width="140" height="140" rx="8" fill="#cfe6f2" stroke="#8a5a35" stroke-width="7"/><path d="M98 56v140M28 126h140" stroke="#8a5a35" stroke-width="4"/>
          <path d="M80 236h56l-9 44h-38z" fill="#c2704a"/><g fill="#5f9a6a"><ellipse cx="94" cy="212" rx="14" ry="30" transform="rotate(-28 94 212)"/><ellipse cx="124" cy="212" rx="14" ry="30" transform="rotate(28 124 212)"/><ellipse cx="108" cy="202" rx="13" ry="34"/></g><rect x="56" y="280" width="104" height="14" rx="5" fill="#8a5a35"/><path d="M70 294v60M146 294v60" stroke="#8a5a35" stroke-width="9"/>
          <rect x="460" y="270" width="160" height="18" rx="6" fill="#a8743f"/><path d="M478 288v66M602 288v66" stroke="#8a5a35" stroke-width="10"/>
          ${fridge(d, 318, 240)}
          ${d.g("open", 318, 280, `<rect x="-70" y="-90" width="140" height="180" rx="8" fill="#f4fbff" stroke="#8aabbb" stroke-width="4"/><path d="M-70 46H70" stroke="#b9d2de" stroke-width="5"/>${jar(d, "j", 0, 4, 1.05)}<path d="M76 -90L130 -74V106L76 90Z" fill="#bcd8e4" stroke="#8aabbb" stroke-width="4"/>`, { c: "h" })}
          ${d.g("note", 289, 136, `<rect x="-27" y="-20" width="54" height="40" rx="3" fill="#ffe58a"/><path d="M-17 -7h34M-17 3h34M-17 12h20" stroke="#8a6a3a" stroke-width="3"/>`)}
          ${d.g("t1", 320, 40, d.text(0, 0, "The key", { size: 36, w: 800 }))}${d.g("t2", 320, 74, d.text(0, 0, "that nobody missed", { size: 30, w: 800, fill: "#a5522c" }))}`,
        lines: [
          { say: "Once, a note with the number hung on this fridge. For one day.", gap: 0.5 },
          { say: "The note is gone. So why does the pickle still disappear?", gap: 1, do: (s) => { s.hide("note", "t1", "t2"); s.show("open"); s.cam(330, 260, 1.3); s.move("j-in", 0, 26); } },
        ] },
      { name: "The bill", draw: (d) => `${d.tala()}${d.who("vikramaditya", 160, 262, 1.3)}${d.who("damayanti", 480, 262, 1.3)}${d.table()}
          ${d.g("bill", 340, 362, `<rect x="-36" y="-24" width="72" height="54" rx="4" fill="#fff" transform="rotate(-6)"/><path d="M-22 -10h44M-22 2h44M-22 14h28" stroke="#9fb3c4" stroke-width="3"/>`)}
          ${d.g("jarg", 254, 342, jar(d, "j", 0, 0, 0.9) + `<ellipse cx="-27" cy="8" rx="13" ry="10" fill="#94592f"/>`, { c: "" })}
          ${d.num("off", 320, 160, "900", "offices")}
          ${d.g("bars", 0, 0, `<rect x="228" y="92" width="184" height="142" rx="14" fill="#22303cee"/>${d.bars("b", 244, 124, 150, [["Normal", 96000, "96,000", "#8fc1ff"], ["This weekend", 290880, "290,880", "#ffd166"]], { c: "" })}`, { c: "h" })}`,
        lines: [
          { say: "Vikramaditya brings lunch to nine hundred offices. Today he brings a bill.", cap: "Vikramaditya brings lunch to 900 offices. Today he brings a bill.", gap: 0.4, do: (s) => { s.look("vikramaditya", 1.2); s.show("off"); } },
          { by: "vikramaditya", say: "Our weekend in the cloud cost three times as much. The pickle is private.", gap: 0.8, do: (s) => { s.hide("off"); s.cam(); s.show("bars"); } },
          { by: "damayanti", say: "Why did you bring it, then?", gap: 0.7, do: (s) => { s.hide("bars"); s.look("damayanti", 1.3); } },
          { by: "vikramaditya", say: "Every Monday, somebody has eaten from my jar. And that fridge has a lock!", gap: 0.8, do: (s) => { s.cam(230, 280, 1.4); s.move("jarg", -34, 0); } },
        ] },
      { name: "The puzzle", draw: (d) => `${hall()}${machines(d)}
          ${d.sign("forty", 250, 72, "40 machines", { size: 30, fill: "#fff1cf" })}
          ${d.g("log", 320, 210, `<rect x="-118" y="-76" width="236" height="152" rx="10" fill="#fffdf6"/><rect x="-118" y="-76" width="236" height="34" rx="10" fill="#46586a"/>${d.text(0, -52, "Log", { size: 18, w: 800, fill: "#fff" })}${d.text(0, -4, "Started by:", { size: 22, w: 600 })}${d.text(0, 42, "kitchen-deploy", { size: 27, w: 800, fill: "#a5522c" })}`, { c: "h" })}
          ${d.g("rice", 110, 214, `<circle r="52" fill="#fff"/><circle r="40" fill="#e8eef2"/><path d="M-28 8Q-22 -26 2 -22Q28 -24 30 8Q4 24 -28 8Z" fill="#fffdf0"/><circle cx="-8" cy="-8" r="5" fill="#5f9a4c"/><circle cx="12" cy="0" r="5" fill="#e0a93a"/>`, { c: "h slow" })}
          ${d.g("q", 500, 250, d.text(0, 0, "?", { size: 90, w: 800, fill: "#ffd54a" }), { c: "h" })}`,
        lines: [
          { say: "On Friday night, forty big machines start. Far away, where the company has nothing.", cap: "On Friday night, 40 big machines start. Far away, where the company has nothing.", gap: 0.5, do: (s) => { s.show("row0", "row1", "row2", "row3"); s.show("forty"); } },
          { say: "No person started them. The name in the log is a program.", gap: 0.6, do: (s) => { s.hide("forty"); s.show("log"); } },
          { say: "It normally uploads menu pictures. So who's using its name?", gap: 1, do: (s) => { s.show("rice", "q"); s.move("rice", 36, 0); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ code: [1, 2.6, "Code", "📄"], job: [1.6, 1.3, "Upload job"], door: [2.8, 2.6, "Cloud door", "🚪"], pics: [4, 1.3, "Pictures", "🖼️"], mach: [4, 3.6, "Machines"] }, ["code>job", "job>door", "door>pics", "door>mach"], `
          ${key(d, "k", 92, 270, 1.1, "h")}${d.sign("nine", 92, 326, "9 minutes", { size: 22, fill: "#ffd1a8" })}${d.sign("gone", 130, 326, "✓ Removed!", { size: 22, fill: "#a9ecc4" })}`),
        lines: [
          { say: "The upload job shows a key at the cloud door. Then it saves its pictures.", gap: 0.4, do: (s) => { s.go("job", "door", { t: "🔑 key" }); s.go("door", "pics", { t: "picture", wait: 1600 }); } },
          { say: "Fourteen months ago, this key was in the code by mistake. For nine minutes.", cap: "14 months ago, this key was in the code by mistake. For 9 minutes.", gap: 0.6, do: (s) => { s.show("k", "nine"); } },
          { say: "Then somebody took it out. Everybody was happy.", gap: 0.8, do: (s) => { s.hide("k", "nine"); s.show("gone"); } },
        ] },
      { name: "The team talks", draw: (d) => d.talk(`${d.tala()}${fridge(d, 566, 190, 0.7, "fr", "h")}`, ["somnath", "padmaja", "trivikram", "vikramaditya"], { extra: `
          ${d.g("hood", 190, 82, `<ellipse rx="86" ry="62" fill="#fff"/><circle cx="-58" cy="66" r="10" fill="#fff"/><path d="M-44 40C-46 -20 -26 -46 0 -46C26 -46 46 -20 44 40Z" fill="#3b4256"/><ellipse cy="6" rx="22" ry="26" fill="#151826"/><circle cx="-8" cy="2" r="4" fill="#ffd54a"/><circle cx="8" cy="2" r="4" fill="#ffd54a"/>`, { c: "h" })}` }),
        lines: [
          { by: "somnath", say: "It's a genius! With an evil supercomputer!", gap: 0.5, do: (s) => { s.cam(170, 180, 1.2); s.show("hood"); } },
          { by: "padmaja", say: "Forty machines without an owner. May I delete them? Please?", gap: 0.6, do: (s) => { s.hide("hood"); s.look("padmaja", 1.35); } },
          { by: "trivikram", say: "First a question. Where does this program keep its key?", gap: 0.8, do: (s) => s.look("trivikram", 1.35) },
          { by: "vikramaditya", say: "Not in the code! We took it out. Like the note on the... oh.", cap: "Not in the code! We took it out. Like the note on the… oh.", gap: 1, do: (s) => { s.cam(440, 200, 1.2); s.show("fr"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(10, 20, "10:20, each hour costs 4,000 rupees more"),
        lines: [
          { say: "Now you. The machines are running. You can do one thing first. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Make the key invalid now, although three or four jobs will stop" },
            { l: "B", t: "Hide the code again, and clean its whole history" },
            { l: "C", t: "Delete the 40 machines first, and look for the open door later" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! The door closes for everybody who has a copy. Some jobs stop, and that shows you who used the key.",
            B: "That takes hours, and the key still works. And somebody may have a copy already. A is better: an invalid key can lie anywhere.",
            C: { say: "It feels wonderful. But the visitor still has the key, and can start forty new ones. A is better: first close the door, then clean up.", cap: "It feels wonderful. But the visitor still has the key, and can start 40 new ones. A is better: first close the door, then clean up." } } },
        ] },
      { name: "The cause", draw: (d) => `<rect width="640" height="400" fill="#e3d8d0"/><path d="M0 340H640V400H0Z" fill="#b99f94"/>
          <rect x="420" y="80" width="160" height="260" rx="10" fill="#8a5a35"/><rect x="434" y="94" width="132" height="246" rx="6" fill="#a8743f"/><circle cx="545" cy="220" r="9" fill="#f2c94c"/><rect x="480" y="190" width="40" height="32" rx="6" fill="#46586a"/><path d="M488 190v-10a12 12 0 0 1 24 0v10" stroke="#46586a" stroke-width="6" fill="none"/>${d.text(500, 60, "Cloud door", { size: 24, w: 800 })}
          ${d.g("light", 250, 0, `<path d="M-30 0H40L150 340H-120Z" fill="#fff6d060"/>`, { c: "h" })}
          ${d.g("low", 250, 312, Array.from({ length: 6 }, (_, k) => `<rect x="${-66 + (k % 2) * 8}" y="${20 - k * 12}" width="124" height="10" rx="3" fill="#fffdf6" stroke="#b9a98a" stroke-width="1.5"/>`).join(""))}
          ${d.g("high", 250, 234, Array.from({ length: 10 }, (_, k) => `<rect x="${-66 + (k % 2) * 8}" y="${20 - k * 12}" width="124" height="10" rx="3" fill="#fffdf6" stroke="#b9a98a" stroke-width="1.5"/>`).join(""), { c: "slow" })}
          ${d.text(250, 372, "All versions of the code", { size: 21, w: 800 })}
          ${d.who("kalindi", 84, 270, 1.1)}${key(d, "k", 250, 274, 1.2, "h")}
          ${d.visitor("v", 350, 270, 0.95)}${d.g("lampg", 500, 130, `<circle r="13" fill="#35c46a" class="fl-lamp"/>`, { c: "h" })}
          ${d.sign("pub", 232, 46, "Public since Friday, 17:30", { size: 21, fill: "#fff1cf" })}
          ${d.rule("They removed the key.", "Nobody told the door.")}`,
        lines: [
          { by: "kalindi", say: "The code remembers every version. May I look at the old ones?", gap: 0.6, do: (s) => { s.move("high", 0, -34); s.show("k"); s.cam(230, 260, 1.2); } },
          { say: "On Friday, the company showed its code to the world. With all old versions.", gap: 0.6, do: (s) => { s.cam(); s.show("light", "pub"); } },
          { say: "Twenty-two minutes later, a visitor tried the key. It still worked.", cap: "22 minutes later, a visitor tried the key. It still worked.", gap: 0.8, do: (s) => { s.hide("pub", "light", "k"); s.show("v"); s.send([[366, 240], [488, 210]], { t: "🔑", ms: 1400 }); s.show("lampg"); } },
          { say: "They removed the key from the code. Nobody told the door.", gap: 1.1, do: (s) => { s.show("rule"); } },
        ] },
      { name: "The repair", draw: (d) => d.system({ job: [1, 1.6, "Upload job"], door: [2.5, 1.6, "Cloud door", "🚪"], pics: [4, 1.6, "Pictures", "🖼️"], vault: [1, 3, "Vault", "🗄️"], mach: [4, 3, "Machines"] }, ["job>door", "door>pics"], `
          ${d.sign("nv", 320, 62, "Not valid", { size: 24, fill: "#ffd1a8" })}
          ${d.g("okline", 396, 123, `<path d="M-2 0H74" stroke="#7df0a8" stroke-width="8" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("no", 548, 310, "✕ No", { size: 28, fill: "#ffc4b8" })}
          ${d.g("bars", 0, 0, d.bars("b", 210, 214, 270, [["Before", 47, "47 keys", "#ffd166"], ["Now", 9, "9 keys", "#a9ecc4"]], { c: "" }), { c: "h" })}
          ${d.sign("price", 340, 350, "The price: 12 minutes of waiting", { size: 21, fill: "#ffd1a8" })}`),
        lines: [
          { say: "First, the old key becomes invalid. That's the first thing, always.", gap: 0.5, do: (s) => { s.send([[92, 123], [320, 123]], { t: "old key", ms: 1400, stop: true }); s.show("nv"); } },
          { say: "Now the cloud knows its own programs. They don't need a key at all.", gap: 0.5, do: (s) => { s.hide("nv"); s.go("job", "door", { t: "It's me", fill: "#a9ecc4" }); s.go("door", "pics", { t: "It's me", fill: "#a9ecc4", wait: 1600 }); } },
          { say: "And each program may do one small job. Pictures, yes. Machines, no.", gap: 0.6, do: (s) => { s.show("okline", "no"); } },
          { say: "A few keys must stay. Each has an owner, and lives in a vault.", gap: 0.5, do: (s) => { s.hide("no"); s.show("bars"); s.on("vault", "hot"); } },
          { say: "The price: a deployment now waits twelve minutes for a second person.", cap: "The price: a deployment now waits 12 minutes for a second person.", gap: 0.6, do: (s) => { s.off("vault", "hot"); s.hide("bars"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("A new key on the board", ["Taking a key away", "isn't enough. Change the lock."], "And the best key", "is no key.", `
          ${fridge(d, 80, 258, 0.6)}${jar(d, "j", 80, 137, 0.6)}
          ${d.g("spoons", 0, 0, Array.from({ length: 19 }, (_, k) => `<g transform="translate(${148 + (k % 3) * 20} ${140 + Math.floor(k / 3) * 30})"><ellipse rx="5.5" ry="7.5" fill="#9aa6b2"/><path d="M0 6v13" stroke="#9aa6b2" stroke-width="3.5" stroke-linecap="round"/></g>`).join(""), { c: "h" })}`),
        lines: [
          { by: "damayanti", say: "Taking a key away isn't enough. Change the lock.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "padmaja", say: "And the best key is no key.", gap: 0.6, do: (s) => s.show("l2", "l3") },
          { by: "vikramaditya", say: "I changed the fridge number. Nineteen people had used the old one!", cap: "I changed the fridge number. 19 people had used the old one!", gap: 0.9, do: (s) => { s.show("spoons"); s.move("j-in", 0, 0); } },
          { say: "That's the story in three minutes. The chapter shows you how to build it.", gap: 0.4, do: (s) => s.cam() },
        ] },
    ] };
})();
