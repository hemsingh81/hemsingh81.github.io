LabFilm.kit("dl-measures", `
# dl-measures | 🍂 | Paid for each bag, / so the bags got small
@title 🍂 🛍️
- A man pays his sweeper for each bag of leaves. Look, so many bags! And so small. {hop 2}
@bars Points in one sprint | Harbor & Pine = 62 = 62 | SteppeStar = 31 = 31 | +SteppeStar, later = 58 = 58
- Rajesh, the CEO, wants one table: which team is the best? {hot 1}
- SteppeStar has only half. And now everybody sees it. {cool 1} {hot 2}
- Two sprints later: 58 points! {show 3} {cool 2} {hot 3}
@scene office | Rajesh, CEO ; Arjun, architect ; Mohan, project manager
Rajesh: You see? Measuring works! {hop rajesh}
Arjun: Three vendor connections should work by now. How many do, Rajesh?
Rajesh: With 58 points? Four? {sign 58 points}
Arjun: One. It was one before the table, too. {num 1 | connection works}
- Nobody speaks. {look rajesh}
@stall
j: But where do the new points come from?
r: A task with 3 points suddenly got 8. The same task! {before 3 points} {after 8 points}
p: Of course. More bags, the same leaves. {table 🛍️🍂}
@decide Which number should Rajesh get? | 📊
- Now you. Rajesh asks: then what should I look at?
A* The parts that really work = Good choice! The client can use a part that works. Nobody can use a point.
B Points, with strict rules = People will find the next small bag. A is better: count what works.
C No numbers at all = Then nobody sees who needs help. A is better: count what works.
@map a 🏗️ Project > b 🔌 Connections > c 🏭 Vendors
- Now they see where the work is missing. Most of it is in one place. {hot b} {num 62% | of the missing work}
- And the team isn't slow. It waits for the vendors. {cool b} {b>c waits} {hot c}
@scene office | Rajesh, CEO ; Arjun, architect ; Anita, head of delivery
Arjun: Now you get one page for each project. What works, and the biggest risk. {table 📄}
Rajesh: Good. And which project is the best? {look rajesh}
Anita: Best at what? {rule First the decision, | then the number.}
@lesson 🍂 | What will you decide with it? | Count what works, not points. | Pay for a clean garden
r: First ask what you'll decide with the number.
j: Then count what works, not the points.
p: Pay for the clean garden. Then the bags get big again! {hop thing}
- On the page, you calculate why ten months become thirteen.
`);
