LabFilm.kit("sql-change", `
# sql-change | 🍲 | Dinner! I shouted. / The whole street came!
@title 🍲 🏘️
- One short order, and one missing word. How much can go wrong? {hop 1}
@bars Orders with a new date | Neha expects = 2 = 2 | +The database = 16 = 16
- Thursday evening. Neha moves two dates in the system. A shirt and a blouse. {hot 1}
- She forgets one line, the one that says which orders. {show 2}
- Sixteen! Now every order has the same new date. {hot 2} {sign ❓ Sixteen?}
@scene desk | Sunita, shop owner
- Nine o'clock at the other shop. The list for the night is empty. {table 📋}
Sunita: Nothing for tomorrow? Then go home, all of you!
- On the last table, there's a blue kurta with one sleeve. {table 🧵} {dark}
- Its owner needs it tomorrow, for the wedding.
@decide How do the dates come back? | 📅
- Now you. There's a copy from eight o'clock. Four new orders came after it.
A Put the whole copy back = The dates are right, but four new orders are gone. B is better: only the dates.
B* Bring back only the dates = Good choice! The lost values come back, and the new orders stay.
C Write "take it back" now = Too late. The change is saved already. B is better: only the dates from the copy.
@map c 🗄️ Copy from eight > o 📋 Orders now ; r 🧾 Paper receipts > o
- The copy knows twelve old dates. They come back, and nothing else. {hot c} {c>o 12 dates}
- For the new orders, there's paper. {hot r} {r>o 2 dates}
- And the shirt and the blouse? They were right already! {hot o} {sign ✅ All sixteen}
@scene desk | Raju, customer ; Sunita, shop owner
- Friday, eleven o'clock. Raju stands in front of the mirror, all in blue. {sign 👔 It fits}
Raju: This seam isn't quite straight.
Sunita: That one is mine. The tailors were at home. {hop sunita} {rule Look first. | Then change.}
@lesson 🍲 | Which rows do you mean? | Look first, and count them | Then change
r: You shouted, and you didn't say for whom.
j: So first look who is there. Then count the plates.
p: Sixteen people ate at my house. And I had cooked for two! {hop thing}
- On the page, you try a change, and you take it back.
`);
