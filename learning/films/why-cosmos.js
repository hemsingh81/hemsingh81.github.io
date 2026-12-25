LabFilm.kit("why-cosmos", `
# why-cosmos | 🪞 | Move the mirror, / not the till
@title 🪞 👒 🪙
- Everybody tries on hats. And one man only wants to pay. {hop 3}
@stall
p: The mirror hangs at the till! They try on hats, and I stand there with my money. {table 🪞👒🪙}
j: The shop needs a bigger till!
r: Or another place for the mirror. Our shop had the same trouble.
@scene office | Divya, product manager ; Rohan, junior ; Suresh, on call
Divya: Festival sale in five weeks. Last year, we were slow for 20 minutes. {sign 🐢 20 slow minutes}
Rohan: Let's move the orders to Cosmos DB! It scales without limits. {hop rohan}
Suresh: I was on call, Rohan. The orders weren't the problem. {look suresh}
@bars Requests in one second | Orders = 50 = 50 | +Carts = 2800 = 2,800
- Orders, in the worst minutes: 50 a second. {hot 1}
- And the carts? {show 2} {cool 1} {hot 2}
@map c 🛒 Carts > b 🗄️ Database ; o 🧾 Orders > b
- People open the cart, change one thing, and open it again. {c>b 2,800} {hot b}
- The carts take all the power. The orders wait. {no o} {shake o}
@decide Carts and orders share one database | 🗄️
- Now you. The sale is coming. What do you move to Cosmos DB?
A* Only the carts = Good choice! A cart is small, and the app always knows whose cart it is. And the orders get their database back.
B Only the orders = An order changes stock, payment and invoice together. SQL does that in one step. A is better: move the carts.
C Carts and orders = Then the orders lose what SQL does well, one safe step for many tables. A is better: move only the carts.
@map c 🛒 Carts > +d 🪐 Cosmos DB ; o 🧾 Orders > s 🗄️ Azure SQL
- Cosmos DB finds a cart by its key, here the customer. {show d} {c>d whose cart?}
- The orders stay in SQL, and now they have room. {o>s} {ok s}
@scene office | Suresh, on call ; Rohan, junior ; Divya, product manager
Suresh: A second SQL database could carry the carts too. {sign 🗄️ Why not SQL?}
Rohan: True. But the sale is 20 times a normal hour. Cosmos DB grows by itself. {sign 📈 20 times}
Divya: And the price? {look divya}
Suresh: 14 developers must learn a second kind of database. {sign 📚 14 developers}
- Now the choice is honest. {rule First find what is busy. | Then choose the database.}
@lesson 🪞 | Find what is really busy. | Known key, sharp peaks: Cosmos DB. | Move the mirror, not the till
r: First, find what's really busy. Here, it was the carts.
j: A known key and sharp peaks? Then Cosmos DB is a good home.
p: And the hats can take all day. I have paid! {hop thing}
- On the page, you work out by hand what the carts need.
`);
