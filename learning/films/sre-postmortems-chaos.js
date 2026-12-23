LabFilm.kit("sre-postmortems-chaos", `
# sre-postmortems-chaos | 🏺 | The broken vase / under the carpet
@title 🏺 🤫
- A child breaks a vase. Last time, there was shouting. So this time, the pieces go under the carpet. {shake 1}
@stall
r: After a big failure at PulsePay, a report was written. It said: human error, and a name. {sign 📄 Cause: human error}
j: But he did make the change. Isn't that true?
r: It was true. But that week, a colleague kept quiet about a problem. She didn't want her name in a report. {sign 🤫 Another problem, not reported}
p: If I shout about every broken glass, I only find the pieces with my foot! {table 🥛🦶}
@map a 😠 Blame > b 😟 Fear > c 🤫 Hiding > d 💥 Next one
- Blame makes people afraid. {a>b a name}
- People who are afraid don't tell you what they saw. {b>c silence}
- So the next failure comes without a warning. {c>d surprise!} {hot d}
@place 1 | 👤 Who? | +🧩 What?
- So change the question. Don't ask who did it.
- Ask what made it look right at that moment. {show 2} {no 1}
- He wanted to change a test system. The same line also reached the real one, and no check stopped it. {bubble 2 No check!} {hot 2}
@decide The report needs an action | 📝
- Now you. One wrong line stopped half of the payments. What do you write as the action?
A Train the engineer = Next month, somebody else makes the same mistake. C is better: build a check.
B Be more careful = Everybody was careful already. C is better: build a check that stops a wrong line.
C* Build a check that stops it = Good choice! Now it doesn't matter who is tired at 3 in the morning.
@compare 🧩 Ask what | 🧾 It costs
- People tell you the truth, even about small problems. {left People tell the truth} {left The system gets better}
- But it takes time. And each action needs an owner and a date. {right An owner and a date} {right Check that it's done}
- Ask what, not who. Then repair the system. {rule Ask what, not who. | Then repair the system.}
@lesson 🏺 | Blame hides the truth. | Ask what made it easy. | Look under the carpet
r: Blame hides the truth.
j: So I ask what made the mistake easy, and I repair that.
p: And put the vase on a higher shelf. My carpet is full! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
