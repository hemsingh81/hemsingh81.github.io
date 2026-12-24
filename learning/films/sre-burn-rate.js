LabFilm.kit("sre-burn-rate", `
# sre-burn-rate | 🍬 | Sugar for a month, / gone in two days
@title 🫙 📅
- Sugar for a whole month. After two days, the jar is empty. When should somebody shout? {shake 1}
@time 01:40 📱 Message 151 | +03:12 📱 Message 287 | +03:58 📞 A call
- Busy computer. Busy computer. Disk 81 percent full. Busy computer. {shake 1} {sign 🔴🔴🔴🔴🔴🔴}
- Anjali puts the phone face down. Only for an hour. {cool 1} {sign 🔕 Only for an hour}
- At 03:12, message 287 comes. It looks like all the others. {show 2}
- But now one in five payments fails. {hot 2} {sign 1 in 5 payments fails}
- 46 minutes later, somebody finally calls her. {show 3} {2>3 46 min}
@scene office | Anjali, on-call engineer ; Kiran, SRE lead
Anjali: I muted the channel. {look anjali}
Kiran: After 151 useless messages, I'd do the same. {sign 🔔 400 alerts a night}
Anjali: And how many were about customers?
Kiran: Ten. {num 10 | of 400 alerts}
@place 1 | 🫙 The jar | +🐌 Slow | +🔥 Fast
- So don't ask if a computer is busy. Ask how fast the sugar goes. The sugar is what may fail in a month. {hot 1}
- At normal speed, it lasts 30 days. {show 2} {bubble 2 30 days}
- At 14.4 times that speed, it's gone in 50 hours. {show 3} {bubble 3 50 hours}
@map a 🕐 One hour > c 📟 Wake up ; b ⏱️ 5 minutes > c
- Before a phone rings, two clocks must agree. The long one says: it's serious. {a>c serious}
- The short one says: it's still going on. {b>c still on} {hot c}
@decide 3 at night: a busy computer | 🌙
- Now you. A computer is very busy, but everybody can pay. What do you do?
A Wake Anjali = There's nothing to repair. Next time, she won't listen. B is better: look in the morning.
B* Look in the morning = Good choice! Nobody is hurt. A chart is enough, and Anjali can sleep.
C Mute everything = Then the real one is lost too. B is better: look in the morning.
@scene home night | Anjali, on-call engineer
- A month later. The phone rings. One time. {alarm}
Anjali: Payments are failing. And here's what I do first. {sign 📋 Step 1: go back}
- Nine minutes later, everybody can pay again. {alarm off} {sign ✅ 9 minutes}
- She believed the phone, because it rings so rarely. {rule Wake people only when | customers are hurt, and fast.}
@lesson 🫙 | Watch how fast it goes. | Two clocks must agree. | Who ate my sugar?
r: Watch how fast your budget for failures is going.
j: And ask two clocks before you wake somebody.
p: A month of sugar in two days? Now I know my best customer! {hop thing}
- On the page, you calculate why the number is 14.4.
`);
