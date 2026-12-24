LabFilm.kit("sd-coordination", `
# sd-coordination | ⚓ | The old captain wakes up / and gives orders
@title ⚓ 😴
- One ship, two captains. Both are sure that they're the boss. Who's right? {hop 1}
@scene desk | Amit, engineer ; Meera, CTO
- The phone rings and rings. But Amit's screen is green. {table 📱💻}
Amit: The creators got their money. No errors. Why is finance calling? {sign ✅ All green}
- Each creator on the list has two transfers, eleven seconds apart. {sign 🧾🧾 11 seconds apart}
Amit: Is that only the display? No. It's real. {shake amit}
Meera: How many people? {dark}
@map a 😀 Program A > c 🧾 Payments ; b 🙂 Program B > c
- Two programs can do this job, so one can replace the other. A was the boss. {hot a} {a>c pay}
- B lost the line for 40 seconds. It came back and decided alone: now I'm the boss. {hot b} {b>c pay}
- Nobody told A. {num 3,412 | people paid twice} {shake c}
@stall
j: Give them one lock! Only the one who holds it may work.
p: And if the captain falls asleep with the lock in his pocket? {table ⚓🔒}
r: Then it ends after some seconds. But he wakes up, and still gives orders.
@place 1 | 😴 Captain 33 | +🙂 Captain 34 | +🧾 Payments
- So every new captain gets a higher number. {show 2} {bubble 2 34}
- The payments remember the highest one. Order 33 comes too late. {show 3} {no 1}
@decide The same payment comes a second time | 🧾
- Now you. What's the safest plan?
A Ask who the boss is = The answer can be old a moment later. C is better: the second time does nothing.
B Make the lock longer = A program can sleep even longer. C is better: the second time does nothing.
C* The second one does nothing = Good choice! One creator, one week, one payment. More is refused.
@scene desk | Amit, engineer ; Meera, CTO
Amit: An old program woke up last night and tried to pay. {table 📱💻} {sign ❌ Refused}
Meera: And finance?
- They look at the phone. It's quiet. {rule A lock can end | while you sleep.}
@lesson ⚓ | A lock can run out. | Refuse old numbers. | Sleep on, captain!
r: A lock can run out, and the sleeper doesn't notice.
j: So we count the captains, and refuse old orders.
p: Good morning, captain! Your ship is in another country now. {hop thing}
- On the page, two more bugs are waiting: a wrong reply, and an early answer.
`);
