LabFilm.kit("az-story", `
# az-story | 🏏 | Don't lock / the cricket ground
@title 🏏 🔒
- A ball broke a window. Do we lock the whole cricket ground now? {shake 2}
@scene office | Sanjay, security architect ; Kavita, architect
- Kavita's first Monday. She hasn't found the coffee machine yet. {sign Monday, 8:47} {table 💻}
Sanjay: Please read this before your training.
- He turns his laptop round. A stranger can read their customer lists. {look sanjay}
Kavita: How long has it been open?
Sanjay: Eight months. {num 3,000 | files, open to everybody}
@scene office | Amit, developer ; Kavita, architect
Amit: I made it public for an afternoon. {sign Monday, 11 o'clock}
Amit: Then the trial was cancelled, and I forgot it. {look amit}
- Nobody says a word. {dark}
Kavita: You clicked once. The platform never asked you a question. {dark off}
@map a 👥 41 owners > b 📦 One big box ; b > c 🧪 Test ; b > d 🏭 Live
- 41 people have full power over one big box. {a>b full power}
- Test and live work lie in it, side by side. {hot b} {shake c d}
@stall
j: Then lock everything!
p: A ball broke my window once. We didn't lock the ground. We put up a net. {table 🏏🥅}
@decide A team needs a new database today | 🗄️
- Now you. A team needs a new database today. What do you give them?
A A form, and a queue = It's careful. But next time, they go around you. C is better: they start inside the rules.
B Full power = It's fast. But so was that afternoon. C is better: they start inside the rules.
C* A start inside the rules = Good choice! They begin today, and the rules check it by themselves.
@scene office | Amit, developer ; Kavita, architect
- Later, Amit orders a place for a new app. {sign Later} {table 💻}
Amit: Eleven minutes. Is that really all? {num 11 | minutes}
Kavita: That's all. And the rules are already inside. {rule Teams move freely, | inside clear rules.}
@lesson 🏏 | Locking all stops the work. | Rules work by themselves. | A net, not a lock
r: If you lock everything, the good work stops too.
j: So the rules work by themselves, and the teams can play.
p: And my window is still whole! {hop thing}
- On the page, that week leaves nine problems. Which one do you know?
`);
