LabFilm.kit("services-breaking-monolith", `
# services-breaking-monolith | 🧶 | Scissors / for tangled wool
@title 🧶 ✂️
- Your wool has one big knot. You take the scissors. Is it better now? {hop 2}
@stall
r: At SwiftBite, six teams worked on one big app. {sign 👥 6 teams, 1 app}
r: One small coupon bug came in. For 38 minutes, nobody could order. {sign ⏳ 38 minutes, no orders}
j: Then we cut it into small services, today!
p: I cut a knot of wool once. Then I had ten small knots. {table 🧶✂️}
@map a 🏷️ Offers > d 🗄️ Database ; b 🛒 Orders > d ; c 🛵 Delivery > d
- This app was cut too early. There are three services, but they share one database.
- Offers changes something there, and suddenly Orders breaks. {a>d change} {no b}
- So all three must be released together again. {hot a b c} {sign Always released together}
- It's still one big app, only with a network in the middle. {shake d} {sign One app, spread out}
@place | 🧶 One tangle | +🗂️ Clear parts | +📦 One part out
- First, look at the business. Offers, orders, delivery: there are the borders. {hot 1}
- Then tidy up inside the one app. Every part gets its own place. {cool 1} {show 2}
- Automatic tests guard the borders. {hot 2}
- Only then does one part move out. {cool 2} {show 3}
- Remember the wool. {rule First untangle, | then cut.}
@decide The app is tidy. One part may move out | 📦
- Now you. The app is tidy inside. Which part do you move out first?
A The biggest and hardest part = That's brave, but a mistake there hurts everybody. C is better: start with low risk.
B All parts in one night = If something breaks, you won't know where. C is better: start with one small part.
C* Low risk, much to learn = Good choice! A mistake stays small, and the team learns how to do it.
@compare 🎁 You get | 🧾 You pay
- Small services have a price too. Count it before you cut.
- Teams can release alone, and a bug stays in one place. {left Teams release alone} {left Bugs stay small}
- But calls can fail, and the data is harder to keep right. {right Calls can fail} {right Harder data}
@lesson 🧶 | Find the business borders first. | Tidy up, then move one part. | No scissors for a knot
r: Find the borders in the business first.
j: Tidy up inside, then move one part at a time.
p: And please, hide the scissors from me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
