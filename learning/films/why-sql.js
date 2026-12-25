LabFilm.kit("why-sql", `
# why-sql | 🎩 | Grandpa is on the train! / I look under every hat
@title 🚆 🎩 ❓
- Grandpa sits somewhere in this long train. So we look under every hat. {hop 2}
@scene office | Suresh, operations ; Rohan, developer ; Rahul, database expert
Suresh: The seller page needs 19 seconds. Sellers call us, because calling is faster. {sign ⏳ 19 seconds}
Rohan: 90 million rows! We need four databases. {sign 🗄️🗄️🗄️🗄️ Four?}
Rahul: How many rows does the page need? {look rahul}
Rohan: Maybe a thousand.
Rahul: And how many does the database read? {look rohan}
- All of them. Every time. {dark} {num 90 million | rows read for one page}
@place 🗄️ Part 1 | +🗄️ Part 2 | +🗄️ Part 3 | +🗄️ Part 4
- Rohan wants to split the rows over four databases. That's sharding. {show 2 3 4}
- We'd still read more than 22 million. {shake 1 2 3 4} {sign 🐌 Still slow}
@stall
p: Four grandsons, and they still look under every hat? {table 🎩🎩🎩🎩}
j: What else can they do?
p: Ask the man with the seat list! {table 📋}
r: A database has such a list too. It's called an index. {sign 📋 Index: the seat list}
@decide One page, 19 seconds | ⏳
- Now you. The page is slow, and the sellers are waiting. What do you do first?
A* Add an index by seller = Good choice! The database jumps to this seller, and you buy nothing.
B Split into four databases = Your code gets harder, and each part still searches everything. A is better: search less.
C Buy a bigger server = It still reads every row, only a bit faster. A is better: search less.
@bars Blocks read for one page | Without index = 2250000 = 2,250,000 | +With index = 10 = under 10
- Before, the database read two million blocks. {hot 1}
- And now? {show 2}
- Under ten. {hot 2} {sign 📋 The list knows the seat}
@scene office | Suresh, operations ; Rohan, developer ; Rahul, database expert
Suresh: The page is there before I sit down! {hop suresh}
Rahul: But every new payment goes into the list too. That's the price. {sign ✍️ Writing takes a bit longer}
Rohan: And when do we split? {look rohan}
Rahul: When the biggest server can't write fast enough. {rule First ask better, | then buy bigger.}
@lesson 🎩 | Count what it reads. | Then add the right index. | Ask for the seat list
r: First look how much the database reads.
j: Often, one index is enough. Splitting comes last.
p: Grandpa was in seat 12. Without a hat! {hop thing}
- On the page, you climb eight steps, from the cheapest to sharding.
`);
