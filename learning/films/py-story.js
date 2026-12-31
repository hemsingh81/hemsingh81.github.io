LabFilm.kit("py-story", `
# py-story | 🎂 | A cake that can't / wait until three
@title 🎂 ⏰
- At twenty past six in the morning, the first bus brings a cake. {hop 1}
@scene desk | Suresh, keeps the room ; Neha, first day
Neha: Whose cake is it? {sign 🎂 No name on it}
Suresh: I don't know. Our program looks for the owner. At three at night.
Neha: And how long can a cake stay here? {hop neha}
Suresh: Until six in the evening. {sign ⏰ Only until six}
@time 6 am 🎂 The cake | +6 pm 🐐 Two goats | +3 am 💻 The program
- In the morning, there's a cake. {hot 1}
- In the evening, Suresh's two goats get it. {show 2}
- And only then does the program start. {show 3} {1>3 too late}
@map a ✍️ Write > b 🧹 Clean > c 🤝 Compare > d 🏠 Owner
- So they do its work by hand, for one single row.
- Neha writes "Cake", with a big C. {a>b Cake}
- A search for "cake", with a small one, finds nothing. {no c} {b>c 0 found}
- There's no error. The row is just gone. {cut b>c}
@stall
p: At our well, twelve people stood in a line and passed a bucket along. {table 🪣💧}
j: And at the house, it was full?
p: It was empty. And each of them said: "I've passed it on." {sign Where's the hole?}
r: That's how a row gets lost. So look into the bucket at every hand. {rule No error? | Look if the row is still there.}
@decide One cake, until six in the evening | 🎂
- Now you. How do you look for the owner?
A Write a program = It's a good idea for tomorrow. But the cake can't wait until it's ready. B is better: ask people.
B* Pick up the telephone = Good choice! For one cake, that's quicker.
C Wait for the list = It comes at three at night. By then, the goats have had a party. B is better: ask people.
@bars Lost things | Today = 1 = 1 | +Each night = 250 = 250
- One cake is work for a telephone. {hot 1}
- But 250 things, each night? That's work for a program. {show 2} {hot 2}
@lesson 🪣 | Follow one row | Look at every stop | Is it still there?
r: Take one row, and walk with it from the beginning to the end.
j: And at every stop, I ask: are you still there?
p: We've got a new bucket now. The old one waters the flowers on the way. {hop thing}
- On the page, you know as much as they do. Find out whose cake it is before they do.
`);
