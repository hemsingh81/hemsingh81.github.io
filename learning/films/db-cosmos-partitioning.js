LabFilm.kit("db-cosmos-partitioning", `
# db-cosmos-partitioning | 👞 | All the school shoes / are black
@title 👞 👞 👞
- The school sorts all lost shoes by colour. A clever idea! But the shoes are all black. {hop 2}
@stall
r: Cosmos DB is a database that puts your data on many shelves. {sign Many shelves}
r: You choose one label, and it decides the shelf. That's the partition key. {sign Label = partition key}
j: Any label will do. The shelves are big!
p: One shelf falls down, and the others hold only dust? {table 👞👞}
@place 🏬 Shop A shelf | 🏬 Shop B shelf | 🏬 Shop C shelf
- Our label was the shop that sells the thing. It looked tidy. {sign Label: the shop}
- Then one shop had a big sale. Every cart went to its shelf. {hot 1} {shake 1}
- One shelf has a limit each second. You can't buy more for it. {no 1} {sign One shelf, one limit}
@map a 👤 Shopper > b 🛒 Cart page ; b > c 📦 Shelf 1 ; b > d 📦 Shelf 2
- And the shopper asks: where is my cart? {a>b my cart?}
- The label says shop, not shopper. So the page must ask at every shelf. {b>c here?} {b>d or here?}
- Each question costs. One cart page cost about 400 points. {num 400 | points for one page}
@decide Find a better label for the carts | 🏷️
- Now you. Which label do you choose?
A* The shopper = Good choice! There are very many, they spread well, and the page knows who is asking.
B The country = There are only a few, so a few shelves get everything. A is better: the shopper.
C The day = Then all of today lands on one shelf. A is better: the shopper.
@compare 🏷️ By shop | 🏷️ By shopper
- With the new design, a page costs about 15 points. {left About 400 points} {right About 15 points}
- But reports for the shops now get harder. No label fits every question. {left Good for shop reports} {right Shop reports are harder}
- And a new label later means moving everything. So think first. {rule Choose the label | by the question you ask most.}
@lesson 👞 | Many different labels. | Spread well, and in the question. | Then the shelves hold
r: A good label has many values, and spreads well.
j: And it's already in the question that you ask most.
p: So sort the shoes by the child's name, not by black! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
