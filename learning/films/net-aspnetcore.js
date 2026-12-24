LabFilm.kit("net-aspnetcore", `
# net-aspnetcore | 🪥 | One toothbrush / for the whole hotel
@title 🏨 🪥
- In a hotel, all guests share the lift. But please, not the toothbrush! {hop 2}
@scene desk | Divya, product manager ; Sanjay, security engineer
- The phone rings. A shop for homeware is very angry. {sign 📞 10:05, a retailer calls}
Divya: Their customers see the logo of a sports shop! {sign 🏷️ The wrong logo}
Sanjay: Is it only the logo? {look sanjay}
Divya: No. The address for returns is wrong, too. {sign 📦 The wrong address, too}
Sanjay: How many pages show this, right now? {sign ❓ How many pages?}
- Nobody knows. {dark}
@stall
r: In October, one line of code made this service much faster. {sign ⚡ Fast, thanks to one line}
r: But now, all shops used one object. It was made for one request.
p: One toothbrush, for the whole hotel! {table 🏨🪥}
@map a 🏬 Shop one > c 🧺 Shared cache > d 🪥 One session ; b 🏟️ Shop two > c
- Two shops ask in the same moment. {a>c my logo?} {b>c my logo?}
- Both questions go through the same database session. {hot d} {c>d whose?}
- And shop one gets the logo of shop two. {c>a wrong logo} {no a}
@scene office | Neha, developer ; Deepak, test lead ; Manoj, platform lead
Neha: How did this pass every test for two months? {sign ✅ Two months, all green}
Deepak: My tests asked for one shop at a time. {look deepak}
Manoj: And the automatic check was off. Everywhere. {sign 🔕 The check was off}
@decide The line is repaired. What about the next one? | 🔧
- Now you. How do you stop the next mistake like this?
A* The app checks itself at start = Good choice! A wrong mix stops the start, before any shop sees it.
B Reviewers look harder = Two people looked, and both said yes. A is better: a check never gets tired.
C Share nothing any more = Then every request asks the database again. A is better: check it, and share what's safe.
@place 🛗 For everybody | 🪥 For one request
- Share what never changes. What belongs to one request ends with it. {ok 1} {hot 2}
- The check sees a lot, but not all. So Deepak now tests two shops at once. {sign 🏬🏟️ Two shops at once}
- Ask how long each thing lives. {rule Share what never changes. | Keep the rest for one.}
@lesson 🪥 | Know how long it lives. | Let the app check at every start. | Not the toothbrush!
r: For each object, ask how long it lives.
j: And let the app check it, everywhere.
p: Share the lift, share the garden. But bring your own toothbrush! {hop thing}
- On the page, you see the three milliseconds that mixed two shops.
`);
