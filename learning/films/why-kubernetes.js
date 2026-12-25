LabFilm.kit("why-kubernetes", `
# why-kubernetes | 🏊 | A pool in the garden! / Who catches the leaves?
@title 🏊 🍂
- In summer, everybody loves the new pool. Then the leaves fall. {hop 2}
@stall
j: Everybody uses Kubernetes. So we need it too!
p: My neighbour built a pool. He can't swim. And who cleans it? {table 🏊🍂}
r: Those are the two right questions. {sign ❓ Who needs it? Who cleans it?}
@scene office | Rohan, draws the system ; Kavita, architect ; Ritu, platform team
- Rohan draws nine services in one big blue box. {sign 🟦 Kubernetes}
Kavita: What do we get only from Kubernetes? {look rohan}
Rohan: It restarts sick programs?
Kavita: Simpler services do that too.
Ritu: And who does the upgrade in March? {look ritu}
Rohan: Which upgrade? {shake rohan}
@place 👥 Two people | +🆕 New version | +🖥️ Machines | +🧩 Extra parts
- Kubernetes runs programs on many machines. Two people look after it. {hot 1}
- About every four months, a new version comes. {show 2}
- Then the machines need updates, and the extra parts. {show 3 4}
- And two people also have holidays. {shake 1} {sign 🍂 The leaves never stop}
@compare 📦 Container Apps | 🟦 Kubernetes
- Both restart sick programs, and add copies when it's busy. {left Restarts and scales} {right Restarts and scales}
- Kubernetes can do more, but the upgrades are yours. {left No cluster upgrades} {right Special products} {right Upgrades are yours}
@decide Nine services, two people | 🍂
- Now you. Nine web services, and two people for the platform. What do you take?
A Kubernetes, to be ready = You'd clean a pool, and nobody swims. C is better: much less work.
B One machine with Docker = If this machine dies, everything stops. C is better: it keeps more copies.
C* Container Apps = Good choice! It does what you need, and nobody upgrades a cluster.
@scene office | Rohan, draws the system ; Kavita, architect ; Ritu, platform team
Rohan: So when is my blue box right?
Kavita: When we need a product that runs only there. {sign 1️⃣ We really need it}
Ritu: And when we have people for the work. {sign 2️⃣ Somebody looks after it}
- Two questions, two times yes. {rule A real need, and people for it. | Kubernetes wants two yeses.}
@lesson 🏊 | Who needs it? | Who looks after it? | First swim, then dig
r: Ask what only Kubernetes can give you.
j: And ask who does the upgrade in March.
p: My neighbour sells his pool now. The leaves are free. {hop thing}
- On the page, one machine dies, and you count the minutes.
`);
