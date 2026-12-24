LabFilm.kit("db-cosmos-partitioning", `
# db-cosmos-partitioning | 👞 | All the school shoes / are black
@title 👞 👞 👞
- A school sorts all lost shoes by colour. A clever idea! But all the shoes are black. {hop 2}
@scene office night | Vivek, cart team lead ; Kiran, on-call SRE lead
- Friday evening, 19:39. A big sale is on, and the pizza is ordered. {table 🍕💻}
Vivek: Why do the orders stop? More and more people are coming! {sign 📉 19:39, orders stop}
Kiran: The database says: too many requests. But we use only 18 percent. {alarm}
Vivek: How can something that's almost empty be full? {look vivek}
@place 🏬 Shop A shelf | 🏬 Shop B shelf | 🏬 Shop C shelf
- The database has many shelves. A label on each cart decides the shelf. {sign The label decides the shelf}
- Our label was the shop. Tonight, everybody buys from one shop. {hot 1} {shake 1}
- So one shelf is full, and the others are bored. {no 1} {sign One full, the others bored}
@map a 👤 Shopper > b 🛒 Cart page ; b > c 📦 Shelf 1 ; b > d 📦 Shelf 2 ; b > e 📦 Shelf 3
- And there's more. A shopper asks: where is my cart? {a>b my cart?}
- The label doesn't know her. So the page asks at every shelf. {b>c here?} {b>d here?} {b>e here?}
@stall
p: And when a child asks for lost shoes? Does it say: the black ones? {table 👞👞}
j: No. It says its name!
@decide Find a better label for the carts | 🏷️
- Now you. Which label do you put on each cart?
A* The shopper = Good choice! There are very many, and the page always knows who is asking.
B The country = There are only a few, so a few shelves get everything. A is better: the shopper.
C The day = Then all of today lands on one shelf. A is better: the shopper.
@bars Points for one cart page | Label: shop = 400 = about 400 | +Label: shopper = 15 = about 15
- Each question costs points. One cart page cost about 400. {hot 1}
- With the new label, it's about 15. {show 2}
@scene office | Ashok, head of finance ; Vivek, cart team lead
Ashok: The bill gets much smaller. I like it! Where's the catch? {table 🧾☕}
Vivek: Ask me for all carts with one product. Then I still look everywhere. {sign 🔎 One question stays expensive}
- No label fits every question. {rule Choose the label | by the question you ask most.}
@lesson 👞 | Many different labels. | The busiest question knows it. | Then the shelves hold
r: Take a label with many different values.
j: And one that the busiest question already knows.
p: So write the child's name in the shoes! {hop thing}
- On the page, you test a label with three questions, before the pizza comes.
`);
