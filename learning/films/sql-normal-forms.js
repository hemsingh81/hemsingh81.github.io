LabFilm.kit("sql-normal-forms", `
# sql-normal-forms | 🔑 | Five copies of a key, / and one new lock
@title 🔑🔑🔑🔒
- Five people have a key. Then somebody changes the lock. {hop 1}
@scene desk night | Sunita, shop owner ; Kavya, customer support ; Neha, junior developer
- Saturday evening. At nine, a van leaves with silk. Somebody must call the dealer. {table ☎️}
Kavya: He's in our list thirty times. With three phone numbers! {sign ☎️ Which one?}
Sunita: At noon I called one. It was a dentist. {hop sunita}
@bars Rows with this number | 7712 = 23 = 23 | +7721 = 6 = 6 | +7790 = 1 = 1
- 23 rows say the same. So it must be right? {hot 1}
- No. That's the dentist. And six rows are a typing mistake. {show 2} {hot 2}
- And one single row is right. Somebody changed only that one. {show 3} {hot 3} {sign ✅ 7790}
@stall
p: I have five keys for my stall. Last month, I got a new lock. {table 🔑🔒}
r: And how many keys still fit? {sign 1 of 5}
@decide Where should the phone number live? | ☎️
- Now you. The number changes again next year. Where do you write it?
A* Once, in a table of dealers = Good choice! One row for each dealer. Change it there, and it's right everywhere.
B In all 30 rows, very carefully = One day, somebody forgets a row. A is better: write it once.
C Take the one that's there most = You'd call the dentist. A is better: write it once.
@map d 🧑 Dealer > b 🧾 Bills > l 📏 Lines ; c 🧵 Cloth > l
- So they split the list. The dealer has the phone number, and nobody else. {hot d} {d>b who}
- And the cloth knows how to wash it. {hot c} {c>l what}
@scene desk night | Kavya, customer support ; Sunita, shop owner
- Ten to nine. The dealer has one row now, and one number. {table ☎️🧵}
Kavya: He's packing twelve metres. But he asks which number is ours. He has three! {hop kavya}
Sunita: Tell him about the new lock. {rule Who decides this value? | It lives there, once.}
@lesson 🔑 | The key | The whole key | Nothing but the key
r: For each value, ask who decides it.
j: The key, the whole key, and nothing but the key!
p: My keys? I threw four away. {hop thing}
- On the page, you split the list into four tables.
`);
