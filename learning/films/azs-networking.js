LabFilm.kit("azs-networking", `
# azs-networking | 🏘️ | The new lane / has no road
@title 🏘️ ✉️
- A new lane, beautiful new houses, and no letter ever leaves. {shake 2}
@place 1 | 🖥️ Old subnet | +💻 New subnet
- Tuesday, 11:30. A machine calls the payment partner. The answer comes at once. {hot 1} {bubble 1 200 OK, 80 ms}
- Next door, a new machine sends the same command. {show 2} {bubble 2 Hello?}
- It waits for thirty seconds. Then it gives up. {no 2} {bubble 2 …}
@scene office | Amit, developer ; Ritu, platform lead
Amit: Same image, same rules, different subnet. What? {sign 💬 What?}
- He asks the whole team. Nobody answers for twenty minutes. {dark}
Ritu: It isn't broken, Amit. It's new. {dark off} {look ritu}
Amit: And new means no internet?
Ritu: Since March 2026, yes. Nobody gets a way out by surprise. {sign 🔒 New = private}
@stall
j: But the old one next door works!
p: My cousin's new lane has no road yet. People in the old lane use the farmer's field. {table 🏘️🌾}
r: Exactly. And one day, somebody asks whose field it is. {sign 🌾 Not our way}
@decide The workers can't reach the partner | 💻
- Now you. The new machines must call the payment partner. What do you do?
A* Build one way out = Good choice! A NAT Gateway is one road for the whole subnet, with an address that's ours.
B A public address for each = Then the internet can knock at every machine. A is better: one road out, and no way in.
C Back to the old subnet = It works, on a way that isn't ours. A is better: build our own road.
@map a 💻 Workers > +b 🛣️ NAT Gateway > c 💳 Partner
- Here's our road. All calls leave through it. {show b} {a>b pay} {b>c pay}
- And there's the answer. The partner knows our address now. {c>b 200 OK} {ok c}
- But nobody from outside can start a call here. {rule One road out, | and no door in.}
@lesson 🏘️ | A new subnet has no way out. | Plan one that is yours. | First the road, then the letters
r: A new subnet is private. That's good.
j: So I plan its way out before I need it.
p: First the road, then the letters! {hop thing}
- That was Tuesday. On the page, Wednesday brings two networks with the same numbers.
`);
