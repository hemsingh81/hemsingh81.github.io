LabFilm.kit("st-log", `
# st-log | 📖 | The book that / forgets no line
@title 📖 🔖 🔖
- A customer brings a large bag back to a kulfi company. It makes a wet sound. {hop 1}
@scene office | Radha, customer ; Geeta, seller ; Rahul, data
Radha: Sixty kulfis, last night at ten past seven. And now it's soup! {table 👜💧}
Geeta: They were like stones when I gave them to you!
- Each cart sends its temperature every minute. So Rahul opens the laptop. {sign 💻 Cart 8, 19:10}
Rahul: I don't know. {dark}
@time 19:00 💻 Closed | +19:10 🍦 Sixty sold | +Next day ❓ No line
- At seven, he had closed the laptop and gone home. The log was on it. {hot 1}
- Forty carts went on sending. Nobody wrote it down. {show 2}
- So nobody can prove that Geeta is right. {show 3} {no 3}
@stall
p: My tea book stays here at night, even when I go home. {table 📖🍵}
r: That's the idea. A log is such a book, with its own place.
@map a 🛒 Carts > b 📖 Log > c 🔔 Alarm ; b > d 📊 Report
- New lines are only added at the end. {a>b new line}
- Each reader has its own bookmark. Nobody takes a line away. {b>c} {b>d}
@decide The alarm was off for eight minutes | 🔖
- Now you. The alarm starts again. Where does it go on reading?
A* At its bookmark = Good choice! It reads the 320 lines that it has missed.
B At the newest line = Then it never sees those eight minutes. A is better.
C At the first line = Then all the old alarms go out again. A is better.
@bars Messages about one warm box | In one book = 1 = 1 | +In three books = 3 = 3 wrong
- A big log has several books. One cart must stay in one of them. {hot 1}
- If not, the order breaks, and you get three wrong messages. {show 2} {hot 2}
- {rule One cart, | always the same book.}
@lesson 📖 | Add at the end | Each reader has its own bookmark | Programs stop. The log doesn't
r: Add at the end, and never tear out a page.
j: And every reader has its own bookmark!
p: My book knows who hasn't paid since Monday. {hop thing}
- On the page, Radha comes back with a second bag.
`);
