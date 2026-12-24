LabFilm.kit("db-execution-plans", `
# db-execution-plans | 🥚 | The wedding pot / for one egg
@title 🥘 🥚
- A pot for a whole wedding. And inside, one small egg. {hop 2}
@place | 🚉 Platform | 📱 Kiran's phone | +🏠 Home
- 07:12, a grey Tuesday. Kiran waits for her train, with a coffee. {hot 1}
- Her phone buzzes twice. Then it doesn't stop. {shake 2} {bubble 2 Checkout: 30 seconds!}
- She turns round and walks home. That's quicker than the train. {show 3} {cool 1}
@scene home | Kiran, on-call lead ; Amit, checkout lead
Kiran: Amit, one search is eating the whole database.
Amit: That search? Yesterday it took 9 milliseconds. {sign Yesterday: 9 milliseconds}
Kiran: And what did you change last night?
Amit: Nothing. For three weeks, nothing. {look amit}
@stall
p: Yesterday I cooked for a wedding. Today, one egg. Same pot! {table 🥘🥚}
r: That's it. A plan is a saved recipe. The first caller decides how big the pot is.
@map g 🏬 Giant shop > p 📋 Plan > d 🗄️ Orders ; f 💐 Florist > p
- At 02:00, the giant shop called first. So the recipe says: read everything. {g>p 02:00} {p>d read all}
- In the morning, a florist with 14 orders gets the same recipe. {f>p 14 orders} {shake f}
@scene office | Rahul, database expert ; Kiran, on-call lead
- At 08:05, the database takes the small recipe back. Everybody relaxes. {sign 08:05 Fast again}
- At 11:00, the giant shop starts a sale. {alarm}
Rahul: Look. The plan expected 9 rows. {sign Guess: 9 rows}
Rahul: And this many came. {num 612,000 | rows really came}
Kiran: So each recipe is wrong for somebody. {alarm off} {rule Compare the guess | with the real rows.}
@decide Small shops and one giant, the same search | 📋
- Now you. The florist needs a small pot, the giant a big one. What do you do?
A Always the small plan = Then the giant's customers wait 30 seconds, and their carts fail. B is better: a plan for each size.
B* A plan for each size = Good choice! Newer versions can do this. And a better index can help both.
C A new plan every time = It works as first aid. But at 4,000 searches a minute, planning costs a lot. B is better: a plan for each size.
@place | 🚉 Platform | ☕ Coffee | +🚆 Train
- Another morning, the same platform. {hot 2}
- The train comes. And this time, Kiran gets in. {show 3} {hop 3}
@lesson 🥚 | A plan is a saved recipe. | Compare guess and real rows. | One egg, one small pot
r: A plan is a recipe, saved for the next caller.
j: If it's suddenly slow, I compare the guess with the real rows.
p: And for one egg, please, a small pot! {hop thing}
- On the page, you read the two plans next to each other, like Rahul at 11:30.
`);
