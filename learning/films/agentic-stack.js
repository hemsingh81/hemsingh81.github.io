LabFilm.kit("agentic-stack", `
# agentic-stack | 🥪 | One sandwich, / five questions
@title 🥪 ❓
- One sandwich, please! And then come five questions. {hop 2}
@scene office | Sandeep, head of IT ; Shweta, head of security ; Seema, cost lead ; Manoj, head of platforms
Sandeep: Only a short question. Which AI should we use? {hop sandeep}
Shweta: Where does our data go? {look shweta}
Seema: And what does one finished change cost? {table 🧾}
Manoj: And our code stays where it is! {shake manoj}
- 23 people, a list with 47 wishes, and no answer. {num 47 | wishes, and no answer} {dark}
@stall
j: But it's only one thing! You just switch it on.
p: One sandwich? Which bread? Hot or cold? With onions? {table 🥪🧅}
@map t 💻 Tool > a ⚙️ Own agents > m 🤖 Model > g 🚪 Gate > h 📦 Code
- It's five questions. Which tool do the engineers use? {hot t}
- Where do your own agents run? And where does the model run? {hot a} {hot m}
- Is there a gate that checks and counts? {hot g}
- And where does your code live? {hot h} {sign Five questions, not one}
@decide The newest model is the strongest | 🌟
- Now you. Your data must stay in Azure. The newest model may send it outside. What now?
A* It's out, for now = Good choice! A high score can't repair a broken rule. Ask again later.
B Take it, it's the best = Then the first rule is broken on day one. A is better: it's out, for now.
C Take off a few points = Then it could still win. A is better: a must rule isn't a matter of points.
@bars 30 jobs of our own: how many go well? | Small model = 44 = 44% | +Medium model = 70 = 70% | +Big one plans = 78 = 78%
- The other models get 30 jobs from the bank's own work. The small one is cheap, but more than half goes wrong. {shake 1}
- The medium one is much better. {show 2} {hot 2}
- With a big one for the plan, it's best. But that costs more. {show 3} {hot 3}
@scene office | Sandeep, head of IT ; Shweta, head of security ; Seema, cost lead ; Manoj, head of platforms
- It took six weeks. Then Sandeep asks again. {sign 📅 Six weeks later}
Shweta: Our data stays in Azure. {hop shweta}
Seema: And I know what one finished change costs. {hop seema}
Sandeep: And if somebody asks why it isn't the newest one? {look sandeep}
- That's written down, with a date. {rule First the must rules, | then the points.}
@lesson 🥪 | It's five choices, not one. | First the rules, then the points. | Ask all five
r: It's five choices, not one.
j: First the rules that you must keep, and then the points.
p: And I ask a sixth one: tea with your sandwich? {hop thing}
- On the page, you calculate why the cheapest model isn't cheap.
`);
