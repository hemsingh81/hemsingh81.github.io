LabFilm.kit("messaging-outbox", `
# messaging-outbox | 💌 | The wedding / without guests
@title 💒 💌
- The hall is booked, and the cake is ready. But who posted the invitations? {hop 2}
@scene home | Geeta, customer
- Saturday morning, the big spring sale. Geeta taps "Buy". {table 📱}
Geeta: Order confirmed! And a party on my screen! {sign 🎉 Order confirmed!} {hop geeta}
@time Saturday 🎉 A party | +Sunday 🤫 Quiet | +Wednesday 🧾 3,200 orders
- Then it's quiet. No error, no alarm. {show 2} {hot 2}
- Four days later, somebody compares two lists. 3,200 orders are saved, but nobody sent them. {show 3} {hot 3}
@scene office | Meera, CTO ; Amit, engineer
Amit: We saved every order. But we never told the warehouse. {look amit}
- So he turns it round. First tell, then save. On Friday, the saving fails. {sign First tell, then save}
Amit: Now a kettle is on its way, for an order that doesn't exist. {table 🫖📦} {shake amit}
Meera: How do we make this impossible? {look meera}
@stall
p: For my wedding, I wrote the guest list. Then I forgot the post office! {table 📒💌}
r: Two steps. And in between, everything can stop. {sign Two steps, one gap}
@decide Save the order, and tell the others | 💌
- Now you. There are two steps, and each one can fail. What do you do?
A Try the second step again = The program can stop before it tries again. B is better: make it one step.
B* Save order and message together = Good choice! Both go into the same database, in one step.
C Write each failure in a list = If the program stops, nobody writes the list. B is better: make it one step.
@map a 🛒 Checkout > o 📤 Outbox > s 🏃 Sender > w 📦 Warehouse
- The message waits next to the order, in an outbox. Both are saved, or none. {a>o both} {hot o}
- A small sender takes it from there. {o>s message} {s>w message} {ok w}
- Never save here and tell there. {rule Save both in one step. | Send later.}
@scene office | Meera, CTO ; Amit, engineer
- The next sale. And the post is stuck again. {sign 📨 No messages go out}
Meera: Amit, aren't you worried? {look meera}
Amit: They're all in the outbox. They'll go later. {table 🥪} {hop amit}
@lesson 💌 | Saved doesn't mean told. | Save the message with the order. | Post the invitations!
r: Saved doesn't mean told. So keep both together.
j: The sender may send one twice. So each has its number.
p: Two invitations? Then I eat twice! {hop thing}
- On the page, you stop the sender in the worst second, and nothing gets lost.
`);
