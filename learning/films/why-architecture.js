LabFilm.kit("why-architecture", `
# why-architecture | 💧 | A drop on my nose. / A whole new roof?
@title 💧 👃 🏠
- It rains, and one drop falls on my nose. So do I build a new roof? {hop 1}
@map u 👥 Buyers > a 🛒 Shop > d 🗄️ Database
- This is a whole shop. One application, one database. {u>a} {a>d}
- Then the sale starts. 6,000 requests in one second! {u>a 6,000} {hot a}
- And the database can't answer them all. {a>d 6,000} {no d} {shake d}
@scene office | Rohan, junior ; Kavita, architect
Rohan: We have 14 developers. So let's build 14 services! {sign 🧱🧱🧱 14 services}
Kavita: And who gets the phone call at night, for service 9? {look kavita}
- Rohan looks at his 14 boxes. {look rohan}
@stall
p: At home, I don't build a new roof. I look for the one broken tile. {table 💧🛏️🧱}
r: That's how we do it, too. What breaks first? Repair only that.
@decide The database breaks first | 🗄️
- Now you. Most people only look at products and prices. What do you repair?
A Split it into 14 services = Then 14 services wait for the same database. B is better: ask the database less.
B* Keep ready answers in a cache = Good choice! A cache is a quick shelf for answers. Most questions never reach the database.
C Add more web servers = They send the database even more questions. B is better: ask the database less.
@bars Questions for the database | Before = 6000 = 6,000 | +With a cache = 1200 = 1,200
- Before, every question went to the database. {hot 1}
- Now the cache answers 80% of them. {show 2} {cool 1} {hot 2}
@scene office | Kavita, architect ; Rohan, junior
Kavita: One change. And what does it cost us? {look kavita}
Rohan: A price on the page can be 30 seconds old. {sign 🕐 30 seconds old}
Kavita: And when do you split the application? {look kavita}
Rohan: When two teams always wait for each other. {sign 👥⏳👥 Two teams}
- There are only three boxes and a cache on the board. {rule Start simple. | Repair what breaks first.}
@lesson 💧 | Start with a simple design. | One problem, one change, one price | One tile, not a new roof
r: Start with a simple design, and find what breaks first.
j: One problem, one change. And I say what it costs.
p: One tile! And tonight, my nose stays dry. {hop thing}
- On the page, you use six steps to design a whole shop.
`);
