LabFilm.kit("messaging-service-bus", `
# messaging-service-bus | 📕 | The library book / with two readers
@title 📕 ⏰
- You're a slow reader. One evening, your library book lies on your neighbour's sofa. How? {hop 1}
@scene control | Amit, Checkout lead ; Anjali, payments lead
- 09:14, and the big sale is running. {sign 📈 09:14}
Amit: People get the same invoice two, three, four times! {look amit}
- Geeta, a loyal customer, has four. She writes back one word. {sign ✉️ "Really?"}
- For a full minute, nobody types anything. {dark}
Anjali: Do they pay four times, too? {dark off} {look anjali}
- No. The payments were protected. The invoices weren't. {sign Paid once, 4 invoices}
@stall
j: So the shop sent four messages?
r: Only one. The workers don't own it. They borrow it. {sign Only one message}
p: I lend my umbrella for an hour. Then I lend it again. {table ☂️⏰}
@bars Seconds | The loan = 60 = 60 | +The last in line = 625 = 625
- Here, the loan was 60 seconds. {hot 1}
- But each worker took 200 messages at once. The last one waited 625 seconds. {show 2} {hot 2}
@map q 📬 Queue > a 👷 Worker 1 ; q > b 👷 Worker 2
- The time was over. So the queue lent the same message again. {q>b again} {hot b}
- And the first worker? It still had its copy, and it sent the invoice, too. {ok a b} {sign 2 invoices, no error}
@decide The work takes longer than the loan | ⏰
- Now you. On a slow day, one invoice needs more time. What do you do?
A* Renew the loan while working = Good choice! The worker says: I'm still busy. So nobody else gets the message.
B Add more workers = The loan still ends too early, and more copies go out. A is better: renew it.
C Say "done" before the work = If the worker then stops, the invoice is lost. A is better: renew it.
@scene control | Amit, Checkout lead ; Anjali, payments lead
- After that, no worker takes 200 messages any more. {sign 1 order, 1 invoice}
Anjali: And if a worker stops in the middle? {look anjali}
Amit: Then the loan ends, and another one does the job. {hop amit}
- That's why there is a clock. {rule You don't own the message, | you only borrow it.}
@lesson 📕 | A lock is a loan with an end. | Take little, and renew in time. | Bring the book back
r: The loan is called a lock. And it ends.
j: So I take little, and I renew in time.
p: And who has my umbrella now? {hop thing}
- On the page, you calculate how long your last message waits.
`);
