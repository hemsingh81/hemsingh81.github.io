LabFilm.kit("db-cloud-migrations", `
# db-cloud-migrations | 🐠 | Count the fish, / keep the old tank
@title 🐠 🫧 🐠
- Moving a chair is easy. Moving a tank full of living fish is not. {hop 1}
@scene desk | Vikram, technology chief ; Rahul, senior DBA ; Nisha, PostgreSQL engineer
- Monday morning. A letter has come. On page two, one row is bold. {table 📄} {sign One bold row}
Vikram: It's a date. On that day, they turn off the power in our server room.
Rahul: Every order that we've ever taken is in there. {look rahul}
Nisha: That's in eight weeks. And our merchants get their money every hour. {sign 8 weeks}
@stall
j: So copy everything, switch, finished!
p: I moved my fish once. One was born on the way! {table 🐠🪣}
@map a 🗄️ Old > b 🆕 New ; a > +c 📒 Log ; c > b
- First, take a picture of all the data at one moment. {a>b copy}
- But new payouts keep coming. The log, the database's diary, writes down each one. {show c} {hot c}
- So the new database replays the diary, from exactly that moment. {c>b changes} {ok b}
@scene office night | Nisha, PostgreSQL engineer ; Rahul, senior DBA
- The night of the switch. It's 02:22. {sign 02:22}
Nisha: Both sides are equal. Wait. No. One row is different. {num 1 | row is different}
Rahul: One row, and we're all tired. Can't we look at it tomorrow? {look rahul}
@decide One row is different | 🚦
- Now you. It's your decision. What do you do?
A Switch, look tomorrow = Then a real payout may be wrong, and perhaps it isn't the only one. B is better: don't switch tonight.
B* Don't switch tonight = Good choice! The old database still works. Find that row, and try again another night.
C Copy everything again = That takes hours, and you still don't know the reason. B is better: don't switch tonight.
@map b 🆕 New > a 🗄️ Old
- Another night, all is equal, and they switch. Now the changes flow back to the old one. {b>a changes}
- For two weeks, they pay for both. And for two weeks, they can go back. {ok a} {sign 2 weeks with a way back}
- Then the old one may rest. {rule First build the way back, | then go forward.}
@lesson 🐠 | Copy, then follow the diary. | Compare before you switch. | Keep a way back
r: Copy once, then follow the diary.
j: Compare both sides, and keep a way back.
p: So I count my fish, and I keep the old tank full! {hop thing}
- On the page, four bugs hide behind words that both databases use.
`);
