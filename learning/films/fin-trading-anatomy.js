LabFilm.kit("fin-trading-anatomy", `
# fin-trading-anatomy | 🏔️ | The echo / orders a soup too
@title 🏔️ 🗣️ 🍲
- In a mountain hut somebody shouts: one soup, please! The mountain shouts it too. How many soups come? {hop 1}
@stall
r: On our first trading day, one part of the system was restarted. {sign 🔄 10:14, a restart}
r: It had forgotten the whole morning. So it asked: please send me everything again! {sign Send me everything again}
j: That's polite. What's wrong with it?
p: The cook hears the old orders, and he cooks everything again! {table 🍲🍲}
@map a 🏢 Customer > b 🚪 Our door > c 📒 Order book
- Right. The customer sent the morning again, and 46 old orders came with it. {a>b 46 orders} {sign 46 old orders}
- Each one had a note: you may already have this. Nobody read it. {hot b}
- So 31 orders were done a second time. {b>c again} {no c} {num 31 | orders done twice}
@decide An order comes again | 📝
- Now you. The same order comes a second time. What does the system do?
A Do it, an order is an order = Then the customer has everything twice. B is better: look at the number.
B* Look at its order number = Good choice! The number is already in the book, so nothing is done twice.
C Never ask for anything again = Then a lost order stays lost. B is better: look at the number.
@place 1 | 📨 Message | +🔢 Seen before? | +📒 Book it once
- Repeats are normal. Lines break, and systems restart. {hop 1}
- So every order has its own number, and every done trade too. {show 2} {bubble 2 I know you!}
- Keep these numbers on a disk, so a restart doesn't forget them. {show 3} {rule Hear it twice, | but do it only once.}
@compare 🔢 Message number | 📝 Order number
- The message number only watches the line: did everything arrive? {left Watches the line}
- The order number watches the money: did we do this already? You need both. {left Did all arrive?} {right Watches the money} {right Did we do it already?}
@lesson 🏔️ | Messages come twice. | Look at the number first. | One soup for the echo
r: Messages can come twice, and that's normal.
j: Look at the number first, and do it only once.
p: But the echo never pays. I know that kind of customer! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
