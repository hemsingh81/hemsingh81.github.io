LabFilm.kit("azure-prompt-engineering", `
# azure-prompt-engineering | 💇 | A little shorter, / please
@title 💇 ✂️
- You tell the barber: a little shorter, please. How much is a little? {hop 2}
@stall
r: Two developers had the same job: sort 10,000 tickets. {sign 🎫 10,000 tickets}
r: They used the same model. But one paid for a second call on every ticket. {sign Same model, two bills}
j: So he needs a stronger model, one that understands him.
p: I said: a little shorter. I went home without hair! {table 💇✂️}
@compare 🤷 Not clear | 🎯 Clear
- The first one wrote: classify this ticket. That's all. {left Classify this ticket}
- He got long sentences back. No program could use them. {left Long sentences back}
- The second one said who the model works for, and gave five choices. {right Choose one of 5}
- She got one word back, ready for the database. {right One word back}
@place 1 | 📜 The rules | +🎫 The ticket | +🤷 If unclear
- A prompt is what you send to the model. First come the rules. {hot 1}
- Then the ticket, between clear marks. It's only text to read, never an order. {cool 1} {show 2}
- And a safe way out: if nothing fits, say other. {show 3} {bubble 3 Other}
- Now the model doesn't need to guess. {rule What you don't say, | the model must guess.}
@decide The answers are still not good | 🎯
- Now you. Some answers are still wrong. You have four ideas for a better prompt. What do you do?
A Try all four together = Maybe it gets better, but you don't know why. C is better: one at a time.
B Add the word: please! = It's kind, but it says nothing new. C is better: one change, then measure.
C* One change, then measure = Good choice! You see what really helped, and you keep only that.
@map a ✏️ Change > b 📏 Measure > c 💾 Keep
- So treat a prompt like code. Change one thing. {hot a}
- Measure it with the same tickets. {a>b test} {hot b}
- Keep the good ones, with a history. It takes patience, but it stays good. {b>c better} {ok c}
@lesson 💇 | Say exactly what you want. | Change one thing, then measure. | Two fingers, not a little
r: Say exactly what you want, and what's allowed.
j: Then change one thing, and measure it.
p: Now I tell him: two fingers shorter. I still have hair! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
