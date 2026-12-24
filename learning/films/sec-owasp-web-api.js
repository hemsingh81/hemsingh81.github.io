LabFilm.kit("sec-owasp-web-api", `
# sec-owasp-web-api | 👔 | A clean shirt, / but whose?
@title 👔 🎫
- You bring your ticket to the laundry. You get a very nice shirt. It isn't yours! {shake 1}
@map a 🏪 Merchant > b 🚪 Front door > c 🧾 Invoices
- A merchant is signed in, and asks for an invoice. {a>b my ticket}
- The front door checks the sign-in. All fine. {ok b} {b>c}
- And here it is. But it's the invoice of another merchant! {hot c} {shake c} {sign 🧾 Not their invoice!}
- No alarm. Every test is green. {sign ✅ All green}
@scene office | Anjali, API team lead ; Rajesh, CEO ; Meera, CTO
- Hired testers found it. It's Monday, and their report is here. {sign 📄 11 findings}
Anjali: But we fixed this. Four months ago! {shake anjali}
- They fixed one address. This is another one. {dark}
Rajesh: We pay for a firewall. Why didn't it help? {dark off} {clear}
Meera: The request was correct. Only the answer was wrong. {look meera}
@stall
p: My laundry man looks at the name in the shirt. Not only at my face. {table 👔🏷️}
j: At every single shirt?
p: Every one. And I've only got two!
@decide Is this invoice yours? | 🧾
- Now you. Where do you put this check?
A At the front door = The door doesn't know the owners. C is better: the service has the data.
B Use long, secret numbers = Numbers get copied and sent around. C is better: check the owner each time.
C* In the service with the invoices = Good choice! It has the invoice, so it can see whose it is.
@place 🪪 Who are you? | +🔘 This action? | +🧾 Is it yours? | +✏️ These fields?
- So the server asks four questions. Who are you? May you do this? {hot 1} {show 2}
- Is this one yours? And which fields may you see? {show 3} {show 4} {hot 3}
@scene office | Anjali, API team lead ; Rekha, audit manager
Rekha: And the next address that somebody builds? {look rekha}
Anjali: Now a test tries every address, as the wrong merchant. {sign Every address, every time}
- A new one can't hide any more. {rule Signed in is not enough. | Ask: is it yours?}
@lesson 👔 | Check who is asking. | Check each thing, near its data. | Is it really yours?
r: First check who is asking.
j: Then check every single thing, where the data is.
p: Good. Because this shirt is too small for me! {hop thing}
- Ten more findings wait on the page. One is about 31,000 old passwords.
`);
