LabFilm.kit("azure-models", `
# azure-models | 🍲 | Who needs / such a big pot?
@title 🍲 🥚
- One small egg. And somebody brings the biggest pot in town. {hop 1}
@time 16:30 📰 Big news | +Weekend 🏠 All at home | +Mon 9:05 📭 Empty box
- Friday, half past four. A new model is the best of all, says the news. {hot 1}
- One line is changed. Then everybody goes home. {show 2}
- On Monday, one box in the form is empty. Again and again. {show 3} {no 3}
@scene office | Pankaj, support agent ; Kavya, support lead ; Arjun, builds the copilot
Pankaj: The summaries are better than before. But where is the order number? {sign 📭 Order number: empty}
Kavya: And our customers wait twice as long. {look kavya}
Pankaj: Did we try it with our own tickets?
- Nobody says a word. {dark}
@stall
j: But it won every public test!
p: The wedding pot is the best in town, too. My one egg waited an hour! {table 🍲🥚}
@bars One model, tested with old tickets | Average = 91 = 91% | +Summary = 97 = 97% | +Order number = 78 = 78%
- So Arjun writes a test with old tickets. This model gets 91 on average. Not bad! {hot 1}
- Then he looks at each box alone. Summaries are fine. {show 2}
- Order numbers: 78. Almost one in four is wrong. {show 3} {hot 3}
@decide Two models pass in every box | 📋
- Now you. A big, famous model and a small one both pass. Which one do you take?
A The famous one = You pay more, and people wait longer. B is better: the small one.
B* The small one = Good choice! It does the job for less. Keep the big one for the hard tickets.
C Both, for every ticket = Then you pay twice for each ticket. B is better: the small one.
@scene office | Pankaj, support agent ; Arjun, builds the copilot
Pankaj: Big news again! A new best model. Do we change today? {sign 📰 The best of all!}
Arjun: First it takes our test. 120 old tickets, three times. {table 📋🎫🎫🎫}
Pankaj: That's a lot of work.
Arjun: Less than last Monday. {rule Not the most famous model: | the smallest that passes.}
@lesson 🍲 | Test with your own tickets. | Look at every box, not the average. | One egg, one small pot
r: Test a new model with your own tickets.
j: And look at every box, not only at the average.
p: The big pot can wait for a wedding! {hop thing}
- On the page, a ladder with seven steps is waiting. Most teams can stop early.
`);
