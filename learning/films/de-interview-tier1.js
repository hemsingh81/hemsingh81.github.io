LabFilm.kit("de-interview-tier1", `
# de-interview-tier1 | 🥚 | Three eggs, / or three boxes?
@title 🥚 📦 ❓
- You ask for three. Three big boxes arrive. You only wanted three eggs. {hop 2}
@stall
r: In an interview, you see a sales table with three rows. {sign 📊 3 rows}
r: The question is: how many orders are these? {sign 📊 3 rows = ❓ orders}
j: Three rows, so three orders!
r: It was one order, with three products. {sign 🧾 1 order, 3 products}
p: A boy says: give me three. I ask: three eggs, or three boxes? {table 🥚📦}
@map a 🧾 One order > b 👕 Shirt ; a > c 👟 Shoes ; a > d 🎒 Bag
- A customer buys three things together. That's one order. {hot a}
- But in this table, each thing has its own row. {a>b row} {a>c row} {a>d row}
- What one row means is called the grain. {sign Grain: what one row means}
@decide You draw a new sales table | 📊
- Now you. The interviewer gives you the pen. What do you say first?
A* What one row means = Good choice! Here it's one product on one order. All the rest follows.
B The names of the columns = Which columns? That depends on the row. A is better: what one row means.
C Which tool you like = A tool can't tell you what to count. A is better: what one row means.
@map a 💰 Sales > +b 🏪 Store ; a > +c 👤 Customer ; a > +d 📅 Date
- Next, put the numbers in the middle: what was sold. {hot a}
- Around them, put where, who and when. This is called a star schema. {show b} {show c} {show d}
@compare 🥚 It helps | 🧾 It costs
- All people count the same thing, and questions are easy. {left All count the same} {left Easy questions}
- But you must talk before you build. And some words are stored many times. {right Talk before you build} {right Some words repeat}
- So begin with one sentence. {rule First say what one row means. | Then build the table.}
@lesson 🥚 | First say what one row means. | Then count. | Eggs or boxes?
r: Say first what one row means.
j: Then count. Not the other way round!
p: The boy wanted three eggs. His mother wanted three boxes. I sent both home again! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
