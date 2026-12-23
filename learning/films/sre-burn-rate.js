LabFilm.kit("sre-burn-rate", `
# sre-burn-rate | 🍬 | Sugar for a month, / gone in two days
@title 🍬 📅
- You buy sugar for a whole month. After two days, the jar is empty. When should somebody shout? {shake 1}
@stall
r: At PulsePay, the person on duty got 400 alerts a night. {sign 🔔 400 alerts a night}
r: So she muted the channel. Number 287 was the real one. {sign 🔕 Number 287 was real}
j: Then send fewer alerts. Only when a computer is very busy!
p: I'm busy all day, and my customers are happy. Why wake me? {table 😀🥤}
r: Right. First ask: are the customers hurt?
@place 🫙 Allowed | 🐌 Slow | 🔥 Fast
- No system is perfect. So you agree how much may fail in a month. That's the sugar jar. {hot 1}
- If you use it slowly, it lasts for 30 days. {cool 1} {bubble 2 30 days}
- If you use it 14.4 times faster, it's empty in 50 hours. {bubble 3 50 hours} {shake 3}
- This speed is called the burn rate. {sign Burn rate: how fast it goes}
@map a 🕐 One hour > c 📟 Wake up ; b ⏱️ 5 minutes > c
- Before the phone rings, two clocks must agree. The long one says: it's serious. {a>c serious}
- The short one says: it's still happening. Only then, wake somebody. {b>c still on} {hot c}
@decide 3 at night: a computer is very busy | 🌙
- Now you. A computer is very busy, but all customers can pay. What do you do?
A Wake somebody = There's nothing to repair, and next time she won't listen. C is better: look in the morning.
B Mute all alerts = Then the real one is lost too. C is better: let her sleep, and look in the morning.
C* Look at it in the morning = Good choice! Nobody is hurt. A chart or a task is enough.
@compare 📟 Wake somebody | 📋 Make a task
- Fast loss wakes a person. A small leak becomes a task for the day. {left Sugar goes fast} {right Sugar goes slowly}
- The price: someone must check the alerts every week. {right Check alerts weekly}
- Wake people only when customers are hurt, and fast. {rule Wake people only when | customers are hurt, and fast.}
@lesson 🍬 | Watch how fast it goes. | Two clocks must agree. | Who ate my sugar?
r: Watch how fast your allowed failure is used up.
j: And ask two clocks before you wake anybody.
p: Two days for a month of sugar? Now I know who my best customer is! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
