LabFilm.kit("rag-multimodal-latency", `
# rag-multimodal-latency | 🛗 | Everybody / into the lift!
@title 🏢 🛗
- Nine o'clock. The whole building wants the same lift. {shake 2}
@scene control | Manoj, platform lead ; Pankaj, support operations
- Monday, two minutes to nine. All lights are green. {sign 🟢 08:58}
- Then 1,400 people start work, and ask the AI helper something. {alarm} {sign 🔴 09:00}
Pankaj: Nobody gets an answer, and customers are on the phone. Is it us? {look pankaj}
- Manoj writes "yes". Then he deletes it. He doesn't know. {look manoj}
@bars Requests in one second | Before = 30 = 30 | +At nine = 410 = 410
- Before nine: 30 requests in a second. {hot 1}
- And now. {show 2} {hot 2}
@map a 👥 Everyone > s 🤖 AI service
- The service says: too busy. So all programs wait, exactly one second. {a>s all at once} {no s}
- Then they come back. All of them, in the same moment. {a>s all again} {shake s}
@stall
p: The lift is full. All step out, and all step in again. Together! {table 🛗😅}
r: The service even said how long to wait. Nobody listened. {sign Wait 6 seconds}
@place | 🚶 6 seconds | 🚶 A bit more | 🚶 Even more
- So wait as long as it says, plus a small random time. {hop 1}
- One comes back, then the next, then the next. {ok 1} {ok 2} {ok 3}
@decide A big night job still runs at nine | 🌙
- Now you. A big job reads scanned pages on the same service. It should be finished, but it isn't. What do you do?
A* Give the job its own place = Good choice! Now the job and the people can't push each other out.
B Let both run = Then the job takes the places of the people. A is better: a place of its own.
C Let the people wait = They have customers on the phone. A is better: the job gets its own place.
@scene control | Manoj, platform lead ; Pankaj, support operations
- Another Monday. {sign 🕘 09:00}
Pankaj: It was a bit slow, for one minute. {hop pankaj}
Manoj: One minute, and not 40. {rule Wait as long as it says, | plus a random bit.}
@lesson 🛗 | Wait as long as the service says. | Add a small random time. | Never all at once
r: When it's too busy, wait as long as the service says.
j: And add a random bit, so we don't come back together.
p: And I take the stairs. Nobody waits there! {hop thing}
- On the page, a bill waits too. It's three times as high, and nobody knows why.
`);
