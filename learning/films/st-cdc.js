LabFilm.kit("st-cdc", `
# st-cdc | 🙋 | Who isn't here? / Raise your hand!
@title 📋 🙋 ❓
- Some things are gone. And nobody tells you. {hop 3}
@scene office | Kiran, operations ; Rahul, data
Kiran: A customer wants our 60 rose kulfis. {sign 🌹 Rose: 60}
Rahul: Good! My screen says that we have them.
Kiran: We poured them away. Two days ago. {look kiran}
- The kitchen took rose out of the table. But the screen still shows it. {shake rahul}
Kiran: He wants them for his parents. It's their golden wedding.
@stall
p: My old teacher asked every morning: who isn't here? {table 📋🙋}
j: And who raised a hand?
p: Nobody! So she was always happy. {sign 😀 Everybody is here}
@map t 🗄️ Table > p 🔎 Program > s 🖥️ Screen
- Rahul's program does the same. Every minute, it asks the table: what's new? {t>p new?}
- A row that's gone can't answer. {no t}
- So the screen never hears about it. {cut p>s}
- And for two days, there's no error anywhere. {hot s}
@place 📖 The book | +🗄️ The table | +🌹 Rose
- But a database has a book. Each change goes in there first. {show 2} {1>2 change}
- Also this one: rose was 60, and now it's gone. {show 3} {no 3}
@decide How does the screen hear about every change? | 🖥️
- Now you. How does Rahul repair it?
A Ask every second = It's faster, but what's gone still can't answer. C is better.
B Send a second message = If the program stops in between, one of them is missing. C is better.
C* Read the book = Good choice! Every change is in there, also the last one.
@scene office | Kiran, operations ; Rahul, data
Rahul: Now I read the book of the database. {table 📖}
Kiran: And if I take something out? {hop kiran}
- She takes a tray away and counts. 26 seconds later, all four screens know it. {sign ✅ 26 seconds}
- {rule Don't ask what's there. | Read what has changed.}
@lesson 🙋 | What's gone can't answer | First a photo, then every change | Read the book of the database
r: This is called change data capture.
j: And begin with a photo of the table. Or your screen is empty at first.
p: My teacher? One day, we all stayed at home. She was very happy! {hop thing}
- On the page, a very old book solves the last question.
`);
