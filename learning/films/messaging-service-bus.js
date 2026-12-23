LabFilm.kit("messaging-service-bus", `
# messaging-service-bus | 📕 | The library book / with two readers
@title 📕 ⏰
- You borrow a library book, and read very slowly. One day, somebody else has it too. How? {hop 2}
@stall
r: A customer, Ishita, got the same invoice four times. {sign 1 order, 4 invoices}
j: So the shop sent four messages. Somebody clicked too often!
r: No. There was only one message, in Azure Service Bus. {sign Only one message!}
p: I lend my umbrella for an hour. After that, I lend it again. {table ☂️⏰}
@map q 📬 Queue > a 👷 Worker 1 ; q > b 👷 Worker 2
- A worker doesn't own the message. He only borrows it. {q>a borrow} {hot a}
- The loan is called a lock. Here it was 60 seconds. {sign A loan of 60 seconds}
- But the worker took 200 messages at once, and each invoice was slow. {num 200 | messages in one hand} {shake a}
- The time was over. So the queue gave the same message to another worker. {clear} {q>b borrow}
- Both made an invoice. Nothing was broken, and no error came. {ok a} {ok b}
@decide The work takes longer than the loan | ⏰
- Now you. An invoice sometimes needs more time than the lock gives. What do you do?
A Delete the message first = If the worker then crashes, the invoice is lost. C is better: make the loan longer.
B Add more workers = The loan still ends too early, and more copies go out. C is better: renew it.
C* Renew the loan while working = Good choice! The worker says: I'm still reading. So nobody else gets it.
@place | 📥 Take few | +⏰ Renew the loan | +✅ Say done
- Take only a few messages. The clock runs for each one. {hot 1}
- For slow work, renew the lock. {show 2}
- At the end, say done. Only then is the message deleted. {show 3}
@compare 👍 It's good | 🧾 Take care
- The loan has a good side. If a worker crashes, the message comes back. {left Nothing gets lost}
- But then it can come twice. So check the order number first. {right It can come twice} {right Check the number}
- Remember what you really have in your hand. {rule You don't own the message, | you only borrow it.}
@lesson 📕 | A lock is a loan with an end. | Renew it, and say when you're done. | Bring the book back
r: A lock is a loan, and it ends.
j: So I renew it, and I say when I'm done.
p: And who has my umbrella now? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
