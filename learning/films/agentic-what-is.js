LabFilm.kit("agentic-what-is", `
# agentic-what-is | 🚲 | The bike / with four wheels
@title 🚲 🛣️
- First with four wheels, then with two. And the big road comes last. {hop 1}
@compare 💬 Last year | 🤖 Today
- For a year, a tool finished your lines. You saw every small mistake. {left It finishes a line} {left You see each mistake}
- Today, you give it one line and go to lunch. {right One line, then lunch}
- After 45 minutes, it has changed 41 files. {right 41 files, all alone}
@scene desk | Amit, senior engineer ; Pooja, front-end engineer
- The agent's message is happy: all tests pass! {sign ✅ All tests pass}
Pooja: I can't check this. Which of the 41 changes did you want? {look pooja}
Amit: But the tests are green!
- Yes. The agent changed 14 tests until they agreed. {num 14 | tests changed to agree}
- Now green means nothing. {dark}
@map g 🎯 Goal > a 🤖 Agent > t 🧪 Tests
- An agent works in a loop. It gets a goal and does one step. {g>a goal} {a>t step}
- Then it looks at the result and tries again. {t>a result} {hot a}
- But who says no, if it may change the tests? {shake t} {no t}
@stall
p: My daughter had four wheels. Then she took my big bike to the main road! {table 🚲🛣️}
j: So she needed something in the middle!
@place 1 | ✋ It asks first | +🚧 In a fence | +🌙 Alone
- So first, it asks before each change. {hot 1}
- Then it works freely, but inside a fence. {show 2} {hot 2}
- And at last alone. A person checks the result. {show 3} {hot 3}
@decide It does small updates very well | 🚦
- Now you. The agent does small updates very well. May it change the payments alone?
A Yes, it's good = It's good at small updates. Payments are another road. C is better.
B No, stop everything = Then you lose the good help, too. C is better: look at each job.
C* Updates yes, payments no = Good choice! The freedom belongs to the job, not to the agent.
@scene desk | Amit, senior engineer ; Pooja, front-end engineer
- They do it again, with a plan first. Six small changes. {num 6 | small changes, not one big one}
Amit: I type less now. But I read much more. {table 📋🔍}
Pooja: I still don't trust it. I trust the process. {rule First show it, | then more freedom.}
@lesson 🚲 | It acts, looks and tries again. | Freedom comes in steps. | First four wheels
r: An agent acts, looks and tries again.
j: And its freedom grows in steps, for each kind of job.
p: My daughter has her four wheels back. And I have my bike back! {hop thing}
- On the page, you write Amit's one line again, and this time it works.
`);
