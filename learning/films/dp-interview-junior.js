LabFilm.kit("dp-interview-junior", `
# dp-interview-junior | 🍕 | Two taps, / one pizza
@title 📱 🍕
- You tap pay. Nothing happens. You tap again. How many pizzas will come? {hop 2}
@stall
r: That's a good question for a junior interview. {sign Can a message come twice?}
j: No! A good system sends every message exactly once.
r: Sadly not. An answer can get lost. Then the message is sent again. {sign Yes, it can}
p: Two boys shout the same order. I look at my list, and cook once. {table 📝🍳}
@map a 📱 App > b 📨 Message > c 🍳 Kitchen
- One order goes to the kitchen, and the kitchen starts. {a>b order} {b>c order}
- But the answer "done" gets lost. {sign The answer gets lost}
- So the same message comes again. {b>c again} {shake c}
- Now there are two pizzas for one order. {num 2 | pizzas for 1 order} {no c}
@place | 🔢 Order number | +📝 Check list | +🍕 Cook once
- So every order gets its own number. {hot 1}
- The kitchen looks at the list first. Did I do this one already? {cool 1} {show 2}
- If yes, it does nothing. One pizza, even after many messages. {show 3}
- The message may come twice, the work happens once. {rule The message may come twice, | the work happens once.}
@decide The order is saved, the payment fails | 💳
- Now you. The order is saved in one service. Then the payment fails in another. What do you do?
A* Cancel the order again = Good choice! You undo the step before. Such a chain of steps is called a saga.
B Leave the order as it is = Then it hangs there, and nobody knows why. A is better: undo it.
C Cook, and ask for money later = That's friendly, but the rule was: first pay. A is better: undo the order.
@compare 🎁 It gives | 🧾 It costs
- In the interview, always say both sides. Every pattern is a trade.
- You get repeats that do no harm. {left Safe repeats} {left One pizza}
- You pay with a list, and a look at it every time. {right A list to keep} {right One more check}
@lesson 🍕 | Messages can come twice. | Make the repeat harmless. | Two taps, one pizza
r: Messages can come twice.
j: So make the repeat harmless, and say what it costs.
p: And if two pizzas come, bring one to me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
