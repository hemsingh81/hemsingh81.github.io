LabFilm.kit("dp-geode-stamps", `
# dp-geode-stamps | 🏦 | Own accounts, / same leaflets
@title 🏦 🏦 📄
- Each bank branch has its own accounts. But the leaflets are the same everywhere. Why? {hop 3}
@stall
r: One big chain ordered for 1,140 stores at the same time. {sign 1,140 stores order at 9:00}
r: And a tiny garden shop couldn't order at all. {sign 🏪 The small shop waits}
j: Then we build one bigger system for everybody!
p: When the bank in the next town is full, my bank is still quiet. {table 🏦🏦}
@map a 🏬 Big chain > b 🖥️ System 1 ; c 🏪 Small shop > b ; c > +d 🖥️ System 2
- All customers shared one system. The big chain used 70% of the database. {a>b orders} {hot b}
- The small shop had to wait behind it. {c>b order} {shake c}
- So they made a full copy, for another group of customers. {cut c>b} {show d}
- Now a rush stays in one place. Such a copy is called a stamp. {c>d order} {ok d}
@compare 🏦 Stamp | 📄 Geode
- There's a second kind of copy, the geode.
- A stamp holds only the data of its own customers. {left Its own customers} {left Own accounts}
- Every geode holds the same data, like a product list. {right Serves anybody} {right Same leaflets}
- Split what is theirs, copy what is shared. {rule Split what is theirs, | copy what is shared.}
@decide Two regions change the same order | 📝
- Now you. Two regions can change the same order at the same moment. What do you do?
A Let the latest change win = Then the other change is lost, and nobody sees it. C is better: one writer.
B Switch one region off = Then its customers have nothing near them. C is better: one writer for each order.
C* One writer for each order = Good choice! All regions work, but each order has only one home.
@place | 🖥️ One copy | +🖥️ More copies | +💾 A backup
- Every copy costs money. So know what it gives you. {show 2}
- And a mistake is copied too. So you still need a backup. {show 3} {hot 3}
@lesson 🏦 | Stamps split data. | Geodes copy it. | One branch, one account
r: Stamps split the data. Geodes copy it.
j: And each record has one writer.
p: Leaflets from any branch. But my money lives in only one! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
