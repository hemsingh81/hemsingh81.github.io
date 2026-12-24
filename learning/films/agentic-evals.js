LabFilm.kit("agentic-evals", `
# agentic-evals | 🏀 | The one / lucky shot
@title 🏀 🍀
- One ball goes in. Is this a great player? {hop 1}
@scene desk | Pooja, front-end engineer ; Amit, senior engineer ; Rohan, junior engineer
- Friday afternoon. Pooja has written new rules for the team's AI agent. {sign 📄 New rules, 180 lines}
Amit: It got worse. It stops all the time and asks me things. {look amit}
Rohan: It got much better! Not one complaint this week. {look rohan}
Pooja: I worked on it for two days. Does it help, or not? {shake pooja}
- Nobody can say. {dark}
@stall
p: My son threw one ball in, and wanted to be famous. {table 🏀🧒}
j: Maybe he's a star!
p: Maybe. I said: throw again.
@place | 🏀 First try | 🏀 Second try | 🏀 Third try
- The same agent gets the same job three times. First, it works. {ok 1} {sign Same agent, same job}
- Then it doesn't. And then it works again. {no 2} {ok 3}
@map w 📦 Old jobs > a 🤖 Agent > t ✅ Tests
- So the team takes 25 jobs that it has already finished. {num 25 | jobs from their own work}
- The agent gets the job, but not the answer. {w>a job} {hot a}
- Then hidden tests check its work. {a>t work} {ok t}
@decide Old rules or new rules? | ⚖️
- Now you. You want to know which rules are better. How do you test?
A The new ones, once = That can be one lucky shot. C is better: both, many times.
B New rules and a new model = Then you don't know which one helped. C is better: change one thing.
C* Both, same jobs, many times = Good choice! Only one thing is different, and luck counts less.
@bars Passed, out of 24 | Old rules = 15 = 15 | +New rules = 19 = 19
- First they take eight of these jobs, three times each. The old rules pass 15 times. {hot 1}
- The new rules pass 19 times. That looks better, but a little luck is still in it. {show 2}
@scene desk | Pooja, front-end engineer ; Amit, senior engineer
Amit: But it still asks me too much! {hop amit}
Pooja: One job really got worse. I'll look at that one first. {look pooja}
- Now they talk about a job, not about who is right. {rule Not one lucky shot: | many shots.}
@lesson 🏀 | A feeling isn't proof. | Test many times, with your own jobs. | One shot is luck
r: A feeling isn't proof.
j: So test many times, with jobs from your own work.
p: My son threw again. We'll still need the tea stall! {hop thing}
- On the page, an agent finds the answers to its own test.
`);
