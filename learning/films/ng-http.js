LabFilm.kit("ng-http", `
# ng-http | 🧅 | Everybody / buys onions
@title 🧅 🧅 🧅
- No onions at home! Three people run out, and nobody asks the others. {hop 1 2 3}
@stall
r: One Monday, all the lights at work were green. And our best customers were thrown out. {sign 🟢 All green}
p: Both on the same morning? How?
@scene home | Radha, customer
- Radha opens her new page: orders, coupons, wishes. {table 📱}
Radha: It was here a second ago. Now it says: sign in. {sign 🔒 Please sign in}
Radha: Again? What did I do? {look radha}
- By eleven o'clock, 380 people have asked that. {num 380 | people ask for help}
@place 📨 Orders | 📨 Coupons | 📨 Wishes | 🔑 New pass
- Her page sends 14 requests at once. And her login pass is too old. {no 1 2 3}
- So each one runs for a new pass. {1>4 new!} {2>4 new!} {3>4 new!}
@scene office | Vivek, API developer ; Pooja, Angular developer
Vivek: The first one gets it. The other 13 look like a thief. {sign 1 ✅ · 13 ❌}
- So the server closes the door, to protect her. {alarm}
Pooja: Then only one may go. {alarm off} {look pooja}
@map a 📨 Requests > b 🚧 Checkpoint > c 🔑 New pass ; b > +d 🗄️ Server
- All requests go through one place. Angular calls it an interceptor. {a>b 14}
- One goes for the pass. The others wait. {b>c only one} {hot b}
- Then all of them go on, with the same new pass. {show d} {b>d all 14} {ok d}
- Radha sees her orders. {rule One goes for the new pass. | The others wait.}
@decide In the tunnel, calls get lost | 🚆
- Now you. Radha's train has weak network. What may the app send again by itself?
A Everything = Then an order could be placed twice. B is better: only what's safe to repeat.
B* Only what's safe to repeat = Good choice! Reading a page twice hurts nobody. Paying twice does.
C Nothing = Then every short break shows an error. B is better: repeat what's safe.
@lesson 🧅 | One checkpoint for all. | One goes, the others wait. | Who buys onions?
r: Every part was fine. They only didn't talk to each other.
j: So one goes, and the others wait.
p: Now we have a list at home. Today everybody forgot the salt! {hop thing}
- On the page, you follow the 14 requests, second by second.
`);
