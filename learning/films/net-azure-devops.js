LabFilm.kit("net-azure-devops", `
# net-azure-devops | 💯 | I marked my own exam. / Full marks!
@title 📝 💯
- A pupil writes an exam. Then he marks it himself. What a surprise! {hop 2}
@place 1 | 🚧 The gate | +🚪 Side door
- Every change goes through the gate. Two people must say yes. {bubble 1 Two yeses?}
- And there's a side door. Everybody knows it. Nobody mentions it. {show 2}
@time 16:18 🔧 Repair | +16:40 🏭 Live | +17:20 👀 Seen
- One afternoon, a small repair is ready. {hot 1}
- At 16:40 it's live. Nobody was asked. {show 2}
- At 17:20, Manoj looks at a list by chance. {show 3}
@scene office night | Manoj, platform lead ; Sanjay, security engineer
Manoj: Who said yes to this one? {sign 📋 No name, no yes}
Sanjay: Nobody. It took the side door. Our own wiki shows the way.
Manoj: But no changes without two people! That's the rule.
Sanjay: The rule is in a calendar. Can a calendar hold a door? {look sanjay}
- The repair was good. The next one may not be. {dark}
@stall
r: And whoever could edit the release could also switch off the gate.
p: Like me at school! I wrote the exam, and I had the red pen. {table 📝🖍️}
@decide You want two people to say yes | 🚧
- Now you. Where do you put this gate?
A* On production itself = Good choice! Whoever edits the steps can't touch the gate.
B In the file with the steps = Whoever edits the file can take it out. A is better: put it on production.
C In a friendly message = A message can't stop anything. A is better: put it on production.
@map a 📜 Pipeline > b 🚧 Gate > c 🏭 Production
- The pipeline is the list of steps to production. The team can change it. {hot a} {a>b code}
- But the gate belongs to the owners of production. {cool a} {hot b}
@scene control | Divya, product manager ; Manoj, platform lead
Divya: It's urgent! Can we take the side door? {sign 🚑 Urgent!}
Manoj: It's gone. But two people are looking right now. {look manoj}
- It goes live, with two names next to it. {rule Steps with the team. | Gates with the owners.}
@lesson 💯 | One road for every change. | The gate is not in the file. | Who has the red pen?
r: One road for every change, also for the urgent ones.
j: And the gate isn't in the file that I edit.
p: I was the best in my class. Until the teacher took the pen back! {hop thing}
- On the page, you send the same repair again, and see where it stops.
`);
