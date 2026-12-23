/* The film of question 362 (Software Architect, part 8): next window, please */
(() => {
  const T = window.LabFilm.team;

  // The interview room: the same in every interview film
  const plant = `<g transform="translate(62 326)"><path d="M0 -50C-40 -70 -40 -112 -30 -130C-10 -112 -2 -84 0 -50ZM0 -50C40 -66 44 -104 34 -122C14 -108 2 -82 0 -50ZM0 -50C-12 -90 -4 -130 4 -148C16 -120 12 -84 0 -50Z" fill="#4f8a5b"/><path d="M-24 -54H24L18 0H-18Z" fill="#b8694a"/><rect x="-27" y="-58" width="54" height="10" rx="4" fill="#cf7c58"/></g>`;
  const inter = (d, extra = "") => `${d.room("#e8e4ee", "#bcaec6", { extra: plant })}${d.who("madhavi", 190, 262, 1.3)}${d.who("tanay", 450, 262, 1.3)}${d.table()}${d.cups(250, 368)}${extra}`;

  const ticket = (d, x, y, c = "") => d.g("ticket", x, y, `<g transform="rotate(8)"><path d="M-30 -22H30V-6a6 6 0 0 0 0 12V22H-30V6a6 6 0 0 0 0 -12Z" fill="#ffd95e" stroke="#8a6a1f" stroke-width="2"/>${d.text(0, 10, "47", { size: 28, w: 800 })}</g><circle cx="10" cy="24" r="10" fill="#b67a4c"/>`, { c });

  // The hall with two windows, two polite clerks and one customer
  const lamp = (x) => `<path d="M${x} 0V16" stroke="#6a5340" stroke-width="3"/><path d="M${x - 24} 34q24 -32 48 0z" fill="#c98a4a"/><ellipse cx="${x}" cy="36" rx="14" ry="6" fill="#fff0b8"/>`;
  const win = (d, id, x, label, face) => `<rect x="${x - 78}" y="134" width="156" height="140" rx="10" fill="#8a5a35"/><rect x="${x - 68}" y="144" width="136" height="124" fill="#cfe3ea"/>${d.person(id, x, 232, { ...face, s: 0.78 })}
    <rect x="${x - 88}" y="274" width="176" height="16" rx="5" fill="#a8743f"/><rect x="${x - 56}" y="292" width="112" height="34" rx="8" fill="#22303c"/>${d.text(x, 316, label, { size: 22, w: 800, fill: "#fff" })}`;
  const hall = (d) => `<rect width="640" height="400" fill="#efe0c4"/><path d="M0 326H640V400H0Z" fill="#c7a47a"/>${lamp(40)}${lamp(600)}
    ${win(d, "clerk1", 130, "Bills", { style: "side", hair: "#2b2321", cloth: "#4f7a9a", skin: "#b97a4b", glasses: true })}${win(d, "clerk2", 510, "Meters", { style: "plait", hair: "#1d1716", cloth: "#8a6aa0", skin: "#a9713f", bindi: true })}`;
  const man = (d, x, y, halves = false) => d.g("cust", x, y, `${d.person("cu", 0, 0, { style: "short", hair: "#b9b4ae", cloth: "#7d8794", skin: "#b57748", shawl: "#3b6ea5" })}
    ${halves ? "" : `<rect x="16" y="16" width="44" height="54" rx="3" fill="#fffdf6" stroke="#0004" stroke-width="2"/><path d="M24 28h28M24 40h28M24 52h18" stroke="#8d8370" stroke-width="3"/><circle cx="18" cy="52" r="8" fill="#b57748"/>`}`, { s: 0.92 });
  const half = (d, id, x, label, fill, c) => d.g(id, x, 340, `<rect x="-46" y="-27" width="92" height="54" rx="5" fill="${fill}" stroke="#0003" stroke-width="2"/>${d.text(0, 9, label, { size: 24, w: 800 })}`, { c });
  const arm = (d, id, x1, x2) => d.g(id, 0, 0, `<path d="M${x1} 244L${x2} 226" stroke="#b97a4b" stroke-width="11" stroke-linecap="round"/><path d="M${x2} 226l${x2 > x1 ? 14 : -14} -5" stroke="#b97a4b" stroke-width="6" stroke-linecap="round"/>`, { c: "h" });

  const calendar = (d) => `<rect x="22" y="56" width="148" height="128" rx="8" fill="#fffdf6" stroke="#8a5a35" stroke-width="4"/><rect x="24" y="58" width="144" height="30" fill="#d2654f"/>${d.text(96, 124, "New prices", { size: 22, w: 800 })}${d.text(96, 156, "today", { size: 22, w: 800 })}`;

  const boxes = (h) => ({ cus: [1, 2, "Customer", "", { c: h }], first: [2, 2, "First helper", "", { c: h }], bills: [4, 1, "Bills", "", { c: h }], meters: [4, 2, "Meters", "", { c: h }], leave: [4, 3, "Leaving", "", { c: h }] });
  const links = ["cus>first", "first>bills", "first>meters", "first>leave"];
  const curve = (id, path, c = "h", col = "") => `<path data-id="${id}" class="wire ${c}" d="${path}"${col ? ` style="stroke:${col}"` : ""}/>`;

  window.LabFilm.films["sa-m08-q362"] = { title: "Next window, please", cast: { ...T },
    scenes: [
      { name: "Two windows", draw: (d) => `${hall(d)}<rect x="130" y="10" width="380" height="112" rx="16" fill="#3a2e4ce6"/>${d.title("Next window,", "please", 56)}${man(d, 320, 318)}${d.bubble("next", 312, 158, "Next window, please!", { w: 210, fill: "#fff3c4" })}`,
        lines: [
          { say: "Here are two very polite windows. This man will know both well.", gap: 0.8, do: (s) => { s.move("cust", -96, 0); s.show("next"); } },
        ] },
      { name: "The question", draw: (d) => inter(d, `${ticket(d, 516, 296)}
          ${[196, 320, 444].map((x, k) => d.bubble("b" + k, x, 62, "chat", { w: 90, fill: ["#dff5e3", "#dfeafc", "#fde7d6"][k] })).join("")}
          ${d.num("pc", 320, 62, "18%", "bounce until time runs out")}`),
        lines: [
          { by: "madhavi", say: "An energy company has AI helpers that pass chats to each other.", gap: 0.4, do: (s) => s.show("b0", "b1", "b2") },
          { by: "madhavi", say: "On price change day, eighteen in a hundred chats bounce until time runs out. Why?", cap: "On price change day, 18% of chats bounce until time runs out. Why?", gap: 0.8, do: (s) => { s.hide("b0", "b1", "b2"); s.show("pc"); } },
          { by: "tanay", say: "I still have a queue ticket from this morning. I feel with them.", gap: 0.8, do: (s) => { s.hide("pc"); s.cam(470, 240, 1.45); s.move("ticket", -6, -30, 1.15); } },
        ] },
      { name: "Price change day", draw: (d) => `${d.room("#e6e0d2", "#c9bba0")}${calendar(d)}${d.who("chitralekha", 250, 262, 1.2)}${d.table()}
          ${d.laptop("lap", 430, 296, `${d.g("chat", 0, 0, `<rect x="-86" y="-44" width="120" height="24" rx="8" fill="#dff5e3"/><rect x="-30" y="-10" width="116" height="24" rx="8" fill="#dfeafc"/><path d="M-72 -32h88M-16 2h84" stroke="#46586a" stroke-width="4"/>`, { c: "h" })}`, { s: 0.75 })}
          ${d.sign("msg", 472, 172, ["My bill has gone up.", "Is my meter reading wrong?"], { fill: "#dfeafc", size: 19 })}
          ${d.sign("sb", 390, 158, "Bills", { fill: "#22303c", ink: "#fff", size: 22 })}${d.sign("sm", 566, 158, "Meters", { fill: "#22303c", ink: "#fff", size: 22 })}
          ${d.sign("ball", 420, 208, "bill?", { fill: "#ffd95e", size: 20 })}
          ${d.bubble("p1", 392, 98, "Please!", { w: 92 })}${d.bubble("p2", 562, 98, "Please!", { w: 92 })}`,
        lines: [
          { by: "chitralekha", say: "New prices today. And a customer writes a very normal question.", gap: 0.5, do: (s) => { s.cam(320, 260, 1.05); s.show("chat"); } },
          { say: "\"My bill has gone up. Is my meter reading wrong?\"", gap: 0.8, do: (s) => { s.cam(); s.show("msg"); } },
          { by: "chitralekha", say: "Bills sends him to Meters. Meters sends him to Bills. And all of them say please!", gap: 0.8, do: (s) => { s.hide("msg"); s.show("sb", "sm", "ball", "p1", "p2"); s.send([[420, 208], [556, 208], [420, 208], [556, 208]], { t: "bill?" }); s.move("ball", 136, 0); } },
        ] },
      { name: "How the helpers work", draw: (d) => d.system(boxes("h"), links, `${curve("bm", "M548 97V131")}${curve("ml", "M548 185V219")}${curve("bl", "M475 82C420 110 420 206 475 234")}
          ${d.sign("why", 396, 310, "Who answers?", { fill: "#fff3c4", size: 24 })}`),
        lines: [
          { say: "The first helper greets every customer. Then it hands the chat to an expert.", gap: 0.4, do: (s) => { s.show("cus", "first"); s.go("cus", "first", { t: "chat" }); } },
          { say: "One knows bills. One knows meters. And one talks to people who want to leave.", gap: 0.4, do: (s) => s.show("bills", "meters", "leave") },
          { say: "An expert can hand the chat on, to any other expert.", gap: 0.5, do: (s) => s.show("bm", "ml", "bl") },
          { say: "Every helper follows its rules. So why does nobody answer?", gap: 1, do: (s) => { s.send([[548, 70], [548, 158], [548, 70], [548, 158]], { t: "chat" }); s.show("why"); } },
        ] },
      { name: "First ideas", draw: (d) => inter(d, `${ticket(d, 516, 296)}
          ${d.g("torn", 320, 68, `<g transform="translate(-14 0) rotate(-5)"><path d="M-66 -34H4L-6 -14L6 4L-4 34H-66Z" fill="#fffdf6" stroke="#8d8370" stroke-width="2"/>${d.text(-35, 8, "bill?", { size: 22, w: 800 })}</g><g transform="translate(14 4) rotate(5)"><path d="M4 -34H68V34H-4L6 4L-6 -14Z" fill="#fffdf6" stroke="#8d8370" stroke-width="2"/>${d.text(35, 8, "meter?", { size: 20, w: 800 })}</g>`, { c: "h" })}
          ${d.sign("own", 320, 62, "Who owns the chat?", { fill: "#fff3c4", size: 24 })}`),
        lines: [
          { by: "tanay", say: "Then I'd write in their rules: please be more helpful.", gap: 0.4, do: (s) => s.cam(450, 220, 1.4) },
          { by: "madhavi", say: "They're helpful already. But each one sees half a question.", gap: 0.8, do: (s) => { s.cam(); s.show("torn"); } },
          { by: "tanay", say: "Like at my station. Everybody helps, and I still have no ticket.", gap: 0.8, do: (s) => { s.hide("torn"); s.cam(480, 240, 1.5); s.move("ticket", -6, -30, 1.15); } },
          { by: "madhavi", say: "So while the chat moves, who owns it?", gap: 0.8, do: (s) => { s.cam(); s.show("own"); } },
        ] },
      { name: "You decide", draw: (d) => d.stopwatch(11, 10, "11:10, and Madhavi waits for your answer"),
        lines: [
          { say: "Now you. The next customer asks about his bill and his meter. What do you do?", gap: 0.2, ask: [
            { l: "A", t: "Tell both experts to be more helpful" },
            { l: "B", t: "Stop the chat after a few moves, and call a person" },
            { l: "C", t: "Give the chat one owner, who asks the others for help" }] },
          { best: "C", say: "", gap: 0.7, answers: {
            A: "But both still see a part that belongs to the other. C is better: one owner, who asks for help.",
            B: "But alone, that sends every mixed question to people. C is better: one owner, and the limit as well.",
            C: "Good choice! Bills keeps the chat and asks Meters for the reading. The customer stays." } },
        ] },
      { name: "The cause", draw: (d) => `${hall(d)}${man(d, 320, 300, true)}${half(d, "hb", 273, "bill", "#cdeed4", "")}${half(d, "hm", 367, "meter", "#cfe0fb", "")}
          ${arm(d, "a1", 156, 232)}${arm(d, "a2", 484, 408)}
          ${d.sign("rs", 222, 80, "Reason: ?", { fill: "#fffdf6", size: 24 })}${d.sign("mv", 418, 80, "Moves: ?", { fill: "#fffdf6", size: 24 })}
          ${d.rule("One chat needs one owner.", "Ask for help, and keep the chat.")}`,
        lines: [
          { say: "The question belongs to both windows. So each one refuses the other half.", gap: 0.6, do: (s) => { s.show("a1", "a2"); s.move("hb", -26, 0); s.move("hm", 26, 0); } },
          { say: "Nobody passes on the reason. And nobody counts the moves.", gap: 0.8, do: (s) => s.show("rs", "mv") },
          { say: "One chat needs one owner. Ask for help, and keep the chat.", gap: 1.1, do: (s) => s.show("rule") },
        ] },
      { name: "The repair", draw: (d) => d.system({ ...boxes(""), person: [2, 1, "A person", "", { c: "h", fill: "#ffd95e" }] }, [...links, "first>person"], `${d.who("chitralekha", 80, 322, 0.8)}
          ${curve("ask", "M548 97V131")}${curve("back", "M478 178C430 228 360 228 296 186", "h", "#ffa94d")}
          ${d.sign("owner", 420, 46, "Owner", { fill: "#ffd95e", size: 21 })}
          ${d.sign("rd", 426, 112, "reading?", { fill: "#cfe0fb", size: 18 })}
          ${d.sign("reason", 388, 246, "Reason", { fill: "#ffd95e", size: 21 })}
          ${d.sign("moves", 244, 250, "2 moves", { fill: "#fffdf6", size: 24 })}
          ${d.then("Round and round", "One owner", 364)}
          ${d.sign("price", 320, 340, "The price: one more step", { fill: "#22303c", ink: "#ffd1a8", size: 22 })}`),
        lines: [
          { by: "chitralekha", say: "Is it about the money? Then Bills owns the chat.", gap: 0.5, do: (s) => { s.show("owner"); s.go("first", "bills", { t: "chat" }); s.on("bills", "hot"); } },
          { by: "chitralekha", say: "Bills only asks Meters for the reading.", gap: 0.5, do: (s) => { s.off("bills", "hot"); s.show("ask", "rd"); s.send([[548, 70], [548, 158], [548, 70]], { t: "reading" }); } },
          { say: "An expert can give a chat back only to the first helper. And it must say why.", gap: 0.5, do: (s) => { s.hide("rd"); s.show("back", "reason"); } },
          { say: "After two moves, for example, a person takes over, with a short summary.", cap: "After 2 moves, for example, a person takes over, with a short summary.", gap: 0.6, do: (s) => { s.hide("chitralekha", "back", "reason"); s.show("person", "moves", "before", "after"); s.go("first", "person", { t: "summary" }); } },
          { say: "The price: one more step for a new route. And busy days need enough people.", gap: 0.6, do: (s) => { s.hide("before", "after", "moves"); s.show("price"); } },
        ] },
      { name: "The lesson", draw: (d) => d.lesson("Say it in one minute", "One chat, one owner.", "Stay at one window.", "Every move: a reason and a limit.", `
          ${[["Bills", 62], ["Meters", 150]].map(([l, x]) => `<rect x="${x - 40}" y="66" width="80" height="64" rx="6" fill="#8a5a35"/><rect x="${x - 33}" y="73" width="66" height="50" fill="#cfe3ea"/><rect x="${x - 45}" y="130" width="90" height="9" rx="3" fill="#a8743f"/>${d.text(x, 162, l, { size: 18, w: 800 })}`).join("")}
          ${d.who("madhavi", 66, 266, 0.68)}${d.who("tanay", 146, 266, 0.68)}
          ${d.g("tk", 176, 298, `<g transform="rotate(8)"><rect x="-19" y="-14" width="38" height="28" rx="3" fill="#ffd95e" stroke="#8a6a1f" stroke-width="2"/>${d.text(0, 6, "47", { size: 18, w: 800 })}</g>`)}
          ${d.g("hand", 104, 300, `<path d="M-30 -18L-4 -2" stroke="#c08a5a" stroke-width="9" stroke-linecap="round"/><ellipse cx="4" cy="2" rx="14" ry="8" fill="#c08a5a"/>`, { c: "h" })}
          ${d.sign("ql", 62, 346, "← ?", { fill: "#fff", size: 24 })}${d.sign("qr", 156, 346, "? →", { fill: "#fff", size: 24 })}`),
        lines: [
          { by: "tanay", say: "One chat, one owner. The others help, but they don't take it.", gap: 0.5, do: (s) => s.show("l1") },
          { by: "tanay", say: "Every move has a reason and a limit. Then comes a person.", gap: 0.6, do: (s) => s.show("l3") },
          { by: "madhavi", say: "Your ticket, please.", gap: 0.8, do: (s) => s.show("l2", "hand") },
          { by: "tanay", say: "Oh no. Which window?", gap: 0.8, do: (s) => { s.hide("hand"); s.show("ql", "qr"); s.move("tk", -4, -22); } },
          { say: "That's the story in three minutes. The full answer is on the page.", gap: 0.4, do: (s) => s.hide("ql", "qr") },
        ] },
    ] };
})();
