LabFilm.kit("ng-micro-frontends", `
# ng-micro-frontends | 🧦 | Socks everywhere? / Don't buy a house
@title 🧦 🏠
- Socks in the kitchen, socks on the lamp. Do we need a second house? {hop 1}
@scene office | Amit, leads Checkout ; Manoj, builds and releases ; Anjali, payments lead
Amit: Some card payments fail. My repair has four lines, and it's tested. {sign ✅ Four lines, tested}
Manoj: Good. It can leave on Thursday.
Amit: Thursday? Today is Monday! {shake amit}
Manoj: Catalog's new filter is half finished. If your lines go out, the filter goes too. {sign 🔗 All or nothing}
Anjali: And please, no secret repair at midnight again. {look anjali}
@time Monday ✅ Tested | +Tuesday 💳 Payments fail | +Thursday 🚆 It leaves
- Four lines are ready, and they wait. {hot 1}
- Shoppers press Pay, and some of them get an error. {show 2} {shake 2}
- Three days later, everything leaves together. {show 3}
@stall
j: Nine teams in one app? Cut it into nine pieces!
p: My wife found socks in every room. We didn't buy a second house. We bought a box! {table 🧦📦}
@place 📦 Catalog | 📦 Checkout | 📦 Admin
- So first, each team gets its own box. A check stops everybody else. {2>1 may I?} {bubble 1 No!}
- And only the box that changed is tested. {clear} {hot 2} {num 6 | minutes instead of 28}
@decide The checks are quick now | ✂️
- Now you. The checks are quick. But the four lines still wait for Thursday. Who gets an app of their own?
A All nine, that's fair = Then you look after nine apps, and phones may load things twice. B is better: only who must go alone.
B* Only who must go alone = Good choice! Here it was two teams. The other seven stay together, and it's fine.
C Nobody, just wait = Then the next urgent repair waits, too. B is better: Checkout must be able to go alone.
@scene office | Amit, leads Checkout ; Manoj, builds and releases ; Meera, CTO
Amit: Tested this morning. And the shoppers already have it! {sign ⏱️ Under 2 hours}
Meera: And if Checkout doesn't load, at 3 a.m.? {look meera}
Manoj: Then Amit's team wakes up. That's the price. {hop manoj}
- The order matters. {rule First boxes, then speed. | Cut only if you must.}
@lesson 🧦 | First clear borders. | Then check only what changed. | Buy a box
r: First clear borders, then speed.
j: And I cut the app only for a team that must go alone.
p: The box is full now. My wife says: one more sock, and you get your own house! {hop thing}
- On the page, one table tells you when the answer is no.
`);
