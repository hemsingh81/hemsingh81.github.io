LabFilm.kit("messaging-schemas", `
# messaging-schemas | 🍲 | I ordered a samosa. / Here comes soup
@title 🥟 🍲 😮
- The same order as every day. But today, something else is on the table. {shake 3}
@stall
r: One night, a team gave a field a better name. The field is a box for one value. {sign totalAmount is now orderTotal}
j: A clearer name. That's nice!
r: Fourteen services read this message. They looked for the old name, and found nothing. {sign 14 services read it}
r: One stopped with an error. Others took zero as the price. And nobody heard anything. {sign Price: 0. No error!}
p: I once changed my menu. Number four was samosa. Then it was soup. My old customers were angry! {table 🥟🍲}
@map a 🛒 Shop > b ✉️ Message > c 💳 Payment ; b > d 🎁 Points
- You don't know who reads your message. Maybe somebody reads it next year. {b>c total?} {b>d total?}
- So a message is a promise to strangers. {hot b} {sign 🤝 A promise to strangers}
@place 1 | 4️⃣ Old field | +5️⃣ New field
- So leave the old field where it is. {ok 1}
- Put the new one next to it. Whoever wants it, takes it. {show 2} {hop 2}
- Never use an old name for a new thing. {rule Add something new. | Never rename the old.}
@decide A message comes without a price | 🏷️
- Now you. You write the payment service. A message has no price. What does your program do?
A Take zero = Then the customer pays nothing, and nobody notices. C is better: stop, and say so.
B Guess, from the last order = A guess isn't a price. C is better: stop, and say so.
C* Stop, and say it loudly = Good choice! A loud error is found the same night.
@compare ✅ You get | 🧾 It costs
- Old readers and new readers can both work. {left Old readers still work} {left New readers, too}
- But for a while, you carry two fields. And a check must stop bad changes. {right Two fields for a while} {right A check at the door}
@lesson 🥟 | Add, but never rename. | Something is missing? Say it. | Four is always samosa
r: Add new fields, but never rename the old ones.
j: And if something important is missing, say it loudly.
p: Four is samosa, for always. The soup is number nine! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
