/* War story film: the nightly cleanup that made a big audit table worse (the very hard-working broom) */
(() => {
  const T = window.LabFilm.team, WHO = ["raghunandan", "jyotsna", "phoolchand"];
  const FILE = ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94", "#b0812f", "#2f7f7c"];
  // A broom standing on its bristles at (0, 0)
  const broom = `<path d="M46 -250L4 -70" stroke="#a8743f" stroke-width="16" stroke-linecap="round"/><path d="M-24 -76L30 -64L58 0Q0 14 -62 -6Z" fill="#e8b64a"/><path d="M-12 -62L-40 -6M2 -60L-14 0M14 -58L14 2M24 -56L40 0" stroke="#a9791f" stroke-width="4" stroke-linecap="round"/><path d="M-28 -78L34 -65L30 -48L-36 -62Z" fill="#b9543f"/>`;
  const LEAF = ["#d98e32", "#b9612f", "#e6b23f", "#9a7a2f"];
  const heap = (x, y, w, h) => `<path d="M${x - w} ${y}Q${x - w * 0.55} ${y - h} ${x} ${y - h}Q${x + w * 0.6} ${y - h} ${x + w} ${y}Z" fill="#8a5a2a"/>${Array.from({ length: 46 }, (_, k) => { const u = ((k * 37) % 46) / 46 * 2 - 1, v = ((k * 17) % 23) / 23; return `<ellipse cx="${x + u * w * 0.86}" cy="${y - 6 - v * (h - 14) * (1 - u * u * 0.7)}" rx="13" ry="6" transform="rotate(${k * 53} ${x + u * w * 0.86} ${y - 6 - v * (h - 14) * (1 - u * u * 0.7)})" fill="${LEAF[k % 4]}"/>`; }).join("")}`;
  const yard = (d) => `<rect width="640" height="400" fill="#232a52"/><rect y="180" width="640" height="220" fill="#38406b"/><circle cx="66" cy="66" r="24" fill="#ffe9b0"/><circle cx="56" cy="60" r="21" fill="#232a52"/>`;
  const ground = `<path d="M0 326H640V400H0Z" fill="#8a7258"/><path d="M590 340V150" stroke="#2b2a36" stroke-width="9"/><circle cx="590" cy="146" r="46" fill="#ffd98a" opacity=".22"/><path d="M572 130h36l-6 28h-24z" fill="#ffe3a0"/>`;
  const shelf = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#7a4b2a"/><rect x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${h - 20}" fill="#5a361f"/>`;
  const window2 = `<rect x="30" y="50" width="112" height="100" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><circle cx="62" cy="86" r="18" fill="#ffd54a"/><path d="M86 50v100M30 100h112" stroke="#7a4b2a" stroke-width="4"/>`;
  // Office shelf: 4 rows of 10 files
  const spot = (k) => [196 + (k % 10) * 24, 100 + Math.floor(k / 10) * 58];
  // Near shelf: 2 rows of 12 files; every third one and a few more die
  const big = (k) => [82 + (k % 12) * 40, 92 + Math.floor(k / 12) * 118];
  const DEAD = [1, 2, 4, 7, 8, 10, 13, 15, 16, 19, 21, 22];
  const bag = (d, id, x, y, label, c = "h") => d.g(id, x, y, `<path d="M-34 36Q-42 -6 -14 -24L-8 -36L0 -28L8 -36L14 -24Q42 -6 34 36Q0 44 -34 36Z" fill="#d8b985"/><path d="M-16 -22h32" stroke="#7a4b2a" stroke-width="5" stroke-linecap="round"/>${d.text(0, 14, label, { size: 17, w: 800, fill: "#3b2a08" })}`, { c });

  window.LabFilm.films["db-postgres-mvcc-war1"] = { title: "We swept all night, and the yard stayed full", cast: { ...T },
    scenes: [
      { name: "The broom", draw: (d) => `${yard(d)}
          ${d.g("dawn", 0, 0, `<rect y="160" width="640" height="166" fill="#e8956a"/><rect y="160" width="640" height="50" fill="#a5688a"/><circle cx="212" cy="276" r="50" fill="#ffd98a"/>`, { c: "h" })}
          ${ground}${heap(116, 350, 112, 128)}${heap(504, 350, 108, 120)}
          ${d.g("broom", 280, 368, broom)}
          ${d.title("We swept all night,", "and the yard stayed full")}`,
        lines: [
          { say: "This broom works hard every night. And every morning, the yard is still full.", gap: 0.9, do: (s) => { s.move("broom", 90, 0); s.show("dawn"); } },
        ] },
      { name: "At the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: `${d.kettle()}${d.g("cloth", 566, 350, `<path d="M-30 -10Q0 -18 30 -8L34 12Q4 6 -26 14Z" fill="#5aa0b8"/><path d="M-22 -6L28 -2" stroke="#fff8" stroke-width="3"/><circle cx="8" cy="-10" r="12" fill="#9c6238"/>`, { c: "h" })}${d.sign("aud", 165, 92, "Audit: who did what", { fill: "#fff1cf" })}${d.sign("gb", 210, 90, "200 GB", { fill: "#fff1cf", size: 34 })}` }),
        lines: [
          { by: "raghunandan", say: "It was a team with a very big table. An audit table: it notes who did what.", gap: 0.5, do: (s) => s.show("aud") },
          { by: "raghunandan", say: "Two hundred gigabytes. So they planned a nightly cleanup.", cap: "200 GB. So they planned a nightly cleanup.", gap: 0.6, do: (s) => { s.hide("aud"); s.show("gb"); } },
          { by: "phoolchand", say: "Sweeping at night is good. I do it too.", gap: 0.8, do: (s) => { s.hide("gb"); s.show("cloth"); s.look("phoolchand", 1.3); s.move("cloth", -74, 0); } },
        ] },
      { name: "The morning", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "", extra: window2 })}
          ${shelf(170, 80, 260, 262)}
          ${Array.from({ length: 40 }, (_, k) => { const [x, y] = spot(k); return `<rect x="${x - 10}" y="${y + (k % 3) * 3}" width="20" height="${44 - (k % 3) * 3}" rx="3" fill="${FILE[(k * 5) % 6]}"/>`; }).join("")}
          ${d.g("pale", 0, 0, [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 20, 21, 22, 30, 31].map((k) => { const [x, y] = spot(k); return `<rect x="${x - 10}" y="${y + (k % 3) * 3}" width="20" height="${44 - (k % 3) * 3}" rx="3" fill="#d9d5cc"/>`; }).join(""), { c: "h" })}
          ${d.person("clerk", 536, 262, { style: "short", hair: "#1f1b1a", cloth: "#5c6f9e", skin: "#bd8050", s: 1.1 })}
          <path d="M450 320H640V400H450Z" fill="#a8743f"/><path d="M450 320H640V330H450Z" fill="#fff3"/>
          <path d="M486 260H576L584 320H494Z" fill="#aab4bf"/><circle cx="535" cy="290" r="8" fill="#e8eef7"/>
          ${d.g("scratch", 570, 160, `<path d="M26 74L22 30L4 2" stroke="#5c6f9e" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="0" cy="-2" r="13" fill="#bd8050"/><path d="M-22 -18l8 6M-10 -28l3 9M6 -28l-2 9" stroke="#22303c" stroke-width="3" stroke-linecap="round"/>`, { c: "h" })}
          ${d.sign("still", 300, 50, "Still 200 GB", { fill: "#22303c", ink: "#ffd54a", size: 26 })}`,
        lines: [
          { say: "Each night, the job deleted everything older than ninety days.", cap: "Each night, the job deleted everything older than 90 days.", gap: 0.5, do: (s) => s.show("pale") },
          { say: "But the mornings were busy and slow. And the table never got smaller.", gap: 0.9, do: (s) => { s.show("still", "scratch"); s.on("scratch", "shake"); } },
        ] },
      { name: "How it works", draw: (d) => d.system({ job: [1, 2.3, "Night job", "", { c: "h" }], tab: [2.5, 2.3, "Table", "", { drum: true, w: 150, h: 128, c: "h" }], clean: [4, 2.3, "Cleaner", "", { c: "h" }] }, ["job>tab", "clean>tab"],
          `${d.g("dead", 320, 162, [0, 1, 2, 3, 4].map((k) => `<rect x="${-56 + k * 23}" y="0" width="19" height="11" rx="3" fill="#8b929c"/>`).join("") + [0, 1, 2, 3, 4].map((k) => `<rect x="${-56 + k * 23}" y="48" width="19" height="11" rx="3" fill="#8b929c"/>`).join(""), { c: "h" })}
          ${d.g("mini", 548, 302, `<g transform="scale(.42)">${broom}</g>`, { c: "h" })}
          ${d.sign("q", 260, 340, "Deleted. Cleaned. Still big?", { fill: "#ffd54a", size: 24 })}`),
        lines: [
          { say: "In PostgreSQL, a delete doesn't remove a row at once. It only marks it as dead.", gap: 0.5, do: (s) => { s.show("job", "tab", "dead"); s.go("job", "tab", { t: "delete", fill: "#ffc1b8", wait: 500 }); } },
          { say: "Later, a cleaner comes by itself. It's called autovacuum.", gap: 0.5, do: (s) => s.show("clean", "mini") },
          { say: "So there's a delete, and there's a cleaner. Why doesn't the table get smaller?", gap: 0.9, do: (s) => s.show("q") },
        ] },
      { name: "Back at the stall", auto: true, draw: (d) => d.talk(d.stall(), WHO, { extra: d.kettle() + d.g("monday", 0, 0, `<path d="M486 326Q478 284 444 262" stroke="#8c4a52" stroke-width="17" fill="none" stroke-linecap="round"/>${bag(d, "mbag", 436, 290, "Monday", "")}<circle cx="440" cy="260" r="12" fill="#9c6238"/>`, { c: "h" }) }),
        lines: [
          { by: "jyotsna", say: "Then the cleaner is too slow. Let's start it earlier!", gap: 0.6, do: (s) => s.look("jyotsna", 1.3) },
          { by: "raghunandan", say: "It did start late, hours later. But a quicker cleaner doesn't make the table small.", gap: 0.8, do: (s) => s.look("raghunandan", 1.3) },
          { by: "phoolchand", say: "Why do you pick up every leaf? I put my rubbish in one bag a day. Then I take out the bag.", gap: 0.9, do: (s) => { s.look("phoolchand", 1.3); s.show("monday"); } },
        ] },
      { name: "You decide", draw: (d) => `${yard(d)}${ground}${heap(116, 366, 110, 110)}${heap(470, 366, 104, 100)}
          ${d.sign("must", 310, 160, "Old data must go", { fill: "#fff1cf", size: 36, c: "" })}`,
        lines: [
          { say: "Now you. The old rows must go. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Drop one old part a day" },
            { l: "B", t: "Delete smaller pieces, more often" },
            { l: "C", t: "Give the cleaner more power" }] },
          { best: "A", say: "", gap: 0.7, answers: {
            A: "Good choice! You take away a whole part in milliseconds. No dead rows stay behind.",
            B: "Each delete is lighter. But all the dead rows still come, and the table doesn't shrink. A is better: drop whole parts.",
            C: "It finishes sooner, and that helps the morning. But it still only frees places inside the table. A is better: drop whole parts." } },
        ] },
      { name: "The cause", draw: (d) => `${d.room("#efe6da", "#cdb89d", { sky: "" })}
          ${shelf(48, 66, 544, 260)}<path d="M58 196H582" stroke="#a8743f" stroke-width="12"/>
          ${Array.from({ length: 24 }, (_, k) => { const [x, y] = big(k); return `<rect x="${x - 16}" y="${y}" width="32" height="96" rx="4" fill="${FILE[(k * 5) % 6]}"/><rect x="${x - 9}" y="${y + 14}" width="18" height="20" rx="2" fill="#fffdf6"/>`; }).join("")}
          ${d.g("grey", 0, 0, DEAD.map((k) => { const [x, y] = big(k); return `<rect x="${x - 16}" y="${y}" width="32" height="96" rx="4" fill="#a7a6a2"/><path d="M${x - 8} ${y + 40}l16 20M${x + 8} ${y + 40}l-16 20" stroke="#55524e" stroke-width="4" stroke-linecap="round"/>`; }).join(""), { c: "h" })}
          ${d.g("empty", 0, 0, DEAD.map((k) => { const [x, y] = big(k); return `<rect x="${x - 17}" y="${y - 1}" width="34" height="98" fill="#5a361f"/><rect x="${x - 14}" y="${y + 2}" width="28" height="92" rx="4" fill="none" stroke="#e8d9b8" stroke-width="2" stroke-dasharray="6 5"/>`; }).join(""), { c: "h" })}
          ${d.g("work", 0, 0, `<g transform="translate(96 390) scale(.8)">${broom}</g>${d.person("q1", 390, 356, { style: "plait", cloth: "#a5366f", bindi: true, s: 0.82 })}${d.person("q2", 478, 356, { style: "side", cloth: "#59616d", glasses: true, s: 0.82 })}${d.person("q3", 566, 356, { style: "curly", cloth: "#c2572b", skin: "#c58a5a", s: 0.82 })}`, { c: "h" })}
          ${d.sign("big", 320, 34, "Empty, but still big", { fill: "#22303c", ink: "#ffd54a", size: 26 })}
          ${d.rule("Deleting makes work for later.", "Dropping a part doesn't.")}`,
        lines: [
          { say: "Each night left twenty million dead rows. The cleaner met the busy morning.", cap: "Each night left 20 million dead rows. The cleaner met the busy morning.", gap: 0.8, do: (s) => s.show("grey", "work") },
          { say: "And it only made the places free for new rows. The shelf itself stayed as big as before.", gap: 0.8, do: (s) => { s.hide("grey", "work"); s.show("empty", "big"); } },
          { by: "raghunandan", say: "Deleting makes work for later. Dropping a part doesn't.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ job: [1, 1.5, "Night job"], tab: [2.5, 1.5, "Table", "", { drum: true }], clean: [4, 1.5, "Cleaner"] }, ["job>tab", "clean>tab"],
          `${d.wire("wa", 150, 130, 270, 180)}${d.wire("wb", 490, 130, 390, 180)}${d.text(328, 198, "Table", { size: 24, w: 800, fill: "#fff" })}${[1, 2, 3, 4, 5].map((k) => bag(d, "d" + k, 140 + (k - 1) * 94, 250, "Day " + k)).join("")}${d.then("Millions of deletes", "One drop: milliseconds", 352)}`),
        lines: [
          { say: "The better way is partitions. The table is cut into parts by date.", gap: 0.5, do: (s) => { s.hide("tab"); s.show("d1", "d2", "d3", "d4", "d5"); } },
          { say: "When a part is too old, it goes away as a whole.", gap: 0.8, do: (s) => { s.move("d1", -92, -20); s.show("before", "after"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Told at the tea stall", ["Data with an end date", "needs parts by date."], "Drop the part: nothing to sweep.", "And the poor broom can finally sleep!",
          `${bag(d, "full", 62, 282, "Day 1", "")}${d.g("awake", 150, 320, `<g transform="scale(.85)">${broom.replace("L4 -70", "L4 -70")}</g>`)}${d.g("asleep", 176, 316, `<g transform="rotate(-62) translate(12 26) scale(.8)">${broom}</g>${d.text(-96, -150, "Z z z", { size: 30, w: 800, fill: "#46586a" })}`, { c: "h" })}`),
        lines: [
          { by: "raghunandan", say: "Data with an end date needs parts by date.", gap: 0.6, do: (s) => s.show("l1") },
          { by: "jyotsna", say: "Then we drop the part, and there's nothing to sweep.", gap: 0.6, do: (s) => s.show("l2") },
          { by: "phoolchand", say: "And the poor broom can finally sleep!", gap: 0.9, do: (s) => { s.hide("awake"); s.show("l3", "asleep"); } },
          { say: "That's the story in two minutes. The details are on the page.", gap: 0.4, do: (s) => s.cam(320, 190, 1.06) },
        ] },
    ] };
})();
