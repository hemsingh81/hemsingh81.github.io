LabFilm.kit("messaging-story", `
# messaging-story | 🔔 | The school bell / waits for nobody
@title 🔔 🏫
- A school bell rings once. It doesn't ask each child: did you hear me? {hop 1}
@scene office | Meera, CTO ; Amit, engineer ; Kavita, architect
- Wednesday, 11:52. Three people, one desk, and a number that runs. {num 40 | orders a minute}
Amit: That's a record! {clear} {hop amit}
Meera: Pizza for everybody! {table 🍕💻}
- Kavita started on Monday. She's the messaging architect.
Amit: And we have no messaging! {sign ✉️ Messages sent: 0}
- Everybody laughs. Kavita too. {look kavita}
@time 11:52 🎉 Record | +12:09 📧 Slow email | +12:14 🛑 Shop stops
- Then the email service gets tired. Suddenly it needs thirty seconds. {show 2} {hot 2}
- And at 12:14, nobody can buy. {show 3} {hot 3}
@scene office | Meera, CTO ; Amit, engineer ; Kavita, architect
- Nobody touches the pizza. {table 🍕💻} {dark}
Meera: It's only a thank-you email. Why does the whole shop wait for it?
Meera: Kavita, this is your job now, isn't it? {dark off} {look kavita}
@stall
p: My son's school has a bell. It rings, and the teacher goes on. {table 🔔🏫}
j: And the child who didn't hear it?
r: Good question. In a shop, a broker keeps the message for later. {sign Broker: keeps and passes on}
@decide Email and points need every order | 📣
- Now you. How do they hear about a new order?
A Call each one, and wait = Then one slow helper stops the shop again. B is better: tell it once, and go on.
B* Tell it once, and go on = Good choice! The customer is done, and the others work when they can.
C First buy the fastest broker = Speed isn't the problem yet. B is better: stop waiting first, then choose a product.
@scene office night | Meera, CTO ; Amit, engineer ; Kavita, architect
- Four years later, 40 services listen. It's Black Friday. {num 100,000 | events a second}
Meera: Kavita, how many messages did we send? {clear} {look meera}
Kavita: Today? Or since the pizza? {hop kavita}
- It all grew from one idea. {rule Tell it once, | and don't wait.}
@lesson 🔔 | Need the answer now? Then ask. | For the rest: tell, don't wait. | The bell waits for nobody
r: Ask, when you need the answer now.
j: For the rest, tell it and go on.
p: My son only hears the last bell. But that one, from far away! {hop thing}
- On the page, a map shows every bad day between the two numbers.
`);
