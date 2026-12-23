LabFilm.kit("db-postgres-scale", `
# db-postgres-scale | 🚲 | Don't leave your hat / in the rented bicycle
@title 🚲 👒
- A town has a few bicycles for everybody. You ride, you bring it back. Don't forget your hat. {hop 1}
@stall
r: On TV they showed ShopScale. Then the database said: sorry, too many clients. {sign Sorry, too many clients}
j: So we need a bigger database!
r: Of 1,000 connections, only 146 were working. {sign 146 of 1,000 at work}
p: Everybody has a bicycle, and nobody rides? {table 🚲🚲}
@map a 📱 App > d 🐘 Postgres ; b 📱 App > d ; c 📱 App > d
- A connection is an open line to the database. In PostgreSQL, each one costs a whole process.
- Every copy of the app kept many lines open, just in case. {a>d mine} {b>d mine}
- Then the next one came, and there was no line left. {c>d hello?} {no c}
@map a 📱 App > p 🚲 Pooler > d 🐘 Postgres ; b 📱 App > p ; c 📱 App > p
- So we put a pooler in the middle. It lends lines. {hot p}
- An app gets one for a short piece of work, and gives it back. {a>p please} {p>d work}
- Then the next app gets the same line. A few are enough for many. {c>p please} {ok c}
@decide Your app saves a setting on its line | 👒
- Now you. Your app saves a setting on its line, and needs it later. But the lines are shared now. What do you do?
A Trust it, it's saved = Next time you get another line, and a stranger gets your setting. B is better: send it with the work.
B* Send it with each work = Good choice! The setting lives only as long as this piece of work. Nothing stays in the basket.
C Keep the line all day = Then we're back at the start, and the lines run out. B is better: send it with the work.
@compare 👍 You get | 🧾 You pay
- Few lines serve many apps. {left Few lines, many apps}
- But nothing personal stays on a line. {right Nothing stays saved} {rule Borrow a line, | give it back clean.}
@lesson 🚲 | Lines cost, so share them. | Give them back quickly. | Leave nothing behind
r: Every line costs, so share them.
j: Borrow one, work, give it back, and leave nothing on it.
p: So who is riding through the town with my hat? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
