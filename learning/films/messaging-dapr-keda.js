LabFilm.kit("messaging-dapr-keda", `
# messaging-dapr-keda | 🪣 | 340 buckets, / one small well
@title 🪣 🪣 🪣
- A village needs more water. So 340 people bring a bucket. But there's only one well. {hop 2}
@bars Payment workers, Friday evening | At 18:00 = 4 = 4 | +4 min later = 340 = 340
- Friday, 18:00. Many payments are waiting, and only 4 programs work on them. {hot 1}
- A tool called KEDA counts the waiting work. It adds workers by itself. {show 2} {hot 2}
- Now there are 340. Nobody had to press a button. Wonderful! {sign Nobody pressed a button}
@scene office | Amit, Checkout lead ; Suresh, SRE lead ; Meera, CTO
Amit: My checkout has stopped. And I didn't change anything! {alarm}
Meera: We have 340 workers. Why does nothing work? {sign 340 workers, all stuck}
Suresh: They're all standing at the same door. {look suresh}
@map w 👷 340 workers > d 🗄️ Database ; c 🛒 Checkout > d
- Each worker opens many lines to one database. {w>d lines} {shake d}
- Then no line is free. So Amit's checkout can't get in either. {c>d hello?} {no d}
@decide Long queue, full database | 🪣
- Now you. The work is waiting, but the database is full. What do you do?
A Add more workers = More buckets, and the same small well. B is better: set a maximum.
B* Set a maximum = Good choice! The work waits safely in the queue, and the database can breathe.
C Turn KEDA off = Then people add workers by hand, row by row. B is better: set a maximum.
@stall
p: I can call ten helpers. But I've only one stove. {table 🔥🍳}
j: So first I count the stoves. Then I call the helpers! {sign First count the stoves}
@scene office | Meera, CTO ; Suresh, SRE lead
Meera: So the tool made the trouble? {look meera}
Suresh: It did what we told it. We told it the wrong thing. {look suresh}
Suresh: Now the maximum is 60. We calculated it. {num 60 | workers at most, not 340}
Meera: And some payments wait a little longer. That's better than a closed shop. {rule Ask how many workers | the last door can take.}
@lesson 🪣 | Workers can grow by themselves. | The database behind them can't. | Look into the well first
r: Workers can grow in minutes.
j: The database behind them can't. So I set a maximum.
p: And I bring a smaller bucket! {hop thing}
- On the page, you calculate the 60 yourself, with one short formula.
`);
