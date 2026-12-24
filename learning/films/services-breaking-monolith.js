LabFilm.kit("services-breaking-monolith", `
# services-breaking-monolith | 🧶 | Give me the scissors, / I'll help!
@title 🧶 🧦 ✂️
- Grandma's wool has a big knot. A friendly nephew comes, with scissors. {hop 3}
@scene desk night | Amit, Ordering lead
- Tuesday, four minutes past seven. Amit stands in a food queue. {sign 19:04}
- The plate is in his hand. Then his phone rings, for the third time. {table 🍛📱} {alarm}
Amit: Checkout, 100 percent errors? I haven't touched it for a week! {look amit}
@map p 🏷️ Offers > s 🏠 One app ; o 🛒 Orders > s ; d 🛵 Delivery > s
- Another team had a small bug, in a free offer. {p>s free!} {hot p}
- But six teams live in one app. So everybody's phone rings. {no s o d}
- For 38 minutes, nobody can order dinner. {num 38 | minutes without an order}
@stall
j: Then cut it into small services. Tonight!
p: My nephew cut a knot once. Then I had ten small knots. {table 🧶✂️}
@scene office | Anita, Head of Engineering ; Arjun, architect
Anita: Everybody says: microservices. Is that the answer?
Arjun: If we cut today, it's the same mess. Only with a network in the middle. {look arjun}
Anita: So what do we need first? {look anita}
Arjun: The place to cut. {rule First untangle, | then cut.}
@place | 🗣️ Listen | +🧱 Walls inside | +📦 One part out
- Where does a word change its meaning? For Geeta, an order is dinner. For a rider, it's a trip. {hot 1}
- There, they build a wall, inside the one app. {show 2} {hot 2}
- And only then, one part may leave. {show 3}
@decide The walls stand. Who leaves first? | 📦
- Now you. Which part becomes the first service?
A Payments, the hard one = That's brave. But a mistake there costs money. C is better: start where it's safe.
B All parts in one night = If something breaks, you don't know where. C is better: start with one safe part.
C* Text messages, the safe one = Good choice! If it fails, a message is late. And the team learns the way.
@scene desk night | Amit, Ordering lead
- Three months later. The same queue, and the phone rings. {table 🍛📱}
Amit: Offers has a bug? And checkout? {look amit}
- Checkout goes on, without the discount. And Amit eats. {hop amit}
@lesson 🧶 | Find the place to cut. | Walls first, then one part out. | Hide the scissors!
r: First find the right place to cut.
j: Then walls inside. Then one part out.
p: My nephew may help again. With his fingers! {hop thing}
- On the page, you count what each new service really costs.
`);
