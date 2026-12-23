LabFilm.kit("sre-story", `
# sre-story | 🏪 | The lights are on, / the door is stuck
@title 🏪 🚪
- The lights are on. The music plays. The shop looks perfect. But nobody can open the door! {shake 2}
@stall
r: One night at PulsePay, half of the payments failed. For 45 minutes. {sign 💳 45 minutes, half failed}
j: And the screens? They must have been red!
r: All green. Every computer was healthy. {sign 🟢🟢🟢 All healthy}
p: Did anybody look at the customers in the street? {table 🧍🧍🚪}
r: No. That was the whole problem.
@map a 🛒 Shopper > b 💳 Payments > c 🏦 Bank
- A shopper wants to pay. The payment service asks the bank. {a>b pay} {b>c may I?}
- That night, a small change left only 4 lines to the bank, where there had been 200. {num 4 | lines, not 200}
- So the payments waited in a long line. After ten seconds, they gave up. {hot b} {cut b>c} {no a}
- A computer that waits isn't busy. So its light stays green. {sign 🟢 Waiting looks healthy} {ok b}
@place 🩺 Health check | 💳 Real payment
- The health check asked only one thing: are you on? {bubble 1 Are you on?}
- It never asked: can a shopper pay? {bubble 2 Can I pay?} {hot 2}
@decide Which number do you watch? | 👀
- Now you. You may put only one number on the big screen. Which one?
A* How many payments succeed = Good choice! If shoppers can't pay, you see it at once.
B How busy the computers are = That night, they were calm and green. A is better: count the payments that succeed.
C How many computers are on = All of them were on. A is better: count the payments that succeed.
@compare 🖥️ Machine's view | 🧍 Shopper's view
- The machine says: I'm on, and I'm calm. {left I'm on} {left I'm calm}
- The shopper says: I can't pay. Only this view counts at night. {right I can't pay!}
- The price: you must agree what a good payment is, and measure it. {right Agree what is good}
- Measure what customers feel, not what machines feel. {rule Measure what customers feel, | not what machines feel.}
@lesson 🏪 | Green can be wrong. | Count what customers can do. | Try the door yourself
r: Green lights can be wrong.
j: So I count the customers who get through the door.
p: Lights on, music on, door stuck. No wonder it was so quiet! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
