LabFilm.kit("db-interview-tier2", `
# db-interview-tier2 | 🎬 | Reserved! / The whole cinema
@title 🎬 💺 💺
- A big family puts a sign on every seat. Then they get tired of signs, and reserve the whole cinema. {hop 1}
@stall
r: The interviewer said: a small job stopped the whole shop. Why? {sign A job stops the shop}
j: A small job? It only changed some rows!
r: It changed 6,200 rows, all at once. {sign 6,200 rows at once}
p: At the cinema, I found one free seat. But the door was closed! {table 🎬🎟️}
@place | 💺 One row | 💺 One more | +🔒 Whole table
- Before a job changes a row, it puts a lock on it. That says: please wait. {hot 1}
- Each lock needs a bit of memory. Thousands need a lot. {hot 2}
- At about 5,000, SQL Server takes one big lock on the whole table. {show 3} {num 5,000 | locks, more or less}
@map j 🧹 Job > t 🔒 Stock ; c 🛒 Checkout > t
- That's what happened at ShopScale, on a very busy night. {j>t 6,200 rows}
- The customers wanted other rows. But the whole table was closed. {c>t one item} {no c}
- The checkout waited for 40 seconds. {shake c} {num 40 | seconds of waiting}
@decide The job must change 6,200 rows | 🧹
- Now you. The job must run, and customers are shopping. What do you do?
A Turn off the big lock = Then memory can fill with small locks, and the whole server suffers. C is better: use small groups.
B Give it more power = It'd still take the big lock, and customers would still wait. C is better: use small groups.
C* Do it in small groups = Good choice! At most 2,000 rows each time. Between the groups, customers can shop.
@compare 👍 You get | 🧾 You pay
- Each group is short, and nobody waits for long. {left Short waits}
- But the job makes more trips, and it can stop halfway. {right More trips} {right Can stop halfway}
- So it must know where to continue. {rule One big change blocks all. | Small groups let others in.}
@lesson 🎬 | Many locks become one. | Work in small groups. | Leave some seats
r: Too many small locks can become one big one.
j: So I work in small groups, and I say what it costs.
p: And I get my seat, before the film ends! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
