LabFilm.kit("de-oltp-ingestion", `
# de-oltp-ingestion | 🐟 | "What's new?" / And the shop stands still
@title ❓ 🛒
- One friendly little question. And nobody in the shop can pay. {shake 2}
@scene control | Suresh, database admin ; Rahul, data engineer
- Tuesday, 11:20. Customers look at a circle that turns and turns. {alarm}
Suresh: 212 are waiting in line, behind one program. {sign 🧍🧍🧍 212 are waiting}
Rahul: That's my report. But it only reads! {look rahul}
Suresh: And while it reads, nobody can write. {dark}
@bars Rows in the orders table | It reads = 600 = 600 million | +New rows = 1 = 40,000
- Every hour, it asks: what's new? And it reads 600 million rows. {hot 1}
- Only 40,000 of them are new. {show 2} {hot 2}
@stall
p: A man asked me what's new, and read my whole menu. At noon! {table 📜🐟}
p: Next day, he only asked for new dishes. Then he ordered the fish. It's gone since Monday!
@map a 🛒 Orders > b 🔖 What's new? > c 📊 Report
- It's the same here. A customer cancels, and the shop deletes the order. {no a}
- A row that is gone can't answer. {a>b nothing} {sign 🕳️ No answer}
- So 3,100 cancelled orders stay in the report. {num 3,100 | orders that don't exist}
@decide New, changed, and gone | 🔎
- Now you. How do you find all three, and leave the shop alone?
A Copy it all, every hour = It's complete, but much too heavy. B is better: read the list of changes.
B* Read the list of changes = Good choice! The database writes it, and it's short. It knows what's gone, too.
C Ask only at night = Then the shop is calm. But a deleted row still can't answer. B is better: read the list.
@scene control | Suresh, database admin ; Rahul, data engineer
- A few weeks later, 11:00. All is quiet. {sign ✅ All quiet}
Suresh: When does your new program start? {look suresh}
Rahul: It's running now. {hop rahul}
Suresh: I keep that list for seven days. Don't be away longer! {sign 📖 7 days}
- That's the price. {rule Don't read the whole shop. | Read what has changed.}
@lesson 🐟 | Reading can stop a shop. | The list knows what's gone. | Ask about the fish
r: Reading isn't free. Somebody waits behind you.
j: So read the list of changes. It also knows what's gone.
p: Now I write on the door: no fish! And he asks me why. {hop thing}
- On the page, a list that nobody reads fills a whole disk. Find out how to stop it.
`);
