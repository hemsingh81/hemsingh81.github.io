LabFilm.kit("services-monolith", `
# services-monolith | 🛁 | One bathroom, / one long bath
@title 🛁 🚪
- A big family has one bathroom. Somebody takes a very long bath. Who's late today? {hop 1}
@stall
r: Friday evening at SwiftBite, about 40 orders a minute. Then everything froze. {sign 🧊 Everything froze}
r: Even the login. For about 25 minutes, almost nothing worked. {sign ⏳ 25 minutes}
j: That's because it's one big app! We need many small ones.
p: In my house, it was my brother. He reads his newspaper in there. {table 🛁📰}
@map o 🛒 Orders > d 🗄️ Database ; l 🔑 Login > d ; r 📊 Report > d
- SwiftBite is one app with one database. For a young company, that's a good start.
- A restaurant owner opens a new report. It reads very many orders. {r>d all orders} {hot r}
- While it reads, it locks the orders. New ones must wait outside. {o>d order} {no o}
- More and more wait, until even the login can't get in. {no l} {sign Everybody waits}
- One bathroom, one long bath. {rule What we share, | fails together.}
@decide The owner needs his report every day | 📊
- Now you. The report is useful, but it blocks the orders. What do you do first?
A* Let it read a copy = Good choice! The report reads a copy of the database, and the orders stay free.
B Split into many services = If they share the database, the report still blocks them. A is better: read a copy.
C Buy a bigger machine = The machine wasn't busy, the orders were locked. A is better: read a copy.
@place | 🗄️ Main data | +📄 A copy | +⏰ Time limit | +🌙 Slow work
- The team makes three small repairs. Nobody builds a new house.
- Reports get their own copy. {show 2}
- A question that takes too long is stopped. {show 3}
- And slow work runs quietly in the background. {show 4}
@compare 🏠 One app | 🏘️ Many services
- One app can grow a long way. When do you split it?
- Stay with one, while small repairs help. {left Simple and cheap} {left Small repairs help}
- Split when numbers prove it, because many services cost more work. {right Numbers prove it} {right More work}
@lesson 🛁 | Start simple, with one app. | What we share, fails together. | No newspaper in the bath
r: Start simple. One app is a good start.
j: But what we share, fails together. So keep slow things apart.
p: My brother now reads his newspaper at my stall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
