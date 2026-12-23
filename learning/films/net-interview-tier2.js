LabFilm.kit("net-interview-tier2", `
# net-interview-tier2 | ♟️ | Two brothers, / one chess board
@title ♟️ 🤔
- You think about your move for a long time. Meanwhile, somebody moved your queen. {shake 1}
@stall
r: An interview question. Two scanners read the same parcel at the same moment. {sign 📦 One parcel, two scanners}
r: One says: arrived at the depot. The other says: out for delivery. {sign Arrived? Or out for delivery?}
j: The last one wins. It's the newest!
p: Not always. My two brothers play chess by post. The slow letter comes last. {table ♟️✉️}
@map a 📟 Scanner A > c 🗄️ Parcel ; b 📟 Scanner B > c
- Both read the parcel. It has a version number: 1. {c>a version 1} {c>b version 1}
- A saves first, and says: I saw version 1. That's right, so now it's 2. {a>c I saw 1} {ok a} {sign Now it's version 2}
- B also says: I saw version 1. But it's 2 now. Nothing is saved. {b>c I saw 1} {no b}
@place 1 | ✋ Stop | +👀 Look again | +🤔 Then decide
- B isn't lost. It gets a clear message: somebody was here before you. {bubble 1 Too late!}
- So it reads the parcel again, and then decides. {show 2} {show 3}
@decide Scanner B has read it again | 📟
- Now you. Its own news is older than what's saved. What does it do?
A Save it anyway = Then the parcel goes backwards in time. B is better: leave the newer news.
B* Leave the newer news = Good choice! The version finds the clash. Your rule decides who wins.
C Try again for ever = Old news doesn't get newer. B is better: leave the newer news.
@compare 👀 Check at the end | 🔒 Lock at the start
- Checking when you save is called optimistic. Nobody waits. {left Nobody waits} {left Sometimes do it again}
- A lock is safe too, but the others must wait. So keep it short. {right The others wait} {right Only for short work}
- Before you save, check that nobody was there first. {rule Before you save, | check who was there first.}
@lesson ♟️ | Give each row a version. | Your rule decides who wins. | Look at the board!
r: Give the row a version, and check it when you save.
j: The version finds the clash. Our rule decides who wins.
p: My brothers still play the same game. For eleven years now! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
