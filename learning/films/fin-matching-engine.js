LabFilm.kit("fin-matching-engine", `
# fin-matching-engine | 🎫 | Number 48, / please!
@title 🥖 🎫 🙋
- The bakery is full, and everybody says: I was first! {hop 3}
@scene home | Raju, customer
- Raju wanted to sell 40 shares. Now he compares two screenshots. {table 📱📱}
Raju: Same share, same price. But I was first! {sign First by 22 millionths}
Raju: And they served somebody else. {look raju}
@scene office | Vikram, trading technology ; Rekha, head of compliance
Rekha: He asks if our queue is wrong, or our clock. {table ☕💻}
- Vikram puts his coffee down. He looks through one whole month. {look vikram}
- 1,212 orders stood behind somebody who came later. {num 1,212 | orders in the wrong place}
Rekha: Can we play that day again, and show him? {clear}
Vikram: No. Nobody wrote down who came first. {dark}
@map a 🅰️ Raju > c 👷 Helper 1 > e 📖 The queue ; b 🅱️ Another > d 👷 Helper 2 > e
- Raju comes first. But his helper has to wait for something. {a>c first} {shake c}
- The other helper is free, so B gets the place in front. {b>d second} {d>e B}
- Nobody made a mistake. And still, it's unfair. {c>e A} {no a}
@stall
p: The bakery had five helpers too. Now there's a roll of paper numbers at the door. {table 🎫🥖}
@decide A thousand orders at once | 🎫
- Now you. How do you keep the queue fair?
A More helpers = Then even more of them run past each other. C is better: numbers, and one helper.
B Sort by the clock later = Two doors have two clocks, and they never quite agree. C is better: numbers, and one helper.
C* Numbers, and one helper = Good choice! The number says who was first, and one helper follows it.
@map o 📥 Orders > n 🎫 Number > d 📓 Diary > h 👷 One helper
- Every order gets a number at the door. {o>n order} {hot n}
- Then it goes into a diary, before anything else happens. {n>d 48} {hot d}
- One helper follows the diary. He must never stand still, so slow work goes elsewhere. {d>h 48} {rule Number it, write it down, | and only then do it.}
@scene office | Vikram, trading technology ; Rekha, head of compliance
Rekha: Somebody writes again: I was first! {sign ✉️ I was first!}
Vikram: Then we play his day again. Same diary, same result. {table 📓💻}
Rekha: Oh. He really was second. {look rekha}
@lesson 🎫 | Best price, then first come. | One place gives the numbers. | Number 48, please!
r: The best price goes first, and then the one who came first.
j: And only one place gives out the numbers.
p: Without numbers, my sister is always first. She's just louder! {hop thing}
- On the page, you stand behind the counter, and you say who's next.
`);
