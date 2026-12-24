LabFilm.kit("ng-interview-tier2", `
# ng-interview-tier2 | 🏋️ | The gym / that nobody visits
@title 🏋️ 🧾
- One visit in January. And he still pays, every month. {hop 2}
@scene warehouse | Pankaj, operations manager
Pankaj: Open an order, check it, close it. And the next one. {sign 📦 40 orders in an hour}
- He has done that since six in the morning. And the page gets slower and slower. {table 💻🐌}
- Then it's noon. {dark}
Pankaj: Gone! Just like yesterday. What am I doing wrong? {dark off} {sign 💥 The page is gone}
@scene office | Neha, candidate
- "This man calls you," says the interviewer. "What do you tell him?" {table 📞} {sign 📞 What do you tell him?}
Neha: Close the page at lunch, and open it again?
- "And tomorrow?" {look neha}
@decide Why does it crash at noon? | 🎤
- Now you. The interviewer wants more than a trick. What comes first?
A The name of a command = Then they ask why, and you stand there. B is better: first what goes wrong.
B* What goes wrong = Good choice! He closes the orders, but something stays open.
C A bigger computer = Then it crashes a bit later. B is better: first what goes wrong.
@map a 📡 News > b 📦 Order 1 ; a > +c 📦 Order 2 ; a > +d 📦 Order 3
- Every order that he opens says: send me the news. {a>b news}
- He closes it, and opens the next. {show c} {a>c news}
- But the first one never said stop. It's gone from the screen, and it still listens. {show d} {a>b news} {hot b}
@bars After six hours | Orders he sees = 1 = 1 | +Still listening = 240 = 240
- Pankaj sees one order. {hot 1}
- 240 are listening. {show 2} {hot 2}
@scene warehouse | Pankaj, operations manager
- One new line in the code. An order that closes now says: stop. {sign 🛑 Stop, I'm closed}
Pankaj: Two o'clock. Four o'clock. It still works! {sign 🕓 Still open}
Pankaj: Now I've got no excuse for a break. {rule What you start, | you must also stop.}
@lesson 🏋️ | Say what goes wrong. | Then the repair, and its price. | Leave the gym
r: Say what goes wrong. Then the repair, and what it costs.
j: It costs one line each time. And you mustn't forget it!
p: My brother left the gym at last. It was his second visit! {hop thing}
- On the page, 22 things break. You say why, before you say how.
`);
