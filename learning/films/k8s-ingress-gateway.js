LabFilm.kit("k8s-ingress-gateway", `
# k8s-ingress-gateway | 🌉 | Two bridges, / one river
@title 🌉 🏞️
- The old bridge must go. Do you break it first, and then build the new one? {shake 1}
@scene desk | Ritu, platform lead ; Manoj, network engineer
- Monday, 09:10. Ritu's calendar says ping. {sign 📅 One short line}
Ritu: A note from me, from our first week. Our entrance gets no more repairs. {look ritu}
Manoj: The entrance? How many rules hang on it?
- He counts until the evening. {num 41 | rules, and no owner}
Manoj: This isn't a note, Ritu. This is my whole month! {clear} {shake manoj}
@map u 📱 Customers > o 🚪 Old door > s 🛒 Shop
- Every shopper comes through this one door. {u>o hello} {o>s hello}
- Without repairs, the next hole stays open. {hot o} {sign 🕳️ It stays open}
- But close it today, and nobody can shop. {no o} {cut u>o}
@stall
p: They built our new bridge next to the old one. {table 🌉🔧}
j: And who went over it first?
p: A goat. {sign 🐐 The first one}
@map u 📱 Customers > o 🚪 Old door > s 🛒 Shop ; u > +n 🌉 New door > s
- So the new door opens beside the old one. {show n}
- We don't have a goat. We send ten customers of a hundred. {u>n 10 of 100} {n>s hello}
@decide Some of the ten see errors | ⚠️
- Now you. Ninety customers still use the old door. What do you do first?
A* Send the ten back = Good choice! The old door still works. Now you can look for the fault in peace.
B Repair it while they wait = Then those ten can't shop until you're ready. A is better: send them back first.
C Move everybody, quickly = Then all hundred see the errors. A is better: send them back first.
@bars Customers on the new way, of 100 | First = 10 = 10 | +Then = 50 = 50 | +At last = 100 = 100
- The fault is gone, and the ten return. Then it's fifty. {show 2}
- And then all of them. {show 3} {rule Build the new way first, | close the old way last.}
@scene desk | Manoj, network engineer ; Ritu, platform lead
Manoj: Five weeks with two doors. I'm tired of keys! {hop manoj} {sign 🔑🔑 Two doors}
Ritu: And what did the customers say?
Manoj: Nothing. They didn't see it. {sign 🔑 One door}
@lesson 🌉 | Build the new way beside the old. | Move a few, and look. | First the goat, then the bus
r: Build the new door beside the old one.
j: Then move a few customers, and look.
p: First the goat, then the bus! {hop thing}
- But in that first week, almost every phone got an error. On the page, you find out why.
`);
