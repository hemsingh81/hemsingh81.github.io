LabFilm.kit("agentic-context", `
# agentic-context | 📌 | The note / on the fridge
@title 📌 🤖
- Your helper forgets everything at night. In the morning, it reads the note on the fridge. {hop 1}
@stall
r: Rohan was new in a small team. He asked an AI agent for a refund button. {sign One small button}
r: It used the team's old way of paying. And that one had two serious problems. {sign It took the old way}
j: Silly agent! It should know that there's a new way.
p: My nephew helped me for one day. He put sugar on the samosas. Nobody told him! {table 🥟🍬}
@map a 🤖 Agent > o 🕸️ Old way ; a > n ✨ New way
- The agent looks around in the code. The old way is there 38 times. {a>o look} {num 38 | times the old way}
- The new way is there only twice. {a>n look} {num 2 | times the new way}
- So it copies what it sees most. Like any new person! {hot o} {no n}
@compare 📌 On the fridge | 📚 On the shelf
- So the team has a note that the agent reads every time. {left Read every time}
- It was 280 lines long, and some were false. Now it's 74, and true. {left 74 true lines}
- Long instructions stay on the shelf until somebody needs them. {right Read when needed} {right Long instructions}
@decide Your company has very many rules | 🗂️
- Now you. The agent should know them. Where do you put them?
A All in the note = Then it reads everything each time, and the important line gets lost. B is better.
B* Short note, rest on the shelf = Good choice! The important things are always there, and the rest comes when needed.
C Tell it once = Tomorrow it has forgotten everything. B is better: a short note.
@map o 🧑 Owner > n 📌 Note > a 🤖 Agent
- But a note gets old, too. So it needs an owner. {hot o}
- The work changes, and he changes the note. {o>n new line}
- And the agent takes the new way. {n>a new way} {ok a}
- Remember it like this. {rule It knows only | what you show it.}
@lesson 📌 | The agent forgets every night. | Give it a short, true note. | Look after the note
r: Every morning is the agent's first day.
j: So give it a short note, and keep it true.
p: Mine says: sugar goes in the tea, not on the samosas! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
