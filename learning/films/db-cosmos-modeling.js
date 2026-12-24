LabFilm.kit("db-cosmos-modeling", `
# db-cosmos-modeling | 🍱 | One lunch box, / not four cupboards
@title 🍱 🚪 🚪
- Rice in one cupboard, bread in another, and you're hungry now. {hop 1}
@scene home night | Geeta, shopper
- An hour ago, Geeta paid for her new headphones. {table 📱🎧}
Geeta: The app says I have no orders. {sign 📱 You have no orders}
Geeta: But I've paid! Should I pay again? {look geeta}
- No, Geeta, please don't! Your order is safe. The app just can't see it yet. {sign 🧾 The order is safe}
@map b 🧾 Orders > a 📱 App > c 📦 Lines ; a > d 🚚 Shipments ; a > e 💳 Payments
- The app reads a copy, and the copy is made only at night. {no b} {sign Copied only at night}
- It's also in four places. So the app walks and walks. {a>c lines?} {a>d where?} {a>e paid?}
- For 30 orders, it asks more than 90 times. {num 90 | requests and more}
@stall
j: Then let's make the four copies every hour!
p: My wife packs one lunch box. I don't walk to four cupboards. {table 🍱}
r: That's it. What's read together is stored together. {sign Read together, stored together}
@decide A product gets thousands of reviews | ⭐
- Now you. Every day, a popular product gets new reviews. Where do you store them?
A All inside the product = The product gets bigger with every review, and every change costs more. B is better: each one by itself.
B* Each review by itself = Good choice! The list never stops growing. So each review only points to its product.
C Only the newest one = Then the other customers' words are lost. B is better: each one by itself.
@time 19:44:02 🧾 Order saved | +19:44:02.4 🍱 Shopper's copy | +19:44:03.1 🏬 Shop's copy
- Now nobody waits for the night. Every change travels at once. {hot 1}
- After less than half a second, it's in the shopper's lunch box. {show 2}
- A moment later, the shop has its own copy. {show 3}
@scene home | Geeta, shopper
Geeta: I've just paid, and there's my order. Now I can have my tea! {table 📱☕} {sign 📱 Your order is here}
- But two copies are two more things to look after. {rule Read together? | Store it together.}
@lesson 🍱 | Start with the question. | Pack what's read together. | Growing things stay out
r: First ask what people want to see.
j: Then pack together what's read together.
p: But the whole rice bag stays out of my lunch box! {hop thing}
- On the page, headphones vanish from a cart in Singapore. You find out why.
`);
