LabFilm.kit("de-interview-tier1", `
# de-interview-tier1 | 🥚 | Three eggs, / or three boxes?
@title 🥚 📦 ❓
- Some questions are easy, until somebody waits for your answer. {hop 3}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Here's a sales table. What is one row? {sign ❓ What is one row?}
Neha: A sale. Or an order? {shake neha}
- Kavita waits. It's very quiet. {look kavita}
Kavita: Don't guess. Let me tell you about a cake. {table 🎂}
@scene desk | Anita, head of BI ; Rahul, data engineer
Anita: Look at the orders. It's our best day! {sign 📈 Our best day}
- The finance chief brings a cake. {table 🎂} {hop anita}
Rahul: This customer bought a tent, a lamp and socks. {sign ⛺💡🧦 One customer}
Anita: That's one order. Did we count three? {look anita}
- Nobody cuts the cake. {dark}
@bars One customer | Rows = 3 = 3 rows | +Orders = 1 = 1 order
- The table has three rows, one for each product. {hot 1}
- But there's only one order. {show 2} {sign 3 rows, but 1 order}
@stall
p: A boy says: give me three. Three eggs, or three boxes? {table 🥚📦}
r: That's it. What one row means is called the grain. {sign Grain: what one row means}
@decide You draw a new sales table | 📊
- Now you. The pen is in your hand. What do you say first?
A The names of the columns = Which columns? That depends on the row. B is better: say what one row means.
B* What one row means = Good choice! Here it's one product on one order. The rest follows.
C Which tool you like = A tool doesn't know what you count. B is better: say what one row means.
@map a 🧾 Sales > +b 🏪 Store ; a > +c 👤 Customer ; a > +d 📅 Date
- Now the middle is easy: what was sold. {hot a}
- Around it, you put where, who and when. It's called a star. {show b} {show c} {show d}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Once more. What is one row? {sign ❓ What is one row?}
Neha: One product on one order. And I don't bring a cake! {hop neha}
- This time, nobody has to wait. {rule Say what one row means, | then count.}
@lesson 🥚 | Say what one row means. | Then count. | Eggs or boxes?
r: First, say what one row means.
j: Then count. Not the other way round!
p: The boy took three eggs home. Now he's back, for three boxes. {hop thing}
- On the page, more easy questions wait. How long is your pause?
`);
