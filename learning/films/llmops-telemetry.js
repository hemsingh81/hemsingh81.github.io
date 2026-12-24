LabFilm.kit("llmops-telemetry", `
# llmops-telemetry | 🚿 | Still waiting / for the warm water
@title 🚿 🥶
- You stand in the shower, and the water is cold. You wait, and wait. Then all is fine. {shake 2}
@scene control | Suresh, operations lead ; Pankaj, customer success
Pankaj: A customer writes about our AI assistant: it just sits there! {sign 💬 It just sits there!}
Suresh: Everything is green. An answer takes about 9 seconds, like always. {sign 🟢 About 9 seconds}
Pankaj: Then ask it something. And look at the clock. {look pankaj}
- One second. Two. Three. The screen stays empty. {dark}
@bars Seconds until the first word | Month 3 = 0.9 = 0.9 s | +Month 5 = 3.4 = 3.4 s
- In month 3, the first word came after 0.9 seconds. {hot 1}
- Now it takes 3.4. And nobody measured it. {show 2} {sign Nobody measured this}
@map a 💬 Question > b 🔎 Search > c 📖 Reading > d ✍️ Writing
- The search now brings 12 pieces of text, not 5. So the model reads longer. {b>c 12 pieces} {hot c}
- And the answers got shorter. So the total looked the same. {hot d} {sign Longer wait, shorter answer}
@decide What do you put on the screen? | 📺
- Now you. You want to see what customers feel. What do you measure?
A Only the total time = It stayed the same, and customers were still unhappy. B is better: time the first word.
B* The time to the first word = Good choice! And then how fast the rest comes. That's what people feel.
C Only the errors = There were almost none. B is better: a slow start is not an error.
@stall
p: My shower takes the same time too. But now I'm cold for half of it! {table 🚿🥶}
j: So the total was right, and it still told us nothing.
@scene control | Suresh, operations lead ; Shweta, security lead ; Pankaj, customer success
Suresh: Now I see every step of an answer. The first word comes after 1 second. {sign ⏱️ First word: 1 second}
Shweta: But no card numbers in your records, please. We remove them first. {sign 🔒 No card numbers inside}
Pankaj: And my phone? It's quiet. {hop pankaj}
- A green light should mean a happy customer. {rule Measure what people feel, | not only what machines count.}
@lesson 🚿 | The total can hide the wait. | Time the first word, see every step. | Mind the cold minutes
r: The total can hide a long wait.
j: So I time the first word, and I look at every step.
p: And I count the cold minutes. This morning, I sang three songs! {hop thing}
- On the page, a card number turns up in a place where it must never be.
`);
