LabFilm.kit("k8s-cheatsheet", `
# k8s-cheatsheet | 🔦 | First the torch, / then the hammer
@title 🔦 🔨
- The lamp goes out. And somebody already holds the hammer. {shake 2}
@scene desk night | Amit, developer
- Midnight. The basket service starts, falls, and starts again. {sign 🔁 Restart, restart}
- Amit types a command: delete. A fresh copy will come. {table 💻}
- His finger is one centimetre above the Enter key. {look amit}
Amit: Wait. Where am I? {dark}
- At the start of the line, the name is red. It's the real shop. {dark off} {sign 🔴 prod}
@place 👀 Get | 📋 Describe | 📜 Old logs | 🔔 Events
- So he takes his finger away, and he looks. Which copy is in trouble? {hot 1}
- What does the cluster know about it? {cool 1} {hot 2}
- What did the program say before it fell? {cool 2} {hot 3}
- And what happened around it? Be quick, events stay for about an hour. {cool 3} {hot 4}
@map a 📗 New diary > p 🧺 Basket ; b 📕 Old diary > p
- One trap. After a restart, the program begins a new diary. {hot a}
- It's almost empty. {no a}
- The last words are in the old one. {b>p memory!} {ok b} {sign logs --previous}
@stall
j: And with delete, the old diary is gone too?
p: I hit my lamp once. Then I never learned what was wrong with it. {table 🔦🔨}
@decide The old diary says: OOMKilled, too much memory | 💥
- Now you. The basket used more memory than it may. What do you do?
A Delete it after all = The new copy has the same limit, and falls again. C is better: first compare.
B Write new code tonight = Maybe the code is fine. C is better: first compare use and limit.
C* Compare use and limit = Good choice! Now you know if it needs more room, or if it has a leak.
@compare 🔦 At any hour | 🔨 First breathe
- Looking changes nothing. {left Get, describe} {left Old logs, events}
- Deleting does. So read the red name first. {right Delete} {right Empty a machine}
- Two seconds of looking can save a night. {rule First look, | then change.}
@lesson 🔦 | Know which cluster you're in. | Read the old diary. | The hammer can wait
r: Know where you are. Then read the old diary.
p: My lamp only needed oil. The hammer is on holiday! {hop thing}
- On the page, you find every status, and the first command for it.
`);
