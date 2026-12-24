LabFilm.kit("hc-claims", `
# hc-claims | 🐾 | Four people clean. / The dog is still muddy
@title 🐕 🐾
- Four people clean the floor. Then the muddy dog walks in again. Do we need a fifth? {hop 1}
@scene office | John, head of IT ; Mary, head of billing
- Monday, nine o'clock. Mary puts a thick pile of paper on the desk. {table 📄📄📄📄📄📄}
Mary: Our invoices to the insurers. All came back, and nobody paid! {num 6,600 | came back in October}
Mary: My people work on Saturdays. I need four more of them. {look mary}
John: And why do they come back? {look john}
@bars Mary sorts the pile | One number is missing = 3696 = 3,696 | +A medical question = 462 = 462
- More than half have the same reason. The number of the approval is missing. {hot 1}
- Only so few are a real medical question. {show 2} {hot 2}
@scene office | Rohan, junior developer ; Mary, head of billing
Rohan: But the number is here, on our own screen! {sign 🖥️ BP7741920}
Mary: And here, on the invoice, the field is empty. {sign 🧾 Empty}
Mary: The insurer has wanted it since August. They wrote a letter. {table ✉️}
Rohan: Who got the letter? {look rohan}
- Mary looks at the letter. It's very quiet. {look mary}
Mary: I did. It was on page four. {sign 📄📄📄❗ On page 4}
@stall
p: If my glasses break every day, do I buy a second broom? {table 🥛🧹}
@decide The same empty field, every month | 🧾
- Now you. Thousands of invoices come back for the same reason. What do you do first?
A Hire four more people = They repair the same mistake every month. C is better: go to the source.
B Argue with the insurer = But the field really is empty. C is better: go to the source.
C* Repair where the number gets lost = Good choice! Then each new invoice has it from the start.
@map a 📝 Referral > b 🔌 Link > c 🧾 Invoice > d 🏢 Insurer
- Between the two screens is a link. It had a place for the number, but it didn't pass it on. {a>b number} {no b} {sign The number stops here}
- Now it does. {ok b} {b>c number} {sign The number arrives}
@scene office | John, head of IT ; Mary, head of billing
- January. The pile is only half as high. {table 📄📄📄} {sign 📉 11% before, now 5.5%}
Mary: And now two people read the letters. {sign ✉️👓👓}
John: And your four new people? {look john}
Mary: I don't need them. We're free on Saturdays! {rule Don't only repair the result. | Repair the place where it starts.}
@lesson 🐾 | First sort by reason. | Then repair where it starts. | First the paws, then the floor!
r: First sort by reason.
j: Then repair it where it starts.
p: First wash the dog's feet. Then the floor! {hop thing}
- On the page, the new rule stops 41 good invoices. Do you see why?
`);
