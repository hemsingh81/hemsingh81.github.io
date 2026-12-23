LabFilm.kit("agentic-requirements", `
# agentic-requirements | 🖌️ | Paint it blue! / The window too?
@title 🖌️ 🪟
- Paint the house blue, he said. The painter was very fast. Now the windows are blue too. {hop 1}
@stall
r: Our boss wrote: add a reward for bringing a friend. Should be quick. {sign Should be quick!}
r: The agent built it before the afternoon. All 41 tests were green. {sign ✅ 41 tests are green}
j: Wonderful! So where's the trouble?
r: 138 times, somebody invited himself, with a second email. {sign 138 times: I invite me}
p: And nobody had told the painter about the windows? {table 🖌️🪟}
@map a 💬 Wish > b 🤖 Agent > c 📦 Result
- An agent builds exactly what you say. {a>b add rewards} {b>c done!}
- It doesn't build what you forgot to say. {shake c} {sign Nobody said: not yourself}
- Before, slow work gave us time for questions. Now the questions must come first. {hot a}
@map a 💬 Wish > b ❓ Questions > c 📝 Short note > d 🤖 Agent
- So let the agent ask you, one question at a time. {a>b may I ask?} {hot b}
- What if the friend sends it back? What if it's the same person? {sign What if …?}
- The answers become a short note with examples. That's called a spec. {b>c answers} {cool b}
- A person reads it and says yes. Only then the building starts. {ok c} {c>d go}
@decide A small wish, but it's about money | 📝
- Now you. How long should the note be?
A* As long as a mistake costs = Good choice! Money and login need more questions. A new button colour needs three lines.
B Forty pages, to be safe = Then people say yes without reading. A is better: as long as a mistake would cost.
C No note, we're a small team = Small teams lose money too. A is better: as long as a mistake would cost.
@compare 📝 First a note | 🧾 It costs
- You find the holes on paper, where they're cheap. {left Holes found early} {left Tests from examples}
- But the boss must give some time, and the note must stay true. {right The boss's time} {right Keep the note fresh}
- Fast hands need a clear wish. {rule First agree what done means, | then build.}
@lesson 🖌️ | Let the agent ask you. | A person says yes to the note. | Then paint
r: Let the agent ask, before it builds.
j: Write down what done means, and a person says yes.
p: And tell the painter about the windows! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
