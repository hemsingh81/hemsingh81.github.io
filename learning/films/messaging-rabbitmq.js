LabFilm.kit("messaging-rabbitmq", `
# messaging-rabbitmq | 📮 | One postman / took every letter
@title 📮 ✉️ ✉️ ✉️
- There are twenty postmen, and a mountain of letters. Nineteen postmen sit and wait. Why? {hop 1}
@stall
r: A warehouse had 48,000 jobs waiting in RabbitMQ. That's a program that passes messages on. {sign 48,000 jobs are waiting}
j: So add more workers! Twenty are faster than one.
r: They did that. Nothing got faster. {sign 20 workers, same speed}
p: Did one boy take all the plates to wash? {table 🍽️🍽️}
@map q 📬 Queue > a 👷 Worker 1 ; q > b 👷 Worker 2 ; q > c 👷 Worker 3
- Phoolchand is right. The first worker came, and the queue gave him everything. {q>a all} {hot a}
- He held all the jobs in his memory. {num 48,000 | jobs in one bag}
- For the others, the queue had nothing left. {still b} {still c}
- Nobody had set a limit. How many letters may one postman carry? {sign How big is the bag?} {shake a}
@decide One worker holds all the jobs | 📮
- Now you. Twenty workers, and one of them holds everything. What do you change?
A* Give each worker a small bag = Good choice! Each one takes 20 jobs, and comes back for more.
B Add twenty more workers = They would sit and wait too. A is better: limit what one worker holds.
C Buy a faster worker = One is still alone with all the work. A is better: a small bag for each.
@place | 🎒 Small bag | +📏 Queue limit | +🔔 An alarm
- This limit is called prefetch. Start with 20 jobs for each worker. {hot 1}
- Two days later came the next trouble. A forgotten queue grew to 12 million messages. {num 12 million | forgotten messages}
- Memory was full, so nobody could send anything. Every queue needs a limit too. {clear} {show 2}
- And an alarm tells you when a queue grows. {show 3} {hop 3}
@compare 🎒 Small bag | 🧳 Big bag
- With a small bag, the work is shared. But the worker walks more often. {left Work is shared} {left More walking}
- A big bag saves walking. But the others may have nothing to do. {right Less walking} {right Others sit and wait}
- So look at the limits, before you add workers. {rule First limit the bag, | then add workers.}
@lesson 📮 | Limit what one worker holds. | Limit how long each queue can get. | A small bag for everyone
r: Limit what one worker may hold.
j: And give every queue a limit too.
p: Tell that to my cousin at the wedding buffet! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
