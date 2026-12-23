LabFilm.kit("agentic-evals", `
# agentic-evals | 🏀 | The one / lucky shot
@title 🏀 🍀
- One ball, and it goes in. Is he a great player now? {hop 1}
@stall
r: Nupur wrote new instructions for her team's AI agent. {sign New instructions}
r: Chirag said they made it worse. Uday said it was much better! {sign Worse? Better?}
j: Then they vote, and that's the answer!
p: My son threw one ball in, and wanted to be famous. I said: throw again! {table 🏀🧒}
@place | 🏀 First try | 🏀 Second try | 🏀 Third try
- An agent isn't the same every time. The first try is good. {ok 1}
- The second one goes wrong. Same job, same agent! {no 2}
- The third one is good again. So one try tells you very little. {ok 3} {sign One try proves nothing}
@map w 📦 Old jobs > a 🤖 Agent > t ✅ Tests
- The team takes 25 jobs that it has already finished itself. {num 25 | jobs from their own work}
- The agent gets the job, but the answer stays hidden. {w>a job} {hot a}
- Then tests check the work. And each job runs several times. {a>t work} {ok t}
@decide Old or new instructions? | ⚖️
- Now you. You want to know which instructions are better. How do you test?
A The new ones, once = That can be one lucky shot. C is better: both, many times.
B Change the AI model too = Then you don't know what made the difference. C is better: change one thing.
C* Both, same jobs, many times = Good choice! Only one thing is different, and luck doesn't count.
@compare 🧪 Before | 👀 After
- A good test only says: you may start now. {left May we start?}
- After that, look at the real work. What do people keep? {right What people keep} {right What they undo}
- And which mistakes get out? {right Mistakes that get out} {rule Not one lucky shot: | many shots.}
@lesson 🏀 | A feeling isn't proof. | Test many times, with your own jobs. | One shot is luck
r: A feeling isn't proof.
j: So test many times, with jobs from your own work.
p: My son threw again. We'll still need the tea stall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
