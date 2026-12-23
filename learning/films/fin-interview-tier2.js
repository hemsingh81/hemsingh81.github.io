LabFilm.kit("fin-interview-tier2", `
# fin-interview-tier2 | 🐷 | One piggy bank, / two wishes
@title 👧 🐷 👦
- A sister and a brother look into one piggy bank. Both see enough. Both go shopping. {hop 2}
@stall
r: One customer had 500 in his wallet. He pressed: send 400. {sign 👛 500}
r: He pressed it on his phone, and again on his tablet. {sign 📱 400 + 📲 400}
j: The second one must fail. We check the money first!
r: We did. Both were sent. {sign 800 sent, from 500}
p: They looked together, and then they took. Of course! {table 🐷👀}
@map a 📱 Phone > c 👛 Wallet ; b 📲 Tablet > c
- The phone asks: is there enough? Yes, 500. {a>c enough?} {ok a}
- Only 6 milliseconds later, the tablet asks too. It also sees 500. {b>c enough?} {ok b}
- Now both take 400. The check was right, but it was already old. {hot c} {sign The check was too old}
@decide Two hands, one wallet | 🐷
- Now you. Two requests come at the same moment. How do you stop the second one?
A Check the money twice = Both can look twice and still see 500. C is better: check and take together.
B Make the server faster = Then they only meet a little less often. C is better: check and take together.
C* Check and take in one step = Good choice! The second one comes, sees 100, and gets a no.
@place 1 | 🔒 One step | +✅ First | +❌ Second
- Looking and taking are now one step. Nobody can come between. {hop 1}
- The first one gets 400. {show 2} {bubble 2 100 left}
- The second one must wait a moment. Then it hears no. {show 3} {rule Check and take | in one single step.}
@compare 🐢 It costs | 🛡️ It protects
- For one wallet, requests now wait in a line. {left One after the other} {left A short wait}
- But other wallets don't wait, and nobody spends money that isn't there. {right Others don't wait} {right No money from nothing}
@lesson 🐷 | A look is soon old. | Check and take in one step. | One hand at a time
r: What you saw a moment ago can be old.
j: So check and take in one step.
p: In my house, only my wife opens the piggy bank. That works too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
