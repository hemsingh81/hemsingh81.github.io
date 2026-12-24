LabFilm.kit("hc-ai", `
# hc-ai | 🦩 | I checked the garden. / What flamingo?
@title 🦩 👴
- Grandpa checks the garden every evening. All in order, he says. Behind him stands a pink plastic flamingo. {hop 1}
@scene desk | Emma, head nurse ; Dr Sarah, medical information
- Geeta came with a painful knee. An AI listened and wrote the note. Dr Sarah signed it. {table 📄}
Emma: Did you ask Geeta about chest pain?
Dr Sarah: No. We talked about the knee.
Emma: It says here: no chest pain. {sign "No chest pain"}
- Dr Sarah had read the note in 12 seconds. {look sarah}
@map a 🎙️ Talk > b 🤖 Draft > c 🩺 Reader > d 📁 Record
- They ask Geeta now, and Geeta is fine. But the AI had invented an answer. {a>b words} {hot b}
- And the reader didn't see it. How often does that happen? {b>c draft} {c>d ???} {hot c}
@bars A test with hidden mistakes | Hidden = 60 = 60 | +Found = 33 = 33
- So the team hides 60 mistakes in test notes. And the readers know that such tests exist.
- They find 33. {show 2} {hot 2}
@stall
j: Then they must read more carefully!
r: They're good people. But the text always looks perfect. {sign ✨ It always looks perfect}
p: My tea glasses are always clean, so I stopped looking. Is that still a check? {table 🥛👀}
@decide The reader misses almost half | 🔍
- Now you. The text looks perfect, so people miss the mistake. What do you change?
A* Mark every sentence without proof = Good choice! It turns yellow, and the eye goes to the right place.
B Say: please read carefully = Good people already try that. A is better: show them where to look.
C Make a longer training video = The screen still looks perfect. A is better: show them where to look.
@scene office | Nikhil, AI lead ; John, head of IT ; Dr Sarah, medical information
Nikhil: With the yellow lines, they found 51 of 60! {sign 🟡 51 of 60}
John: But reading takes 70 seconds now. We lost time! {sign 70 seconds, not 12}
Dr Sarah: We never saved it, John. We only skipped the check. {look sarah}
- So a check needs a check, too. {rule Don't hope that people notice. | Test it, and count.}
@lesson 🦩 | A check is a hope, until you test it. | Hide a mistake, and count. | Grandpa! Behind you!
r: A human check is only a hope, until you test it.
j: So hide some mistakes, and count.
p: Very nice garden, Grandpa. And the flamingo? What flamingo? {hop thing}
- On the page, 3,600 notes are waiting. All of them are signed.
`);
