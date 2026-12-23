LabFilm.kit("messaging-kafka", `
# messaging-kafka | 🔖 | Read the page, / don't tear it out
@title 📖 🔖
- Imagine a book. You read a page, and then you tear it out. Can you read it again? {hop 1}
@stall
r: A shop showed a screen, and next to it a garden hose. {sign Buy a screen, and a hose?}
r: A small mistake in the code. It made wrong tips for four days. {sign Four days of wrong tips}
j: So correct the code, and count the four days again!
p: Can you? My order slips go in the fire every evening. {table 🧾🔥}
@map a 🛒 Shop > q 📬 Queue > t 💡 Tips
- That was the problem. The events came through a queue. {a>q event} {q>t event}
- A queue forgets a message, when the work is done. {still q} {sign Done means deleted}
- So 31 million events were gone for ever. {num 31 million | events are gone} {no q}
@map a 🛒 Shop > l 📖 Log > t 💡 Tips ; l > r 📊 Reports
- Kafka works in another way. It writes each event in a log, like a ship's book. {a>l event} {hot l}
- Reading deletes nothing. Each reader only moves a bookmark. {l>t read} {sign Each reader has a bookmark}
- So a second team can read the same book, at its own speed. {l>r read} {ok r}
@decide The tips are wrong since Monday | 🔖
- Now you. The events are in a log, and the code is correct again. What now?
A Ask the shop to send again = The shop sent it once, and it's all in the book. B is better: move the bookmark.
B* Move the bookmark to Monday = Good choice! The reader starts at Monday, and counts everything again.
C Start fresh from today = Then the wrong tips stay. B is better: move the bookmark back.
@compare 📖 A log | 📬 A queue
- A log is good for things that happened, with many readers. {left Read it again} {left Many readers}
- A queue is good for jobs. It can plan one message for later. {right One job, one worker} {right Send it later}
- And a log isn't endless. You decide how long it keeps the pages. {rule A queue forgets, | a log remembers.}
@lesson 🔖 | Reading deletes nothing. | Each reader has its own bookmark. | Never tear out the page
r: In a log, reading deletes nothing.
j: So after a mistake, I move the bookmark back.
p: Then I stop burning my slips. But what do I burn now? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
