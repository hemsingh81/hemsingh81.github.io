LabFilm.kit("sec-threat-modeling", `
# sec-threat-modeling | ⛺ | Ask about the rain / before the tent
@title ⛺ 🌧️ ❓
- The tent is up, and it looks great. Then it starts to rain. {shake 1}
@scene office night | Sanjay, head of security ; Anjali, API team lead ; Arjun, security architect
- Thursday evening. On Monday, merchants get their money in seconds. {sign ✅ 11 green ticks}
Sanjay: One question. Where is the threat model? {look sanjay}
- That's a plan of what can go wrong, and what you do about it. {sign What can go wrong?}
Anjali: We don't have one. We'll do it after the launch.
- It gets very quiet. {dark}
Arjun: Give me one hour. Tomorrow at nine. {dark off} {sign One hour}
@time 09:05 ✏️ Draw it | +09:20 🌧️ What if? | +09:52 👤 Who fixes it?
- Friday. First they draw how the money moves. {hot 1}
- Then they stop at every arrow. What can go wrong here? {show 2} {hot 2}
- And each danger gets an owner. {show 3} {sign 25 dangers in one hour}
@map a 🏪 Merchant > b 🪙 Payout > c 🏦 Bank ; b > d 🔍 Risk check
- Look here. The risk check looks for fraud. {b>d okay?} {hot d}
- And when it's down? Then the money goes out unchecked. {cut b>d} {b>c 🪙}
- Four dangers like this had no protection at all. {num 4 | dangers without protection}
@decide The risk check doesn't answer | 🔍
- Now you. A merchant wants the money, but the risk check is down. What happens?
A* Hold the payment, and wait = Good choice! A late payment can be repaired. Lost money often can't.
B Pay, the merchant is waiting = Then nobody is watching, just when you can't see. A is better: hold it.
C Pay only the small ones = Many small ones are a big one. A is better: hold it.
@scene office | Rajesh, CEO ; Sanjay, head of security
Rajesh: Four days later? I've promised a demo on Wednesday! {shake rajesh}
Sanjay: Show it on Friday. With the money still there. {sign Demo on Friday}
- They show it on Friday, and it goes well. {rule Ask what can go wrong, | before you build.}
@lesson ⛺ | Draw it. Ask what can go wrong. | Every danger gets an owner. | First the rain, then the tent
r: Draw it, and ask what can go wrong.
j: And every danger gets an owner and a date.
p: I like rain. Everybody comes under my roof, and buys tea! {hop thing}
- All 25 dangers are on the page. Which one would you have missed?
`);
