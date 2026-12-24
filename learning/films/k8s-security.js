LabFilm.kit("k8s-security", `
# k8s-security | 🚢 | One hole, / one wet room
@title 🚢 🕳️
- Two ships get the same small hole. Only one of them comes home. {shake 1}
@scene control | Sanjay, security engineer ; Vikram, CTO
Vikram: Every light is green. What do you want to test? {sign 🟢 All healthy}
Sanjay: Assume I already have a shell. {look sanjay}
- A shell is a place to type commands. So he begins inside. {sign 💻 Already inside}
Sanjay: In the small service for pictures. What can it reach? {table 🖼️}
@place 1 | 🖼️ Pictures | +📦 Backups | +💳 Checkout | +🗝️ Everything
- Nine o'clock. One small service. {hot 1}
- Then the backups, and checkout. {show 2 3} {no 2 3}
- At 10:24, the whole cluster. {show 4} {no 4}
@scene control | Sanjay, security engineer ; Kiran, on-call lead
Kiran: Which alarm went off? {look kiran}
Sanjay: None. {dark}
@stall
p: My uncle was a sailor. He said: a good ship has many small rooms. {table 🚢🚪}
j: So the water fills one room, and the ship sails on!
@map p 🖼️ Pictures > c 💳 Checkout ; p > m 🪪 Machine ID > b 📦 Backups
- So they build rooms. Traffic inside is closed, until somebody allows it. {cut p>c} {ok c}
- No service borrows the machine's identity any more. {cut p>m} {ok m}
- And this identity can't open the backups now. {cut m>b} {ok b}
@decide The picture service must save its pictures | 🖼️
- Now you. It needs the storage for pictures. Which rights does it get?
A All storage, for later = Then a hacked pod reads the backups too. B is better: only its own pictures.
B* Only its own pictures = Good choice! If it's hacked, only the picture room gets wet.
C The machine's identity = Then every pod on this machine has the same key. B is better: only its own pictures.
@scene control | Sanjay, security engineer ; Kiran, on-call lead
- Month 8. The same test again. {alarm}
Kiran: Sanjay, is that you? {sign 🔔 A strange request}
Sanjay: Yes. And I'm stuck in the picture room. {alarm off}
Kiran: Good. We closed door by door, so nothing else stopped. {rule Expect one hole, | and keep the water in one room.}
@lesson 🚢 | One pod will be hacked one day. | Give each one only its own key. | One hole, one wet room
r: Plan as if one pod is already hacked.
j: Then ask: what can it reach from there?
p: And my uncle came home every time! {hop thing}
- On the page, you have two weeks and only three changes. Which three?
`);
