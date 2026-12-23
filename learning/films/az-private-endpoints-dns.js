LabFilm.kit("az-private-endpoints-dns", `
# az-private-endpoints-dns | 📒 | New house, / old address book
@title 🏠 📒
- You move to a new house. Your friends still have the old address. Who will find you? {hop 1}
@stall
r: Monday, 9 o'clock. Lalit gave the database a private address, and closed the public one. {sign Database: private now}
r: Then everything that talks to it stopped. {sign Everything stops}
j: So the private connection is broken!
p: When I moved my stall, the post still went to the old corner. {table 📮📒}
@map a 📱 App > n 📒 Names > p 🔒 Private ; n > o 🌍 Public
- The app knows only the name of the database. It asks: what's the address? {a>n where?}
- DNS is the address book of the network. It gave the old, public address. {n>o go here} {hot n}
- And that door was closed. {no o}
- The private door was fine all the time. Nobody was sent there. {ok p}
@place | 🏠 Hub | 📱 App network | 🏭 Leeds
- Madhuri asks for the same name from different places.
- The hub gets the private address. {hot 1} {bubble 1 Private!}
- The app's network and Leeds get the public one. {cool 1} {shake 2 3} {bubble 2 Public?}
- Each network looks in its own book. {rule Same name, other answer: | it depends who asks.}
@decide Many networks, and one more every month | 📒
- Now you. You have many networks, and more will come. How do they all get the right address?
A Type it into every app = It works today. When the address changes, you visit every app. C is better: one book in the hub.
B Link the book to each one = That's a quick fix, and Madhuri did it too. But someone must remember it every time. C is better: one book in the hub.
C* One address book in the hub = Good choice! Everybody asks the hub, Leeds too. You keep the names in one place.
@map a 📒 Names > b 🔒 Private door > c 🔎 Test > d 🚪 Close old
- The order matters too. First the names. {hot a}
- Then the private door, and a test from every place. {cool a} {b>c test} {hot c}
- Close the old door last. It takes longer, but nobody is locked out. {cool c} {ok d}
@lesson 📒 | The name is the hard part. | Keep one address book. | Close the old last
r: The name is the hard part, not the connection.
j: Keep one address book, and test from everywhere.
p: First I tell the postman, then I move! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
