LabFilm.kit("pbi-power-query", `
# pbi-power-query | 👗 | The dress that wasn't red. / The program was very sure.
@title 👗📅❓
- A red book, a wedding dress, and a date with two meanings. {hop 1}
@stall
p: I write 10/12 on my milk bill. Everybody knows that it's the tenth of December! {table 🥛🧾}
j: Everybody here. But who else reads it?
@scene office | Rohan, junior developer ; Sunita, owner
- Tuesday, almost noon. At one, Sunita phones the workshop. {table 📕💻} {sign How many this week?}
Rohan: Three dates give an error. I'll remove them. {hop rohan} {sign 3 errors, gone}
Sunita: So only three dresses this week? Wonderful! {look sunita}
@scene desk | Usha, customer ; Sunita, owner ; Rohan, junior developer
Usha: I'm only here to ask. My niece's dress, on Thursday? {look usha}
- Sunita opens the red book. Page four. {table 📕} {sign Page 4: 10 December}
Rohan: But page four was never red! {shake rohan}
- On his screen, page four says the twelfth of October. {sign 12 October}
@map k ✍️ 10/12 > c 💻 Laptop > m 📅 Model
- The laptop is set to American dates. There, the month comes first. {hot c}
- So the tenth of December becomes the twelfth of October. {c>m 12 Oct} {no m}
- There's no message. A day up to 12 can also be a month. {rule An error is honest. | A wrong date is silent.}
@decide Three dates are red. What now? | 📅
- Now you. Some dates in a column give an error. What do you do?
A Remove the errors = Then you lose three dresses. B is better: ask why they're red.
B* Ask why they are red = Good choice! The same wrong rule has read all the other dates, too.
C Type them in again = The three are fine then, but the wrong ones stay. B is better.
@bars Dresses this week | The page = 3 = 3 | +The book = 5 = 5
- The page found three dresses for this week. {hot 1}
- With the right rule for the dates, there are five. {show 2} {hot 2}
@lesson 👗 | Ask why it's red | Say whose date it is | Then count
r: So tell the program which country's rule the date follows.
j: And look at the first and the last date! They must fit the season.
p: From today, I write the month as a word. {hop thing}
- On the page, you clean the whole book, and you count after each step.
`);
