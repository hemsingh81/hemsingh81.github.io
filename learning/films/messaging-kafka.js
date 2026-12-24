LabFilm.kit("messaging-kafka", `
# messaging-kafka | 🔖 | Who buys a hose / with a new screen?
@title 🖥️ 🌻 ❓
- You look at a new screen. And the shop says: people also buy a garden hose. {hop 1}
@scene office | Meera, co-founder ; Nisha, data engineer ; Amit, engineer
Meera: Customers who bought this screen also bought a garden hose? And forty-seven cables? {sign 🖥️ + a hose + cables?}
- Nisha has been here for eleven working days. {look nisha}
Amit: Found it! One line is wrong. Since Monday. {hop amit}
Meera: Great. Now build the tips again from Monday.
Amit: Build them again from what? {dark}
- A phone makes a sound. Nobody looks at it.
@map a 🛒 Shop > q 📬 Queue > t 💡 Tips
- The clicks came through a queue. It deletes what is done. {a>q click} {q>t click}
- So 31 million events are gone. {num 31 million | events are gone} {no q}
@stall
p: My order slips go into the fire every evening, too! {table 🧾🔥}
r: Until the day when you must count them again.
@map a 🛒 Shop > l 📖 Log > t 💡 Tips ; l > +r 📊 Reports
- So Nisha draws a log. It's a book, and nobody tears out a page. {a>l click} {hot l}
- Each reader only moves a bookmark. {l>t read} {sign 🔖 Each reader has a bookmark}
- A second team can read the same book. {show r} {l>r read}
@decide Wrong tips again, since Monday | 🔖
- Now you. This time, the events are in a log, and the code is correct again. What now?
A Ask the shop to send again = It's all in the book already. C is better: move the bookmark.
B Start fresh from today = Then the wrong tips stay. C is better: move the bookmark back.
C* Move the bookmark to Monday = Good choice! The reader starts at Monday, and counts again.
@compare 📬 After a queue | 📖 After a log
- After the queue, it took two days. And the new tips were only a rough guess. {left 2 days of work} {left Only rough tips}
- With a log, it's twenty minutes. {right 20 minutes} {right The right tips}
@scene office | Meera, co-founder ; Nisha, data engineer
Meera: So we keep every page for ever?
Nisha: No. We choose how many days. {rule A queue forgets, | a log remembers for a while.}
@lesson 🔖 | Reading deletes nothing. | Each reader has a bookmark. | Don't burn the page
r: In a log, reading deletes nothing.
j: So after a mistake, I move the bookmark back.
p: I'll keep my slips. But who ordered the hose? {hop thing}
- On the page, this log wakes the team at 3 AM. Find out why.
`);
