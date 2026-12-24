LabFilm.kit("dl-cases", `
# dl-cases | 🎺 | One neighbour claps / for my trumpet
@title 🎺 👏
- Gopal plays the trumpet every evening. One neighbour claps! The others never complain. Nice people. {hop 1}
@place 🏥 Clinic one | 🏥 Clinic two | 🏥 Clinic three
- Three clinics try a new form for their visits. In six weeks, they send 64 wishes. {sign ✉️ 64 wishes}
- The top wish comes again and again: let us change the order of the fields! {sign 🔀 Change the order!} {hop 1}
@scene office | Mary, VP product ; Divya, product owner
Mary: That's clear. We build it! {sign 🛠️ Four weeks of work}
- The first clinic is delighted. So 40 clinics get the new tool. {table 🎁}
Divya: That was a month ago. How many of them use it today?
Mary: Three. {num 3 | of 40 clinics use it}
- That hurts. {look mary}
@stall
j: But it was the top wish! Somebody wanted it.
p: Somebody, yes. How many somebodies? {table 👏🎺}
@decide Only three clinics use the tool | 📝
- Now you. The list still has many wishes. What do you do next?
A Build the next wish = Then you trust the same list again. C is better: ask who wrote it.
B Send everybody a user guide = Perhaps they never needed the tool. C is better: ask who wrote the list.
C* Ask who wrote the wishes = Good choice! Don't only read the list. Look at the people behind it.
@bars 64 wishes, and who sent them | Clinic one = 41 = 41 | Clinic two = 19 = 19 | +Clinic three = 4 = 4
- 41 come from one clinic. Its manager writes nearly every day. {hot 1}
- And clinic three? Four wishes. Then nothing more. Not one word. {show 3} {cool 1} {hot 3}
@scene desk | Mary, VP product ; Divya, product owner
Mary: I thought silence meant they were happy. {look mary}
Divya: Let's ask them. {sign 📞 Calling clinic three}
- Twenty minutes later, they know what nobody had put on the list. {rule One loud voice | is not everybody.}
@lesson 🎺 | Count people, not messages. | Call the one who is silent. | Who still lives next door?
r: Count how many people need it, not how many messages come.
j: And call the one who says nothing.
p: My neighbours never complain about the trumpet. They moved out in spring! {hop thing}
- What did the silent clinic say? Guess first. Then open case five on the page.
`);
