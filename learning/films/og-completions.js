LabFilm.kit("og-completions", `
# og-completions | 🤵 | 98 percent are here. / Where's the groom?
@title 🤵 ❓
- 98 percent of the wedding is ready, and the band plays. Only the groom isn't there! {hop 2}
@scene office | John, operations director ; Robert, completions manager ; Arjun, architect
- A new gas plant needs air to move its valves. The screen is green. {sign 🟩 98% complete}
John: Good! Then we have air on Monday.
Robert: No. One safety valve has no test paper. {sign 📄 One paper is missing}
Arjun: But that's one paper of 1,200!
Robert: Yes. And it stops everything.
John: Who decided that this is green? {look john}
Arjun: I did. {look arjun}
@map a 🌀 Compressor > b 🛢️ Air tank > c 🎛️ Valves
- One machine presses the air into a tank. From there, it goes to the valves. {a>b air}
- But without this paper, the tank gets no pressure. So nothing arrives behind it. {no b} {cut b>c} {no c}
@stall
j: So 98 percent was a lie?
r: No, an average. It can't show you the one thing that stops you. {sign 98% is an average}
p: I have milk, sugar and clean glasses. But no gas for the stove! {table 🥛🥄}
@decide The director needs a date | 📅
- Now you. When does the first air come? What do you do?
A Finish the easy papers first = The number goes up, but the tank still waits. C is better: look for what stops you.
B Start, 98 is enough = Nobody has shown that the safety valve works. C is better: look for what stops you.
C* List what stops the air = Good choice! They find five things, and each one gets an owner.
@time Day 4 🟩 Promised | +Day 8 📄 Last paper | +Day 13 💨 Air
- Day 4. The green bar had promised air. Nothing moves. {hot 1} {no 1}
- On day 8, the last paper is there. {show 2}
- On day 13, the first valve moves. It's late, but everybody knew the date. {show 3} {ok 3}
@scene plant | John, operations director ; Robert, completions manager ; Arjun, architect
John: Make this list for all 212 systems. And who are we waiting for? {sign 📋 Who are we waiting for?}
Arjun: For your own people. 31 names. {num 31 | names, all from your company}
- John reads the list twice. {look john}
Robert: The green bar never told us that. {rule Ready isn't a percentage. | Ask what stops us, and who solves it.}
@lesson 🤵 | Green doesn't mean ready. | What stops us, and who solves it? | No groom, no wedding
r: A green number doesn't mean ready.
j: Ask what stops us, and who solves it.
p: At my wedding, the missing two percent was me. My horse was slow! {hop thing}
- On the page, you meet the five things that stopped the air, one by one.
`);
