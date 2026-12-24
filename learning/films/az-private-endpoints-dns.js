LabFilm.kit("az-private-endpoints-dns", `
# az-private-endpoints-dns | 📒 | New house, / old address book
@title 🏠 📒
- You move to a new house. Your friends have the old address. Where will they ring? {hop 1}
@time 08:15 🔒 New door | +08:30 ✅ Test | +08:55 🚪 Old one shut | +09:00 🔴 Stop
- Monday morning. The database gets a new, private door. {hot 1}
- Rahul has prepared it well. He tests the door, and it opens. {show 2}
- So he closes the old, public one. The shift starts in five minutes. {show 3}
- Nine o'clock. {show 4} {hot 4} {shake 4}
@scene control | Kiran, operations lead ; Rahul, database administrator ; Ritu, network engineer
Kiran: Route planning is red. The warehouse is red. And now Leeds! {alarm}
Rahul: But the new door is fine. Look, from here it works! {look rahul}
Ritu: From here, yes. Who else have you asked? {alarm off} {look ritu}
@place | 🖥️ Rahul's test | 📱 Route planning | 🏭 Leeds
- Ritu asks for the same name in three places. {sign Where is the database?}
- Rahul's test machine knows the new address. {hot 1} {bubble 1 New door!}
- Route planning still gets the old one. {shake 2} {bubble 2 Old door}
- And Leeds does, too. {shake 3} {bubble 3 Old door}
- Each place asks its own address book. That's DNS. {rule Same name, two answers. | It depends who asks.}
@decide Every month, a new network | 📒
- Now you. More networks will come. How do they all learn the new address?
A Type it into every app = It works today. When the address changes, you visit every app. C is better: one book in the hub.
B Copy the book for each = That's quick, and Ritu did it too. But one day, somebody forgets a copy. C is better: one book in the hub.
C* One book in the hub = Good choice! Everybody asks the same book, Leeds too. So you must look after it well.
@scene control | Rahul, database administrator ; Kiran, operations lead
- Thursday, eight o'clock. This time, they asked from every place first. {sign Asked everywhere: new door}
Rahul: I'm closing the old door. Now. {look rahul}
- Nobody says a word. {dark}
Kiran: All green. You can breathe again, Rahul. {dark off} {sign 🟢 All green}
@lesson 📒 | Same name, two answers. | One address book for all. | Close the old last
r: One name can have two answers.
j: So keep one book, and ask from everywhere.
p: First I tell the postman. Then I move! {hop thing}
- On the page, you rewrite the one step that could have saved this Monday.
`);
