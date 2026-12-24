LabFilm.kit("hc-ai", `
# hc-ai | 🦩 | I checked the garden. / What flamingo?
@title 🦩 👴
- Grandpa checks the garden every evening. All in order, he says. Behind him stands a pink plastic flamingo. {hop 1}
@stall
r: An AI listened to a visit and wrote the note. The doctor read it and signed. {sign Signed after 12 seconds}
j: A doctor checks everything. So it's safe!
r: The note said: no chest pain. But nobody had asked. A nurse noticed it, and Geeta is fine. {sign A no, but nobody had asked}
p: My tea glasses are always clean, so I stopped looking. Is that still a check? {table 🥛👀}
@map a 🎙️ Talk > b 🤖 Draft > c 🩺 Reader > d 📁 Record
- In a sample, 28 of 400 drafts had a mistake that could matter. {a>b words} {hot b}
- The reader should find it. But how often does that happen? Nobody knew. {b>c draft} {hot c} {sign ❓ How many get through?}
@place 📝 60 test notes | 🔍 33 found
- So the team made 60 test notes, with one mistake in each. {hot 1}
- The readers knew about such tests. And still, they found only 33. {hot 2} {num 55% | of the mistakes found}
- They weren't lazy. A text that is usually right makes everybody trust it. {cool 2} {bubble 1 I look perfect!}
@decide The reader misses almost half | 🔍
- Now you. The text looks perfect, so people miss the mistake. What do you change?
A Say: please read carefully = Good people already try that. C is better: show them where to look.
B Make a longer training video = The screen still looks perfect. C is better: show them where to look.
C* Mark every sentence without proof = Good choice! Now the eye goes to the right place.
@compare 🟡 A new screen | 🧾 It costs
- Now a sentence without proof is yellow. And an invented no becomes a question. {left Yellow: no proof} {left Did you ask?}
- In the next test, the readers found 51 of 60. {left 51 of 60 found}
- But reading takes 70 seconds now, not 12. So the AI saves less time. {right 70 seconds, not 12} {right Less time saved}
- That time was never really free. {rule Don't hope that people notice. | Test it, and count.}
@lesson 🦩 | A check is a hope, until you test it. | Hide a mistake, and count. | Grandpa! Behind you!
r: A human check is only a hope, until you test it.
j: So hide some mistakes in a test, and count.
p: Very nice garden, Grandpa. And the flamingo? What flamingo? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
