LabFilm.kit("sec-threat-modeling", `
# sec-threat-modeling | ⛺ | Ask about the rain / before the tent
@title ⛺ 🌧️
- The tent is up. Now it rains, and water comes in. Who asked about the rain? {shake 1}
@stall
r: VaultPay wanted to pay shops in seconds, not in two days. {sign ⚡ Money in seconds}
r: Five weeks of work, and all tests were green. {sign ✅ Start on Monday}
j: Green is green. So start!
r: Then someone asked: what can go wrong? Nobody had an answer. {sign What can go wrong?}
p: Before I put up my roof, I ask: where does the rain come from? {table ⛺🌧️}
@place +✏️ What is it? | +🌧️ What if? | +🔨 What to do? | +✅ Enough?
- So they took one hour and a whiteboard. First: what are we building? {show 1} {sign One hour, one whiteboard}
- What can go wrong? What do we do about it? And is it enough? {show 2} {show 3} {show 4}
@map a 🏪 Shop > b 💸 Payouts > c 🏦 Partner ; b > d 🔍 Risk check
- They drew how the data moves. Look where it comes in from outside. {a>b pay me} {hot b}
- They found 25 dangers. Four had no protection. {num 25 | dangers, 4 without protection}
- One was here. If the risk check was down, the payment went out unchecked. {hot d} {no d}
@decide The risk check doesn't answer | 🔍
- Now you. A shop wants its money, but the risk check is down. What happens?
A Pay, the customer is waiting = Then nobody is watching, just when you can't see. B is better: hold it.
B* Hold the payment, and wait = Good choice! A late payment can be repaired. Lost money often can't.
C Pay only the small ones = Many small ones are a big one. B is better: hold it until the check is back.
@compare ✏️ One hour before | 🧾 It costs
- The start moved by four days. But a drawing is cheap to change. {left Cheap to change} {right Four days later}
- And each danger needs an owner and a date, or it's forgotten. {right An owner and a date}
- Ask what can go wrong, before you build. {rule Ask what can go wrong, | before you build.}
@lesson ⛺ | Draw it. Ask what can go wrong. | Every danger gets an owner. | First the rain, then the tent
r: Draw it, and ask what can go wrong.
j: And every danger gets an owner and a date.
p: And a tea stall gets a good roof. Look, it's raining! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
