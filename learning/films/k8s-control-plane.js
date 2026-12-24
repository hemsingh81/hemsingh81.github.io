LabFilm.kit("k8s-control-plane", `
# k8s-control-plane | 🥁 | The drummer / next to the baby
@title 🥁 👶
- A drummer moves in next to a sleeping baby. Both are nice. Will it work? {shake 2}
@scene home night | Kiran, on-call lead
- 01:45. A phone lights up in the dark. {table 📱}
Kiran: Customers can't pay. Cluster, what's wrong? {table 📱💻}
- She waits for the answer. {dark}
- Eleven seconds. {num 11 | seconds for one answer}
Kiran: Our address book is gone. Nobody can find anybody. {dark off} {look kiran}
@map y 👩‍💻 Kiran > d 🚪 One door > s 🧭 Planner ; d > m 🖥️ Machine
- In a cluster, every wish goes through one door, the API server. {y>d wish}
- A planner looks for a machine with room. {d>s where?} {hot s}
- It counts what a program has booked, not what it really uses. {sign 📝 It counts bookings}
- Then that machine starts the work. {d>m start} {ok m}
@place 1 | 📒 Address book | +🥁 Night report | +💳 Payment
- The address book had booked only a little room. {hot 1}
- At 01:30 came the night report, 40 copies, all with big bookings. {show 2} {shake 1}
- Memory got short. The address book used more than its booking, so it had to go. {no 1}
- For nine minutes, payment couldn't find any address. {show 3} {bubble 3 Where's the bank?}
@scene office | Vikram, CTO ; Ritu, platform team lead
Vikram: So who made the mistake? {look vikram}
Ritu: Nobody. The report did good work. But why did they share a room? {hop ritu}
@decide The report must run every night | 🌙
- Now you. How does the address book stay safe?
A Stop the report = Then nobody compares orders and payments. B is better: its own machines.
B* Give the report its own machines = Good choice! There it can be as loud as it likes.
C Give the book a higher rank = It had the highest rank already, and it still had to go. B is better.
@compare 👶 Quiet helpers | 🥁 Night report
- The helpers get three machines and a locked door. {left Three machines} {left Locked door}
- The report gets machines that go away after work. {right Its own machines} {right Zero after work}
- More machines cost more. That's the price of quiet nights. {rule Loud work lives apart | from quiet helpers.}
@lesson 🥁 | One door for every wish. | The planner reads bookings. | A drummer needs his own house
r: Every wish goes through one door.
j: And the planner believes what we book. So book honestly!
p: The drummer has his own house now. The baby plays the spoons! {hop thing}
- On the page, you follow one wish from the door to the running program.
`);
