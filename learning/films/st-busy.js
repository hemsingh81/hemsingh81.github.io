LabFilm.kit("st-busy", `
# st-busy | 💈 | One barber / and two empty chairs
@title 💈 🪑 🪑
- Three barbers, three chairs. And eleven people are waiting. {hop 1}
@scene control night | Geeta, ice cream seller ; Sonu, ice van
- The cricket final, in the stadium. Geeta watches thirty boxes on her phone. {table 📱🟩}
Geeta: Box 12! It's just turned red! Run, Sonu! {sign 🟥 Box 12}
- He runs up 94 steps, and he comes down with all of his ice. {hop sonu}
Sonu: It's been soup for half an hour. {shake sonu}
Geeta: But my page says that everything's green! {look geeta}
@bars Readings a minute, for each reader | Reader 0 = 13 = 13 | Reader 1 = 14 = 14 | +Reader 2 = 192 = 192
- Three readers write the page. Two of them have nearly nothing to do. {hot 1} {cool 1}
- And the third one gets 192 a minute. It can do 120. {show 3}
@stall
p: That's like my barber. All of them want the old man.
j: Then put in ten more chairs! {table 💈🪑🪑🪑}
p: I'd still wait. They still want the old man!
@map b 📦 30 boxes > k 🔑 One key > r ⚙️ One reader ; k > +n 🔑 30 keys
- All thirty boxes have one number. And one number always goes to one reader. {b>k 8} {hot r}
- With thirty numbers, the work is spread. {show n} {rule Not more readers. | A better key.}
@decide 6,048 old readings are waiting for the page | 🟩
- Now you. It's the middle of the evening. What do you do first?
A* Jump to the newest one = Good choice! The page shows now, and it doesn't need the past.
B Start ten more readers = Seven of them would only watch. A is better: jump to the newest one.
C Wait until it's done = Then the page is right when everybody's at home. A is better.
@scene office | Rahul, data ; Kiran, operations
- On Tuesday, they try it again. With all thirty boxes, and not with three. {table ⏱️}
Rahul: Two seconds. {num 2 | seconds, and not half an hour}
Kiran: And now, the page shows the time beside each number. {hop kiran}
@lesson 💈 | Look at the fullest queue. | Spread the work. | Only then add chairs
r: Not all together count. Only the fullest one counts.
j: So what did you do about the barber?
p: I let the young one try. Do you like it? {hop thing}
- On the page, you calculate how long it takes to catch up.
`);
