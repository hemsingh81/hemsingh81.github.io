LabFilm.kit("dp-interview-junior", `
# dp-interview-junior | 🍕 | Two taps, / one pizza
@title 📱 🍕
- You tap "pay". Nothing happens. You tap again. How many pizzas will come? {hop 2}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Mary's system sends an order. No answer comes. So it sends the order again. {sign 📨📨 The same order, twice}
Kavita: What happens now? {look kavita}
Neha: Twice? But that can't … Hmm. {look neha}
- Silence. Five seconds are very long in this room. The clock gets loud. {dark}
- Then Neha thinks of the phone, and of a pizza. {dark off} {table 📱🍕}
@map a 📱 App > b 🍳 Kitchen
- The order arrives, and the kitchen starts. {a>b order} {hot b}
- But the answer gets lost. So the app sends it again. {a>b again} {shake b}
- Now there are two pizzas for one order. {num 2 | pizzas for 1 order}
@place | 🔢 Order number | +📝 Check the list | +🍕 Cook once
- So the app gives every order a number, and always sends it along. {hot 1}
- The kitchen looks at its list. Is this number there? Then it cooks nothing new. {cool 1} {show 2} {show 3}
- The message may come twice, the work happens once. {rule The message may come twice, | the work happens once.}
@decide Who makes the order number? | 🔢
- Now you. Kavita asks one more thing. Who makes this number?
A The kitchen, for each message = Then the second message gets a new number, and two pizzas come. C is better: the app.
B Nobody, the time is enough = The two messages have different times. So they look like two orders. C is better: the app.
C* The app, before the first try = Good choice! Then every new try carries the same number.
@scene office | Kavita, interviewer ; Neha, candidate
Neha: And it has a price. Somebody must keep that list, and look at it every time. {table 📝}
Kavita: Most people forget to say the price. You didn't. {hop kavita}
Neha: Thank you. Now I'm really hungry. {hop neha}
@lesson 🍕 | Messages can come twice. | Make the repeat harmless. | Two taps, one pizza
r: Messages can come twice.
j: So make the repeat harmless. Engineers call that idempotent.
p: And if two pizzas come, bring one to me! {hop thing}
- On the page, 18 questions wait for your first sentence.
`);
