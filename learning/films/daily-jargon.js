LabFilm.kit("daily-jargon", `
# daily-jargon | 🥔 | Pommes what? / Ah, potatoes!
@title 🧐 🥔
- The menu has a long, fine name. You nod, and you order it. Then come potatoes. {hop 2}
@scene desk | Sarah, product owner ; Arjun, architect
- Half past four, a call with the customer. {table 📞💻}
Arjun: The data move is on the critical path. {sign Critical path}
- She nods. So he goes on, for ten minutes. {hop sarah}
Sarah: Arjun, one question. Is it late or not? {look sarah}
- Ten minutes, and nobody understood each other. {dark}
@stall
j: But she nodded! That means yes.
p: In the fine restaurant over there, all people nod. Then they come and ask me what they ordered. {table 📜🥔}
@map a 🗄️ Data > b 🧪 Tests > c 🚀 Start
- Critical path only means this: each step waits for the one before. {a>b} {b>c}
- If the data is late, everything is late. {no a b c}
@scene desk | Sarah, product owner ; Arjun, architect
Arjun: First we need the data. If it's late, everything is late.
Sarah: And is it late?
Arjun: Not yet. But we're still waiting for access. {sign 🔑 Access is missing}
Sarah: Oh, that's on our side! I'll call them now. {hop sarah} {table 📞🔑}
@decide On Wednesday, we release a canary | 🐤
- Now you. You say this in a call, and nobody says a word. What now?
A Go on, they know the word = Perhaps half of them. The others look for the bird. B is better: one plain sentence.
B* Say: first only a few users = Good choice! First 5 of 100 users, and then all. Now everybody can follow.
C Never use such a word again = In your own team, it saves time. B is better: one plain sentence.
@place 👩‍💻 Your team | 🧑‍💼 Your customer
- In your own team, the short word is good. {ok 1}
- With others, say what it means. {hot 2} {rule Can't say it simply? | Then don't use it.}
@lesson 🥔 | A nod is not a yes. | Use the words of your listener. | Just say potatoes
r: After a special word, add: that means…
j: And when somebody nods, I ask one more question.
p: My menu has two words. Tea. Biscuit. Nobody ever asked me what it means! {hop thing}
- On the page, a wedding has a critical path, and an aunt who solves every problem.
`);
