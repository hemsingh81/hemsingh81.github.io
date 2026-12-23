LabFilm.kit("dp-modular-monolith-ddd", `
# dp-modular-monolith-ddd | 🚪 | Dear neighbour, / please knock!
@title 🏠 🚪 ✊
- You come home. The neighbour is in your kitchen, and has moved all the plates. He means well! {hop 3}
@stall
r: 14 developers worked on one program. There were no walls inside. {sign 14 people, no walls}
r: One of them made the delivery address a must. A small change for orders. {sign Address: a must}
r: Next day, 23 new buyers couldn't ask for credit. {sign 23 requests failed}
j: Then cut it into many small programs!
p: Because of one neighbour, you build a new town? Put in a door! {table 🏠🚪}
@map a 🛒 Orders > c 👤 Customer ; b 💳 Credit > c ; d 🧾 Invoices > c
- All teams shared one thing, called customer. It had 71 fields. {num 71 | fields in one thing}
- One team changes it, and the others fall. {a>c change} {no b} {shake d}
@map a 🛒 Orders > b 🚪 Door > c 💳 Credit
- So keep one program, but build rooms in it. They're called modules. {hot a} {hot c}
- Each room has its own data. Nobody opens the neighbour's cupboard. {cool a} {sign Own room, own data}
- You need something? Knock at the door and ask. {a>b may I buy?} {b>c may I buy?} {ok c}
@decide Orders needs one number from Credit | 🚪
- Now you. How does Orders get it?
A Read it from Credit's table = Quick today. But then Credit can't change its own table. B is better: ask at the door.
B* Ask at Credit's door = Good choice! Behind the door, Credit can change everything. The answer stays the same.
C Make them two programs = Then you need a network between them, for one number. B is better: ask at the door.
@compare 🏠 Rooms in one house | 🧾 It costs
- One program to start, and still clear walls. {left One thing to release} {left Easy to move out later}
- But people forget walls. So a test must fail if somebody climbs over. {right A test for the walls} {right Asking takes longer}
- And where do the walls go? Where the same word means something else. {rule Own your data, | and ask at the door.}
@lesson 🚪 | Each room has its own data. | A test looks after the walls. | Please knock
r: One house, with real rooms.
j: Each has its own data, and a test looks after the walls.
p: And the neighbour? He's welcome. But first he knocks! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
