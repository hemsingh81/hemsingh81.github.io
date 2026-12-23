/* Interview film, question 282: the lost bookmark */
(() => {
  const T = window.LabFilm.team;
  const plant = `<g transform="translate(62 250)"><path d="M0 0C-44 -20 -48 -68 -30 -84C-10 -62 -2 -34 0 0ZM0 0C-6 -50 4 -92 18 -104C32 -76 22 -34 0 0ZM0 0C24 -36 46 -52 58 -46C48 -18 26 -4 0 0Z" fill="#5d8a5e"/><path d="M-22 -4H22L16 40H-16Z" fill="#b5653f"/></g>`;
  const room = (d, extra = "") => d.talk(d.room("#e8e4ee", "#bcaec6", { extra: plant }), ["madhavi", "tanay"], { tea: false, extra: d.cups(262, 356) + extra });
  const mark = `<path d="M-9 -30H9V34L0 24L-9 34Z" fill="#c8243b"/>`;
  const thick = (d, id, x, y, s, c = "", two = false) => d.g(id, x, y, `<rect x="-62" y="-44" width="124" height="88" rx="7" fill="#2f4a6b"/><rect x="-52" y="14" width="114" height="24" fill="#f4ead2"/><path d="M-52 21h114M-52 29h114" stroke="#c9b98f" stroke-width="2"/><rect x="-36" y="-28" width="80" height="26" rx="4" fill="#e8c27a"/><path d="M-22 -15h52" stroke="#2f4a6b" stroke-width="4"/><g transform="translate(${two ? -26 : 34} 40) scale(.6)">${mark}</g>${two ? `<g transform="translate(28 40) scale(.6)">${mark}</g>` : ""}`, { s, c });
  const open = (d, id, x, y, s, c = "") => d.g(id, x, y, `<path d="M-112 -52V54Q-56 40 0 58Q56 40 112 54V-52Z" fill="#2f4a6b"/><path d="M0 -54Q-50 -74 -104 -58V44Q-50 30 0 50Z" fill="#fffaf0"/><path d="M0 -54Q50 -74 104 -58V44Q50 30 0 50Z" fill="#fffdf6"/><path d="M0 -54V50" stroke="#c9b98f" stroke-width="3"/><g stroke="#b9ab8c" stroke-width="3">${[-36, -20, -4, 12].map((k) => `<path d="M-90 ${k}H-18M18 ${k}H90"/>`).join("")}</g>`, { s, c });
  const hands = (x, y) => `<ellipse cx="${x - 56}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/><ellipse cx="${x + 56}" cy="${y}" rx="12" ry="9" fill="#b67a4c"/>`;
  const evening = (d) => d.room("#cdb8a4", "#a8876a", { sky: "#3d4a7a", extra: `<g transform="translate(320 300)"><path d="M-170 -90Q-170 -130 -130 -130H130Q170 -130 170 -90V40H-170Z" fill="#8c5a4a"/><rect x="-200" y="-50" width="52" height="100" rx="24" fill="#a36b55"/><rect x="148" y="-50" width="52" height="100" rx="24" fill="#a36b55"/><rect x="-156" y="10" width="312" height="50" rx="16" fill="#b97f66"/></g><g transform="translate(74 150)"><path d="M0 0V190" stroke="#4a3a2a" stroke-width="7"/><path d="M-26 190H26" stroke="#4a3a2a" stroke-width="9" stroke-linecap="round"/><path d="M-22 -34H22L36 6H-36Z" fill="#f2c15a"/></g>` });
  const lamp = (x, y, on) => `<circle cx="${x}" cy="${y}" r="13" fill="${on}"/><circle cx="${x - 4}" cy="${y - 4}" r="4" fill="#fff8"/>`;
  const taxi = (x) => `<g transform="translate(${x} 0)"><path d="M-30 6V-6L-18 -8L-10 -22H14L24 -8L32 -5V6Z" fill="#f2c12e"/><path d="M-12 -8L-7 -18H2V-8ZM6 -8V-18H12L19 -8Z" fill="#dff0fa"/><circle cx="-16" cy="8" r="7" fill="#222"/><circle cx="18" cy="8" r="7" fill="#222"/></g>`;
  const cook = (d) => d.g("cook", 556, 180, `<circle r="56" fill="#fffdf6" stroke="#8793a0" stroke-width="3"/><circle cx="-52" cy="40" r="7" fill="#fffdf6" stroke="#8793a0" stroke-width="2"/><path d="M-22 26V8C-44 6 -36 -30 -14 -20C-10 -44 20 -40 18 -22C40 -26 40 8 22 8V26Z" fill="#e9eef4" stroke="#46586a" stroke-width="3"/><path d="M-32 -46V46M-10 -54V54M12 -54V54M34 -44V44" stroke="#46586a" stroke-width="5"/>`, { c: "h" });
  const soup = (d) => d.g("soup", 116, 116, `<circle r="50" fill="#fffdf6" stroke="#8793a0" stroke-width="3"/><path d="M-32 2H32Q28 30 0 30Q-28 30 -32 2Z" fill="#3b6ea5"/><ellipse cy="2" rx="32" ry="8" fill="#e8a33d"/><path d="M-12 -10q-8 -10 0 -18M10 -10q-8 -10 0 -18" stroke="#8793a0" stroke-width="3" fill="none" stroke-linecap="round"/>`, { c: "h" });
  const sys = (d, extra, more) => d.system({
    taxi: [1, 2, "Taxis", "🚕"], list: [2, 2, "Trip list", "📖", { w: 150 }], read: [3, 2, "Reader", "👓"], bill: [4, 2, "Billing", "🧾"],
    mark: [3, 3, "Bookmarks", "", { drum: true }],
    ...(more ? { two: [1.4, 3, "Second bookmark", "", { drum: true, w: 172, c: "h" }] } : {}),
  }, ["taxi>list", "list>read", "read>bill", "read>mark"], extra);

  window.LabFilm.films["sa-m06-q282"] = { title: "The lost bookmark", cast: { ...T },
    scenes: [
      { name: "The book", draw: (d) => `${evening(d)}${open(d, "book", 320, 246, 1.25)}${d.g("bm", 334, 236, `<g transform="scale(1.4)">${mark}</g>`, { c: "slow" })}
          <rect width="640" height="124" fill="#2c2440d9"/>${d.title("The lost", "bookmark", 56)}`,
        lines: [
          { say: "A bookmark falls out of a thick book. The reader doesn't notice, and reads on.", gap: 0.8, do: (s) => s.move("bm", 125, 94) },
        ] },
      { name: "The question", draw: (d) => room(d, `${thick(d, "book", 430, 314, 0.95)}${hands(430, 316)}${d.sign("miss", 320, 72, "Missing: 6 hours of trips", { fill: "#22303c", ink: "#ffd54a", size: 22 })}`),
        lines: [
          { say: "Tanay has an interview today. He has a thick detective story.", do: (s) => s.cam(420, 270, 1.3) },
          { by: "madhavi", say: "A taxi company sends every trip to billing. After a release, six hours of trips are missing, and no error shows. Why?", cap: "A taxi company sends every trip to billing. After a release, 6 hours of trips are missing, and no error shows. Why?", gap: 0.8, do: (s) => { s.cam(300, 200, 1.15); s.show("miss"); } },
          { by: "tanay", say: "No error at all? That's the worst kind of error.", gap: 0.8, do: (s) => { s.hide("miss"); s.cam(420, 230, 1.35); } },
        ] },
      { name: "The green board", draw: (d) => `${d.room("#e6e4d4", "#bfb79c", { sky: null })}
          <rect x="296" y="20" width="324" height="90" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M300 92H616" stroke="#8793a0" stroke-width="10"/>
          ${d.g("cars", 340, 76, taxi(0) + taxi(76) + taxi(152), { c: "slow" })}
          <rect x="30" y="34" width="232" height="200" rx="12" fill="#2f3d4f" stroke="#7a4b2a" stroke-width="7"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => lamp(70 + (k % 4) * 52, 80 + Math.floor(k / 4) * 54, "#5b6878") + d.g("l" + k, 70 + (k % 4) * 52, 80 + Math.floor(k / 4) * 54, lamp(0, 0, "#35c46a"), { c: "h" })).join("")}
          ${d.who("chitralekha", 510, 262, 1.2)}${d.table()}
          ${d.num("zero", 352, 186, "0", "messages waiting")}
          ${d.page("billp", 352, 200, ["", "  0 trips"], { head: "Bill", c: "h", s: 1.2 })}`,
        lines: [
          { say: "At the taxi company, Chitralekha looks at her board. Everything is green.", do: (s) => s.show(...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => "l" + k)) },
          { by: "chitralekha", say: "Healthy, and zero messages waiting. What a lovely day!", cap: "Healthy, and 0 messages waiting. What a lovely day!", gap: 0.8, do: (s) => s.show("zero") },
          { say: "But the drivers drove for six hours, and nobody got a bill.", cap: "But the drivers drove for 6 hours, and nobody got a bill.", gap: 0.8, do: (s) => { s.hide("zero"); s.show("billp"); s.move("cars", 80, 0); } },
        ] },
      { name: "The puzzle", draw: (d) => sys(d),
        lines: [
          { by: "chitralekha", say: "The reader is awake. So where are my trips?", gap: 0.8 },
          { say: "Every trip goes into a long list, page after page.", do: (s) => { s.on("list", "hot"); [0, 1700].forEach((w) => s.go("taxi", "list", { t: "trip", wait: w, ms: 1200 })); } },
          { say: "A reader takes the trips, and passes them to billing.", do: (s) => { s.off("list", "hot"); s.send([[244, 158], [396, 158], [548, 158]], { t: "trip", ms: 1500 }); } },
          { say: "And it keeps a bookmark: I've read up to here.", gap: 0.6, do: (s) => s.go("read", "mark", { t: "page 40", fill: "#ffc1b8", ms: 1600 }) },
        ] },
      { name: "The first idea", draw: (d) => room(d, `${thick(d, "book", 430, 352, 0.6)}${open(d, "opened", 450, 344, 0.55, "h")}
          ${d.g("nbox", 320, 326, `<path d="M-26 -8H26L20 22H-20Z" fill="#d8ad6c" stroke="#a8743f" stroke-width="2"/><path d="M-26 -8L-36 -22H-8L0 -8L8 -22H36L26 -8Z" fill="#e6c892" stroke="#a8743f" stroke-width="2"/>`, { c: "h" })}
          ${d.sign("new", 320, 72, "A new, empty box", { fill: "#22303c", ink: "#ffd54a", size: 22 })}${cook(d)}`),
        lines: [
          { by: "tanay", say: "Maybe the trips were never sent?", gap: 0.8, do: (s) => s.cam(410, 240, 1.3) },
          { by: "madhavi", say: "They were sent, and they're in the list. But the release made a new, empty box for the bookmarks.", gap: 0.8, do: (s) => { s.cam(290, 200, 1.15); s.show("nbox", "new"); } },
          { by: "tanay", say: "Oh! I lost my bookmark too. I went on at the newest page. Now the cook is in prison, and I don't know why.", gap: 0.8, do: (s) => { s.hide("new", "book"); s.show("opened", "cook"); s.cam(430, 240, 1.2); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 0, "11:00, and old trips aren't kept for ever"),
        lines: [
          { say: "Now you. Six hours of trips were skipped, and the list is only kept for some time. What do you do?", cap: "Now you. 6 hours of trips were skipped, and the list is only kept for some time. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Wait, because the board is green" },
            { l: "B", t: "Let a second reader read only the gap" },
            { l: "C", t: "Read the whole list again from page one" }] },
          { best: "B", say: "", gap: 0.7, answers: {
            A: "The board only counts new trips. The old ones will be deleted, and then they're much harder to find. B is better: read the gap now.",
            B: { say: "Good choice! The first reader goes on. The second one takes the six hours, and stops. Billing must check each trip number, so nobody pays twice.", cap: "Good choice! The first reader goes on. The second one takes the 6 hours, and stops. Billing must check each trip number, so nobody pays twice." },
            C: "Nothing is missing then. But you repeat everything that's still kept, and billing gets a very long queue. B is better: read only the gap." } },
        ] },
      { name: "The cause", draw: (d) => `${evening(d)}${open(d, "book", 320, 246, 1.8)}
          ${d.g("gap", 226, 236, `<path d="M-90 -100Q-40 -120 88 -100V70Q30 60 -90 76Z" fill="#6f6a66" opacity=".5"/><rect x="-62" y="-32" width="124" height="44" rx="10" fill="#fff"/>${d.text(0, 0, "6 hours", { size: 26, w: 800 })}`)}
          ${d.g("light", 226, 118, `<path d="M-14 0L-70 190H70L14 0Z" fill="#ffe9a0" opacity=".45"/><path d="M-22 -16H22L30 6H-30Z" fill="#f2c15a" stroke="#7a4b2a" stroke-width="3"/>`, { c: "slow" })}
          ${d.g("bm", 498, 216, `<g transform="scale(1.6)">${mark}</g>`, { c: "h" })}
          ${d.sign("newest", 480, 60, "Start: newest", { size: 22 })}${d.sign("oldest", 160, 60, "Start: oldest", { size: 22 })}
          ${d.num("zero", 320, 346, "0", "waiting")}
          ${d.rule("Zero waiting isn't everything read.", "It can mean: skipped.")}`,
        lines: [
          { say: "Here's the cause. Without a bookmark, this reader starts at the newest page.", gap: 0.6, do: (s) => s.move("light", 188, 0) },
          { say: "That's a default setting, and it makes no noise. Other readers start at the oldest page.", gap: 0.6, do: (s) => s.show("newest", "oldest") },
          { say: "Then it puts a bookmark at the end. So the board says: nothing is waiting!", gap: 0.8, do: (s) => { s.hide("newest", "oldest"); s.show("bm", "zero"); } },
          { say: "Zero waiting doesn't mean everything was read. It can mean it was skipped.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => sys(d, `
          ${d.g("fence", 153, 246, `<rect x="-102" y="-56" width="204" height="112" rx="16" fill="none" stroke="#ffd54a" stroke-width="4" stroke-dasharray="12 8"/>`, { c: "h" })}
          ${d.g("grey", 396, 246, `<rect x="-70" y="-48" width="140" height="96" rx="16" fill="#3a4250" opacity=".75"/><path d="M-22 -22L22 22M22 -22L-22 22" stroke="#ffc4b8" stroke-width="9" stroke-linecap="round"/>`, { c: "h" })}
          ${d.phone("call", 560, 300, d.text(0, 12, "📞", { size: 34 }), { s: 0.7, c: "h" })}
          ${d.sign("oldest", 244, 82, "Start: oldest page", { fill: "#fff1a8", size: 21 })}
          ${d.sign("before", 320, 328, "Before: 6 hours lost, board green", { fill: "#ffe0d8", size: 20 })}${d.sign("after", 320, 376, "Now: lost bookmark = a call", { fill: "#dff5e3", size: 20 })}
          ${d.sign("price", 320, 346, "The price: some trips come twice", { fill: "#fff1cf", size: 22 })}`, true),
        lines: [
          { by: "chitralekha", say: "Every minute, a second bookmark goes to a different place. No release can touch it.", gap: 0.5, do: (s) => { s.show("two", "fence"); s.send([[396, 158], [153, 246]], { t: "page 40", fill: "#ffc1b8", wait: 600, ms: 1700 }); } },
          { by: "chitralekha", say: "And if both are gone, start at the oldest page, and wake me up.", gap: 0.6, do: (s) => { s.show("grey", "oldest", "call"); s.on("list", "hot"); s.on("call", "shake"); } },
          { say: "Before, a lost bookmark was silent. Now it calls somebody.", gap: 0.8, do: (s) => { s.off("call", "shake"); s.off("list", "hot"); s.hide("grey", "oldest", "call"); s.show("before", "after"); } },
          { say: "The price: one more small write a minute. And some trips are read twice.", gap: 0.6, do: (s) => { s.hide("before", "after"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => `${d.lesson("Say it in one minute", "For money: twice, never skipped", "Compare trips with bills", "Keep a second bookmark", thick(d, "book", 108, 262, 1.25, "", true))}${soup(d)}`,
        lines: [
          { by: "tanay", say: "I choose the starting page myself. For money: better twice than never.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "And I compare the trips with the bills, not only the green lamps.", gap: 0.6, do: (s) => s.show("l2") },
          { say: "Tanay is reading his book again from page one. It was the soup.", gap: 0.8, do: (s) => s.show("l3", "soup") },
          { say: "That's the story in three minutes. The full answer is on the page.", do: (s) => s.cam() },
        ] },
    ] };
})();
