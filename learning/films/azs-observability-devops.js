LabFilm.kit("azs-observability-devops", `
# azs-observability-devops | 🧵 | Eleven people / and one thread
@title 📿 🧵
- Eleven people on one call. One question. And four different answers. {hop 1}
@scene control night | Vikram, CTO ; Amit, developer ; Ritu, platform lead
- Thursday, 21:40. In the test, the checkout takes 6.1 seconds. {sign 🐢 Checkout: 6.1 seconds}
Vikram: Which service is slow?
Amit: Payment! My log says so. {hop amit}
Ritu: Mine says stock. {sign 4 people, 4 answers}
- They search for four hours. In the end, they guess. {dark}
@map a 🛒 Basket > b 💳 Payment ; a > c 📦 Stock ; a > d 📨 Messages
- One order goes through many services. {a>b order} {a>c order}
- Each one keeps a log, its own diary. {hot b c d}
- But no diary says which order it was. So nobody can put them together. {cool b c d} {no b c d}
@stall
j: Then we write down more!
p: My beads are on the floor, Neha. Do more beads make a necklace? {table 📿}
@bars The log bill in pounds | Before = 900 = 900 | +Every log on = 7400 = 7,400
- And more was already there. The bill was once 900 pounds a month. {hot 1}
- With every log on, it's 7,400. {show 2} {hot 2}
@decide Soon it's Black Friday | 🧵
- Now you. The big sale is coming. What do you do first?
A Switch on more logs = The bill grows, and the answers still don't fit together. C is better: one ID.
B Buy more servers = For which service? That's a guess again. C is better: one ID shows you the slow step.
C* Give each order one ID = Good choice! Every service writes the same ID. Now the diaries tell one story.
@scene control | Vikram, CTO ; Amit, developer ; Ritu, platform lead
- One week later, the same test. Amit types in one ID. {sign 🔎 One slow order}
Amit: 6.2 seconds. And 5.9 of them, it waits for stock. {look amit}
Vikram: So it isn't the database, it's the queue in front of it. Ten minutes! {num 10 minutes | instead of 4 hours}
- Nobody has to guess any more. {rule One order, one ID, | in every log.}
@lesson 🧵 | One ID follows each order. | Set it up before the trouble. | First the thread, then the beads
r: One ID follows each order through all services.
j: And I set it up before the trouble comes.
p: And then the beads stay off my floor! {hop thing}
- On the page, you read that slow order, step by step.
`);
