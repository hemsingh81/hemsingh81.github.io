LabFilm.kit("ng-routing", `
# ng-routing | 🐈 | The cat / can't read the sign
@title 🚫 🐈
- The sign says: staff only. The cat walks in. {hop 2}
@stall
r: One day, a curious shopper opened our refunds page. It was only for staff. {sign 🧾 Refunds: staff only}
j: Then we hide the page!
r: Half right. Hiding is good. But hiding isn't locking. {sign Hiding isn't locking}
p: At my kitchen there's a sign: staff only. The cat came in, and drank the milk! {table 🚫🐈🥛}
@map a 👤 Shopper > b 🚫 Guard > c 📄 Staff page
- In Angular, a guard decides which pages you may open. {a>b open?} {hot b}
- For a shopper, the page isn't there. Even its code isn't loaded. {cut b>c} {sign The code stays away}
@map a 📱 Browser > b 🔒 Server > c 🧾 Refund
- But the guard works in the browser, and the browser belongs to the user. {hot a} {sign The user can change it}
- So the server asks again, each time: may this person do that? {a>b refund?} {hot b}
- No permission, no refund. This is the real lock. {cut b>c} {ok b}
@decide A new button: delete an order | 🗑️
- Now you. Only managers may delete an order. Where must you check that?
A* On the server, every time = Good choice! The server protects the data. The guard only shows the way.
B Hide the button = Good for the eyes, but the server would still say yes. A is better: check there.
C With a guard on the page = That's the sign on my kitchen door. A is better: the lock is on the server.
@compare 🚫 The guard | 🔒 The server
- The guard is friendly. It shows people only what they need. {left Shows the right pages} {left Less to load}
- The server is strict. It checks every single request. {right Checks each request} {right Protects the data}
- You need both, and yes, that's double work. {rule A guard helps the user. | The server protects the data.}
@lesson 🐈 | A guard shows the way. | The server checks every time. | A sign isn't a lock
r: A guard shows the way.
j: But the server checks, every time.
p: Now I have a real door. The cat sits in front of it, and reads the sign! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
