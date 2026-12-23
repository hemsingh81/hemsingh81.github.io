LabFilm.kit("db-cloud-migrations", `
# db-cloud-migrations | 🐠 | Count the fish, / keep the old tank
@title 🐠 🫧 🐠
- Moving a chair is easy. Moving a tank full of living fish is not. {hop 1}
@stall
r: ShopScale had to move a database that never sleeps. {sign The database must move}
j: Copy everything, switch, finished!
r: The copy is the easy part. New payouts arrive while you copy. {sign It changes while you copy}
p: I moved my fish once. One was born on the way! {table 🐠🪣}
@map a 🗄️ Old > b 🆕 New ; a > +c 📒 Log ; c > b
- First, take a picture of all the data at one moment. {a>b copy}
- The log is the database's diary. It knows every later change. {show c} {hot c}
- So the new one replays the diary, from exactly that moment. {c>b changes} {ok b}
@place | 🔢 Count | +🏷️ Compare rows | +🔎 Real questions
- The tool says: completed. But is it correct? {sign Completed!}
- Count the rows on both sides, then compare what's inside. {hot 1} {show 2}
- Then ask both databases the same real questions. {show 3}
- For one merchant, the old one said 212 rows, the new one 211. {num 211 | rows, not 212}
- The reason was one email with a capital letter. {rule Completed is a word. | Correct is a check.}
@decide Switch night. One check is red | 🚦
- Now you. It's the night of the switch. One check is red, and everybody is tired. What do you do?
A Switch, repair later = Then real orders may go wrong, and nobody knows how many. C is better: don't switch tonight.
B Skip that check = The check found something before your customers did. C is better: don't switch tonight.
C* Don't switch tonight = Good choice! The old database still works. Find the reason, practise, and try again.
@compare 👍 You get | 🧾 You pay
- After the switch, new changes also flow back to the old one. So you can return. {left A way back}
- But two systems run together, and that costs extra. {right Two systems at once}
- A small database that may stop for a while doesn't need all this. {left No long stop} {right Practice and checks}
@lesson 🐠 | Copy, then follow the diary. | Compare before you switch. | Keep a way back
r: Copy once, then follow the diary.
j: Compare both sides, and keep a way back that loses no orders.
p: So I count my fish, and I keep the old tank full! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
