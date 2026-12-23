LabFilm.kit("az-hierarchy-alz", `
# az-hierarchy-alz | 🚰 | Put the water tank / on the roof
@title 🚰 🏢
- One tank on the roof, and every floor has water. What has this to do with Azure? {hop 1}
@stall
r: Week one at AetherCorp. A storage account is open to the public. {sign Open to the public}
j: Add one rule that closes it. Finished!
r: Three old apps show their product pictures from there. The rule would hit them too. {sign 3 old apps need it}
p: In my building, the tank is on the roof. Each floor has its own tap. {table 🚰🏢}
@map a 🌳 Top folder > b 🏢 Internal > d 💳 Payroll ; a > c 🌍 Public > e 🖼️ Pictures
- Azure is a tree too. Folders are at the top. They're called management groups.
- A rule at the top flows down to everything. {a>b rule} {a>c rule}
- A strict rule sits only on the internal side. {hot b} {b>d strict}
- The pictures stay public, and nobody is surprised. {ok e}
@compare ⬇️ Flows down | ✋ Doesn't
- What flows down? Access and rules. {left Access} {left Rules}
- Tags don't. A tag is a small label, for example with the team's name. {right Tags}
- And a budget only warns you. It doesn't stop the spending. {right Budgets only warn}
@decide Sales and HR need the same rules | 🗂️
- Now you. Sales and HR are two departments, but they need the same rules. How many folders?
A One for each department = It looks like the company chart, but you write each rule twice. B is better: one folder for one set of rules.
B* One folder for both = Good choice! A folder is there for different rules. The same rules need only one folder.
C No folders at all = Then every rule hits everything, or nothing. B is better: one folder for one set of rules.
@place | 🧪 Test | 🏭 Live | +🏖️ Sandbox
- Inside the folders are subscriptions. Each has its own bill and limits. {hot 1 2}
- So test and live work are apart. A mistake stays on one side. {cool 1 2} {shake 1}
- People who try new things get a sandbox. {show 3}
- More boxes mean more work, so start small. {rule Folders group the rules, | subscriptions separate.}
@lesson 🚰 | Rules flow down the tree. | Folders are for rules. | Build it early
r: Rules flow down the tree.
j: And folders are for rules, not for the company chart.
p: Put the tank on the roof before people move in! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
