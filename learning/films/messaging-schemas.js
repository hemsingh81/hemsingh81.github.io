LabFilm.kit("messaging-schemas", `
# messaging-schemas | 🍲 | I ordered a samosa. / Here comes soup
@title 4️⃣ 🍲 😮
- Number four, as every day. But today, number four is soup. {shake 3}
@scene home night | Suresh, SRE lead
- Everybody at QuickCart is asleep. At 02:04, a small change goes live. {sign ✅ 02:04}
- And at 02:11, a phone rings. {alarm} {sign 📱 02:11}
Suresh: Orders without a price? Since when? {alarm off} {look suresh}
@map m ✉️ Order > p 💳 Payment ; m > l 🎁 Points ; m > f 🔎 Fraud check
- Fourteen services read this message. Payment finds no price, and stops. {m>p price?} {no p} {sign 14 services read it}
- Points and fraud check find nothing, too. They take zero, and stay quiet. {clear} {hot l f} {num 0 | the price, and no alarm}
@scene office night | Suresh, SRE lead ; Amit, Checkout lead ; Kavita, architect
Amit: We only renamed a field. {sign totalAmount → orderTotal}
Suresh: The number changed, too. First it was euros. Now it's cents. {sign 129.99 → 12999}
- It's quiet on the call. {dark}
Amit: How could I know who reads it? {dark off} {look amit}
Kavita: You couldn't. That's what we must repair. {look kavita}
@decide One field needs a better name | 🏷️
- Now you. Fourteen services read the old name. What do you do?
A Rename it, and tell everybody = One reader always misses the news. C is better: keep the old field.
B Rename it at a quiet hour = It was a quiet hour. C is better: keep the old field.
C* Add a new field, keep the old = Good choice! Old readers find the old one. New readers take the new one.
@stall
p: On my menu, number four was samosa. I made it soup. Oh, the faces! {table 🥟🍲}
r: Next time, soup gets a new number. {rule Add something new. | Never rename the old.}
@time Day 1 ➕ Add new | +Week 5 🔍 Who reads? | +Later 🧹 Clean up
- So both fields travel together for some weeks. {hot 1}
- Then you check who still reads the old one. Nobody? Then it may go. {show 2 3} {hot 3}
@scene home night | Suresh, SRE lead
- Another night, and another change goes live. {sign ✅ 02:04}
- 02:11. No phone rings. {dark} {sign 💤 02:11}
@lesson 🥟 | You don't know all your readers. | So add, and never rename. | Four is always samosa
r: You don't know everybody who reads your message.
j: And if a price is missing, I stop and say so.
p: Four is samosa. Soup is number nine! {hop thing}
- On the page, fourteen readers show you how a small change goes wrong.
`);
