LabFilm.kit("ea-interview-tier1", `
# ea-interview-tier1 | 🪑 | The chair / in front of the door
@title 🪑 🚪
- A chair stands in front of a door. Everybody walks around it. Nobody knows why. {hop 1}
@scene desk | Vikram, CTO ; Rohan, candidate
Vikram: Do you know TOGAF, the big method for architects? {sign 📚 TOGAF, a big method}
Rohan: Of course. Vision, business, data, technology, migration … {table 📚📚📚}
- He knows every step, in the right order. {look rohan}
Vikram: Perfect. And what would you throw away?
- Now you can hear the clock on the wall. {sign 🕰️ …}
@scene office | Vikram, CTO ; Rohan, candidate
- Vikram opens a cupboard. The door stops halfway. {table 📚📦📚}
Vikram: Forty pages. Our last team wrote them. {num 40 | pages}
Rohan: And who reads them?
Vikram: The CEO stopped after the first paragraph. {look vikram}
@stall
p: I have a chair like that. My father put it there. {table 🪑}
j: And why?
p: The door was broken. He repaired it 20 years ago. {sign 🚪 Repaired 20 years ago}
@decide 22 teams, and one very thick method | 📚
- Now you. You sit on Rohan's chair. What do you do with the method?
A Use all of it = Then 22 teams wait behind the chair. C is better: keep the questions, drop the heavy paper.
B Throw it all away = Then the good questions are gone, too. C is better: keep the questions, drop the heavy paper.
C* Keep questions, drop heavy paper = Good choice! Now it helps people to think, and nobody has to wait.
@place 1 | ❓ Questions | +📝 Reasons | +📚 Full lists
- Keep the questions. What do we want, and what do we have today? {ok 1}
- Keep the short notes that say why. {show 2} {ok 2}
- The full lists? They're old before they're finished. {show 3} {no 3}
- So the chair can go. {rule Keep what helps you decide. | Drop what people walk around.}
@scene desk | Vikram, CTO ; Rohan, candidate
Vikram: And what do we lose? {sign ⚖️ What do we lose?}
Rohan: The complete picture. One day, somebody will miss it.
- Vikram looks at the clock. He has forgotten his next meeting. {hop vikram}
@lesson 🪑 | Know the method. | Say what you'd leave out. | Then move the chair
r: Learn the method, and the reasons behind it.
j: Then I say what I'd leave out, and what I'd miss.
p: I moved my chair this morning. Now everybody walks around the empty place! {hop thing}
- On the page, eighteen questions wait. A definition alone answers none of them.
`);
