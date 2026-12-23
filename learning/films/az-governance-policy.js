LabFilm.kit("az-governance-policy", `
# az-governance-policy | 🚚 | The owner / and the low bridge
@title 🚚 🌉
- You own the truck. Can the low bridge still stop you? {hop 2}
@stall
r: Thursday, 16:40. An engineer deletes a list of test resources. {sign Thursday, 16:40}
r: One name on the list was wrong. The live tracking system was gone. {sign One wrong name}
j: So only owners should delete things!
r: He was an owner, like 37 others. {sign Owner, like 37 others}
p: My cousin owns his truck. The low bridge stops him anyway. {table 🚚🌉}
@map a 👷 Owner > b 🪪 Role > c 📏 Policy > d 📦 Resource
- Azure asks two questions about every change. {a>b change}
- The role asks: may this person do this? The owner may. {ok b}
- Policy asks: may this thing exist in this form? {b>c change} {hot c}
- Here the answer is no, even for an owner. {no c} {shake c}
@place | 👀 Watch | +🔧 Repair | +⛔ Block
- A strict rule can break good work on day one.
- So first the rule only watches, and makes a list. {hot 1}
- Then you repair the old things. {cool 1} {show 2}
- Only then does it block. {show 3} {rule Roles say who, | policy says what.}
@decide New rule: no public storage. Old apps use it | 📏
- Now you. You have a new rule against public storage. Some old apps may still use it. What do you do?
A Block it today = The rule is right, but old apps may stop working today. C is better: watch first, then block.
B Write it on the wiki = People are busy, and a page stops nobody. C is better: a real rule that watches first.
C* Watch first, then block = Good choice! You see who would be hit, you help them, and then you switch it on.
@compare 🔒 Lock | 📏 Policy
- And a lock? A lock stops accidents. {left Stops accidents}
- But an owner can remove it. It's a sticker, not a wall. {left Owner removes it} {shake left}
- Policy needs care: tests, reviews, and exceptions with an end date. {right Holds for everyone} {right Needs care}
@lesson 🚚 | Roles say who. | Policy says what. | Watch, then block
r: Roles say who may act.
j: Policy says what may exist, even for owners.
p: The bridge doesn't ask who owns the truck! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
