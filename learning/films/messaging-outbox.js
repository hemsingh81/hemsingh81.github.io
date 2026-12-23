LabFilm.kit("messaging-outbox", `
# messaging-outbox | 💌 | The wedding / without guests
@title 💒 💌
- The hall is booked, and the food is ready. But nobody posted the invitations. Who will come? {hop 2}
@stall
r: A shop had 3,200 orders, saved and confirmed. But nothing was sent to the customers. {sign 3,200 orders, no parcels}
j: Was there an error? Something red on the screen?
r: No error at all. The money people found it four days later. {sign Found four days later}
p: I wrote it in my book, but I forgot to tell the kitchen. {table 📒🤐}
@map a 🛒 Checkout > d 🗄️ Database ; a > m 📨 Broker > w 📦 Warehouse
- Checkout did two things. First it saved the order. {a>d save} {ok d}
- Then it told the broker, the program that carries messages. But the broker was too busy. {a>m tell} {no m}
- So the order was there, and the warehouse never heard of it. {still w} {sign Saved, but not told}
@decide Two steps, and one can fail | 💌
- Now you. Save the order, then send the message. The second step can fail. What do you do?
A Send first, then save = Then the warehouse may send a parcel for an order that doesn't exist. B is better: write both together.
B* Write both in one step = Good choice! The order and the message go into the same database, together.
C Try to send again = The program can stop before it tries again. B is better: write both together.
@map a 🛒 Checkout > d 🗄️ Database > r 🏃 Sender > m 📨 Broker
- So the message gets its own table, next to the orders. It's called an outbox. {a>d both} {hot d}
- Both are saved, or none. There's no half. {sign Both, or none} {ok a}
- A small sender takes the messages from there, and passes them on. {d>r message} {r>m message}
- If the broker sleeps, the message waits in the outbox. {still m} {shake r}
@compare 👍 You get | 🧾 You pay
- No message is forgotten any more. {left Nothing is forgotten}
- But the sender can send twice. So each message needs a fixed number. {right It can come twice} {right A number for each}
- And watch the outbox. It must not grow. {rule Don't write in two places. | Write once, send later.}
@lesson 💌 | Two writes can disagree. | Save the message with the order. | Post the invitations!
r: Two writes in two places can disagree.
j: So I save the message together with the order.
p: And if two invitations come, I eat twice! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
