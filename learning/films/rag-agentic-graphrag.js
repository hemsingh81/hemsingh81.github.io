LabFilm.kit("rag-agentic-graphrag", `
# rag-agentic-graphrag | 🚕 | The taxi / that wouldn't stop
@title 🚕 💸
- A taxi drives and drives, and the meter runs. Some AI helpers search like that. {hop 1}
@stall
r: A customer asked a contract bot one question. The answer came after 38 seconds. {sign 38 seconds}
r: It was correct. But nobody on the call remembers that part.
j: The bot could search as often as it liked. That's thorough, no?
p: My taxi driver is thorough too. He shows me the whole city! {table 🚕💸}
@map a 🙋 Question > r 🚦 Router > s 🔍 One search ; r > +m 🔁 Many steps
- So first, a router looks at the question. It's a small, fast sorting step. {a>r question} {hot r}
- An easy question takes the short road. One search is enough. {r>s easy} {ok s}
- Only a hard one gets a plan and several searches. {show m} {r>m hard}
@compare 🔍 It searches | 🛑 Code stops it
- On the long road, each search costs time and money. {left Time} {left Money}
- So the code sets limits: how many searches, and how many seconds. {right A number of searches} {right A number of seconds}
- It also checks if the evidence is strong enough. {right Weak evidence}
@decide 17 suppliers to compare. The limit is reached | 🛑
- Now you. The bot has checked 14 of 17 suppliers, and its limit is reached. What should it do?
A Keep searching = Then the customer waits, and nobody knows how long. B is better: give what you have, and say what's missing.
B* Answer, and say what's missing = Good choice! 14 compared, 3 not found. An honest part is better than endless waiting.
C Guess the last three = A guess looks like a fact, and someone may trust it. B is better: say what's missing.
@place | 🙋 Easy | 🚦 Router | 🧗 Hard
- The router and the checks are extra work, too. {hot 2}
- But most questions are easy, and they stay fast. {ok 1} {rule Short road first, | and a limit on the long one.}
@lesson 🚕 | Easy questions: one search. | Hard ones: a plan and a limit. | Say what's missing
r: Easy questions need only one search.
j: Hard ones get a plan, and a limit in the code.
p: And I tell my driver the price before he starts! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
