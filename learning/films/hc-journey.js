LabFilm.kit("hc-journey", `
# hc-journey | 🧩 | Two puzzles in one box: / the cat has wheels
@title 🐱 🧩 🚗
- Somebody put two puzzles into one box, a cat and a car. Now the cat has wheels! {hop 1} {shake 3}
@scene ward | Emma, head nurse ; Radha, patient
- Radha waits for a blood test. Emma never asks: are you Radha? A tired person says yes. {table 🧪}
Emma: Please tell me your date of birth.
Radha: The fourth of March, 1962. {sign 👩 4 March 1962}
Emma: Your wristband says the fourteenth. {sign 🏷️ 14 March 1962}
Emma: Stop, please! This is the record of another person. {look emma}
@map a 👩 One Radha > c 📁 One record ; b 👩 Other Radha > c > d 🖥️ 9 systems
- The search showed only the year. Same name, same year, one click. {a>c 1962} {b>c 1962}
- Now two women share one record. And nine other systems have a copy. {no c} {c>d copy}
- Before lunch, 41 new items are in it. {num 41 | items of two women}
@stall
j: Then just press undo!
r: Doctors had already read it. There's no undo.
p: Sugar fell into my salt once. I looked for that button too! {table 🧂🥄}
@decide Two records look nearly the same | 📁
- Now you. The names are the same, but the dates of birth aren't. What do you do?
A Join them, it's surely one = If it's wrong, somebody must sort every item. C is better: keep both first.
B Make a new third record = Then the facts are in three places. C is better: keep both first.
C* Keep both, a person decides = Good choice! Two records can still be joined tomorrow.
@bars Who does each item belong to? | The visit number knows = 36 = 36 | +A doctor must ask = 5 = 5
- 36 items have a visit number. So the computer can sort them. {hot 1}
- Only five are left. But two of them are allergies! {show 2} {hot 2}
@scene ward | Emma, head nurse ; Radha, patient
- Both women are fine. And Radha has a new wristband. {sign 🏷️ 4 March 1962}
Radha: Does the desk now ask everybody for the full date? {look radha}
Emma: Yes. It takes 12 seconds longer. {num 12 | seconds more for each patient}
Radha: Take your time, please! {rule When you aren't sure, | don't join.}
@lesson 🧩 | When you aren't sure, don't join. | Keep where each item came from. | The wheels belong to the car!
r: When you aren't sure, don't join.
j: And keep where each item came from.
p: Dear cat, please give the wheels back to the car! {hop thing}
- On the page, you give points to the two Radhas. How many do they get?
`);
