LabFilm.kit("agentic-context", `
# agentic-context | 📌 | The note / on the fridge
@title 📌 🤖
- Your helper forgets everything at night. In the morning, it reads the note on the fridge. {hop 1}
@scene home night | Rohan, junior engineer
- Rohan can't sleep. Today, nine orders were paid back. Twice. {sign 9 orders, paid back twice}
Rohan: It was one small button! And the tests were green. {table 💻}
Rohan: Why did the agent take the old way to pay? {look rohan}
- He opens the code, and he counts. {dark}
@bars Ways to pay in the code | Old way = 38 = 38 | +New way = 2 = 2
- The old way is in there 38 times. {hot 1}
- The new one, the safe one, only twice. {show 2}
- The agent copies what it sees most. Like any new person! {shake 1}
@scene office | Vivek, payments engineer ; Pooja, front-end engineer ; Rohan, junior engineer
Vivek: Three people, three agents, and always the old way! {table 📄}
Pooja: Look at our own note, line 112. {sign Line 112: take the old way}
- Nobody says a word. {dark}
Rohan: So it did what we told it. {dark off} {look rohan}
@compare 📌 On the fridge | 📚 On the shelf
- Pooja needs one afternoon. 280 lines become 74, and they're true. {left 74 true lines} {left Read every time}
- Long instructions wait on the shelf. {right Long instructions} {right Read when needed}
- Remember it like this. {rule It knows only | what you show it.}
@decide Your company has very many rules | 🗂️
- Now you. The agent should know them all. Where do you put them?
A All in the note = Then the important line is on page 147, and it gets lost. B is better: a short note.
B* Short note, rest on the shelf = Good choice! The important things are always there. The rest comes when needed.
C Tell it once, very clearly = Tomorrow it has forgotten everything. B is better: a short note.
@stall
p: My note says: milk for the cat. {table 📌🥛}
j: You have a cat?
p: No. It moved out last year!
@lesson 📌 | The agent forgets every night. | Give it a short, true note. | Look after the note
r: Every morning is the agent's first day.
j: So give it a short note, and keep it true.
p: And I have so much milk now! {hop thing}
- On the page, one team hands its agent 214 pages every morning. Guess what happens.
`);
