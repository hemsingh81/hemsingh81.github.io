LabFilm.kit("messaging-rabbitmq", `
# messaging-rabbitmq | 📮 | So much work, / and nobody works
@title 🛒 🛒 🛒 ❓
- Can there be too much work, and nothing to do? At the same time? {hop 1}
@place | 👷 40 people | +📺 On the wall | +💻 Upstairs
- Berlin, 07:15. Forty people stand next to empty trolleys. {hot 1}
- The screen on the wall says: no work available. {show 2} {bubble 2 No work}
- The screen upstairs says: 48,000 jobs are waiting. {show 3} {bubble 3 48,000 jobs}
- Both screens are right. And the shift manager is on the phone. {shake 2 3}
@scene control | Amit, Checkout lead ; Arjun, platform engineer
Amit: Let's start twenty workers. We have room. {sign 20 programs do the work}
- 09:40. All twenty are running. {sign 09:40, all twenty are running}
Arjun: And the queue?
Amit: As slow as before. {look amit}
- One works very hard. Nineteen do nothing. {sign One works, nineteen wait}
@map q 📬 Queue > a 👷 Worker 1 ; q > b 👷 Worker 2 ; q > c 👷 Worker 3
- Worker 1 came first. The queue gave it everything. {q>a all} {hot a}
- It holds them all in its own bag. For the others, nothing is left. {still b c} {num 48,000 | jobs in one bag}
@stall
r: I was the one who knew that RabbitMQ cluster. By default, a bag had no limit. {sign No limit}
p: So one postman took every letter in the building? {table ✉️✉️✉️🎒}
@decide One worker holds all the jobs | 🎒
- Now you. Twenty workers, and one holds everything. What do you change?
A Add twenty more workers = They'd wait too. B is better: limit what one worker holds.
B* Give each one a small bag = Good choice! Each one takes 20 jobs, and comes back for more.
C Buy a faster worker = It's still alone with all the work. B is better: a small bag for each.
@scene control | Amit, Checkout lead ; Arjun, platform engineer
- 11:05. The mountain of jobs is gone. {sign 11:05, nothing is waiting} {hop amit}
Amit: So the smallest bag is the best?
Arjun: No. With one letter in the bag, you only walk. {rule First limit the bag, | then add workers.}
@lesson 📮 | More workers aren't enough. | Limit what each one holds. | A small bag for everyone
r: First limit what one worker may hold.
j: Then more workers really help.
p: At my stall, one man works, and everybody waits! {hop thing}
- On the page, two days later, nobody can send anything. And it starts with a forklift.
`);
