LabFilm.kit("sd-interview-tier2", `
# sd-interview-tier2 | 🔑 | The guest / who slept too long
@title 🔑 😴
- A hotel guest sleeps too long. His key still works. And the next guest is in the shower! {hop 1}
@place | 👷 First worker | +📄 One file | +🧑‍🔧 Second worker
- Two workers and one file. Only one may write. {show 2 3}
- So there's a lock with a time limit. The first one gets it. {1>2} {bubble 1 My turn!}
- And then it freezes, in the middle of its turn. {no 1} {bubble 1 Zzz}
- The time is over. The second one gets the lock, and writes. {3>2 new} {ok 2}
@scene desk night | Nisha, data engineer ; Suresh, SRE lead
Nisha: This file was right an hour ago. Now it's the old one again! {sign 📄 Old results}
Suresh: No error. No alarm. Who wrote that? {look suresh}
- The first worker. It woke up and thought: still my turn. {dark}
@stall
p: And when my guest sleeps too long, do I take his key? {table 🔑🛏️}
j: He's asleep. You can't even tell him!
r: So don't change the guest. Change the door. {sign 🚪 Change the door}
@decide The sleeper wakes up and writes | 😴📄
- Now you. It doesn't know that its time is over. What protects the file?
A A longer lock = Then everybody waits longer, and one day it happens again. B is better: a number.
B* A number for each turn = Good choice! The newer turn has the higher number. So the file refuses the old one.
C The worker checks the time = It checks, falls asleep, and then writes. B is better: the file checks the number.
@map a 👷 Turn 33 > c 📄 File ; b 🧑‍🔧 Turn 34 > c
- The first worker had turn 33. The second one has 34. {hot b}
- 34 writes, and the file remembers the number. {b>c 34} {ok c}
- Now 33 comes, too late. {a>c 33} {cut a>c}
- The file says no. {rule A lock ends. | The number protects.}
@scene office | Meera, CTO ; Arjun, architect
Meera: So a lock isn't enough. What does the number cost? {sign 🎤 In the interview}
Arjun: One more check for each write. {hop arjun}
@lesson 🔑 | Say how it works. | Say how it breaks, and the fix. | Old keys open nothing
r: First say how it works. Then say how it breaks.
j: Then the repair, and what it costs.
p: And the sleeper may keep his key. It's a nice souvenir! {hop thing}
- On the page, one request becomes 27. And everybody only wanted to help.
`);
