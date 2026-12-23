LabFilm.kit("services-interview-senior", `
# services-interview-senior | ✉️ | The letter / still in my pocket
@title ✉️ 🧥
- You wrote an important letter. But it's still in your coat. Who knows about it? {hop 1}
@stall
r: A senior question. A service saves an order, then it tells the others. {sign Save, then send}
r: Between the two, it crashes. What happens now? {sign 💥 Crash in the middle}
j: The order is saved. So everything is fine!
p: The invitation for my uncle stayed in my pocket. We had a wedding, without him. {table ✉️🧥}
@map o 🛒 Orders > d 🗄️ Database ; o > m 📨 Messages > r 🛵 Rider
- First, the service saves the order in the database. {o>d order} {ok d}
- Then it crashes, before it sends the message. {no o} {cut o>m}
- So the order is there, but no rider hears about it. {shake r} {sign An order nobody knows}
- Send first, then save? Then riders may come for an order that isn't there. {sign Or a message without an order}
@map o 🛒 Orders > d 🗄️ Order ; o > n 📝 Note > s 📮 Sender > r 🛵 Rider
- Here's the trick. Save the order and a note, together in one step. {o>d order} {o>n note}
- Both are saved, or nothing is. {ok d n}
- A small helper reads the note, and sends the message. {n>s note} {s>r message}
- If the helper crashes, the note is still there. It tries again. {shake s} {hot n}
- This pattern is called the outbox. {rule Save the message | together with the data.}
@decide The helper sends one message twice | 📨
- Now you. After a crash, the same message may come twice. What does the receiver do?
A Do the work twice = Then two riders come for one order. C is better: remember what's done.
B Throw all messages away = Then the first one is lost too. C is better: remember what's done.
C* Remember what's already done = Good choice! It keeps a list of finished messages, and skips the second one.
@compare 🎁 It gives | 🧾 It costs
- A senior answer always names the price.
- No message gets lost, even after a crash. {left No lost message} {left Safe after a crash}
- But you must watch the helper, and messages come a little later. {right A helper to watch} {right A short delay}
@lesson ✉️ | Saving and sending can split. | So save both in one step. | Look in your pockets
r: Saving and sending are two steps, and one can fail.
j: So save the order and the message together.
p: And my uncle now gets his letters first! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
