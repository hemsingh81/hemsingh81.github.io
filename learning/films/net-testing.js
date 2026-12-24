LabFilm.kit("net-testing", `
# net-testing | 🧸 | I asked my teddy bear. / He said yes
@title 🧸 💍
- Will you marry me? The teddy bear says yes. But will she? {hop 2}
@scene office | Deepak, test lead ; Neha, developer
- Monday afternoon. A small change, and a row of green ticks. {sign ✅ 2,000 tests passed}
Neha: 2,000 green ones! So it's safe.
Deepak: It's true that they passed. But what did we ask them? {look deepak}
- Nobody knows it yet. The change goes live.
@scene harbour | Divya, product manager
- Tuesday morning. Some vans are much too full. {alarm} {sign 🚚 Too many parcels}
- And a retailer is on the phone. {table 📞}
Divya: 4,100 orders say "booked". And no van has them! {num 4,100 | orders on no van}
@stall
p: My nephew practised with his teddy bear. It always said yes! {table 🧸💍}
r: Our bear is a mock. That's a fake database, and we write its answers.
@compare 🧸 The fake one | 🗄️ The real one
- Two orders, ab and AB. The fake says: two customers. {left ab is not AB}
- The real one says: the same. So the second parcel gets no van. {right ab is AB}
@map a 📦 Order 1 > b 🗄️ Real one ; c 📦 Order 2 > b
- So start a real database, only for the test. {hot b}
- Then let two orders come at once, for one last place. {a>b me!} {c>b me!}
@decide Your new test is green | 🧪
- Now you. How do you know that it can find a mistake?
A It's green, so it's good = Maybe it's always green, like the bear. B is better: try the wrong code.
B* Try it on the wrong code = Good choice! It must be red there. Then you can believe it.
C Write a hundred more = A hundred bears also say yes. B is better: try the wrong code.
@scene office | Deepak, test lead ; Neha, developer
Neha: I ran our new test on Monday's code. 50 times.
Deepak: And? {look deepak}
Neha: Red. Every time! {num 50 | times red, out of 50}
- Nobody was ever so happy about red. {rule Does the database decide it? | Then ask a real one.}
@lesson 🧸 | A fake says what you believe. | See the test red first. | Now ask the real girl
r: A fake only says what you already believe.
j: So ask a real database, and see the test red first.
p: The girl said no. But the teddy bear still wants to marry him! {hop thing}
- On the page, you ask six kinds of tests who could have seen it. Only one says yes.
`);
