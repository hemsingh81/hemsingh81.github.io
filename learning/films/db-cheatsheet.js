LabFilm.kit("db-cheatsheet", `
# db-cheatsheet | 👓 | New glasses / for a toothache
@title 👓 🦷
- Your tooth hurts, so you buy new glasses. Silly? Wait until something is slow, and everybody is in a hurry. {hop 1}
@stall
r: One evening I sat next to a team, and their checkout was slow. {sign 🐢 The checkout is slow}
j: Slow? Add an index! That's a sorted list for finding things fast.
p: My cousin had a toothache. The nearest shop sold glasses. So he bought glasses! {table 🦷👓}
@scene office night | Amit, checkout lead ; Rahul, senior DBA
Amit: Nothing moves! Give me two minutes, I'll add an index. {alarm} {table 💻☕}
Rahul: One question first. What is the database waiting for? {look rahul}
- It's very quiet. Nobody has looked. {alarm off} {dark}
@map a 📱 App > b 🗄️ Database > c 🔒 Lock ; b > d 💽 Disk ; b > e 📒 Log
- A slow database often isn't working. It's waiting. {a>b order} {shake b}
- For the slow disk, perhaps. Or for its log, the diary of all changes. {hot d} {hot e}
- Or for a lock: somebody else is using this row. {cool d e} {hot c}
@decide The database says: I wait for a lock | 🔒
- Now you. It's a lock. What do you do first?
A Add the index = The index doesn't open the lock, and every write gets more work. C is better: find who is in front.
B Buy a bigger server = The bigger server waits at the same lock. C is better: find who is in front.
C* Find the first in the queue = Good choice! It's usually one long transaction, a group of changes that isn't finished.
@place 💤 Long change | +🛒 Order | +🛒 Order | +🛒 Order
- There it is. One long change stands in front. {hot 1}
- And behind it, one order after the other. {show 2 3 4} {sign One in front, all the others wait}
@scene office night | Amit, checkout lead ; Rahul, senior DBA
Amit: It runs again. And my index? {sign ✅ The queue moves}
Rahul: Every new order would have to write it too. For nothing. {look rahul}
- So look first. {rule First find the wait, | then change something.}
@lesson 👓 | Slow often means waiting. | Ask: waiting for what? | Then repair
r: A slow database is often a waiting database.
j: So I ask what it's waiting for, and then I repair.
p: My cousin sees his toothache very clearly now! {hop thing}
- On the page, eight kinds of waits stand in one table. Find yours.
`);
