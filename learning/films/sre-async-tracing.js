LabFilm.kit("sre-async-tracing", `
# sre-async-tracing | 🧦 | All washed, / one sock missing
@title 🧺 🧦
- The laundry is back. The paper says: complete. But one sock isn't there. {hop 2}
@scene home night | Anjali, on-call engineer
- Ten past three at night. A phone lights up the ceiling. {dark}
Anjali: Owed: 18,420 pounds. Sent: zero. {dark off} {sign Owed 18,420 · Sent 0}
- She reads the line twice. {shake anjali}
Anjali: Money doesn't just evaporate. {look anjali}
@scene office | Kavya, customer messages ; Amit, backend engineer ; Kiran, SRE lead
Kavya: The flower shop asks where its money is. What do I write? {sign 🌷 Where is our money?}
Amit: My side says: published. {sign 🟢 Published}
Kiran: The queue says: completed. The worker says: no errors. {sign 🟢🟢🟢 All fine}
- Three green lights. And no money. {dark}
@map a 🌐 Click > b 📨 Queue > c 👷 Worker
- The trail starts with a click. Then the work waits in a queue. {a>b payout}
- Later, a worker takes it. But whose work is it? The trail is cut. {cut b>c} {no c}
@stall
p: My washerman sews a tag on every sock. Where was your tag? {table 🧦🏷️}
r: There was none. Now every message carries its own number. {sign 🏷️ One number, all the way}
@decide 50 messages in one go, one fails | 📨
- Now you. A worker takes 50 messages at once. One fails. What does it sign?
A All 50 as done = That happened here, and the failed payout was deleted. C is better: sign each one alone.
B Nothing, start again = Then the good ones come a second time too. C is better: sign each one alone.
C* Each message alone = Good choice! The good ones are done. The failed one stays, and everybody can see it.
@scene office | Vikram, CTO ; Anjali, on-call engineer
- Weeks later, Anjali opens one payout.
Vikram: From the click to the bank, in one picture? {sign 🏦 From click to bank}
Anjali: Yes. Even the time when it only waited. {num 740 | milliseconds in the queue}
- But a lost tag makes no noise. So they test the trail. {rule Write the tag on the work, | and sign for each piece alone.}
@lesson 🧦 | A tag on every message. | Sign for each one alone. | Complete? Count the socks!
r: Put the tag on the message, because the next worker starts later.
j: And sign for each one alone, not for the whole basket.
p: I've got one sock, and a paper that says: complete! {hop thing}
- On the page, you find the four places where this trail was cut.
`);
