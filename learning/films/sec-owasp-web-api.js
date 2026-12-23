LabFilm.kit("sec-owasp-web-api", `
# sec-owasp-web-api | 👔 | A clean shirt, / but whose?
@title 👔 🎫
- You bring your ticket to the laundry. You get a very nice shirt. It isn't yours! {shake 1}
@stall
r: VaultPay asked testers to look at its system. {sign 🔍 The test report}
r: They signed in as one shop, and saw the invoice of another shop. {sign 🧾 Another shop's invoice}
j: So the sign-in is broken!
r: No, the sign-in was perfect. Nobody asked: is this invoice yours? {sign Signed in: yes. Yours: ?}
p: My laundry man looks at the name in the shirt. Not only at my face. {table 👔🏷️}
@place +🪪 Who? | +🔘 This action? | +🧾 This one? | +✏️ These fields?
- Who are you? And may you use this action at all? {show 1} {show 2}
- Is this one invoice yours? People often forget this question. {show 3} {hot 3}
- And which fields may you see or change? {show 4}
@map a 🏪 Shop > b 🚪 Gateway > c 🧾 Invoices
- The gateway is the front door. It checks the sign-in. {a>b invoice, please} {ok b}
- But it doesn't know who owns the invoice. Only the invoice service knows. {b>c} {hot c}
@decide Is this invoice yours? | 🧾
- Now you. Where do you put this check?
A At the front door = The door doesn't know the owners. B is better: the service has the data.
B* In the service with the invoices = Good choice! It has the invoice, so it can see whose it is.
C Just use secret, long numbers = Numbers get copied and sent around. B is better: check the owner each time.
@compare 🏷️ Check each one | 🧾 It costs
- Everybody sees only their own things. {left Only your own invoices} {left Even with a wrong number}
- But every service must do it, always. So build it in once, and test it. {right In every service} {right A test for it}
- Signed in is not enough. Ask: is it yours? {rule Signed in is not enough. | Ask: is it yours?}
@lesson 👔 | Check who is asking. | Check each thing, near its data. | Is it really yours?
r: First check who is asking.
j: Then check every single thing, where the data is.
p: Good. Because this shirt is too small for me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
