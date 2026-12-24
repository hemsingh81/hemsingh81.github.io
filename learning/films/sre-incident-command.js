LabFilm.kit("sre-incident-command", `
# sre-incident-command | 🛋️ | Left! No, right! / A sofa on the stairs
@title 🛋️ 😫
- A sofa is stuck on the stairs. Everybody wants to help. And everybody pulls. {shake 1}
@stall
p: My brother says left, my neighbour says right. Do I need more people? {table 🛋️🗣️}
r: I know a company that tried it with 22. {sign 📞 22 people on one call}
@scene office night | Pankaj, operations ; Divya, product ; Vikram, CTO ; Amit, engineer
- It's Friday evening. Card payments are slow, and all of them join the call. {sign Only 84% work}
Pankaj: Stop everything! Go back to the old version! {hop pankaj}
Divya: When will it work again? {hop divya}
Vikram: Amit, what do you see? {hop vikram}
- Amit is looking for the cause. Each question stops him again. {shake amit}
@time 17:52 🚨 Alarm | +18:31 🔎 Cause found | +18:42 📣 First news
- Outside, the shops wait for one sentence. {hot 1}
- At 18:31, Amit finds the cause. Still not a word. {show 2}
- It comes after fifty minutes. {show 3} {1>3 50 minutes}
@place 1 | 🧭 Leader | +🔧 Repair lead | +📣 Speaker | +📝 Writer
- So they gave out four jobs. The leader decides, and repairs nothing. {bubble 1 I decide}
- One leads the repair, and one tells the customers. {show 2} {show 3}
- And one writes everything down. {show 4}
@decide You lead, and you know the system best | 🧭
- Now you. You're the leader, and nobody knows this system better. The cause isn't found. What do you do?
A* Lead, and say what you know = Good choice! Your knowledge helps, and somebody still sees everything.
B Repair it yourself = Then nobody watches the clock and the customers. A is better: keep leading.
C Do both, just this once = That works for a minute. Then one job is forgotten. A is better: keep leading.
@scene office | Vikram, CTO ; Kiran, SRE lead
Vikram: 22 people, and nobody in charge. {sign Monday, looking back}
Vikram: That includes me. I made it worse. {look vikram}
- For a moment, nobody says a word. {look kiran}
Kiran: Next time, one person brings you the news. {sign 📣 News every 15 minutes}
- One person decides. {rule One person decides. | Everybody else has one job.}
@lesson 🛋️ | One leads, and doesn't repair. | News comes by the clock. | Only one says left!
r: One person leads, and keeps their hands off the repair.
j: And the news comes by the clock, even when nothing is new.
p: It worked! The sofa is upstairs. But I live downstairs! {hop thing}
- On the page, you go through the first 15 minutes, minute by minute.
`);
