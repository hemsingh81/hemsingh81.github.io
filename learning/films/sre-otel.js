LabFilm.kit("sre-otel", `
# sre-otel | 📹 | The camera was full / before the wedding
@title 📹 💒
- The uncle films the car park, the chairs, the shoes. Then the bride comes. Camera full! {shake 1}
@scene home night | Anjali, on-call engineer
- Three in the morning. Some card payments fail. Anjali opens the page with the traces. {table 💻}
Anjali: The newest line is from 22:41. I load it again. {sign 🖥️ 22:41}
- Still 22:41. {dark}
Anjali: But we keep every trace now. Why do I see less? {dark off}
@bars Data in one day | Week 1 = 1 = normal | +Week 3 = 4.6 = x 4.6
- A trace is the trail of one request. In week one, they kept some. {hot 1}
- Then they kept all of them. {show 2} {hot 2}
- The store has a daily limit. At 22:41, it was full. {sign ⛔ Full at 22:41}
@stall
r: So they paid four times more, to see less. {sign 🧾 Four times more}
p: Like my uncle! Two hours of chairs, and no bride. {table 📹🪑}
@map a 📱 Apps > b 📮 Collector > c 🗄️ Store
- Now there's a helper in the middle, the Collector. All trails go there first. {a>b trails} {hot b}
@decide A new request comes in | 🎬
- Now you. You can't keep all the trails. When do you choose?
A* When it's finished = Good choice! Now you know if it failed or was slow.
B When it starts = You can't know yet if it will fail. A is better: choose at the end.
C When the store is full = Then you're blind again. A is better: choose at the end.
@place ❌ Failed | 🐌 Slow | 😀 Healthy
- Failed ones? Keep them all. {bubble 1 All}
- Slow ones? Keep them all, too. {bubble 2 All}
- Healthy? Keep 1 in 100. {bubble 3 1 in 100}
- That's about 3% of the data. {num 3% | of the data, every error}
@scene home night | Anjali, on-call engineer ; Seema, cost analyst
Anjali: A failed payment. And here's its whole trail! {sign 🧵 Found}
Seema: And no hard limit at night. I get a warning instead.
Anjali: Most healthy trails are gone. We only count them. {rule Count everything. | Keep what's unusual.}
@lesson 📹 | Choose at the end. | Keep errors and slow ones. | Save room for the bride!
r: Choose at the end, when you know what happened.
j: Keep the errors, the slow ones, and a few normal ones.
p: And tell my uncle: the chairs didn't get married! {hop thing}
- On the page, you calculate what's left of 40 million trails a day.
`);
