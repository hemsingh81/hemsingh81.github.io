LabFilm.kit("why-messaging", `
# why-messaging | 👞 | He waits without shoes / until the glue is dry
@title 👞 ⏳
- He brings his shoes for repair. Then he stands there in his socks, and waits. {hop 1}
@scene home night | Geeta, customer
- Friday evening, the big festival sale. {sign 🛒 Pay now}
Geeta: I've paid. And now it turns, and turns. {sign ⏳ Please wait ...}
Geeta: An error? But my money is gone! {sign ❌ Something went wrong}
Geeta: Then I'll order again. {look geeta}
@map o 🛒 Order > p 💳 Payment > s 🍚 Stock > k 🧺 Packing > t 🕐 Time slot > i 🧾 Invoice > m 💬 Message
- The shop calls six helpers, one after the other. {o>p} {ok p}
- And one of them needs 31 seconds. The page gives up. {no i} {num 31 | seconds for one invoice}
@stall
p: My shoemaker gives me a number, and I go home! {table 👞🎫}
r: And your shoes wait on his shelf, until he has time.
@decide Nobody waits for an invoice | 🧾
- Now you. The sale goes on. How does the invoice get written?
A Let the page wait longer = Then she stands there in her socks even longer. B is better: put the job into a queue.
B* Put the job into a queue = Good choice! A queue is a shelf for work. She gets her order now, and the invoice a little later.
C Call all six at once = That's faster. But if one is down, who calls it again? B is better: the job waits in a queue.
@map o 🛒 Order > q 📨 Service Bus > w 🧾 Invoice
- Service Bus keeps each job safe. {o>q job}
- The invoice service is down? Then the jobs wait, and she sees no error. {no w} {sign 📨📨📨 They wait}
@scene office | Rohan, junior ; Kavita, architect
Rohan: Why not a simple table in our database? {sign 🗄️ Why not a table?}
Kavita: For a few jobs, it's good. In a sale, every worker asks it again and again. {look kavita}
Rohan: And the price of the queue? {look rohan}
Kavita: A job can come twice. So we give it a number, and check. {sign 🔢 Did we have this one?}
- One question is enough. {rule Who must wait for the answer? | Nobody? Then a queue.}
@lesson 👞 | Wait only for what you need now. | The rest goes into a queue. | Take a number, go home
r: The customer waits only for what she needs now.
j: The rest goes into a queue. And a job may come twice.
p: And I walk home. In my other shoes! {hop thing}
- On the page, 700,000 messages wait, and you calculate how long.
`);
