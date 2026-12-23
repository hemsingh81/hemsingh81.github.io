LabFilm.kit("agentic-legacy", `
# agentic-legacy | 💡 | The switch / without a name
@title 💡 ❓
- In the old house there's a switch. Nobody knows what it does. {hop 2}
@stall
r: A small team had an old program. Nobody had opened it for a year. {sign Not opened for a year}
r: Chirag's AI agent changed 37 files of it, in twenty minutes. {sign 37 files}
j: And it starts! So it works, no?
p: In my house I took out an old switch. Then it was dark at the neighbour's! {table 💡🔌}
@map a 🤖 Agent > o 🕸️ Old program > c 📧 Customers
- The old program sends emails to the customers. {o>c email}
- The agent reads it very fast. But it doesn't know why it's like that. {a>o read} {hot o}
- Nupur asked: do the same people still get the same emails? {hot c} {sign Still the same?}
- Nobody knew. Nobody had written down what was the same. {no c}
@place | 🔍 Understand | 📝 Write down | 🧩 One piece
- So first understand it. Ask the people who know the old days. {ok 1}
- Then write tests that record what it does today. The mistakes, too! {ok 2}
- Then change one small piece, and compare it with the old one. {ok 3}
@decide You find an old mistake | 🐛
- Now you. You're moving the code, and you find an old mistake. What do you do?
A Repair it right now = Then old and new are different, and you don't know why. B is better.
B* Write it down, repair it later = Good choice! First move, then repair. One thing at a time.
C Say nothing = Then the next one falls into the same hole. B is better: write it down.
@map c 👥 Customers > s 🚦 Switch > o 🕸️ Old one ; s > +n ✨ New one
- At first, all the customers still go to the old one. {c>s hello} {s>o hello}
- Next to it comes the new piece. It gets only a few. {show n} {s>n a few}
- If both do the same, the others follow slowly. {ok n} {rule First write it down, | then change it.}
@lesson 💡 | First understand it. | Write down what it does today. | One switch at a time
r: First understand the old code.
j: Write down what it does today. Then change one small piece.
p: My switches all have names now. One is called: ask the neighbour! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
