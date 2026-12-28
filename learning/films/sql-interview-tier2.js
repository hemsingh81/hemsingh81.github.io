LabFilm.kit("sql-interview-tier2", `
# sql-interview-tier2 | 👚 | They said: build a table. / He walked out of the room.
@title 👚🚪
- An interview, a kurta in the wrong shop, and one good question. {hop 1}
@scene office | Neha, junior developer ; Rohan, junior developer ; Nisha, database administrator
- Wednesday, ten o'clock. Rohan has come back for the second talk. {table 🍵📄}
Neha: Build us a table for the fittings. {sign fittings = ?}
- Rohan looks at his pen. Then he stands up and goes out. {look rohan}
Neha: Was that too hard? Has he gone home? {shake neha}
@scene desk | Rohan, junior developer ; Usha, customer
- On the bench sits Usha, with a big bag. {table 👜}
Rohan: What went wrong the last time?
Usha: I come here, my kurta is in Station. I go to Station, and it's here! {hop usha}
Rohan: So we must write down where you try it on. {look rohan}
- Nobody at the big table has thought of that. {rule Ask the one | on the bench.}
@compare ✍️ He writes at once | 👂 He asks first
- The fast one writes a name, a date, a comment. {left Name} {left Date}
- The other one hears what's missing: the shop of the fitting. {right Which shop?} {right Which order?}
- With the first table, tomorrow the kurta travels again. {left Wrong shop again} {right It waits for her}
@decide "Build us a table for the fittings" | 🤔
- Now you. What do you do first?
A Write CREATE TABLE = It's quick, but you don't know yet what's missing. B is better: ask for a real case first.
B* Ask what went wrong last time = Good choice! One real story shows you the column that nobody has thought of.
C Ask how many rows = That's useful later. B is better: first find out what the table must answer.
@map c 👂 Real case > r 📄 One row > g 🔒 Rules > b 🔨 Break it
- First the real case. Then say what one row is. {hot c} {c>r then}
- Then give it rules, and try to break it. {hot g} {r>g then} {g>b then}
@stall
r: He came back with four boxes on his paper.
p: When somebody wants shoes from my neighbour, he first looks at the feet. {table 👟}
j: And not at the shelf! I always begin with the shelf.
@lesson 👚 | Ask for a real case | Say what one row is | Try to break it
r: So the first tool isn't a command. It's a question.
j: And the second one is a sentence: one row is one fitting.
- Usha's sleeves fit now. On the page, eighteen questions wait, and one empty yellow slip.
`);
