LabFilm.kit("dp-resilience", `
# dp-resilience | ☎️ | They are fine again. / And we?
@title ☎️ 🟢
- The other side is back. So why is our line still busy? {shake 1}
@scene control | Rohan, junior developer ; Kiran, on call ; Amit, lead developer
Kiran: 10:41. ShipWise is green again! {sign 🟢 ShipWise is back}
Rohan: So it's over. {hop rohan}
Amit: Try the checkout.
Kiran: Still dead. And the phone is ringing. {alarm} {shake kiran}
Rohan: But they were the sick ones. Not we! {look rohan}
@time 10:02 🐌 They're slow | +10:41 🟢 They're back | +11:05 🛒 We're back
- Two minutes past ten, ShipWise gets slow. It's the delivery company. {hot 1}
- 39 minutes later, it's healthy. {cool 1} {show 2} {hot 2}
- The next 24 minutes were all our own. {show 3} {2>3 24 min}
@map a 🛒 Shop > b 🚚 ShipWise ; c 📖 Old orders > a
- For each price, one worker in the shop holds the line. {a>b price?} {hot b}
- And each failed call was made again, at once. Two more times. {a>b again!} {a>b again!}
- Soon every worker waits. Even old orders don't open. {no c} {num 11,000 | tasks wait in the queue}
@stall
j: But the line was free again at 10:41!
p: And you still call back all the people who went home? {table ☎️📋}
@decide 10:41. They're well, we're not | ☎️
- Now you. What do you do first?
A Wait a little longer = The old calls keep us busy, all by themselves. C is better: stop asking.
B Start more computers = They walk straight into the same crowd. C is better: stop asking.
C* Stop asking for a while = Good choice! No price for the truck, but the checkout can breathe again.
@scene office | Mary, buying manager ; Divya, head of product
Mary: It says: freight is an estimate. Is ShipWise slow again? {sign 📱 An estimate}
Divya: Yes. We ask for a moment, then we stop. {hop divya}
Mary: And my 400 stores can order? Then I don't mind. {hop mary}
- One slow partner, and the shop stays open. {rule Limit the waiting, | then limit the trying.}
@lesson ☎️ | Slow is worse than broken. | Wait less, and try less. | Hang up in time
r: Slow is worse than broken, because everybody waits.
j: So wait less. And don't call again at once.
p: Nobody answers? Hang up. I have customers! {hop thing}
- On the page, you meet the small loop that made three calls out of one.
`);
