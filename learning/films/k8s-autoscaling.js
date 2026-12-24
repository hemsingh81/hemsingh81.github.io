LabFilm.kit("k8s-autoscaling", `
# k8s-autoscaling | 🚌 | All the drivers are here, / but no bus
@title 🙋 🙋 🙋 🚌
- The street is full of people. The drivers are here, in clean shirts. But where's the bus? {shake 4}
@scene control night | Ritu, platform lead ; Kiran, on-call lead
- Friday evening. In five minutes, a big sale starts. {sign ⏳ 18:55}
- 1.4 million phones will ring. And Ritu's coffee is cold. {table ☕📱}
Ritu: Everybody says that it grows by itself. Nobody's told me how fast. {look ritu}
- Nobody answers. {dark}
@time 19:00 📣 Sale | +19:01 🙋 Copies | +19:05 🖥️ Machines | +19:09 🕊️ Calm
- Then 4,000 requests come every second. {hot 1}
- After one minute, the system starts more copies of the app. {show 2}
- But every machine is full. The new copies stand outside. {no 2}
- The new machines come at 19:05. {show 3}
- At 19:09, it's calm. Most customers have gone. {show 4}
@stall
j: But the copies were quick!
p: My nephew drives a bus. On the feast day, he came at once. The bus came after lunch! {table 🙋🚌}
@map a 📈 Requests > b 👥 Copies ; b > c 🖥️ Full ; b > +d 🪑 Free seats
- So Ritu's team keeps some seats warm, with copies that only sleep. {no c} {show d}
- When real work comes, the sleepers stand up at once. {a>b more} {b>d sit down}
- And behind them, the next machine is starting. {rule Copies need seconds, | machines need minutes.}
@decide The next sale starts at 19:00 | 🛒
- Now you. This time, you know the hour. What do you do?
A Wait, it grows by itself = It does, but minutes too late. C is better: make room before the sale.
B Copies without a limit = Then they all run to one database, and it stops. C is better: make room early.
C* Make free room at 18:00 = Good choice! The first customers find a warm seat.
@scene control night | Ritu, platform lead ; Kiran, on-call lead
Kiran: The next sale. So, how fast are we?
Ritu: 45 seconds. We've measured it. {num 45 | seconds until new copies work}
Kiran: And if twice as many people come? {clear} {look kiran}
Ritu: Then they wait again. So we test every month.
@lesson 🚌 | Copies need seconds. | Machines need minutes. | The bus comes before the feast
r: Copies need seconds. Machines need minutes.
j: So make room before the people come.
p: My nephew sleeps in the bus now, the night before! {hop thing}
- On the page, you follow the first two minutes of the next sale, step by step.
`);
