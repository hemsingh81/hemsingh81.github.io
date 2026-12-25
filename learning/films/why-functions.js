LabFilm.kit("why-functions", `
# why-functions | 🧽 | Everybody washes up! / There's only one sink
@title 🧽 🚰
- After the wedding, a hundred guests want to wash the plates. In one small kitchen. {hop 1} {shake 2}
@map o 🛒 Order > q 📨 Queue > f ⚡ Function > i 🧾 Invoice
- Each order needs an invoice. So it drops a message in a queue, a waiting line. {o>q paid!}
- The message wakes a function, a small program. Two seconds, and it's done. {q>f next!} {f>i ready}
- No orders at night? Then it sleeps, and costs nothing for runs. {sign 💤 No work, no runs}
@scene control night | Suresh, on call ; Rohan, developer
- The festival evening. 40,000 invoices are waiting. {sign 🧾 40,000}
Rohan: Look, all functions are green. They're so fast!
Suresh: And why can nobody buy anything? {alarm}
Rohan: But we only write invoices! {look rohan}
- The invoices have stopped the shop. {dark}
@map f ⚡ 100 copies > d 🗄️ Database ; s 🏪 Shop > d
- Azure started 100 copies. Each one took 16 messages at once. {hot f}
- So 1,600 runs ask one database. {f>d 1,600!} {no d}
- And the shop needs the same database. {s>d me too?} {shake s}
@stall
p: A hundred helpers, one sink. Do you send them all home? {table 🧽🍽️}
@decide The next sale comes. Who writes the invoices? | 🧾
- Now you. The database is still the same.
A The shop itself, at once = Then each customer waits two seconds longer. C is better: a function with a limit.
B Even more functions = Then the database gets even more questions. C is better: a function with a limit.
C* Functions, but with a limit = Good choice! The queue keeps the rest safe, and the database can breathe.
@bars Runs at the same time | No limit = 1600 = 1,600 | +With a limit = 80 = 80
- Now 20 copies may run, with four messages each. {show 2} {sign 20 × 4 = 80}
- The price: the last invoice comes after 17 minutes. Nobody notices. {num 17 | minutes, and nobody notices}
- And the shop is open. {rule The queue can wait. | The database can't.}
@lesson 🧽 | An event starts a function. | A limit protects what's behind it. | Four wash up, the rest dance!
r: When an event starts short work, take a function.
j: And give it a limit, for the database behind it.
p: Four people wash up. And the others? They dance! {hop thing}
- On the page, the invoices get slower. And you calculate the limit again.
`);
