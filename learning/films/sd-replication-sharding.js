LabFilm.kit("sd-replication-sharding", `
# sd-replication-sharding | 🎡 | Eight rides, / one giant wheel
@title 🎡 🎠 🎠
- A fair has eight rides. And this evening, everyone wants the same one. {hop 1}
@scene home night | Raju, student
- Raju writes a comment under a video. Then he opens the page again. {table 📱}
Raju: My comment is gone! {sign 💬 No comment}
- So he writes it again. A moment later, he looks again.
Raju: Now there are two. Did I do that? {sign 💬💬 The same one, twice}
@map a 📱 Raju > b 🗄️ Database > +c 📑 Copy ; a > c
- Nothing was lost. New comments go to one database. {a>b comment}
- But Raju reads from a copy, and the copy is 7 seconds late. {show c} {b>c 7 seconds} {hot c}
@scene office | Nisha, database engineer ; Amit, backend engineer
Nisha: Copies share the reading. For the writing, we split the data into 8 parts. {sign 🗄️ 8 parts}
Amit: Then why is part 6 full, and the other seven are asleep? {sign 🔥 Part 6 is full}
Nisha: Priya is live. She's 40 percent of everything. {look nisha}
- One person. One part. {dark}
@stall
p: Eight rides, and one long queue. Of course! Everyone wants the giant wheel. {table 🎡🎠}
@decide One star fills one part | 🌟🗄️
- Now you. The names are spread well, but one name is very big. What do you do?
A* Split the star's own counts = Good choice! Her likes go to many small counters, and you add them up later.
B Add more parts = Her data still sits in one of them. A is better: split her counts.
C Make more copies = Every copy must repeat every like. A is better: split her counts.
@place 1 | 🌟 Priya's likes | +🗃️ Many counters
- Only the star gets this. It makes writing easy, but reading takes more work. {show 2} {1>2 likes}
- Remember the difference. {rule Data spread evenly | is not work spread evenly.}
@scene home night | Raju, student
- And Raju? Just after he writes, he now reads from the first database. {table 📱}
Raju: There it is. Once! {sign 💬 One comment} {hop raju}
@lesson 🎡 | Copy for reading. | Split for writing. | Find the star early
r: Copy for reading, split for writing.
p: And build the giant wheel three times! {hop thing}
- On the page, four labels want to decide where each row lives. Three of them fail.
`);
