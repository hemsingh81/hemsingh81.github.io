LabFilm.kit("az-hierarchy-alz", `
# az-hierarchy-alz | 🚰 | Put the water tank / on the roof
@title 🚰 🏢
- One tank on the roof, and every floor has water. Where do you put a rule? {hop 1}
@map t 📦 One big box > a 📊 Internal ; t > b 🖼️ Pictures
- At AetherCorp, everything in Azure lies in one big box. {hot t}
- So one strict rule lands on everything. {t>a strict} {t>b strict}
- The internal data is safe. But the next public product pictures are refused. {ok a} {no b}
@scene office | Sanjay, security architect ; Amit, developer
Sanjay: Nothing may be public. I can switch that on today. {sign Tuesday afternoon}
Amit: Three old apps show product pictures to everybody.
Sanjay: Then I need a second place for my rule. {look sanjay}
- There is no second place. {dark}
@stall
p: The water comes from the roof. But why does each floor have its own tap? {table 🚰🏢}
r: So you can close one floor, and the others still wash. {sign One tap for each floor}
@map a 🌳 Top folder > b 🏢 Internal > d 📊 Data ; a > c 🌍 Online > e 🖼️ Pictures
- So they build a tree of folders, called management groups. {hot a}
- A rule on a folder flows down to everything in it. {hot b} {b>d strict} {ok d}
- The pictures hang on another branch. The rule never meets them. {ok e}
@decide Two departments, the same rules | 🗂️
- Now you. Two departments need exactly the same rules. How many folders do you make?
A* One for both = Good choice! A folder is there for different rules. These two have the same.
B One for each = It looks tidy, but you keep every rule twice. A is better: one folder for both.
C None = Then we're back in the big box. A is better: one folder for both.
@compare ⬇️ Flows down | ✋ Stays up
- Access and rules flow down. {left Access} {left Rules}
- Tags don't. Those are the small labels. {right Tags}
@scene office | Sanjay, security architect ; Kavita, architect
Sanjay: And the systems that we build next year? {sign Some months later}
Kavita: They get your rule in the first second. {rule Hang the rule once, | in the right place.}
@lesson 🚰 | Rules flow down the tree. | Folders are for rules. | Build it early
r: Rules flow down the tree.
j: And folders are for rules, not for the company chart.
p: So put the tank up before people move in! {hop thing}
- On the page, 14 subscriptions land outside the tree. Find out why.
`);
