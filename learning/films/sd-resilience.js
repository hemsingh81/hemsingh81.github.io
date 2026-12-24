LabFilm.kit("sd-resilience", `
# sd-resilience | 📞 | One tap, / 48 phone calls
@title 📞 📞 📞
- A restaurant doesn't pick up. So everybody calls again, at once. Who can cook now? {hop 1 2 3}
@scene control night | Rajesh, CEO ; Suresh, SRE lead ; Amit, engineer
Rajesh: The sale is open! Look how many people want these headphones! {table ☕🎧}
Suresh: I'm watching another graph. Payment needs 8 seconds now. {sign 💳 8 seconds for one answer}
Amit: The home feed is slow, too. But it has nothing to do with payment! {alarm}
- Three minutes after the start, the whole app is down. {dark}
@stall
p: Who attacked you? {table 📞🍛}
r: Nobody. We did it ourselves, like a street that calls one restaurant. {sign Nobody attacked us}
@map a 📱 App > b 🚪 Gateway > c 🛒 Checkout > d 💳 Payment
- One fan taps once. No answer, so the app tries again. {a>b pay}
- The gateway tries again, too. And so does the checkout. {b>c pay} {c>d pay}
- Each of them only wanted to help. {hot d}
- One tap, 48 calls. {num 48 | calls from one tap} {no d}
@decide Payment is slow, and fans are waiting | 💳🐌
- Now you. Who may try again, and how?
A Nobody, never = Then every small fault becomes an error. B is better: one place, after a pause.
B* One place, after a pause = Good choice! A few calls come at mixed times, and payment can stand up again.
C Everybody, but faster = Then a tired service gets even more calls. B is better: one place, after a pause.
@bars Calls from one tap | Before = 48 = 48 | +After = 1.1 = about 1
- Now only one place tries again, and not often. {show 2}
- And after each try, the pause gets longer. {rule Try again, | but in one place, slowly.}
@scene control night | Rajesh, CEO ; Suresh, SRE lead ; Amit, engineer
Suresh: The next sale, and payment is slow again. {sign 💳 Slow again}
Rajesh: And the feed? Is it down?
Amit: No. Payment has its own connections now. But some buyers must wait. {sign ✅ The feed runs}
@lesson 📞 | One place tries again. | Wait a random moment. | Let the phone rest
r: Only one place tries again.
j: After a random moment, so we don't all come together.
p: Let the phone rest. The cook needs both hands! {hop thing}
- On the page, you choose the one change that saves the next sale.
`);
