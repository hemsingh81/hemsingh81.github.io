LabFilm.kit("dp-sharding-index-static", `
# dp-sharding-index-static | 📚 | The shelf / and the card box
@title 📚 🗂️
- The books stand by author. But you only know that yours is blue. {hop 1}
@scene desk | Geeta, paint supplier
Geeta: I have a simple wish. Show me all my orders. {sign 🎨 All my orders, please}
- Her list is five minutes old. {sign ⏳ Five minutes old}
Geeta: And a buyer is waiting for my yes! {look geeta}
@map a 🎨 Geeta > b 🗄️ Part 1 ; a > c 🗄️ Part 2 ; a > d 🗄️ Part 46
- The orders lie in 46 parts, sorted by buyer.
- But Geeta sells. So her question must go to every part. {a>b mine?} {a>c mine?} {a>d mine?}
- This morning, 1,400 suppliers asked the same, every 30 seconds. {shake b c d}
@scene control | Kiran, on call ; Amit, lead developer ; Rahul, data engineer
Kiran: All 46 parts are full! Nobody gets through. {alarm} {sign 🔴 46 of 46}
Amit: Then let's sort the orders by supplier!
Rahul: And then Mary must ask all 46. {look rahul}
- It's quiet for a moment. A shelf has only one order. {alarm off}
@stall
p: In our library, there's a small box with cards beside the shelf. {table 📚🗂️}
r: That's an index table. A small second list, sorted by supplier. {sign Index table: the card box}
@decide The card box is two seconds late | 🗂️
- Now you. Geeta's card says: this order is open. She wants to say yes. What do you check?
A Only the card, it's quick = Maybe the buyer has just cancelled. B is better: open the real order.
B* The real order = Good choice! The card shows the way. The order tells the truth.
C All 46 parts, to be sure = Then everybody waits again. B is better: the card knows where the order is.
@bars The price of Geeta's question | Every part = 1840 = 1,840 | +Card box = 6 = about 6
- One question used to cost 1,840 units. {hot 1}
- And now? {show 2}
- But somebody must write a card for every order. {rule Pay a little when you write, | not a lot when you ask.}
@lesson 📚 | One shelf, one order. | For the other question: a card. | Ask the card box
r: One shelf can have only one order.
j: For the other question, you write a small card.
p: And the blue book? Row 4. It was green! {hop thing}
- On the page, the same Monday has a second trouble: a very expensive photocopier.
`);
