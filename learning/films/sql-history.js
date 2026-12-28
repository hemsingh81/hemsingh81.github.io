LabFilm.kit("sql-history", `
# sql-history | 🎨 | One brush, / and August is gone
@title 🎨🪧
- One brush can do two things. It makes something new, and something old disappears. {hop 1}
@scene desk night | Ashok, finance ; Kavya, customer support ; Neha, junior developer
- Saturday, ten past nine. Ashok counts the money of August. {table 📄🧾}
Ashok: The price list says 10,200. My cash book says 9,150! {sign Missing: 1,050}
Kavya: I was at the counter in August. {shake kavya}
@bars Price of a kurta in rupees | Early August = 800 = 800 | +Late August = 850 = 850 | +Tonight = 950 = 950
- Early in August, a kurta cost 800 rupees. {hot 1}
- Later in August, it was 850. {show 2} {hot 2}
- But the list knows only tonight. So it counts every old kurta with 950. {show 3} {hot 3} {sign Nothing is missing}
@stall
p: I wiped my board, too. Tea costs more now. {table 🫖🧽}
r: And what did it cost last year? {sign ?}
@decide How do you save a new price? | 🏷️
- Now you. A kurta costs more from Monday on. What do you do with the old price?
A Write the new one over it = Then August is wrong again. B is better: keep both, with dates.
B* Keep it, and add a new row with a date = Good choice! Each price has a first day and an end. So you can ask for any day.
C Delete the old row, add a new one = The old price is still gone. B is better: keep both, with dates.
@map a 🏷️ 800 > b 🏷️ 850 > c 🏷️ 900 > d 🏷️ 950
- So Neha writes one row for each price. Each one has its own days. {hot a} {a>b August}
- And the new one is there already. It waits for Monday. {hot d} {c>d Monday}
@scene desk night | Ashok, finance ; Kavya, customer support
- Ten to ten. Now each kurta meets the price of its own day. {table 📄🧾}
Ashok: 9,150! To the last rupee. {hop ashok}
Kavya: I'll never paint over a price again. {rule Will somebody ask for the old value? | Then keep both, with dates.}
@lesson 🎨 | Old and new | First day, and end | Ask for any day
r: A price without a date is only half of the truth.
j: Don't paint over it. Write it below!
p: So what did my tea cost last year? I have to ask my guests. {hop thing}
- On the page, you build a table that remembers.
`);
