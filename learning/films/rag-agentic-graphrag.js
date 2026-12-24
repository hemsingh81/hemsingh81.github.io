LabFilm.kit("rag-agentic-graphrag", `
# rag-agentic-graphrag | 🚕 | The taxi / that wouldn't stop
@title 🚕 🗺️ ❓
- You want to go to the station. Your driver shows you the whole city. {hop 1}
@bars Seconds until the answer | Easy = 3 = under 3 | +Hard = 38 = 38
- An easy question. The bot searches once, and you wait under 3 seconds. {hot 1}
- Now a hard one. We wait. And wait. {show 2} {hot 2}
@scene office | Divya, head of product ; Manoj, platform lead
- Divya shows the bot to a customer. The circle turns and turns. {sign ⏳ 38 seconds}
Divya: They ask me: is it thinking, or has it crashed? {look divya}
- Then the answer comes. It's right. {table ✅}
Divya: And nobody remembers that part. {dark}
@stall
p: My driver is thorough too. He knows every street, and I miss my train! {table 🚕🚉}
r: The bot could search as often as it liked. Nobody gave it a limit. {sign No limit}
@map a 🙋 Question > r 🚦 Router > s 🔍 One search ; r > +m 📋 A plan
- So now a small step looks at the question first. It's called a router. {a>r question} {hot r}
- Most questions are easy. They take the short road. {r>s easy} {ok s}
- A hard one gets a plan, and its searches run together. {show m} {r>m hard}
@decide 17 suppliers. After 14, the limit is reached | 🛑
- Now you. The bot has checked 14 of 17 suppliers, and its limit is reached. What should it do?
A Keep searching = Then the customer waits again, and nobody knows how long. C is better: answer, and name the missing ones.
B Guess the last three = A guess looks like a fact, and somebody may trust it. C is better: say what's missing.
C* Answer, and name the gap = Good choice! 14 compared, 3 not found. That's honest, and it comes in time.
@scene office | Divya, head of product ; Manoj, platform lead
- The same question, a few weeks later. {sign ⏱️ About 5 seconds}
Divya: It's here already! But three suppliers are missing. {hop divya}
Manoj: That's the price. And it tells you which three. {rule One search first. | Then a plan, with a limit.}
@lesson 🚕 | Easy question: one search. | Hard one: a plan and a limit. | Say what's missing
r: An easy question needs only one search.
j: A hard one gets a plan, and a limit in the code.
p: And I tell my driver: the station, and no city tour! {hop thing}
- On the page, Sunita asks about 10,000 contracts at once. No search can answer that.
`);
