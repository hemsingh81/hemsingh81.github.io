LabFilm.kit("db-interview-tier1", `
# db-interview-tier1 | 🥭 | Mangoes: one by one, / or the whole basket?
@title 🥭 🧺
- For one mango, you look and choose. And for forty glasses of juice? {hop 1}
@scene desk | Rahul, senior DBA ; Neha, candidate
Rahul: A seek jumps to the right place. A scan reads everything. Is a scan always bad? {sign Is a scan always bad?}
Neha: Yes! A seek is much better.
Rahul: This query has a seek. It's our slowest one. {table 📄🐢}
Neha: Oh. Then... no?
- Yes was wrong. And no is wrong, too. {look neha}
@bars Rows for one shopper's page | Shown = 3 = 3 | +Read = 500000 = 500,000
- The page shows 3 orders. {hot 1}
- For that, the database went through 500,000 rows. And the plan said seek! {show 2}
@stall
j: So jumping is bad, too?
p: For one mango, I choose. For juice, I take the basket. {table 🥭🧺}
@place 1 | 🎯 One order | +📊 A big report | +🏭 30 warehouses
- One order among millions? Jump there. {ok 1}
- A report needs nearly every row. So read from start to end. {show 2}
- And a list of 30 warehouses is one page. Just read it. {show 3}
@decide The plan says seek, but it's slow | 🔎
- Now you. The plan says seek, but the query is slow. What do you look at?
A Nothing, seek is good = A seek can start in the right place, and then read far too much. B is better: count the rows.
B* How many rows it read = Good choice! 500,000 rows for 3 orders. That number shows the trouble, not the word seek.
C Forbid all scans = Then the reports get slower, too. B is better: count the rows.
@scene desk | Rahul, senior DBA ; Neha, candidate
Rahul: Once more. Is a scan always bad? {sign Is a scan always bad?}
Neha: How many rows do you need?
- Now Rahul has to answer. {look rahul}
Rahul: Nearly all of them.
Neha: Then I read them all. {rule Don't ask: seek or scan? | Ask: how many rows?}
@lesson 🥭 | Few rows? Jump there. | Most rows? Read them all. | Count what you read
r: For a few rows, jump. For most rows, read everything.
j: And I count the rows, before I say yes or no.
p: For juice, never ask me for one mango at a time! {hop thing}
- On the page, 15 more questions wait. Yes or no won't help you there.
`);
