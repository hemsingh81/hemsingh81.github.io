LabFilm.kit("why-monitor", `
# why-monitor | 🍕 | How was the dinner? / The oven feels great!
@title 🍕 🔥
- How was the dinner? And the cook says: thank you, the oven feels great! {hop 2}
@stall
p: My pot is hot, my stove is fine. So is it a good day? {table 🫖🔥}
j: Gopal, look at your guests. Nobody has any tea! {sign 🪑 And no tea}
@scene control | Suresh, on call ; Rohan, developer ; Kavita, architect
- A message comes from support. The shop is slow. Nothing else. {sign 🐌 The shop is slow}
Suresh: But the servers work at 35 percent. They're bored! {sign 😴 35%}
Rohan: Then we need more servers.
Kavita: More bored servers? {look kavita}
@bars One request takes | The average = 0.4 = 0.4 s | +The slowest = 6 = 6 s
- Kavita looks at the average. Less than half a second. That's fine. {hot 1}
- Then at the slowest five in a hundred. Six seconds! And it's the checkout. {show 2} {hot 2}
@time 14:05 🚀 Release | +16:20 📞 Support | +Never 🔕 Alarm
- At 14:05, a small change went out. {hot 1}
- Two hours later, customers complained. {show 2}
- And the 200 alarms? They said nothing. {show 3} {no 3}
@decide One alarm may wake Suresh tonight | ⏰
- Now you. Which one is worth his sleep?
A* Far fewer orders than normal = Good choice! People want to buy, and they can't. This alarm hears them.
B A very busy server = Maybe it's just a good day. A chat message tomorrow is enough. A is better: watch the orders.
C Every small warning = Soon, nobody listens any more. A is better: watch the orders.
@scene control | Suresh, on call ; Kavita, architect
- The next release. Only 10% of the customers get it first. {sign 🐤 10% first}
Suresh: Their checkout is slower. I'm taking it back. {alarm}
- A few seconds, and it's over. {alarm off} {sign ↩️ Back to the old one}
Kavita: And nobody had to call us. {look kavita}
- That's the choice. {rule Watch the customer, | not the machine.}
@lesson 🍕 | Wake up for customers' pain. | Don't trust the average. | Don't ask the oven. Ask me!
r: Wake people when customers suffer. A busy server can wait.
j: And don't trust the average. Look at the slowest ones.
p: Don't ask the oven how the pizza was. Ask me! I'm hungry! {hop thing}
- On the page, you find out what the bored servers were waiting for.
`);
