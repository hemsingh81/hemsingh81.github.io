LabFilm.kit("daily-feedback", `
# daily-feedback | 🥬 | The spinach / between your teeth
@title 😁 🥬
- All day, you smile at everybody. In the evening, the mirror shows you the spinach. {hop 2}
@stall
j: And nobody told you?
p: They were all very polite. My neighbour saw it at breakfast! {table 🥬🤐}
@scene desk | Amit, developer ; Arjun, architect
- It's Friday. Amit is looking for one mistake in the pricing code. {sign 🐞 One mistake}
Amit: It's one block of 200 lines. And what is x? {sign 📄 200 lines, one block}
Amit: It took me most of the day. But please don't tell Anjali! {look amit}
Arjun: Who knows about it?
Amit: Everybody. Only Anjali doesn't. {sign 🤐 Everybody knows it}
@scene desk | Arjun, architect ; Anjali, developer
Arjun: Anjali, people say that your code is too complicated. {sign 💬 People say…}
- Anjali's smile is gone. {dark}
Anjali: Which people? {dark off} {look anjali}
@place 📅 When | 🎥 What you saw | 💥 What it did
- Stop. Let's go back one minute. First, say when it was. {hot 1}
- Then say what you saw. Only what a camera could film. {hot 2}
- Then say what it did to others. {hot 3} {sign When, what, and what it did}
@decide You may start again | 🎥
- Now you. You're alone with Anjali, and you may start again. What do you say?
A You're a careless developer = No camera can film that, so now you two will fight. C is better: say what you saw.
B Nothing, Anjali is so nice = Then the next Friday is lost, too. C is better: say what you saw.
C* It was one block of 200 lines = Good choice! That's a fact. You can both look at it together.
@scene desk | Arjun, architect ; Anjali, developer
Arjun: Last week, the pricing code was one block of 200 lines. {sign 📄 Last week: 200 lines}
Arjun: On Friday, Amit needed most of the day for one mistake. {sign 🕔 Most of Friday}
Arjun: Your idea is really clever, and others should build on it. How do you see it? {look arjun}
Anjali: I was in a hurry. I'll cut it into small parts, with clear names. {table 🧩🏷️}
- That took one minute, and nobody had to fight. {rule Say what a camera could film, | then ask: how do you see it?}
@lesson 🥬 | When, what, and what it did. | Kind and clear, and alone. | Tell me about the spinach
r: Say what you saw, and then ask.
j: Nice and silent doesn't help anybody.
p: Good. Then I must tell you two something. You have biscuit on your noses! {hop thing}
- On the page, a client says: this isn't what we asked for. Now it's your turn to listen.
`);
