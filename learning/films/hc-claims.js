LabFilm.kit("hc-claims", `
# hc-claims | 🐾 | Four people clean. / The dog is still muddy
@title 🐕 🐾
- Four people clean the floor. Then the muddy dog walks in again. Do we need a fifth? {hop 1}
@stall
r: A claim is an invoice to an insurer. In October, 6,600 of 60,000 came back unpaid. {sign 6,600 of 60,000 came back}
j: Then we need more people to repair them!
r: Mary, the head of billing, thought so too. Then Mary sorted the pile. {sign ❓ Why did they come back?}
p: If my tea glasses break every day, do I buy a second broom? {table 🥛🧹}
@map a 📝 Referral > b 🔌 Interface > c 🧾 Claim > d 🏢 Insurer
- More than half had one reason. The approval number was missing. {hot c} {sign 56%: one number is missing}
- It shows that the insurer agreed before the care. And the hospital had it! {ok a} {a>b number}
- But the link between the two systems didn't carry it. {cut b>c} {no b} {sign The number stops here}
@decide The same empty field, every month | 🧾
- Now you. Thousands of claims come back for the same reason. What do you do first?
A Hire four more people = They repair the same mistake every month. C is better: go to the source.
B Argue with the insurer = But the field really is empty. C is better: go to the source.
C* Repair where the number gets lost = Good choice! Then each new claim has it from the start.
@place 🔌 Carry it | 📅 Check early | ⏪ Try it first
- Now the link carries the number. And a check looks two days before the appointment. {hot 1} {hot 2}
- But first, the team tried the new rule on old claims. It stopped 41 good ones! {hot 3} {bubble 3 41 good ones!}
- Those were emergencies, and they need no number. So the rule got an exception. {ok 3}
@compare 🔧 At the source | 🧾 It costs
- Three months later, only half as many came back. And Saturdays are free again. {left 5.5%, before 11%} {left Free Saturdays}
- But somebody must watch each new rule of the insurers. And some claims still come back. {right Watch new rules} {right Some still come back}
- More hands were not the answer. {rule Don't only repair the result. | Repair the place where it starts.}
@lesson 🐾 | First sort by reason. | Then repair where it starts. | First the paws, then the floor!
r: First sort by reason.
j: Then repair it where it starts.
p: First wash the dog's feet. Then the floor! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
