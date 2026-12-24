LabFilm.kit("services-interview-senior", `
# services-interview-senior | ✉️ | The letter / still in my pocket
@title ✉️ 🧥
- You wrote an important letter. A week later, it's still in your coat. {hop 1}
@stall
p: I wrote to my uncle: come to the wedding! And the letter stayed in my pocket. {table ✉️🧥}
j: But you wrote it. Why didn't he come?
r: Written isn't sent. In an interview, I nearly missed that too. {sign Written is not sent}
@scene home night | Geeta, customer
Geeta: The app says: order saved. So where's my dinner? {sign ✅ Order saved}
- She looks out of the window. No rider. {look geeta}
- And no rider will come. Nobody knows about her order. {dark}
@map o 🛒 Orders > d 🗄️ Database ; o > m 📨 Message > r 🛵 Rider
- The service saves the order. {o>d order} {ok d}
- Then it crashes, one moment before it sends the message. {no o} {cut o>m}
@scene office | Anita, Head of Engineering ; Arjun, architect
Anita: How do you repair this? {sign 🎤 A senior question}
Arjun: I'd send the message first, and then save.
Anita: And if it crashes in between? {look anita}
- Then a rider comes for an order that isn't there. {shake arjun}
@decide The order and the message must not split | ✉️
- Now you. The order and the message must stay together. How?
A* Save both in one step = Good choice! Both are saved, or nothing is. A small helper sends the message later.
B Send the message twice = If it crashes before that, nobody sends anything. A is better: save both in one step.
C Ask the guest to order again = Then she may get two dinners, or none. A is better: save both in one step.
@map o 🗄️ Order + message > s 📮 Helper > r 🛵 Rider
- The helper reads the message and sends it. {o>s message} {s>r message}
- It crashes? The message is still there. It tries again. {shake s} {hot o}
- This is called an outbox. {rule Save the message | together with the data.}
@lesson ✉️ | Saved is not sent. | So save both in one step. | Look in your pockets
r: And I name the price: a message can come twice.
j: So the receiver remembers what's already done.
p: My uncle now gets his letters first. Twice, to be safe! {hop thing}
- On the page, Anita closes the post office for 30 minutes.
`);
