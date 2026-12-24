LabFilm.kit("az-governance-policy", `
# az-governance-policy | 🚚 | The owner / and the low bridge
@title 🚚 🌉
- You own the truck. Can the low bridge still stop you? {hop 2}
@scene desk | Kiran, operations lead ; Manoj, platform lead
- The kettle hasn't boiled yet. Then Kiran's phone rings. {sign Thursday, 16:47} {table 🫖📱}
Kiran: All carriers get errors. All of them, at once. {alarm}
Manoj: What did we change?
Kiran: Nothing. Somebody only tidied up. {look kiran}
@time 16:40 🧹 Tidy up | +16:42 📡 Tracking gone | +22:50 🔧 Rebuilt
- Eleven names were on the list. One was the live system. {hot 1}
- Two minutes later, the tracking is gone. {show 2} {no 2}
- They rebuild it by hand, from old screenshots. {show 3} {hot 3}
@stall
p: And one person was allowed to do that? {table 🚚🌉}
r: Yes. An owner, like 37 others. {sign Owner, like 37 others}
p: My cousin owns his truck. The low bridge stops him anyway.
@map a 👷 Owner > b 🪪 Role > c 📏 Policy > d 📦 System
- Azure asks two questions. First: may this person do it? The owner may. {a>b delete} {ok b}
- Second: may this happen at all? That's policy. {b>c delete} {hot c}
- But that day, nobody had written the rule. {c>d delete} {no d}
@decide New rule: no public storage | 📏
- Now you. Your new rule forbids public storage. Three old apps still need it. What do you do?
A Block it today = The rule is right, but three apps stop today. B is better: watch first, then block.
B* Watch first, then block = Good choice! You see who would be hit, and help them. Then you switch it on.
C Write it in the wiki = A page stops nobody at 16:40. B is better: watch first, then block.
@scene desk | Kiran, operations lead ; Manoj, platform lead
- Later, they test it with the same wrong name. {sign The same list again} {table 💻🫖}
Manoj: So this time, somebody read the list more carefully?
Kiran: Nobody read it. But Azure said no. {rule Roles say who may act. | Policy says what may happen.}
@lesson 🚚 | Roles say who. | Policy says what. | Even for the owner
r: Roles say who may act.
j: Policy says what may happen, even for an owner.
p: The bridge never asks who owns the truck! {hop thing}
- On the page, a lock disappears on a fixed day. See what must be ready first.
`);
