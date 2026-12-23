LabFilm.kit("sd-resilience", `
# sd-resilience | 📞 | One tap, / 48 phone calls
@title 📞 📞 📞
- A restaurant doesn't pick up. So everybody calls again, at once. Does it help? {hop 1 2 3}
@stall
r: It was a big sale of headphones. Everybody wanted to pay. {sign 🎧 The big sale}
r: The payment service became slow. 8 seconds for one answer. {sign Payment: 8 seconds}
j: Then try again! The second time, it often works.
p: And if the whole street calls the same restaurant again? {table 📞🍛}
@map a 📱 App > b 🚪 Gateway > c 🛒 Checkout > d 💳 Payment
- The app tried again. The gateway behind it tried again, too. {a>b pay} {b>c pay}
- And the checkout did the same. Nobody knew about the others. {c>d pay!} {hot d}
- One tap could become 48 calls. The slow service fell down. {num 48 | calls from one tap} {no d}
@decide The payment service is slow | 💳🐌
- Now you. Sometimes trying again helps, and sometimes it hurts. What's your rule?
A Never try again = Then every small fault becomes an error. C is better: try again, but carefully.
B Try again faster = Then a tired service gets even more calls. C is better: one place, with a pause.
C* One place retries, after a pause = Good choice! There are few calls, at mixed times. The service can stand up again.
@place | 🎲 A random pause | +⏱️ A time limit | +🔌 A breaker
- The pause is random. If not, everybody comes back at the same second. {hot 1}
- Every call has a time limit, so nobody waits forever. {show 2}
- And a breaker stops the calls for a while, when the service is down. {show 3}
@compare 🎁 You get | 🧾 You pay
- One sick part doesn't pull down the rest. But some buyers hear: please try later. {left The rest still works} {right Some must wait}
- And pay twice? Retry only when repeating is safe. {rule Try again, | but in one place, slowly.}
@lesson 📞 | One place tries again. | Wait a random moment. | Let the phone rest
r: Only one place tries again, and not forever.
j: And it waits a random moment, so we don't all come together.
p: Let the phone rest. The cook needs both hands! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
