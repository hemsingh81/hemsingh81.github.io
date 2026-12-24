LabFilm.kit("az-ops-hybrid", `
# az-ops-hybrid | 🪴 | The plant / that everybody watered
@title 🥀 💧
- The whole street looks after this plant. So why does it look like that? {shake 1}
@place 1 | 🛗 In the lift | +📱 A question | +✍️ An answer
- Tuesday, 08:40. Kiran runs operations. She's in the lift. {hot 1}
- A message. How many of our servers are open to attack? {show 2} {bubble 2 How many?}
- She types an honest answer: between 40 and 400. {show 3} {bubble 3 40? 400?}
- She reads it again. And she doesn't send it. {no 3}
@scene desk | Kiran, operations lead ; Manoj, platform lead
- She starts to count. Also in Leeds, in the old datacentre. {table 📋🗄️}
Kiran: Here's a list of all updates! Who keeps it?
Manoj: Somebody who left in spring. {look manoj}
Kiran: And these two had no update for a year. {look kiran}
- It takes nine days to count them all. {num 9 days | for one number}
@stall
p: Our street has one plant. Everybody thought the neighbour waters it. {table 🥀💧}
j: So more people must help!
p: The whole street helped! It needed one name.
@map r 📏 One rule > a ☁️ Azure ; r > l 🏭 Leeds
- So one rule checks every server for updates, every day. {r>a check} {ok a}
- But the rule sees only Azure. Leeds is dark. {no l}
- Azure Arc gives each server in Leeds an ID card. It has a fee, and the servers stay there. {hot l}
- Now one question reaches them all. {r>l check} {ok l}
@decide Who answers for the updates now? | 🥀
- Now you. All servers are on one list. Who answers for the updates?
A All teams together = That was the plant in the street. B is better: one person, by name.
B* One person, by name = Good choice! Kiran answers for the updates. And each team tests its own app.
C The rule alone = A rule can't pick up the phone. B is better: one person, by name.
@scene office | Sanjay, security architect ; Kiran, operations lead
Sanjay: Month 10, and a new problem. How many servers this time? {sign 08:40 How many?}
Kiran: 57 of 412. We start at ten. {num 9 | minutes, not nine days}
- This time, she sends the answer. {rule A job for everybody is for nobody. | Give it one name.}
@lesson 🪴 | One list for all servers. | One rule for every day. | One name per job
r: Put all servers on one list, also the old ones.
j: Let a rule check them, every day.
p: The plant is mine now. I gave it a name, too! {hop thing}
- On the page, 23 servers have no backup, and nobody did anything wrong.
`);
