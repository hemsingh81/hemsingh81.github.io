LabFilm.kit("why-short", `
# why-short | 🥭 | Take this mango! / Why? It's a mango
@title 🥭 ❓
- Take this one! And why? Because it's a mango. That's no reason. {hop 2}
@scene office | Kavita, staff engineer ; Rohan, junior
Kavita: One service is too fast for the next one. What do you use? {sign 🏃 ➡️ 🐢}
Rohan: SQS! {hop rohan}
Kavita: And why SQS? {look kavita}
Rohan: Because it's a queue. {look rohan}
- Then nobody says anything for a long time. {dark}
@stall
p: I know this. A customer asks me: which mango? {table 🥭🥭🥭}
p: I say: this one, because it's sweet today. But not for pickle! {table 🥭🍯}
j: Name, reason, and when not. In one breath! {sign Name, reason, limit}
@map n 🏷️ Name > +r 💡 Reason > +l 🚧 Limit
- So say the name first. SQS. {hot n}
- Then the reason. The slow service works at its own speed. {show r} {hot r}
- Then the limit. One message goes to one worker. {show l} {hot l}
@decide Five services want the same message | 📨
- Now you. Each of the five must get its own copy. What do you say?
A* SNS, with a queue for each = Good choice! SNS sends the news to all. And each queue keeps its copy until the work is done.
B One queue for all five = Then one service takes the message, and four get nothing. A is better: everybody gets a copy.
C Call all five directly = If one is down, the sender must wait or try again. A is better: each copy waits in its own queue.
@scene office | Kavita, staff engineer ; Rohan, junior
Kavita: Once more. Which service finds threats? {look kavita}
Rohan: GuardDuty. It reads the logs and sees strange things. {sign 🔎 It reads the logs}
Rohan: But it only warns. Somebody must act. {sign 🔔 It only warns}
- Kavita smiles. That was about ten seconds. {rule Name, reason, limit. | Then stop.}
@lesson 🥭 | Say the name and the reason. | Say where it stops being true | Sweet today, not for pickle
r: Say the name, and the reason right behind it.
j: Then say where it stops being true. And stop.
p: Sweet today, but not for pickle. Now buy one, please! {hop thing}
- On the page, a hundred short questions wait for your voice.
`);
