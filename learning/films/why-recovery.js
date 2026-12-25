LabFilm.kit("why-recovery", `
# why-recovery | 👑 | Two kings on the stage, / and only one crown
@title 🤴 👑 🤴
- Tonight, two kings play at the same time. And both say: the crown is mine! {hop 1} {hop 3}
@scene office | Divya, product manager ; Seema, finance ; Arjun, architect
- The big festival sale starts in six weeks. {sign 📅 Six weeks}
Divya: The shop must never stop. So let's open it in two regions! {sign 🏬🏬 Both open}
Seema: Then we pay almost everything twice. {shake seema}
Arjun: And who gets the last box of mangoes? {look arjun}
@map k 👩 Kochi > a 🏬 Region 1 ; d 👨 Delhi > b 🏬 Region 2
- One last box. In Kochi and in Delhi, two people tap in the same second. {k>a mine!} {d>b mine!}
- Region one says yes. Region two says yes. {ok a} {ok b}
- One box. Two owners. {num 1 | box for two people}
@decide The shop may stop for 30 minutes | 🥭
- Now you. A whole region can fail. What do you build?
A Two regions that both sell = Fast, but they can sell the same box twice. B is better: one sells, one is ready.
B* One sells, one is ready = Good choice! A small copy runs all the time. But only one region counts the boxes.
C Only a backup far away = It's cheap. But bringing it all back takes hours. B is better: one sells, one is ready.
@stall
p: In our theatre, the second king waits behind the curtain. With his costume on! {table 🎭👑}
r: That's a warm standby. Small, awake, and ready to take over. {sign 🎭 Warm standby}
@time 20:10 🔌 It stops | +20:16 👀 Alarm | +20:25 🔁 Region 2 | +20:30 🛒 Orders
- Sunday evening. The first region goes dark. {no 1}
- A person decides. Then a script does the work. {show 2} {show 3}
- And customers can order again. {show 4} {num 20 | minutes without a shop}
@compare 🎭 Second region | 💾 Backup
- It costs money every month, also in good ones. {left Costs each month}
- And it copies mistakes. Somebody deletes a list? It's gone twice. {left Copies mistakes} {no left}
- Only a backup knows the past. So keep both. {right Knows the past} {ok right}
- And it all starts with one question. {rule How long may it stop? | Then choose.}
@lesson 👑 | Ask: how long may it stop? | One sells, one waits, awake. | One crown, one king!
r: First ask how long the shop may stop.
j: One region sells. The other one is awake, and waits.
p: One crown, one king. And the second one, please don't sneeze! {hop thing}
- On the page, you turn lost minutes into lost orders.
`);
