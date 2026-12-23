LabFilm.kit("sd-coordination", `
# sd-coordination | ⚓ | The old captain wakes up / and gives orders
@title ⚓ 😴
- The captain falls asleep, so a new one takes over. Then the old one wakes up, and gives orders. {hop 2}
@stall
r: Every week, one program pays our creators. One night, two programs did it. {sign 💰💰 Paid by two programs}
r: 3,412 people got their money twice. {sign 3,412 people paid twice}
j: Use a lock! Then only one can work.
p: And if the man with the lock falls asleep? {table 🔒😴}
@map a 😴 Program A > c 🔒 Lock > d 💰 Payments ; b 🙂 Program B > c
- Good question. So a lock has an end time. A gets it first. {a>c mine} {hot a}
- Then A freezes, and the time runs out. Now B gets the lock. {cool a} {b>c mine} {hot b}
- But A wakes up. It thinks it's still the boss, and pays too. {shake a} {no a}
@place 1 | 😴 A has 33 | +🙂 B has 34 | +💰 Payments
- The answer is a number that only goes up. A had number 33. {bubble 1 33}
- B gets number 34. {show 2} {bubble 2 34}
- The payments remember the highest number. An old number is refused. {show 3} {no 1} {ok 2}
@decide The same payment arrives a second time | 💰
- Now you. A payment order comes twice. What's the safest plan?
A Trust the clock = Clocks on two machines can differ. C is better: the second time does nothing.
B A longer lock = A program can sleep even longer. C is better: the second time does nothing.
C* The second one does nothing = Good choice! One payment has one number, and that number is paid only once.
@compare 🔢 With numbers | 🧾 It costs
- Now a sleeper can't do damage. {left Old orders refused} {left Paid only once}
- But the payment side must check the number each time. {right A check every time} {right Numbers to store}
- Remember this. {rule A lock can end | while you sleep.}
@lesson ⚓ | A lock can run out. | Refuse old numbers. | Sleep on, captain!
r: A lock can run out, and the sleeper doesn't notice.
j: So give numbers, and refuse the old ones.
p: Good morning, captain! Your ship is in another country now. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
