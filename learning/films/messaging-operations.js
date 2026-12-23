LabFilm.kit("messaging-operations", `
# messaging-operations | 🛁 | The full bath / and the small bucket
@title 🛁 🪣
- A big bath is full, but the water runs out. A small bucket fills, drop by drop. Which one worries you? {hop 1}
@stall
r: On our biggest sales night, 2.1 million messages were waiting. {sign 2.1 million are waiting}
j: Oh no! Wake up everybody!
r: We looked at it, and drank some water. It was fine. {sign It was fine}
p: My line is long at five. But is it getting longer, or shorter? {table 🧍🧍🧍}
@place | 🛁 Stock list | 🪣 Payments
- Here are two queues. The stock list had 2.1 million messages. {hot 1} {num 2.1 million | but falling}
- But they went down fast. In four minutes, all would be done. {ok 1} {sign Empty in 4 minutes}
- Payments had only 6,000, so nobody looked there. {cool 1} {hot 2} {num 6,000 | but rising}
- And that one was growing. First 9 minutes to empty it, then 11, then 14. {shake 2} {sign 9, 11, 14 minutes}
@decide You set an alarm for a queue | 🔔
- Now you. The alarm may wake somebody at night. When should it ring?
A When many messages wait = It rings at every busy hour. Soon nobody listens. B is better: ring when it won't get empty.
B* When it takes longer to empty = Good choice! It rings when we're really falling behind.
C When the program stops = It can run and still be too slow. B is better: look at the time to empty.
@map q 📬 Queue > w 👷 Worker > r 📦 Parcel ; w > s 🧳 Side queue
- One more trouble was hidden. The worker was running, all green. {q>w message} {ok w}
- But failed messages went to a side queue. For three weeks, nobody saw it. {w>s failed} {hot s}
- There were 12,000. A customer had to tell us. {num 12,000 | nobody saw them} {no r}
@compare 👀 Look at | 🙈 Not enough
- So look at the time to empty. The number alone isn't enough. {left Time to empty} {right How many wait}
- And look at the result. Did the parcel really go? Green isn't enough. {left Did it arrive?} {right The light is green}
- The price is work on quiet days: alarms, and clear steps for each one. {rule Don't ask how many. | Ask if it's getting better.}
@lesson 🛁 | Big and falling is fine. | Small and rising is a problem. | Watch the water move
r: A big number that falls is fine.
j: A small number that rises is a problem.
p: So first turn off the tap, then take a bath! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
