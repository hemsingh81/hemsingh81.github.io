LabFilm.kit("sd-interview-tier2", `
# sd-interview-tier2 | 🔑 | The guest / who slept too long
@title 🔑 😴
- A hotel guest sleeps too long. His key still opens the door. Is that good? {hop 1}
@stall
r: Two programs wanted to write to the same file. So we used a lock. {sign 🔒 Only one may write}
j: A lock is a turn, right? One writes, the other waits. Problem solved!
r: Until the first one froze, in the middle of its turn. {sign Worker A is frozen 😴}
p: And if a guest sleeps past his time, who gets the room? {table 🔑🛏️}
@map a 👷 Worker A > c 📄 File ; b 👷 Worker B > c
- The lock has a time limit. Worker A sleeps, and its time ends. {sign A's time is over}
- So worker B gets the lock, and writes. That's correct. {b>c write} {ok c}
- Then A wakes up. It believes that it's still its turn! {hop a} {a>c write} {no c}
@decide The sleeper wakes up and wants to write | 😴🔑
- Now you. A doesn't know that its time is over. How do you protect the file?
A* Number every turn = Good choice! B has the higher number, so the file says no to A.
B Make the time limit longer = Then everyone waits longer, and one day it still happens. A is better: number the turns.
C Trust worker A to check = It checks, falls asleep, and then writes. A is better: the file itself looks at the number.
@place 1 | 📄 The file | +👷 A: number 33 | +🧑‍🔧 B: number 34
- Each new turn gets a higher number. A had 33, and B has 34. {show 2 3}
- B writes first. The file remembers 34. {3>1 34}
- Now 33 comes late, and it's refused. {2>1 33} {bubble 1 No, too old!}
@compare 🎁 You get | 🧾 You pay
- The late writer can't do harm. But the file must check each number. {left Safe from late writers} {right A check each time}
- That's a strong answer: how it works, how it breaks, the fix and its price. {rule A lock ends. | The number protects.}
@lesson 🔑 | Say how it works. | Say how it breaks, and the fix. | Old keys must stop working
r: First say how it works. Then say how it breaks.
j: Then the fix, and what the fix costs.
p: And the sleeper's old key opens nothing. Good morning, sir! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
