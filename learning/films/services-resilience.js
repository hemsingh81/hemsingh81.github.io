LabFilm.kit("services-resilience", `
# services-resilience | 🛗 | Five presses, / one lift
@title 📱 🛗
- Bzzz. A phone on a sofa. And then again: bzzz. {hop 1}
@scene home night | Geeta, customer
- Dinner is on the table. A good evening. {table 🍛📱}
- The phone buzzes. It's her bank. {sign 📱 1,240 rupees paid}
- And it buzzes again. {shake geeta} {sign 📱📱 1,240 and 1,240}
Geeta: The same message? But I've got one dinner!
Geeta: And I tapped only once. {look geeta}
@map g 📱 Geeta > s 🛒 SwiftBite > p 💳 PayFlow
- What happened? SwiftBite asks PayFlow for the money, and gets it. {s>p pay} {ok p}
- But the answer gets lost. For 3 seconds, SwiftBite hears nothing. {cut s>p} {shake s}
- Did it fail? It can't know. So it asks again. {s>p pay again} {num 2 | payments for one dinner}
@stall
j: Then never ask twice!
p: And if the first call never arrived? I press my sister's lift button five times. One lift comes. {table 👆🛗}
@place | 🎫 One number | +📝 A list | +✅ Old answer
- Let's build that button. Each payment gets one number of its own. {hot 1}
- PayFlow writes the number on a list. {show 2}
- The same number again? Then it only repeats the old answer. {show 3}
@decide Again, no answer from PayFlow | 💳
- Now you. You asked for the money, and you hear nothing. What do you do?
A* Ask again, same number = Good choice! PayFlow knows this number, and takes the money only once.
B Ask again, new number = For PayFlow, that's a second payment. A is better: the same number.
C Tell Geeta that it failed = But perhaps she has paid. A is better: ask again with the same number.
@scene home night | Geeta, customer
- The same evening, once more. The answer gets lost again. {table 🍛📱}
- The phone buzzes. {sign 📱 1,240 rupees paid}
- Geeta waits for the second one. {look geeta}
- Nothing comes.
Geeta: One dinner, one payment. {rule No answer isn't a no. | Make repeats harmless.}
@lesson 🛗 | No answer isn't a no. | Make every repeat harmless. | Five presses, one lift
r: The price is a list to keep, and both books to compare.
p: And I can press the button as often as I like! {hop thing}
- On the page, the money is on hold, and the kitchen says no. What now?
`);
