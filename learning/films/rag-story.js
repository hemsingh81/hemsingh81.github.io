LabFilm.kit("rag-story", `
# rag-story | 🍛 | Five new spices / in one pot
@title 🌶️ 🍛
- The curry tastes better today. Wonderful! But which spice was it? {hop 2}
@scene office | Vikram, technical chief ; Nikhil, AI engineer
- Thursday, two o'clock. The first big demo. {sign 📅 Week 1}
Vikram: Nikhil built this bot in one weekend. Everybody loves it! {hop nikhil}
- Then the customer asks: how many lines are on this invoice? {table 🧾}
- The bot says 21. The customer counts again. It's 23. {num 21 | or is it 23?}
- Nobody says a word. {dark}
Nikhil: On my ten documents, it was perfect. {dark off} {look nikhil}
@map d 🧾 Invoice > l 📥 Reader > m 🤖 Model > a 💬 Answer
- What went wrong? First, a small program reads the invoice. {d>l table}
- It turns the whole table into one long line of text. {hot l} {sign One long line}
- The model must count from that. It does what it can. {l>m text} {no a}
@stall
j: Then we repair everything at once, tonight!
p: I once put five new spices into one pot. It was better. I could never cook it again! {table 🌶️🍛}
@decide The demo showed five problems | 🛠️
- Now you. There are five problems, and everybody has an idea. How do you start?
A Take a bigger model = It would read the same broken line. B is better: measure, then change one thing.
B* Measure, then change one thing = Good choice! Then you know what really helped.
C Repair all five tonight = Maybe it's better, but you don't know why. B is better: one thing at a time.
@bars 🧾 The bill for one month | Month 1 = 18000 = 18,000 | +Month 10 = 54000 = 54,000 | +After = 16000 = 16,000
- Later, the bill is the problem. It starts at 18,000. {hot 1}
- In month ten, it's three times as much! {show 2} {shake 2}
- They change one thing, measure, and take the next. {show 3} {hot 3}
@scene office | Vikram, technical chief ; Nikhil, AI engineer
Vikram: So, which idea helped? {look vikram}
Nikhil: I can show you, one by one. {table 📊}
- It took longer than one long night. {rule Measure, change one thing, | measure again.}
@lesson 🍛 | Look around the model, too. | Measure, then change one thing. | One new spice a day
r: The model wasn't broken. The trouble was around it.
j: So I measure, change one thing, and measure again.
p: One new spice each day! My customers tell me the rest. {hop thing}
- On the page, the demo isn't over. The next question comes at 14:12.
`);
