LabFilm.kit("db-interview-tier1", `
# db-interview-tier1 | 🥭 | Mangoes: one by one, / or the whole basket?
@title 🥭 🧺
- You need one ripe mango. Or you need nearly all of them. Do you search in the same way? {hop 1}
@stall
r: In the interview, they asked Jyotsna: is a scan always bad? {sign Is a scan always bad?}
j: I said yes! A scan reads everything. A seek jumps straight to the place.
r: That's half of the answer. {sign Half of the answer}
p: For my mango juice, I take the whole basket. {table 🥭🧺}
@map q 🙋 Question > i 📇 Index > r 🎯 One row
- A seek is like the list at the back of a book. {hot i}
- It jumps to the right place, and reads only a little. {q>i one order?} {i>r here!}
- For one order in a big table, that's perfect. {cool i} {ok r}
@map q 📊 Report > t 🗄️ Whole table
- But a report needs nearly every row. {q>t all, please}
- Jumping for each one is slow. Reading from start to end is faster. {hot t}
- And a list of 30 warehouses fits on one page. Just read it. {num 30 | rows on one page} {ok t}
@decide The plan says seek, but it's slow | 🔎
- Now you. The plan, the database's recipe, says seek. But the query is slow. What do you look at?
A* How many rows it read = Good choice! One seek at ShopScale read 500,000 rows, to give back three. The name of the step proves nothing.
B Nothing, a seek is fine = A seek can start in the right place, and then read half the table. A is better: look at the rows it read.
C Forbid all scans = Then the reports get slower too. A is better: look at the rows it read.
@compare 🎯 Seek | 📖 Scan
- So tell them how each one works, and when you'd choose it. {left Jumps, reads a little} {right Reads from start to end}
- And name the price. {left Slow for most rows} {right Slow for one row}
- That's what they want to hear. {rule Don't ask: seek or scan? | Ask: how many rows?}
@lesson 🥭 | Few rows? Jump there. | Most rows? Read them all. | Count what you read
r: For a few rows, jump. For most rows, read everything.
j: And in the interview, I say how it works, the price, and when.
p: And for juice, never ask me for one mango at a time! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
