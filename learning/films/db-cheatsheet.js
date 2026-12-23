LabFilm.kit("db-cheatsheet", `
# db-cheatsheet | 👓 | New glasses / for a toothache
@title 👓 🦷
- Your tooth hurts, so you buy new glasses. Silly? With slow databases, people do it often. {hop 1}
@stall
r: One evening, the checkout was slow. {sign Checkout is slow}
j: Slow query? Add an index! That's a sorted list for finding things fast.
r: Maybe. But what is the database waiting for? {sign Waiting for what?}
p: My cousin had a toothache. The shop sold him glasses! {table 🦷👓}
@map a 📱 App > b 🗄️ Database > c 🔒 Lock ; b > d 💽 Disk ; b > e 📒 Log
- A slow database is often not working. It's waiting. {a>b order} {shake b}
- Maybe another user holds a lock, a sign that says: please wait. {hot c}
- Maybe it's fetching data from the slow disk. {cool c} {hot d}
- Or it's still writing its log, the diary of all changes. {cool d} {hot e}
@place | 🧠 Memory | 💽 Local disk | 🌍 Far region
- Why does it matter? Not all waits are the same size.
- Memory is about a thousand times faster than a local disk. {big 1} {num 1,000 | times faster}
- A region far away is slower again. So move work to a faster step. {shake 3} {rule First find the wait, | then change something.}
@decide A query hangs. Someone else holds the lock | 🔒
- Now you. A query hangs, and somebody else holds the lock. What do you do first?
A Add an index = An index doesn't open this lock, and every write gets more work. B is better: find who is blocking.
B* Find who is blocking = Good choice! Look for the first one in the queue. It's usually a long transaction, a group of changes.
C Buy a bigger server = The bigger server would wait at the same lock. B is better: find who is blocking.
@compare ⏳ It waits for | 🔎 You look for
- Each wait shows you another place to look. {left A lock} {right The first in the queue}
- For the log, look for many tiny changes. {left The log} {right Many tiny changes}
- For the disk, look for questions that read too much. {left The disk} {right Reading too much}
@lesson 👓 | Slow often means waiting. | Ask: waiting for what? | Then repair
r: A slow database is often a waiting database.
j: So I ask what it's waiting for, and then I repair.
p: And my cousin sees his toothache very clearly now! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
