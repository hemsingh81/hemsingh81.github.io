LabFilm.kit("azs-security", `
# azs-security | 🐕 | The dog barks, / the gate stops
@title 🐕 🚧
- At night, the dog barks. But did it close the gate? {hop 1}
@scene office | Sunita, founder ; Vikram, CTO ; Shweta, security
- Tuesday, 08:50. A big customer sends a form. {sign 📋 140 rows}
Vikram: Easy. We write "yes" in most of them.
Shweta: There's one more column. {sign 📎 Evidence}
Sunita: Evidence? They want proof? {look sunita}
- It gets very quiet. {dark}
@scene desk | Shweta, security ; Amit, developer
Shweta: Next row. How do you stop unsafe changes? {sign ✋ How do you stop them?}
Amit: We have Defender. It tells us when something is open.
Shweta: It tells us. Does it stop it? {look amit}
@map a 🧑 Change > b 🗄️ Storage > c 🐕 Defender > d 📧 Message
- Somebody opens a storage for everyone. By mistake. {a>b open}
- Defender sees it, and sends a message. {b>c} {c>d alert}
- And the storage? It's still open. {no b}
@stall
p: My dog barks at everyone. But he can't close the gate. {table 🐕🚧}
@decide How do you stop unsafe changes? | 📋
- Now you. What do you write in this row?
A* A rule refuses them = Good choice! It's called Azure Policy. It says no before it happens. And you can show the rule.
B Our score is 78 percent = That shows how things look today. It stops nothing. A is better: a rule that says no.
C We read every alert = Good, but then it's already open. A is better: a rule that says no first.
@time Week 0 👀 Only watch | +Week 1 🔧 Repair | +Week 3 🚧 Say no
- But a new rule can also stop good work. So first, it only watches. {hot 1}
- It finds 37 open places. Their owners get a list. {show 2} {num 37 | open places}
- In week 3, it says no. And nobody is surprised. {show 3} {hot 3}
- You need both. {rule Defender tells you. | Policy says no.}
@scene office | Sunita, founder ; Shweta, security
Sunita: So we can write "yes" everywhere now?
Shweta: Not everywhere. In a dozen rows, we write a date. {sign 📅 In progress, with a date}
@lesson 🐕 | The dog tells you. | The gate says no. | Keep the dog, close the gate
j: Someone who barks, and someone who says no.
p: I keep my dog. But at night, I close the gate! {hop thing}
- On the page, you read the seven things that Shweta found.
`);
