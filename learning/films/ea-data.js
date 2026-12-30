LabFilm.kit("ea-data", `
# ea-data | 🐕 | Whose dog / is this?
@title 🐕 ❓
- A friendly dog sits in the street. Everybody gives him food. But whose dog is he? {hop 1}
@scene home | Radha, plumber
- Radha repairs pipes. Today, three letters came from one company. {table ✉️✉️✉️}
Radha: Welcome. Goodbye. Dear Mister. {sign Welcome! Goodbye!}
Radha: Do they know who I am? {look radha}
@scene office | Rajesh, CEO ; Nisha, head of data
Rajesh: How many customers do we have? {table 📋}
Nisha: I can give you six answers. {num 6 | records of one plumber}
Rajesh: And who says which one is right?
- Nisha turns the page. There's no name on it. {dark}
@stall
p: The brown dog at the corner? Everybody feeds him. Nobody owns him. {table 🐕🥣}
j: So who takes him to the doctor?
r: Data is the same. It needs one owner, with a name. {sign 🙋 One owner, with a name}
@map a 💳 Payments > c 👩 One Radha ; b 📣 Marketing > c ; c > +d 📊 Report
- Then the owner of the word "customer" gives her one number. {a>c} {b>c}
- Now the report counts her once. {show d} {c>d 1 customer} {ok d}
@decide Your team wants to rename a column | 🏷️
- Now you. The old name is ugly. But somebody may read it. What do you do?
A Rename it tonight = Then a report can break, and nobody hears it. B is better: tell the readers first.
B* Tell the readers first = Good choice! They get time, and no report goes wrong in silence.
C Never change it = Then ugly things stay for ever. B is better: tell the readers first.
@scene home | Radha, plumber
- The next letter comes. Only one. {table ✉️🥪}
Radha: Nine copies of my file. Seven are gone. {sign 9 copies, 7 are gone}
Radha: And one name, with a phone number. {hop radha}
- That's all she wanted. {rule First an owner, | then the tools.}
@lesson 🐕 | Every dataset has one owner. | One customer, one record. | Ask whose it is
r: Give your data one owner, with a name.
j: And make one customer out of six.
p: And the brown dog? He's mine now. He signed with his foot. {hop thing}
- On the page, you follow the plumber's letter through nine places.
`);
