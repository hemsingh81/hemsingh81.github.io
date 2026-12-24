LabFilm.kit("net-interview-tier2", `
# net-interview-tier2 | ♟️ | Two brothers, / one chess board
@title ♟️ ✉️
- You think about your next move. Meanwhile, somebody took your queen. {shake 1}
@stall
p: My two brothers play chess by post. One letter was slow. {table ♟️✉️}
p: It moved a queen that was already gone! {sign ✉️ Queen takes ... nothing}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Two scanners report the same parcel. Both save. Who wins? {sign 📦 One parcel, two scanners}
Neha: The last one. It's the newest.
Kavita: And how do you know that? {look kavita}
- The second question. It gets very quiet. {dark}
@scene harbour | Divya, product manager ; Manoj, platform lead
Divya: A retailer is on the phone. Their parcel was out for delivery! {sign 📞 Where's my parcel?}
Divya: Now it's back at the depot? {look divya}
Manoj: It never came back. Only the old news came late. {table 📦📟}
@map a 📟 Scanner A > c 🗄️ Parcel ; b 📟 Scanner B > c
- So give the parcel a version number. Both scanners read 1. {c>a version 1} {c>b version 1}
- A saves first. The number was right, so now it's 2. {a>c I saw 1} {ok a} {sign Now it's version 2}
- B saw 1 too. But it's 2 now. Stop! {b>c I saw 1} {no b} {cut b>c}
@place 1 | ✋ Too late | +👀 Look again | +🤔 Then decide
- B isn't lost. It hears: somebody was here before you. {bubble 1 Too late!}
- It reads the parcel again, and then it decides. {show 2} {show 3}
@decide B's own news is older | 📟
- Now you. The saved news is newer. What does B do?
A* Leave the newer news = Good choice! The version finds the clash. Your rule decides who wins.
B Save it anyway = Then the parcel goes backwards in time. A is better: leave the newer news.
C Try again for ever = Old news doesn't get newer. A is better: leave the newer news.
@scene office | Kavita, interviewer ; Neha, candidate
Neha: Nobody waits. But sometimes a scanner must do it again. {sign ⚖️ That's the price}
Kavita: And how do you know who was first?
Neha: The row has a number. I look before I save! {rule Before you save, | check who was there first.}
@lesson ♟️ | Give each row a version. | Your rule decides who wins. | Look at the board!
r: The version finds the clash.
j: And our rule decides who wins.
p: My brothers still play the same game. For eleven years now! {hop thing}
- On the page, every good answer gets a second question. Try them aloud.
`);
