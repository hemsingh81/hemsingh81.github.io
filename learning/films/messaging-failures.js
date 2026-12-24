LabFilm.kit("messaging-failures", `
# messaging-failures | 🧳 | The suitcase / that nobody can take
@title 🧳 🔄
- At the airport, one suitcase goes round and round. Its label is broken, so nobody takes it. {hop 1}
@scene control night | Meera, CTO ; Suresh, SRE lead
Meera: Black Friday, and every screen is green. Who wants cake? {table 🎂}
Suresh: Nine times as many orders as on a normal Friday. I like this green. {sign 🟢 All green}
- Then one screen turns red. {alarm} {sign 🔴 One is red}
Suresh: One program is 100 percent busy. And it finishes nothing. {sign 🔴 100% busy, 0 done}
@map q 📬 Queue > w 👷 Worker > d 📦 Picked
- A scanner in Rotterdam sent the word "two". The program needs the number 2. {q>w two} {no w}
- So it puts the message back, at the front. And gets it again. {w>q back} {sign Again, and again, and again}
- Behind it, 19 good lists wait. In the warehouse, the forklifts stop. {num 19 | good lists wait} {shake q}
@stall
p: A bad coin stays bad. I can try it ten times. {table 🪙🤨}
j: But I can't throw it away. Maybe it's somebody's order! {sign Try again? Throw away?}
@decide One message can never work | 🧳
- Now you. One message is broken, and 19 good ones wait. What do you do?
A* Put it on the side = Good choice! The good ones go on, and a person can look at the bad one.
B Buy a faster computer = Then it fails faster. A is better: put it on the side.
C Delete it = Then somebody's order is gone. A is better: keep it on the side.
@map q 📬 Queue > w 👷 Worker > d 📦 Picked ; w > +s 🧳 Side queue
- This side queue is called a dead-letter queue. {show s} {w>s two}
- And the forklifts drive again. {q>w next} {w>d done} {ok d}
@scene control night | Meera, CTO ; Suresh, SRE lead
Suresh: Four minutes to repair it. Forty minutes to find it. {sign 40 to find, 4 to repair}
Meera: Next time, one bad message costs us one message. {look meera}
Suresh: Then somebody must look into the side queue, every time. {rule Put it on the side, | and send a person to look.}
@lesson 🧳 | Broken stays broken. | Put it on the side. | And write a name on it
r: If the message is broken, trying again doesn't help.
j: So I put it on the side, and the others go on.
p: And I write my name on my suitcase. Twice! {hop thing}
- The same evening, Sonu pays for a laptop that doesn't exist. That's on the page.
`);
