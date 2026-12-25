LabFilm.kit("why-cheatsheet", `
# why-cheatsheet | 🚂 | My own railway / for one postcard a day
@title 🚂 ✉️
- One postcard a day. And for that, he wants his own railway! {hop 1}
@scene office | Seema, finance ; Rohan, junior ; Ritu, platform engineer
Seema: Each night, our office gets the new numbers from the cloud. {sign 🌙 Each night}
Rohan: Then we need ExpressRoute! A private line, only for us. {hop rohan}
Seema: And how much will travel on it? {look seema}
Rohan: A few megabytes. {look rohan}
- Seema puts her pen down. {dark}
@compare 🔐 VPN | 🚂 ExpressRoute
- A VPN is a locked tunnel through the internet. It can be ready in hours. {left Locked tunnel} {left Ready in hours}
- For the private line, a provider must build something first. {right Somebody builds it}
- And it isn't even locked by itself! {right Not locked by itself} {shake right}
@scene office | Ritu, platform engineer ; Rohan, junior
Ritu: So what do we take, for a few megabytes? {look ritu}
Rohan: The VPN. The railway is too big for a postcard. {sign 🔐 The VPN}
Ritu: Good. And when would you change your mind? {look ritu}
@decide A year later, everything has grown | 📈
- Now you. Large amounts of data travel every day, and all day long. What now?
A Stay with the VPN = It was right for a few megabytes. But your number has changed. C is better: now the line is worth it.
B Send the data once a week = Then finance works with old numbers. C is better: now the line is worth it.
C* Take the private line = Good choice! Large amounts, every day: that's what it's made for. The number changed, so the answer changed.
@stall
p: So I may have a railway? When I sell sugar to the whole country? {table 🚂📦📦}
r: Yes, Gopal. Say what you take, and also when you'd change.
@map d ⚔️ A or B? > +p ☝️ I take > +w 💡 Because > +c 🔄 I'd change
- That's a duel: this service, or that one? {hot d}
- I take the VPN, because it's only a few megabytes. {show p w}
- And I'd change for large amounts every day. {show c} {hot c}
- Four short sentences. {rule No service wins always. | Name the point of change.}
@lesson 🚂 | Name the fact that decides. | Name the point where you'd change. | A postcard needs no railway
r: Name your choice, and the one fact that decides.
j: Then say when you'd take the other one.
p: And my postcard has arrived! It only says: hello. {hop thing}
- On the page, 60 duels wait. Cover the answers with your hand.
`);
