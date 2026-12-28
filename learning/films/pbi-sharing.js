LabFilm.kit("pbi-sharing", `
# pbi-sharing | 👛 | Not into / my till
@title 👛 👀 📱
- It takes ten seconds to share a page. It takes a day to do it well. {hop 2}
@scene desk night | Sunita, owner ; Geeta, Lake Road
- Friday evening. Sunita wants to be nice, and she presses Share. {sign 📱 Share}
Geeta: I can see all the shops! Pankaj is at minus seven hundred! {hop geeta}
- She laughs, and she phones him. Pankaj doesn't laugh. {dark}
@scene warehouse | Pankaj, runs Station ; Rohan, junior developer
- On Monday, one row is missing. {sign 2 of 3 shops}
Rohan: Did you forget it? {look rohan}
Pankaj: No. I don't write for the whole market. {shake pankaj}
@stall
p: I've also got a till. I hang a cloth over it! {table 👛🧣}
r: The cloth hides it. But anybody can lift the cloth.
@map a 📱 Who looks? > b 📋 The list > c 🏪 Shops > d 📒 Cash book
- So the model asks first: who's looking? {hot a}
- A small list knows which shop belongs to whom. {a>b} {hot b}
- Geeta gets one shop, and 206 rows out of 627. {b>c} {c>d}
@decide Geeta still sees all three shops | 🔑
- Now you. The rule is right, and Rohan has tested it. So why?
A The rule is too slow = A slow rule still works. C is better.
B Her phone is too old = The phone only shows what it gets. C is better.
C* She may change the model = Good choice! The rule doesn't stop people who may change it.
@scene office night | Rohan, junior developer ; Nisha, data
- Now Geeta may only read. Rohan sits there, and he waits for one row. {sign 🕘 21:28}
Rohan: He's written it! {hop rohan}
- {rule Builders see everything. | Readers see their own.}
@lesson 👛 | Hiding isn't protecting | One list, one rule | Who has the key?
r: Hiding a page isn't protecting it.
j: One list and one rule are enough for everybody.
p: And I put a lock on my till. No more cloth! {hop thing}
- On the page, you'll see who opened Pankaj's till in the end.
`);
