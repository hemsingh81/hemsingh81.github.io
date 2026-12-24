LabFilm.kit("db-postgres-mvcc", `
# db-postgres-mvcc | 📰 | Wait, Grandpa / is still reading!
@title 👴 📰 📰
- Old newspapers, up to the ceiling. May we throw them out? No! Grandpa is still reading one. {hop 1}
@scene office | Kiran, on-call lead
- Monday, 07:40. Kiran is alone in the office.
Kiran: The payments disk is 92 percent full. {alarm} {sign 92% full}
Kiran: Hello? Who fills a disk on a weekend? {alarm off} {look kiran}
- Only the coffee machine answers. {table ☕}
@bars The payments on the disk | Real data = 60 = 60 GB | +Disk used = 400 = 400 GB
- The real data needs 60 gigabytes. {hot 1}
- The disk holds 400. {show 2} {hot 2}
@map a 👤 Reader > b 📰 Old rows ; c 🧹 Cleaner > b
- When a payment changes, this database writes a new row. The old one stays. {hot b}
- So somebody who is still reading can finish in peace. {a>b reading}
- Later a cleaner takes the old rows away. But only when nobody needs them. {c>b away?}
@stall
j: Then the cleaner is asleep. Wake it up!
r: It was working all the time. It just wasn't allowed to throw anything away. {sign The cleaner is working}
p: So who is still reading? {table 👴📰}
@decide The disk fills, the cleaner runs | 🧹
- Now you. The cleaner runs, and the disk still fills. What do you do first?
A Buy a bigger disk = That gives you time, but the pile still grows. C is better: look for the old reader.
B Run the cleaner more often = It comes more often, and still can't take anything. C is better: look for the old reader.
C* Look for work left open = Good choice! End that old work, and the cleaner can start.
@scene office | Nisha, PostgreSQL engineer ; Kiran, on-call lead
Nisha: Here. A finance report, open for eleven days. {sign Open for 11 days}
Nisha: The laptop was closed long ago. The report never ended. {table 💻}
Kiran: And the whole database waited for one closed laptop? {look kiran}
Nisha: Yes. From today, it waits 15 minutes. {rule Keep your work short, | so the cleaner can clean.}
@lesson 📰 | Every change leaves an old row. | One old reader stops the cleaning. | Set a time limit
r: Every change leaves an old row behind.
j: And one forgotten reader stops the cleaning. So set a time limit.
p: Grandpa, you have until Sunday. Then the paper goes! {hop thing}
- On the page, a second alarm rings at 09:30. That one could stop every payment.
`);
