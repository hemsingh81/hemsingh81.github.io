LabFilm.kit("messaging-why", `
# messaging-why | 💈 | The barber / went to the post office
@title 💈 📮
- A barber cuts hair well. But after each customer, he walks to the post office. Who waits? {hop 1}
@stall
r: In our shop, the email service got slow. Then nobody could buy anything. {sign Slow email, closed shop}
j: But email isn't important! How can it stop the whole shop?
r: It took 30 seconds, not 300 milliseconds. And each order waited for it. {sign 30 seconds for each order}
p: One slow customer on my only chair, and nobody else can sit. {table 🪑😴}
@map c 👥 Customers > a 🛒 Checkout > d 🗄️ Database ; a > e 📧 Email
- Each order borrows a line to the database. There are only 100. {c>a buy} {a>d line}
- Then it calls the email service, and waits. It keeps the line. {a>e send} {shake e}
- Soon all lines are taken. {num 100 | lines, and all are busy} {hot d}
- Now even the homepage stops. The shop was down for 46 minutes. {no a} {sign Down for 46 minutes}
@decide The email service is slow again | 📧
- Now you. How do you keep the shop open, when email is slow?
A Try again, more often = More tries bring more work to a tired service. C is better: put the email in a queue.
B Wait only 5 seconds = It fails faster, but the order still fails with it. C is better: put it in a queue.
C* Put the email in a queue = Good choice! The order is done at once. The email goes out a bit later.
@map a 🛒 Checkout > q 📬 Queue > w 👷 Worker > e 📧 Email
- A queue is a waiting line for jobs. Checkout drops a note, and goes on. {a>q note} {ok a}
- A worker takes the notes, one after the other. {q>w note} {w>e send}
- If email sleeps, the notes wait. Nobody loses an order. {still e} {hot q}
@compare 👍 You get | 🧾 You pay
- Trouble becomes a delay. The shop stays open. {left The shop stays open}
- But a queue can get full, so watch it. {right It can get full}
- And payment? The customer waits for that. So keep it direct. {rule Don't wait for things | the customer doesn't wait for.}
@lesson 💈 | A slow helper can stop you. | Put later work in a queue. | Cut hair, post later
r: A slow helper is worse than a dead one.
j: So work that can wait goes into a queue.
p: And the barber stays with my hair! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
