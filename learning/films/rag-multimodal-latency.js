LabFilm.kit("rag-multimodal-latency", `
# rag-multimodal-latency | 🛗 | Everybody / into the lift!
@title 🏢 🛗
- Nine o'clock. The whole building wants the same lift. {shake 2}
@stall
r: At nine, 1,400 people started work. All of them asked the AI helper something. {sign 1,400 people at 9}
r: The service said: too busy, come back later. {sign Too busy!}
j: So the program tries again after one second. That's helpful, no?
p: The lift is full. All step out, and all step in again. Together! {table 🛗😅}
@map a 👥 Everyone > s 🤖 AI service
- That's what happened. All programs waited exactly one second. {a>s all at once} {no s}
- Then they all came back in the same moment. {a>s all again} {shake s}
- Old questions and new ones together. The crowd grew. {num 2 | times the requests}
@place | 🚶 6 seconds | 🚶 A bit more | 🚶 Even more
- The service even said how long to wait. Nobody listened.
- So wait that long, and add a small random time. {hop 1}
- Now one comes back, then the next, then the next. {ok 1} {ok 2} {ok 3}
@decide A big night job is still running at nine | 🌙
- Now you. A big job reads thousands of scanned pages on the same service. What do you do?
A Let both run = Then the job takes the places of the people. B is better: a place of its own.
B* Give the job its own place = Good choice! People go first, and the job can't push them out.
C Make people wait = They have customers on the phone. B is better: the job gets its own place.
@compare 👍 You get | 🧾 You pay
- Now the morning rush gets smaller, and not bigger. {left The rush gets smaller}
- But some people wait a few seconds longer. {right Some wait longer}
- And after a few tries, the program must stop and say so. {right A limit on tries} {rule Wait as long as it says, | plus a random bit.}
@lesson 🛗 | Wait as long as the service says. | Add a small random time. | Never all at once
r: When it's too busy, wait as long as the service says.
j: And add a random bit, so we don't all return together.
p: And I take the stairs. Nobody waits there! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
