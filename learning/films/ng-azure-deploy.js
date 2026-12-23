LabFilm.kit("ng-azure-deploy", `
# ng-azure-deploy | 🚏 | The bus stop / that moved at night
@title 🚏 🌙
- In the evening the bus stop was here. In the morning it's gone. {hop 1}
@stall
r: One afternoon we put a new version of our app online. Soon, people saw errors. {sign ⚠️ Errors after the release}
j: Then a server was broken!
r: No, all servers were healthy. Only the pages that were already open broke. {sign Servers: all healthy}
p: Once they moved our bus stop at night. In the morning, everybody waited at the old one! {table 🚏🚌}
@map a 📱 Open page > b 🌐 Website > c 📦 Old piece ; b > +d 🆕 New piece
- An open page doesn't load everything. It gets the next piece when it needs it. {a>b next piece?} {b>c old piece}
- Then comes the release. New pieces arrive, and the old ones are deleted. {show d} {cut b>c} {no c}
- The open page still asks for the old piece. It waits at the old bus stop. {a>b old piece?} {shake a}
@place 📦 Old pieces | 🆕 New pieces | +💬 Kind note
- So keep the old pieces for a while, next to the new ones. {ok 1} {ok 2}
- And show a kind note: there's a new version, please reload. {show 3}
@decide The new version has a mistake | 🐞
- Now you. It's online, and customers see the mistake. What do you do first?
A* Go back to the old version = Good choice! It's still there, so you're back in seconds. Then you repair in peace.
B Repair it quickly, online = Until then, every customer has the mistake. A is better: first back, then repair.
C Wait for more complaints = Many people don't complain. They just leave. A is better: go back in seconds.
@compare 🔘 One button | 🧾 It costs
- Build the app once, and take the same one everywhere. {left Built only once} {left Back in seconds}
- The price: old pieces need a place, and you must watch real browsers. {right Old pieces stay} {right Watch real browsers}
- A release should be boring. {rule Keep the old pieces, | and know your way back.}
@lesson 🚏 | Build once. | Keep the old pieces for a while. | The old stop stays
r: Build once, and keep the old pieces for a while.
j: And before I go forward, I know the way back.
p: And tell people when the bus stop moves. Some are still waiting there! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
