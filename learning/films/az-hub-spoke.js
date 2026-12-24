LabFilm.kit("az-hub-spoke", `
# az-hub-spoke | 🤝 | My friend's friend / doesn't know me
@title 🤝 🤷
- I know you, and you know her. So, does she know me? {hop 2}
@scene office | Ritu, network engineer ; Kavita, architect
- Thursday, three o'clock. A ticket comes in, with a drawing. {table 📄} {sign Three boxes, two lines}
Ritu: It says: "But it's connected!" And look, there are the lines.
Kavita: Analytics, the shared network, the warehouse. That looks right. {look kavita}
Ritu: To me too. But nothing arrives. No error, no answer. Nothing. {look ritu}
@map a 📊 Analytics > b 🏠 Shared > c 📦 Warehouse
- The first network says hello. The one in the middle hears it. {a>b hello} {ok b}
- And there it ends. Nobody in the middle carries it on. {no c} {shake b}
- A link between two Azure networks is called peering. {sign It joins two, never three}
@stall
j: But the line goes through the middle!
p: My friend's friend has a big car. He still doesn't drive me home. {table 🤝🚗}
@decide Twelve networks want to talk | 🔌
- Soon there will be twelve networks. All of them want to talk. What do you build?
A A bigger shared network = It's bigger, but still nobody there carries the message on. B is better: a middle that passes it on.
B* A middle that passes it on = Good choice! One place checks every message and sends it on. That needs 12 links.
C A link from each to each = That works for three. For twelve, it's 66 links, and nobody checks the traffic. B is better: a middle that passes it on.
@map a 📊 Analytics > h 🔥 Firewall > c 📦 Warehouse ; l 🏭 Leeds > h
- The middle is now a hub. A firewall works there, like a guard at a gate. {hot h}
- Every network gets a route: send it to the hub. {a>h hello} {h>c hello}
- And now it arrives. {ok c} {rule A link joins only two, | the hub passes it on.}
@scene office | Ritu, network engineer ; Kavita, architect
Kavita: And if your hub stops one day? {look kavita}
Ritu: Then twelve networks call me at once. So we test it, before they do. {table 📞📞📞}
@lesson 🤝 | A link joins only two. | The hub passes it on. | Follow the real route
r: A link joins only two networks.
j: And a drawing doesn't show who passes it on.
p: So next time, I ask my friend to drive! {hop thing}
- On the page, four things fail in one week. One of them, no route can repair.
`);
