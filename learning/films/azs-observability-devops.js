LabFilm.kit("azs-observability-devops", `
# azs-observability-devops | 🧵 | One thread / for all the beads
@title 📿 🧵
- Many beads, and no thread. Can you make a necklace from that? {hop 2}
@stall
r: It's a late Thursday evening. The shop's checkout takes 6 seconds. {sign 🐢 Checkout: 6 seconds}
r: Which service is slow? Four people answered, with four different names. {sign 4 people, 4 answers}
j: Then we need more logs. Let's write down everything!
p: If my beads lie on the floor, do more beads help me? {table 📿}
@map a 🛒 Checkout > b 💳 Payment ; a > c 📦 Stock ; a > d 📨 Messages
- One order goes through many services. {a>b order} {a>c order}
- Each service writes its own log, its own diary. {hot b c d}
- But no diary says which order it was. So nobody could put them together. {cool b c d} {shake b c d}
- The team searched for 4 hours, and then found it by guessing. {num 4 hours | and then a guess}
@place | 🏷️ One ID | +📒 All the logs | +🔎 One picture
- The answer is one ID for each request. It's the thread. {hot 1}
- Every service writes the same ID into its log. {show 2} {1>2 ID}
- Now you see the whole way of one order, and where it waited. {show 3} {2>3 way}
- You need this before the trouble, not after. {rule One request, one ID, | in every log.}
@decide Next week is the big sale | 🧵
- Now you. The logs can't be put together, and a big sale is coming. What do you do?
A Switch on every log = At HorizonCloud, the bill became many times bigger, and the thread was still missing. B is better: one ID.
B* One ID through all services = Good choice! Then one look shows which step is slow. Application Insights can do that for you.
C Wait, and search on the day = Then you guess again, while customers wait. B is better: prepare the ID now.
@compare ✅ You gain | 🧾 You pay
- With the thread, you find the slow step quickly. {left The slow step}
- But every log costs money. So choose what you keep, and for how long. {right Logs cost money} {right Choose what to keep}
@lesson 🧵 | One ID follows each request. | Collect before the trouble comes. | First the thread, then the beads
r: One ID must follow each request.
j: And I set it up before the trouble comes.
p: Not more beads, Jyotsna. A thread! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
