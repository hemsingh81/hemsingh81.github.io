LabFilm.kit("why-redis", `
# why-redis | 🏏 | Twelve uncles, / twelve cricket scores
@title 🏏 🤷 📻
- Twelve uncles heard the score, each at another moment. Now ask them. {hop 2}
@scene office | Rohan, developer ; Suresh, operations ; Kavita, architect
- The shop keeps quick copies of its prices in Redis, a fast shared store. {sign ⚡ Redis: quick copies}
Rohan: That's one more thing that can break. Each server can remember the prices! {hop rohan}
Kavita: I tried that on the test system. Look at the mangoes. {sign 🥭 120}
Suresh: Load it again. {sign 🥭 90}
Suresh: And again? {sign 🥭 120}
Kavita: Which price does the customer pay? {look rohan}
- Nobody answers. {dark}
@map a 👤 Customer > b 🖥️ Says 120 ; a > +c 🖥️ Says 90 ; a > +d 🖥️ Says 120
- The first server still has the old price. {a>b 120?}
- The next click goes to another server. It has the new one. {show c} {a>c 90?}
- 12 servers, 12 uncles. {show d} {num 12 | copies of one price}
@compare 🧠 Server memory | ⚡ Redis
- The server's own memory is free and fast, but each copy gets old alone. {left Free and very fast} {left 12 copies}
- Redis costs money, but there's one copy for all. {right Costs money} {right One copy for all}
@decide 12 servers, one price | 🥭
- Now you. In the sale, 6,000 people a second look at products. Where do the prices live?
A In each server's memory = The price jumps again with every click. C is better: one copy for all.
B Only in the database = Always right, but 6,000 reads a second are a lot. C is better: it protects the database.
C* One shared copy in Redis = Good choice! It's the scoreboard. All servers look at the same number.
@map s 🖥️ Server 1 > r ⚡ Redis > d 🗄️ Database ; t 🖥️ Server 2 > r
- A price changes. First, we save it in the database. {hot d} {sign 1️⃣ Save it}
- Then we delete the copy in Redis. {no r} {sign 2️⃣ Delete the copy}
- The next question brings the new price back. {d>r 90} {ok r} {sign 🥭 90 for everybody}
@scene office | Rohan, developer ; Suresh, operations ; Kavita, architect
Suresh: And if Redis is empty one evening? {look suresh}
Kavita: Then we're slower, but the shop stays open. {sign 🏪 Slower, but open}
Rohan: And at the checkout, we always ask the database. {rule Share one quick copy, | but pay the true price.}
@lesson 🏏 | One copy for all servers. | New price? Delete the copy. | Look at the scoreboard
r: Many servers need one shared copy.
j: And when the price changes, the old copy must go.
p: Uncle still says that we won. We didn't even play. {hop thing}
- On the page, 60,000 copies end in the same minute, and you repair the evening.
`);
