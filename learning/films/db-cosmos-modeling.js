LabFilm.kit("db-cosmos-modeling", `
# db-cosmos-modeling | 🍱 | One lunch box, / not four cupboards
@title 🍱 🚪 🚪
- Rice in one cupboard, bread in another, and you're hungry now. {hop 1}
@stall
r: A shopper opened My orders. It took 2.4 seconds. {sign My orders: 2.4 seconds}
j: Is the database too small?
r: No. One page, but more than 90 requests. {sign More than 90 requests}
p: My wife packs one lunch box. I don't walk to four cupboards! {table 🍱}
@map b 🧾 Orders > a 📱 App > c 📦 Lines ; a > d 🚚 Shipments ; a > e 💳 Payments
- The data was in four containers, like four cupboards.
- For each order, the app asked for lines, shipments and payments. {a>c lines?} {a>d where?} {a>e paid?}
- A shopper with 30 orders had to wait for all of it. {shake a} {num 90 | requests and more}
@map a 📱 App > b 🍱 My orders
- In Cosmos DB, you start with the question: what will the app ask? {hot a}
- What's read together is stored together, in one item. {cool a} {hot b}
- Now one request brings the page. {a>b my orders?} {ok b}
@decide A product gets thousands of reviews | ⭐
- Now you. A popular product gets new reviews every day, thousands of them. Where do you store them?
A* Each review by itself = Good choice! The list never stops growing. So each review is its own item, and points to the product.
B All inside the product = The product gets bigger with every review, and every change costs more. A is better: store each one by itself.
C Only the newest review = Then the other customers' words are lost. A is better: store each one by itself.
@compare 🍱 Inside | 👉 By itself
- Put it inside if it's small, and read together. {left Small list} {left Read together}
- Keep it by itself if it grows, or many share it. {right Grows for ever} {right Shared by many}
- Copies are fast, but somebody must keep them fresh. {rule Read together? | Store it together.}
@lesson 🍱 | Start with the question. | Pack what's read together. | Growing things stay out
r: Start with the question that the app asks.
j: Pack together what's read together.
p: But the whole rice bag stays out of my lunch box! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
