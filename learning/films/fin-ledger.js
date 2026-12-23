LabFilm.kit("fin-ledger", `
# fin-ledger | 📒 | The shop book / has no eraser
@title 📒 🖊️
- This shop book has one strange rule. You may never rub anything out. Why? {shake 1}
@stall
r: At ApexWealth, one customer had 500 dollars. That day, 800 dollars went out. {sign Had 500, sent 800}
j: How can that happen?
r: Nobody could say. The app kept only one number: the balance. {sign Balance: 100. And before?}
j: Then correct the number, and we're finished!
p: In my shop book, I never rub anything out. My brother-in-law owes me money. {table 📒🖊️}
@compare 📤 From where | 📥 To where
- A ledger is the book of all money movements. Each one is written twice. {left First wallet: 400 out}
- Once where it came from, and once where it went. {right Second wallet: 400 in}
- Both sides must be equal. If not, nothing is saved. {sign Not equal? Not saved}
@place 1 | ❌ Wrong line | +↩️ Opposite line | +✅ Right line
- And a mistake? The wrong line stays in the book. {no 1}
- You add the opposite line, and then the right one. {show 2} {show 3}
- So everybody sees the mistake, and the repair. {rule Never rub a line out. | Add a new one.}
@decide Counting all the lines is slow | 🧮
- Now you. The balance is the total of all lines. That takes time. What do you do?
A Keep only the balance = Then nobody can explain it. C is better: save a copy, and check it.
B Delete the old lines = Then the proof is gone. C is better: save a copy, and check it.
C* Save a copy, check it nightly = Good choice! The copy is fast, and the lines are still the truth.
@compare ✅ You get | 🧾 It costs
- The book can explain every cent, even years later. {left Every cent explained} {left Mistakes show early}
- But it grows all the time, and one repair needs two new lines. {right The book grows} {right More lines to write}
@lesson 📒 | Write every movement twice. | Never rub anything out. | The pen stays, the eraser goes
r: Write every movement twice: from where, and to where.
j: Never rub anything out. Add a new line.
p: I sold my eraser. My brother-in-law wanted to buy it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
