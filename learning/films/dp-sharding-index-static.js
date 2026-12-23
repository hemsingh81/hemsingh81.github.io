LabFilm.kit("dp-sharding-index-static", `
# dp-sharding-index-static | 📚 | The shelf / and the card box
@title 📚 🗂️
- The books stand by author. But you only know the subject. What now? {hop 2}
@stall
r: NexusCommerce sorted its orders by buyer. That was a good choice. {sign 📚 Sorted by buyer}
r: Then the suppliers asked: which orders are for me? {sign 🏭 Which are for me?}
j: Then sort them by supplier instead!
p: And then the buyers search everywhere. A shelf has only one order! {table 📚🔍}
@map a 🏭 Supplier > b 🗄️ Part 1 ; a > c 🗄️ Part 2 ; a > d 🗄️ Part 46
- The data lives in 46 parts. All orders of one buyer are in one part.
- But a supplier's orders are everywhere. He must ask every part. {a>b mine?} {a>c mine?} {a>d mine?}
- One morning, 1,400 suppliers did that again and again. {num 1,400 | suppliers ask every part}
- The database began to say no. {no b c d}
@map a 🏭 Supplier > b 🗂️ Card box > c 🗄️ Right part
- So they made a small second copy, sorted by supplier. {hot b}
- It only says where the order lives. That's called an index table. {a>b mine?} {b>c go here}
- Now it's one look, and then the right part. {cool b} {ok c}
- Your key decides which questions are cheap. {rule Your key decides | which questions are cheap.}
@decide The card says: order still open | 🗂️
- Now you. The card box can be a little late. It says: this order is open. You want to change it. What do you trust?
A* The real order = Good choice! The card shows the way. The real order tells the truth.
B The card, it's a copy = A copy can be late. A is better: open the real order.
C The card, if it's from today = Things change in seconds. A is better: open the real order.
@compare 🔍 It helps | 🧾 It costs
- Suppliers find their orders quickly, and buyers stay quick too. {left Quick for suppliers} {left Quick for buyers}
- But every change is written twice, and the card box is a little late. {right Each change: write twice} {right A little late}
@lesson 📚 | The key shapes the questions. | A second index is a copy. | Ask the card box
r: The key shapes your questions.
j: And a second index is a copy. It can be late.
p: One shelf, one card box. Nobody runs around any more! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
