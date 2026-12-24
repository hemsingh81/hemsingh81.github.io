LabFilm.kit("db-postgres-scale", `
# db-postgres-scale | 🚲 | Don't leave your hat / in the rented bicycle
@title 🚲 👒
- You rent a bicycle, you ride, you bring it back. But where's your hat? {hop 2}
@scene office | Vikram, technology chief ; Nisha, PostgreSQL engineer ; Kiran, on-call lead
- It's 19:01. A laptop leans against the kettle. One more minute! {table 💻🫖}
Vikram: There! That's us, on national TV! {hop vikram}
Nisha: And our database is half asleep. It's a good evening. {sign Only 25% busy}
- Kiran isn't watching the advert. She's watching a line that climbs. {look kiran}
Kiran: 19:06. The database lets nobody in. {alarm} {sign Sorry, too many clients}
@bars 1,000 lines to the database | Working = 146 = 146 | +Only waiting = 854 = 854
- Each copy of an app keeps its own lines open, just in case. Now all 1,000 are taken.
- But only 146 are working. {hot 1}
- And 854 are doing nothing. {show 2} {hot 2}
@scene office | Vikram, technology chief ; Nisha, PostgreSQL engineer
- The next morning, the kettle has its place back. {table 🫖}
Vikram: So we need a bigger database? {look vikram}
Nisha: No. Everybody owns a bicycle, and nearly nobody rides. We should rent them out. {table 🚲🚲}
@map a 📱 App > p 🚲 Pooler > d 🐘 Postgres ; b 📱 App > p ; c 📱 App > p
- So a pooler stands in the middle. It lends the lines. {hot p}
- An app gets a line for a short piece of work, and gives it back. {a>p please} {p>d work}
- Then the next app gets the same line. {c>p please} {ok c}
@decide Your app needs its setting again | 👒
- Now you. Your app left a setting on its line, and it needs it again. What do you do?
A* Send it with each work = Good choice! The setting lives only as long as this piece of work. No hat stays in the basket.
B Trust it, it's saved = Next time you may get another line, and a stranger has your setting. A is better: send it with the work.
C Keep the line all day = Then the lines run out again. A is better: send it with the work.
@compare 🚲 You get | 👒 You must
- Now 95 lines are enough for 120 copies of the apps. {left 95 lines, not 1,000}
- But nothing personal may stay on a line. {right Take your hat} {rule Borrow a line, | give it back clean.}
@lesson 🚲 | Lines cost, so share them. | Borrow one, work, return it. | Leave nothing behind
r: Every line costs, so share them.
j: Borrow one, work, return it, and leave nothing on it.
p: So who is riding through the town with my hat? {hop thing}
- On the page, one forgotten setting sends a payment to the wrong table.
`);
