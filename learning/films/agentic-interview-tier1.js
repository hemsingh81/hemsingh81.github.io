LabFilm.kit("agentic-interview-tier1", `
# agentic-interview-tier1 | 🎂 | Please don't / eat the cake
@title 🎂 👀
- On the cake there's a note: please don't eat me. And the children are alone at home. {hop 1}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: An agent works in your code. What keeps it away from the payments? {table 🖊️📄}
Neha: I just tell it not to. In big letters! {sign 📝 PLEASE DON'T}
Kavita: And if it does it anyway? {look kavita}
- Kavita puts down the pen. {dark}
@map m 🧠 Model > p 🛂 Program > f 📁 Files
- So who really does the work? The model touches nothing. It only asks. {m>p may I?}
- The program around it looks at the rules. {hot p}
- Then it changes the file. {p>f change}
- Or it doesn't. {cut p>f} {no f}
@stall
p: My sweets have a note, too: please don't take. Every evening, two are gone! {table 🍬📝}
j: So I need a lock, not a nicer note. {sign 🔒 A lock}
@place | ✅ Allowed | ✋ Ask first | ⛔ Blocked
- The rules know three answers. Run the tests? Allowed. {ok 1}
- Send the code to the others? First ask a person. {hot 2}
- Read the file with the passwords? Blocked, every time. {no 3}
- It doesn't help to ask nicely. {rule A note asks, | a lock decides.}
@decide It must never touch the payments | 💳
- Now you. The agent must stay away from the payments code. What do you do?
A* Block it with a rule = Good choice! Now it doesn't matter what the model wants.
B Write bigger letters = It's still only a note. A is better: a rule that blocks.
C Watch it all day = Then you get tired, and click yes. A is better: a rule that blocks.
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Once more. What keeps it away from the payments? {table 🖊️📄}
Neha: A rule blocks it. And a person approves the merge. {sign 🔒 A rule, and a person}
- The pen is writing again. {hop kavita}
@lesson 🎂 | The model only asks. | Put the rule in the program. | Lock up the cake
r: The model only asks. A program acts.
j: So that's where the rule belongs.
p: The cake is in the cupboard. And the key is in my pocket! {hop thing}
- On the page, 18 questions wait. You have 20 seconds for each.
`);
