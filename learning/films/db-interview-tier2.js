LabFilm.kit("db-interview-tier2", `
# db-interview-tier2 | 🎬 | Reserved! / The whole cinema
@title 🎬 🧥 💺
- One jacket on one seat means: please, this one is taken. {hop 2}
@place 2 | 🧥 One seat | 🧥 One more | +🔒 Whole cinema
- But this family is very big. They need a jacket for every seat. {hot 1 2}
- Soon they have no more jackets. So they lock the door. {show 3} {sign Door closed}
@scene home night | Radha, shopper ; Raju, shopper
- Black Friday, after midnight. Radha wants one lamp. {sign 00:40}
Radha: I pressed Buy. It's still thinking.
Raju: Press again! {hop raju}
Radha: And then we have two lamps? {look radha}
- They look at the little circle. It turns, and turns. {num 40 | seconds of waiting}
@map j 🧹 Clean-up > t 📦 Stock ; c 💡 One lamp > t
- In the same minute, a clean-up job changes the stock. {j>t 6,200 rows}
- Each row gets a lock. That's the jacket on the seat. {hot t}
- But thousands of locks need memory. At about 5,000, it takes one big lock. {sign 🔒 The whole table}
- Radha only wants one lamp. The door is closed. {c>t one lamp} {no c}
@decide The clean-up must run tonight | 🧹
- Now you. The job must run, and people are shopping. What do you do?
A* Do it in small groups = Good choice! At most 2,000 rows each time. Between two groups, Radha gets her lamp.
B Turn off the big lock = Then small locks can fill the memory, and everything suffers. A is better: small groups.
C Buy a stronger server = It'd still take the big lock, and Radha would still wait. A is better: small groups.
@scene desk | Rahul, senior DBA ; Rohan, candidate
Rohan: I'd do it in small groups. {sign ✅ Small groups}
Rahul: Right. And? {look rahul}
- It's very quiet. The answer is right, but it isn't finished.
Rohan: It needs more trips. And if it stops halfway, it must know where to go on. {table 📋}
- Now Rahul smiles. {rule Say what helps. | Then say what it costs.}
@lesson 🎬 | Many locks become one. | Work in small groups. | Leave some seats free
r: Too many small locks can become one big one.
j: So I work in small groups, and I say the price.
p: And please, take your jacket off my seat! {hop thing}
- On the page, 21 more right answers need a second half.
`);
