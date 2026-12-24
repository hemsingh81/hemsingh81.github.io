LabFilm.kit("dp-ops-security", `
# dp-ops-security | 🛎️ | The right password, / the wrong person
@title 🛎️ 🔑
- The front desk knows every name. But does it know who has left? {shake 2}
@scene office night | Divya, head of product ; Amit, lead developer ; Vikram, CTO
- It's late. The report of the security testers has six points. {sign 📄 Six findings}
Divya: Somebody signed in. The password was right. {sign 🔑 Correct}
Amit: So what's the problem?
Divya: That person doesn't work there any more. {alarm} {look divya}
Vikram: How many more of them do we have? {alarm off} {num 37 | accounts of people who left}
@stall
j: Then everybody gets a longer password!
p: The desk knows my name. But who tells the desk that I've left? Only my boss. {table 🏢🛎️}
@map d 🌍 Internet > +b 🛎️ Gatekeeper > c 📦 Orders ; a 🏢 Their office > b
- So the customer's own office says who still works there. {show b} {a>b passport}
- The gatekeeper looks at every request. It has no keys. {d>b request} {hot b}
- And the program inside looks again. {b>c checked} {ok c}
@place | 📄 New file | +🔍 Waiting room | +✅ In use
- One file said: I'm a price list. It was a test virus. {hot 1} {shake 1}
- Now every file waits in a locked room. That's called quarantine. {cool 1} {show 2}
- Only checked files come out. {show 3}
@decide Today, the file check is down | 🔍
- Now you. New files are waiting, and customers are asking. What do you do?
A Let them in, just today = One bad file is enough. C is better: they wait.
B Only files of known customers = They can send a bad file without knowing it. C is better: they wait.
C* Keep them locked = Good choice! It's slow for a day. But nothing unchecked gets out.
@scene office | Divya, head of product ; Vikram, CTO
Vikram: And if the auditor asks again who still works there? {sign ❓ Who still works there?}
Divya: Then I say: ask your own office. They know it first! {hop divya}
- Nobody has to remember it here. {rule Check at the gate, | and again inside.}
@lesson 🛎️ | Let their office say who they are. | Check at the gate, and inside. | No keys at the desk
r: Let the customer's office say who still works there.
j: And check at the gate, and again inside.
p: The desk may know my name. But it doesn't get my keys! {hop thing}
- On the page, the new guard stops an honest timber seller. Guess why.
`);
