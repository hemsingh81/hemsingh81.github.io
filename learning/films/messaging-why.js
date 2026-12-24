LabFilm.kit("messaging-why", `
# messaging-why | 💈 | The barber / went to the post office
@title 💈 📮
- After each haircut, the barber walks to the post office. And who sits and waits? {hop 1}
@scene home | Geeta, customer
- Lunchtime. The best offer of the year is on the screen. {table 🎧📱}
Geeta: My card's fine. They have enough. So why does it turn and turn? {sign ⏳ Loading ...}
Geeta: Maybe it didn't hear me. I'll tap again. {shake geeta}
- No card was declined. Nothing is sold out. And nobody can buy. {dark}
@map c 👥 Customers > a 🛒 Checkout > d 🗄️ Database ; a > e 📧 Email ; h 🏠 Homepage > d
- Look inside. Each order borrows a line to the database. {c>a buy} {a>d my line}
- Then it asks for an email, and waits 30 seconds. It keeps the line. {a>e send} {hot e}
@bars Lines to the database | The shop has = 100 = 100 | +It needs = 225 = 225
- The shop has 100 lines. On a normal day, it needs one. {hot 1}
- But people tap again. And the app tries again, too. {show 2} {hot 2}
- Now even the homepage gets no line. And it doesn't send any email! {sign 🏠 The homepage stops}
@stall
j: So everybody tries harder, and it gets worse!
p: One barber, one chair, and he's at the post office. {table 💈📮}
p: Now my whole street has long hair. {sign 💇💇💇}
@decide Tomorrow, email is slow again | 📧
- Now you. How does the shop stay open?
A* Put the email in a queue = Good choice! The order is done at once. The email goes out a little later.
B Try again, more often = Then a tired service gets even more work. A is better: put the email in a queue.
C Wait only 2 seconds = The shop stays open. But then the order fails, and the card is already charged. A is better: use a queue.
@place | 🛒 Checkout | +📬 Queue | +👷 Worker
- A queue is a waiting line for jobs. Checkout drops a note, and goes on. {show 2} {1>2 note}
- A worker takes the notes, one by one. {show 3} {2>3 note}
@scene home | Geeta, customer
- Same sofa, and email is slow again. {table 🎧📱}
Geeta: Oh! Done already? {sign ✅ Order confirmed} {hop geeta}
- The email comes ten minutes late. {rule A queue turns a stop | into a delay.}
@lesson 💈 | A slow helper can stop you. | Let later work wait in a queue. | First the hair, then the post
r: One slow helper can stop a whole shop.
j: So work that can wait, waits in a queue.
p: My barber has a post box at his door now. And I have a haircut! {hop thing}
- On the page, you calculate the 225 lines yourself.
`);
