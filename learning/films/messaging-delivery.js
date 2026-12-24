LabFilm.kit("messaging-delivery", `
# messaging-delivery | 🐕 | The dog says: / nobody gave me dinner!
@title 🐕 🥣 🥣
- The dog looks at you with big eyes. Did he have his dinner, or not? {shake 1}
@scene desk | Amit, engineer ; Anjali, payments lead
- Thursday, 9:15. The support inbox is full. {num 340 | times: Where is my order?}
Amit: But on Tuesday, everything was green! {sign ✅✅✅ Tuesday}
Anjali: Then read this one. It's from Geeta. {clear} {table ✉️💻}
Anjali: One laptop. And the bank took the money twice. {look anjali}
@place | ✅ First "done" | +🔨 First the work
- When does a worker say "done"? Some workers said it first. Then they stopped. {hot 1}
- 1,100 orders were gone. No error, no alarm. {no 1}
- The payment worker did it better: first the work, then "done". {show 2} {ok 2}
@map b 📬 Broker > w 👷 Worker > p 💳 Payment
- It got Geeta's order, and took the money. {b>w order} {w>p pay}
- Then it said "done". But that word never arrived. {cut b>w}
- So the broker sent the message again. And Geeta paid again. {b>w again} {w>p again} {num 2 | payments, one laptop}
@stall
j: Then he must say "done" louder!
p: My son feeds the dog. Then I come home, and the dog looks hungry. {table 🐕🥣}
p: Now he's as round as my pot. {sign 🐕 Round like a pot}
@decide The same message comes again | ✉️
- Now you. Your worker gets Geeta's order a second time. What does he do?
A Take the money again = Then she pays twice. C is better: first look for the number.
B Stop, and report an error = But a second message is normal. C is better: look for the number, and go on.
C* Look for its number = Good choice! It's in his list. So he does nothing, and says "done".
@scene desk | Amit, engineer ; Anjali, payments lead
- A few weeks later, another word gets lost. The message comes twice. {sign ✉️✉️ The same order}
Amit: Please tell me nobody wrote. {look amit}
Anjali: One customer did. One order, one payment. And one word: Really? {table 🧾💻}
- Really. {rule It may come twice. | It must work only once.}
@lesson 🐕 | First the work, then "done". | Write the number down. | One dog, one dinner
r: First do the work. Then say "done".
j: And write the number down, because messages come twice.
p: We have a list on the kitchen door now. The dog ate it! {hop thing}
- On the page, a third customer waits. He cancelled, and still got the parcel.
`);
