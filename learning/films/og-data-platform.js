LabFilm.kit("og-data-platform", `
# og-data-platform | 🍒 | Two cherries, one stem. / Is that one, or two?
@title 🍒 🤔
- The doctor says: only one fruit a day! Here are two cherries on one stem. Is that one? {hop 1}
@scene rig | Emma, drilling engineer ; Rohan, junior developer
Rohan: So this is Heron 7. One hole in the seabed, one well. Easy! {sign One hole, one well}
Emma: Down there, it has two paths. We drilled the second one from the side. {sign One hole, two paths}
Rohan: Then is it one well, or two? {look rohan}
@map a 📍 Heron 7 > b 🕳️ Path one ; a > c 🕳️ Path two
- It's like the cherries. One stem at the top, and two paths below. {a>b down} {a>c down}
- The boss pays for inspections, and counts one. {hot a} {sign Budget: 1}
- Maintenance looks after the steel pipes, and counts two. {cool a} {hot b c} {sign Maintenance: 2}
@scene office | John, operations director ; Mary, production manager ; Emma, drilling engineer ; James, maintenance manager
John: How many wells do we have?
Mary: 150! {sign 150}
Emma: My list says 231. {sign 150 or 231}
James: And mine says 251. {sign 150 or 231 or 251}
John: A well is a hole in the ground. You can count holes! {look john}
@bars Count what? | Wells that produce = 150 = 150 | +All wells = 218 = 218 | +All paths = 251 = 251
- Mary was right. 150 wells produce oil. {hot 1}
- James was right too, and counted paths. {show 3}
- And John needs this one. Nobody had it! {show 2} {hot 2}
@decide 14 lists, 702 spellings | 📋
- Now you. The same well has many names. How do you make one list?
A Buy a bigger system = It doesn't know what you call a well. B is better: rules, then people.
B* Rules first, people for the rest = Good choice! The last 13 names needed somebody who knows the field.
C Let the software guess = Then two wells become one, and nobody sees it. B is better: rules, then people.
@scene office | John, operations director ; Nisha, data engineer
- Six months later. {sign Six months later}
John: Are the 14 old lists gone?
Nisha: Ten are. Two old programs still need the others. {sign 4 old lists still live}
John: But I know what my number counts. {rule First say what you count. | Then count.}
@lesson 🍒 | First say what you count. | One well, one ID, many old names | One stem, two cherries, one doctor
r: Agree on the word before you count.
j: Then give each well one ID.
p: The doctor laughed. Now it's one cherry a day! {shake thing}
- On the page, the finance team still says 209. And that's all right.
`);
