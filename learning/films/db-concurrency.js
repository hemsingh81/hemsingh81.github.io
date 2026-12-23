LabFilm.kit("db-concurrency", `
# db-concurrency | ✏️ | One has the pencil, / one has the paper
@title ✏️ 🤨 📄
- She has the pencil, and waits for the paper. He has the paper, and waits for the pencil. Good night! {hop 2}
@stall
r: It was the night of the big sale. Suddenly, orders got stuck at the checkout. {sign Orders are stuck}
j: Too many people. They stand in a queue. That will pass!
r: A queue moves. This one could never move. {sign This queue never moves}
p: My two boys can sit like that until dinner. {table ✏️📄}
@map a 🛒 Order 1 > b 🧾 Orders ; c 📦 Order 2 > d 🏬 Stock
- When an order changes a row, it locks it. Others must wait. {a>b lock} {hot b}
- Another order starts at the other end, and locks the stock. {c>d lock} {hot d}
- Now the first wants the stock, and the second wants the orders. {shake a} {shake c}
- Both wait for ever. That's a deadlock. {no a} {no c} {sign Deadlock: both wait}
@place 1 | 🔍 Report | +🗂️ Groups | +🔧 One repair
- The database sees it, stops one of them, and writes a report. {hot 1}
- By half past one, there were 1,140 reports. {num 1,140 | deadlock reports}
- Don't read them one by one. Put them into groups. {show 2} {clear}
- The biggest group was this: two jobs, the opposite order. {show 3} {hot 2}
@decide Two jobs take the same two things | ✏️
- Now you. How do you repair it?
A Just try again each time = Trying again helps the one who was stopped. But it comes back. C is better: the same order.
B A bigger server = Then they block each other a little faster. C is better: the same order.
C* All take them in one order = Good choice! First the pencil, then the paper. The second one waits a moment, then it's his turn.
@compare ⏳ A queue | 🔒 A deadlock
- A queue is normal. It moves when the first one is ready. {left Somebody is working} {left It moves again}
- In a deadlock, nobody can move. {right Both hold and wait} {right Somebody must stop}
- One order costs discipline: every team must keep to it. {rule Take things in the same order, | and give them back soon.}
@lesson ✏️ | Everybody takes the same order. | Keep each job short. | Then it moves
r: Everybody takes things in the same order.
j: Keep the jobs short. Trying again is only the safety net.
p: So, boys: first the pencil, then the paper. And then dinner! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
