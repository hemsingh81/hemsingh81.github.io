LabFilm.kit("services-monolith", `
# services-monolith | 🛁 | Who is still / in the bathroom?
@title 🛁 🚪 🧦
- Seven in the morning. One bathroom, and five people at the door. {shake 2}
@scene control night | Amit, engineer ; Arjun, architect
- Friday, 7:31 p.m. All of Lakeview is hungry. 40 orders a minute. {sign 🧾 2,303 orders}
- And then the number stands still. {look amit}
Amit: Nothing works. Not even the login! {alarm}
Arjun: Is the server too busy?
Amit: No. It's only at 35 percent. It's just waiting. {sign 35% busy}
@map r 📊 Report > d 🗄️ Database ; o 🛒 New order > d ; l 🔑 Login > d
- At the same moment, a restaurant owner opens a new report. How's my Friday going? {hot r}
- Hm, slow. So the owner presses refresh. And again. And again. {shake r} {num 4 | times refresh}
- While the report reads the orders, it locks them. {clear} {r>d reads} {hot d}
- New orders must wait outside. {o>d order} {no o}
- They hold every line to the database. So the login can't get in. {l>d hello?} {no l}
@stall
r: Meera asked: how did a report take down the login?
p: My brother reads his newspaper in the bathroom. And I miss my bus! {table 🛁📰}
r: That's it. {rule What we share, | fails together.}
@decide The owner needs the report | 📊
- Now you. The lock is gone, but the report comes back. Where should it read?
A* From a copy of the data = Good choice! The report gets its own copy, and the orders stay free.
B From its own new service = That separates them too. But now four people run many services. A is better: a copy.
C From a bigger server = The server wasn't busy. The orders were locked. A is better: a copy.
@time That night 🔓 No lock | +Next week 📄 A copy | +Next month 🌙 Quiet work
- One app is still right for this small team. It needs repairs, not a new house. {hot 1}
- Reports read from a copy. {show 2}
- Later, the report is ready before anybody asks. {show 3}
@scene control night | Amit, engineer ; Arjun, architect
- Another Friday. The report is open again. {sign 📊 Refresh}
Arjun: And? {look arjun}
Amit: The number's still running. I can eat. {table 🍛} {hop amit}
@lesson 🛁 | One app is a good start. | Keep slow work away from it. | Read your paper outside
r: One app is a good start.
j: But slow work gets its own place.
p: My brother has a chair in the garden now. And I'm on time! {hop thing}
- On the page, ten signs tell you when one app isn't enough any more.
`);
