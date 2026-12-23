LabFilm.kit("net-cheatsheet", `
# net-cheatsheet | 🧦 | The washing machine / already decided
@title 🧦 🌡️
- A wool sock goes in, big and warm. It comes out for a baby. Who decided that? {small 1}
@stall
j: Our service calls a delivery company. I added the ready safety package. One line! {sign ✨ One line, all safe}
r: Good. And what does it do when the company is slow? {sign What does it do?}
j: Oh. Something good, I hope?
p: My new washing machine starts at very hot. I never read that. Now see my socks! {table 🧦🧦}
r: That's a default: a choice that somebody made for you. {sign Default: already chosen}
@map a 📱 One lookup > b 📦 Service > c 🚚 Carrier
- One request comes in. The carrier doesn't answer well. {a>b where?} {b>c call} {no c}
- By default, the package tries again, 3 times more. {b>c again} {num 4 | calls from 1 request}
- And one request may wait up to 30 seconds. {before ⏳ 30 seconds} {hot b}
@compare 📦 The default | ✍️ Your numbers
- The default isn't bad. It just doesn't know your service. {left 3 more tries} {left Up to 30 seconds}
- ParcelPath chose one more try, and 5 seconds in all. {right 1 more try} {right Up to 5 seconds}
@decide The busy week is coming | 📈
- Now you. Your service uses the ready package. What do you do first?
A* Read its default numbers = Good choice! Then change them on purpose, and test.
B Add a second retry package = The tries multiply, and the slow partner gets more calls. A is better: read the numbers.
C Hope that it's fine = Maybe it is. But you find out on the busiest day. A is better: read the numbers.
@place 🔁 Safe to repeat | 📝 New booking
- One more care. Asking "where is it?" again is harmless. {ok 1}
- But sending a booking again can make two bookings. So no automatic retry there. {no 2} {bubble 2 Two bookings?}
- Read the defaults before the busy day reads them to you. {rule Read the defaults | before the busy day.}
@lesson 🧦 | A default is a decision. | Read it, then choose your numbers. | Poor little socks
r: A default is a decision that somebody made for you.
j: Read it, then choose your own numbers.
p: And does anybody here have a very small baby? I have ten socks! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
