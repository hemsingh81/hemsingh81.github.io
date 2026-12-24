LabFilm.kit("ng-routing", `
# ng-routing | 🐈 | The cat / can't read the sign
@title 🚫 🐈
- The sign says: staff only. The cat walks in. {hop 2}
@scene desk | Divya, product manager
- New headphones, nine prices, one long text. {table 💻☕}
Divya: 40 minutes. Nearly finished. First, my coffee. {num 40 | minutes of work}
- Her hand touches a button on the mouse. It means: back. {sign 🔙 One touch}
- And her work is gone. {dark}
Divya: No question? No draft? Nothing? {dark off} {look divya}
@map a ✍️ Her page > b 🚪 Guard > c 📋 List
- The app did what it was told. It had no door. {a>b back} {b>c back}
- So we put a guard there. It's one small question. {hot b}
- You have unsaved work. Do you really want to leave? {cut b>c} {ok a}
@stall
j: Then a guard for the staff pages, too. And nobody gets in!
p: My kitchen has a sign: staff only. The cat drank the milk. {table 🚫🐈🥛}
r: The guard works in the browser. And the browser belongs to the visitor. {sign A guard is a sign}
@decide Not everybody may pay a refund | 🧾
- Now you. Where do you check who may do it?
A Hide the button = That's nice for the eyes. But the server still says yes. C is better: check there.
B A guard on the page = That's the sign on the kitchen door. C is better: check on the server.
C* On the server, every time = Good choice! The guard helps people. The server protects the money.
@compare 🚪 The guard | 🔒 The server
- The guard is polite. It asks, and it shows the way. {left Asks before you go} {left Shows the right page}
- The server is strict. It checks every request. {right Checks every request} {right Protects the money}
- You need both. {rule A guard is a question. | It's not a lock.}
@scene desk | Divya, product manager
- Another day, another coffee, the same mouse. {table 💻☕}
Divya: It's asking me. Leave? No, thank you! {sign ❓ Leave this page?} {hop divya}
@lesson 🐈 | A guard asks and helps. | The server checks every time. | A sign isn't a lock
r: A guard asks a question at the door.
j: But the lock is on the server.
p: Now I have a real door. The cat sits outside and reads the sign! {hop thing}
- On the page, four guards stand at four doors.
`);
