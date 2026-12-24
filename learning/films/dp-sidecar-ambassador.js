LabFilm.kit("dp-sidecar-ambassador", `
# dp-sidecar-ambassador | 🛵 | Three trucks / for one pallet
@title 🛵 🧭
- A scooter with two seats. One drives, the other one knows the streets. Who pays for the second seat? {hop 1}
@bars In one year | Orders = 140 = +40% | +Computers = 300 = 3 times
- Seema looks after the money. Orders grew by 40 percent. {hot 1}
- And the bill for the computers? {show 2} {hot 2}
- Three times as much. Seema writes one short mail.
@scene office | Seema, CFO ; Kiran, SRE
Seema: Which of these forty things do we need? {sign 📧 I got forty answers}
Kiran: Most of them do nothing. They sit there, and wait. {table 📦📦📦}
Seema: Then who works around here?
Kiran: Nine services. And each one repeats a failed call in its own way.
Kiran: Last month, one of them called a driver three times. For the same pallet. {sign 🚚🚚🚚 One pallet}
@stall
j: Write it once, properly, and copy it into all nine!
p: In three languages? I'd put the same helper on every scooter. {table 🛵🧭}
@map a 📦 Orders > +b 🧭 Helper > c 🚚 Delivery ; d 🏬 Stock > +e 🧭 Helper > c
- That's a sidecar: a small helper program next to each service. {show b e} {hot b e}
- It repeats calls and keeps the line safe. Every service gets the same one. {a>b send} {b>c safe}
@decide LedgerPro allows 4 sessions | 🏛️
- Now you. LedgerPro, the old money system, allows four sessions. Every copy of your service brings a helper. What comes first?
A Start, and watch it = At month-end, the account is locked at 23:53. B is better: count first.
B* Count the sessions = Good choice! Copies times sessions. The sum must stay at four.
C Two sessions for each helper = Then two copies are already the limit. B is better: count first.
@scene office | Seema, CFO ; Kiran, SRE
Kiran: The forty are eight now. {sign 📦 40 → 8}
Seema: And the other thirty-two?
Kiran: Gone, asleep, or sharing a home. {hop seema}
- But every helper costs something, on every copy. {rule Ask where the code runs, | then count the copies.}
@lesson 🛵 | One helper for every language. | Count every copy of it. | Two on a scooter, not five
r: One helper, the same for every language.
j: And count them, because every copy costs.
p: Two on a scooter is fine. With five, nobody can drive! {hop thing}
- Two of the forty cleaned a table that didn't exist. On the page, you decide who may stay.
`);
