LabFilm.kit("db-postgres-mvcc", `
# db-postgres-mvcc | 📰 | Wait, Grandpa / is still reading!
@title 👴 📰 📰
- Old newspapers, up to the ceiling. May we throw them out? No! Grandpa is still reading one. {hop 1}
@stall
r: A table in our PostgreSQL database grew and grew. Now it was 400 GB. {sign 400 GB}
r: But only 41 of that was real data. {sign Only 41 GB is real}
j: Then the cleaner is asleep. Start it again!
r: It was working all the time. It just couldn't throw anything away. {sign The cleaner is working}
p: So who is still reading? {table 👴📰}
@place 1 | 📰 Old row | +🗞️ New row
- This database never writes over a row. {hot 1}
- A change puts a new version next to the old one. {show 2} {hot 2}
- So a reader can calmly finish the old one. Nobody waits for anybody. {cool 1} {bubble 1 still true for me}
@map a 👤 Reader > b 📰 Old rows ; c 🧹 Cleaner > b
- Later a cleaner takes the old versions away. It's called vacuum. {c>b away?}
- But only if nobody can still need them. {a>b reading} {hot a}
- And one reader had opened his work 11 days ago. Then he closed the laptop. {num 11 days | still open}
- So the cleaner had to leave everything, in every table. {no c} {shake b}
@decide The table grows, the cleaner runs | 🧹
- Now you. Where do you look first?
A Buy a bigger disk = That gives you time, but the pile still grows. B is better: look for the old reader.
B* Who has been open for days? = Good choice! Close that old work, and the cleaner can start. Then set a time limit.
C Run the cleaner more often = It comes more often, and still can't take anything. B is better: look for the old reader.
@compare 👍 Old versions | 🧾 The price
- Readers and writers don't block each other. That's the gift. {left Nobody waits} {left Calm reading}
- The price is cleaning, every day. {right Old rows take space} {right Cleaning, every day}
- And one who never finishes stops it all. {rule Keep your work short, | so the cleaner can clean.}
@lesson 📰 | Every change leaves an old row. | One long reader stops cleaning. | Set a time limit
r: Every change leaves an old row behind.
j: And one forgotten reader stops the cleaning. So set a time limit.
p: Grandpa, you have until Sunday. Then the paper goes! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
