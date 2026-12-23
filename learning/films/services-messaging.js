LabFilm.kit("services-messaging", `
# services-messaging | 📻 | The radio is broken, / so nobody eats
@title 📻 🍽️
- The food is ready. But the radio is broken. So nobody may eat! That's silly, isn't it? {hop 1}
@stall
r: One Sunday at lunch, a food app had this problem. The message service was slow. {sign 🐌 Slow messages}
r: And so nobody could order. Only 41 of 100 orders went through. {sign Only 41 percent went through}
j: Make the message service stronger!
p: Or eat first, and repair the radio later? {table 🍛📻}
@map a 🛒 Order > b 💳 Payment > c 📱 Message
- The order called each service, and waited for each answer. {a>b pay} {b>c tell}
- So the weakest one stopped them all. {no c} {no a}
- Five services, each 99.9 percent good, are only 99.5 percent good together. {num 99.5% | for five in a row}
@map a 🛒 Order > b 💳 Payment ; a > +c 📬 Queue > +d 📱 Message
- What must the customer wait for? The payment. That stays a direct call. {a>b pay} {ok b}
- All the rest goes into a queue, like letters in a box. {show c} {a>c order placed} {hot c}
- The message service takes it when it's ready. {show d} {c>d later}
@decide The same letter can come two times | 📬
- Now you. A queue may bring the same message twice. What does the receiver do?
A* Notice it, and do it once = Good choice! It remembers the number of each message, and a repeat does nothing.
B Do it twice = Then somebody may pay twice. A is better: notice the repeat, and do it once.
C Hope that it's rare = One busy day, and it happens a lot. A is better: do it only once.
@compare 📬 With a queue | 🧾 It costs
- Dinner goes on, and a rush is only a longer line. {left Orders go on} {left A rush can wait}
- But messages can fail quietly. Put them aside, and set an alarm. {right Repeats can come} {right Failed ones need an alarm}
- Remember this. {rule Wait only for what | the customer needs now.}
@lesson 📻 | Wait only for what matters now. | The rest goes into the queue. | First eat, then radio
r: Wait only for the things that matter now.
j: The rest is a letter, and it may come twice.
p: And without the radio, we finally talk at dinner! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
