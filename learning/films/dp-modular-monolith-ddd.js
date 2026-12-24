LabFilm.kit("dp-modular-monolith-ddd", `
# dp-modular-monolith-ddd | 🚪 | Dear neighbour, / please knock!
@title 🏠 🚪 ✊
- Your neighbour has tidied your kitchen. He means well. Now find a cup! {shake 1}
@map a 🚚 Delivery > c 👤 Customer ; b 💳 Credit > c ; d 🧾 Invoices > c
- All teams share one thing in the code, called customer. {num 71 | fields in one thing}
- Rohan makes one field a must: the delivery address. {a>c a must}
- Next day, 23 new buyers can't ask for credit. {no b} {sign 23 requests fail}
@scene office | Rohan, junior developer ; Amit, lead developer
- Rohan has never opened a Credit file. Now he writes a message. {look rohan}
Rohan: I broke Credit. I'm really sorry. {dark}
- Amit doesn't write back. He walks over to Rohan's desk. {dark off}
Amit: Four teams share this, and nothing warned you. That's our mistake, not yours. {hop amit}
@stall
j: Then cut it into many small programs!
p: One neighbour in your kitchen, and you build a new town? Put in a door! {table 🏠🚪}
@map a 🛒 Orders > b 🚪 Door > c 📦 Inventory
- So it stays one program, but with rooms. They're called modules. {hot a c} {sign Module = a room with a door}
- Each room has its own data. You want something? Knock and ask. {cool a c} {a>b 2,400 tins?} {b>c 2,400 tins?}
- Now Orders gets an honest answer for Mary. {c>b only 900} {b>a only 900} {sign 2,400 wanted, 900 free}
@decide Orders needs one number from Credit | 🚪
- Now you. How does Orders get it?
A Read it in Credit's table = Quick today. Then Credit moves a table, and Orders is wrong. B is better: ask at the door.
B* Ask at Credit's door = Good choice! Behind the door, Credit can change what it wants.
C Make them two programs = Then you need a network for one number. B is better: ask at the door.
@scene office | Rohan, junior developer ; Amit, lead developer
- Some weeks later. A red light at Rohan's desk. {alarm}
Rohan: The build stopped me. I was in Credit's room! {sign 🧱 A test for the wall}
Amit: Good. That's its job. {alarm off} {rule Own your data, | and ask at the door.}
@lesson 🚪 | Each room has its own data. | A test looks after the walls. | Please knock
r: One house, and each room has its own data.
j: And a test looks after the walls.
p: My neighbour knocks now. He still moves the cups! {hop thing}
- On the page, four teams say "customer". They mean four different things.
`);
