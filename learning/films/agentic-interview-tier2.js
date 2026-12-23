LabFilm.kit("agentic-interview-tier2", `
# agentic-interview-tier2 | 📏 | The pencil mark / on the door
@title 📏 🚪
- I've grown! Really? Then show me the old mark on the door. {hop 1}
@stall
r: A team lets AI agents help on the way from the code to the customers. {sign Agents help the team}
r: In the interview, they ask: and did it help? {sign Did it help?}
j: Of course! Everything feels much faster.
p: My son feels taller every week. No mark on the door, no new trousers! {table 📏👖}
@place | 📏 First mark | 🤖 Agents start | 📏 Second mark
- So make a mark before the agents start. How fast is the team today? {ok 1}
- Then let them work. For months, not for a week. {hot 2}
- Then measure the same things again. Now you can see it. {ok 3}
@compare 🙈 Don't count | 👍 Count
- Don't count lines of code. There are always more. {left Lines of code} {left Number of questions}
- Count how fast the work reaches the customers. {right Time to customers}
- And how often something breaks. {right How often it breaks} {rule No mark before, | no proof after.}
@map a 🤖 Agent > g 🚦 Gate > c 👥 Customers
- At night, nobody sits next to the agent. So you set limits first. {sign Limits before the start}
- Which tools, how many steps, how much money? {hot a}
- And its work stops at a gate. Tests and a person check it. {a>g work} {hot g}
- Then it may go to the customers. {g>c work} {ok c}
@decide A test is red, an agent helps | 🔧
- Now you. An agent may repair the code. But what must it never touch?
A The broken code = That's its job, inside the limits. B is the answer: hands off the test.
B* The test itself = Good choice! Otherwise it just moves the mark on the door.
C The list of errors = It has to read that. B is the answer: hands off the test.
@lesson 📏 | Measure before you start. | Set limits, and build a gate. | Don't move the mark
r: Measure before the agents start.
j: Set limits, and put a gate behind their work.
p: My son stood on his toes. I saw it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
