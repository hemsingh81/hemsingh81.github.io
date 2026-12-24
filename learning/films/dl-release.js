LabFilm.kit("dl-release", `
# dl-release | 🚙 | Find reverse gear / before the narrow lane
@title 🚙 🐄
- Uncle drives into a narrow lane. There stands a cow. And now he looks for reverse gear! {shake 1}
@scene office | Mohan, project manager ; John, investment operations ; Swati, testing lead ; Amit, senior developer
Mohan: 96 percent of the tests pass. We are green! {num 96% | of the tests pass}
John: Good. Our managers already know: we start on Monday. {sign 📅 Start on Monday}
Swati: And if it fails on Monday? How long does it take to go back? {sign 🔙 How long?}
Amit: Maybe an hour? We've never tried it. {look amit}
John: Maybe? {look john}
@time 2:20 🏃 Must start | +2:30 📥 Data comes | 6:00 ⏰ Reports due
- On Friday they try it. The old way takes one person 3 hours and 40 minutes. {hot 3}
- So that person must start at 2:20. {hot 1}
- But the data comes at 2:30. There is no way back at all. {show 2} {no 1}
@stall
j: But the new reports are good!
p: Uncle's car is good too. The cow doesn't care. {table 🚙🐄}
@decide Friday evening. Start on Monday? | 📅
- Now you. The managers expect Monday. What do you tell John?
A* One week later, old and new together = Good choice! Two people make the old reports too. Then you only send the other files.
B Start, the tests are green = It may go well. But on a bad morning, John has nothing to send. A is better.
C Test until everything passes = Then you still can't go back. A is better: one week, old and new together.
@scene office | John, investment operations ; Amit, senior developer
- One week later. They have practised the way back, twice. {before 3 h 40 min} {after 15 min}
Amit: We need 15 minutes now. And we know when to decide: at 5:15. {hop amit}
John: Then I say: go! {rule A way back that nobody tried | is only a hope.}
@lesson 🚙 | Decide on proof, not on the date. | Practise the way back. | Find reverse before the cow
r: Decide on proof, and not on the date.
j: And practise the way back before you need it.
p: Uncle found reverse after an hour. The cow had gone home! {hop thing}
- On the page, a bad morning comes. The way back is ready. And somebody waits too long.
`);
