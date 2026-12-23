LabFilm.kit("az-hub-spoke", `
# az-hub-spoke | 🤝 | My friend's friend / doesn't know me
@title 🤝 🤷
- I know you, and you know her. Does she know me? Networks have the same problem. {hop 2}
@stall
r: A developer had three networks, joined by two lines. {sign 3 networks, 2 lines}
r: The first could not reach the third. The ticket said: but it's connected! {sign But it's connected!}
j: The line goes through the middle. So it should work, no?
p: My friend has a friend with a big car. He doesn't drive me home. {table 🤝🚗}
@map a 📊 Analytics > b 🏠 Shared > c 📦 Warehouse
- A link between two Azure networks is called peering.
- Analytics talks to the shared network. {a>b hello} {ok b}
- But the shared network doesn't pass it on. Nobody there forwards it. {no c} {shake b}
- The drawing showed a wire. Really, it's only a rule for two. {sign A rule for two}
@map a 📊 Analytics > h 🔥 Firewall > c 📦 Warehouse ; l 🏭 Leeds > h
- So we build a wheel. In the middle is the hub.
- A firewall there checks the traffic, and passes it on. {a>h hello} {hot h}
- Routes tell each network: send it to the middle. {h>c hello} {ok c}
- The company's own building in Leeds uses the same hub. {l>h hello}
@decide Two networks can't talk. Both know the hub | 🔌
- Now you. Two networks both reach the hub, but not each other. What do you check first?
A* The real routes = Good choice! The real routes show where the traffic goes. Then you see that nobody forwards it.
B The drawing = The drawing shows what we wished for. A is better: look at the real routes.
C Restart the servers = The servers are healthy, and they'd be away for a while. A is better: look at the real routes.
@compare 👍 You get | 🧾 You pay
- One middle means one place to check everything. {left One place to check}
- But it costs money, and everything depends on it. {right Money and care}
- And plan the addresses first. Two networks must never use the same ones. {left Clear addresses} {right Planning first}
- Fix that first, or you build again. {rule A link joins two, | it never passes on.}
@lesson 🤝 | A link joins only two. | The hub passes it on. | Check the routes
r: A link joins only two networks.
j: For a third one, the hub must pass it on.
p: So I ask my friend to drive me himself! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
