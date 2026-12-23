LabFilm.kit("dl-flow", `
# dl-flow | 🛵 | Eighteen scooters, / and not one can leave
@title 🛵 🔧
- A repair shop takes every scooter. Soon the floor is full, and no scooter leaves! {shake 1}
@stall
r: One team of ours was like that. It had 18 items open. {num 18 | items open}
j: But everybody was busy! Surely that's good.
r: Busy isn't the goal. Finished is the goal.
p: My tailor takes every shirt. My shirt is still waiting. {table 👕⏳}
@map a 📥 To do > b 🛠️ Doing > c ✅ Done
- Put all work on one board, both support and project. {a>b start}
- Then set a limit on open items. Here it was 8. {sign 🔢 Limit: 8 open} {hot b}
- A new item starts only when one is finished. {b>c finished} {ok c}
- With fewer items open, each one gets done sooner. {sign ⚡ Done sooner}
@place 🚨 Support | 🏗️ Project
- Support shouts loudly. The project waits quietly in the corner. {bubble 1 Now! Now!} {shake 1}
- So give each its own places. Support got 3 places. {sign Support: 3 places} {ok 2}
- One true emergency may jump the line, only one at a time. {bubble 1 Only one} {still 1}
@decide Someone calls it urgent | 📞
- Now you. A loud caller says: this is urgent! What decides?
A* A written rule for urgent = Good choice! The rule decides, not the loudest voice.
B Whoever shouts loudest = Then the project never gets a turn. A is better: agree a rule.
C Start it, and keep all else = Now even more is open. A is better: agree a rule.
@compare 🔢 A limit gives | 🧾 It costs
- Work gets finished, and you can say when the next will be. {left Finished work} {left Honest dates}
- But you must say: not yet. {right Say not yet} {right Some idle minutes}
- Remember this one. {rule Finish first, | then start.}
@lesson 🛵 | Show all the work. | Limit what is open. | Then a scooter rides out
r: Show all the work on one board.
j: And limit what's open, with a clear rule for urgent.
p: My tailor has 18 shirts too. I've come wearing a towel! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
