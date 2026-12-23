LabFilm.kit("services-resilience", `
# services-resilience | 🛗 | Five presses, / one lift
@title 👆 🛗
- You press the lift button five times. How many lifts will come? {hop 2}
@stall
r: Ananya ordered dinner at SwiftBite. Her bank showed the payment twice. {sign 💳💳 1 order, 2 payments}
j: Did she tap twice?
r: No, only once. The system asked twice. {sign She tapped only once}
p: In my sister's house, I press the lift button five times. Only one lift comes. {table 👆🛗}
@map a 📱 Ananya > s 🛒 SwiftBite > p 💳 Payment
- SwiftBite asks the payment company for the money. It works. {a>s order} {s>p pay} {ok p}
- But the answer gets lost on the way back. {shake s} {sign The answer is lost}
- After 3 seconds, SwiftBite stops waiting. Did it fail? Nobody knows. {sign No answer: we don't know}
- So it asks again, and the money goes out twice. {s>p pay again} {num 2 | payments for 1 order}
@place | 🔢 One number | +📝 A list | +✅ Old answer
- Let's build the lift button. Every order action gets its own number, only once. {hot 1}
- If SwiftBite asks again, it sends the same number. The other side looks in its list. {cool 1} {show 2}
- Already done? Then it only sends the old answer again. {show 3}
- Now asking twice does no harm. {rule No answer means "I don't know". | So make repeats harmless.}
@decide A service is weak, and everybody asks again | 📞
- Now you. The payment service has trouble. All the others ask again and again. What's better?
A Ask again at once = Then the weak service gets even more work. B is better: wait a little.
B* Wait longer each time = Good choice! The weak service gets a rest, and can come back.
C Let every part ask again = Then the calls multiply, and it goes down. B is better: one part asks, and waits.
@compare 🎁 It gives | 🧾 It costs
- This safety isn't free.
- People can tap again, and still pay once. {left Safe to try again} {left Only one payment}
- But you must keep the list of numbers. {right A list to keep}
- And with money, you still compare both books afterwards. {right Compare the books}
@lesson 🛗 | No answer isn't a no. | Make every repeat harmless. | Five presses, one lift
r: No answer doesn't mean that it failed.
j: So make every repeat harmless.
p: And I can press the button as often as I like! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
