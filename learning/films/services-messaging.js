LabFilm.kit("services-messaging", `
# services-messaging | 📻 | The radio is broken, / so nobody eats
@title 📻 🍽️
- The food is ready, but the radio is broken. So nobody may eat! That's silly, isn't it? {hop 1}
@scene home | Amit, Ordering lead
- Sunday, 12:40. No meeting, no keyboard. Only a biryani. {table 🍛📱}
Amit: Finally, lunch.
- The phone buzzes. Then again. And then it doesn't stop. {shake amit}
- Of 100 orders, only 41 go through. {num 41% | of the orders go through}
@scene control | Ritu, SRE lead ; Meera, co-founder
Ritu: Prices work. Payment works. One helper doesn't answer. {sign ⏳ One helper is slow}
Meera: What does it do?
Ritu: It writes: your food is being prepared.
Meera: And that's why nobody can buy food? {look ritu}
- Nobody has a good answer. {dark}
@stall
r: The shop called each helper, and waited for every one.
p: When my radio breaks, I still eat! {table 🍛📻}
@map a 🛒 Order > b 💳 Payment ; a > +c 📬 Queue > +d 📱 Message
- What must the customer wait for? The payment. That stays a direct call. {a>b pay} {ok b}
- The rest becomes a letter in a box. That's a queue. {show c} {a>c order placed}
- The helper reads it when it can. {show d} {c>d later}
@decide Every order also gives points | ⭐
- Now you. Another service must count the points. How does the shop tell it?
A* Send a letter, go on = Good choice! Nobody at lunch waits for points.
B Call, and wait = Then broken points stop lunch again. A is better: send a letter.
C Call again and again = Then the line only gets longer. A is better: send a letter, and go on.
@scene home | Amit, Ordering lead
- Three months later, at lunch. The same helper fails again. {table 🍛📱}
- The letters wait in the box. The orders go through. {sign 📬 The letters wait}
Amit: It's still warm! {hop amit}
- So draw a line. {rule Wait only for what | the customer needs now.}
@lesson 📻 | Wait only for what matters now. | The rest is a letter in a box. | First eat, then radio
r: Wait only for what matters now.
j: And a letter can come twice, so look at its number.
p: My radio works again. Now nobody hears me at dinner! {hop thing}
- On the page, you draw that line through a whole order.
`);
