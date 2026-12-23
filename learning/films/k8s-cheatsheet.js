LabFilm.kit("k8s-cheatsheet", `
# k8s-cheatsheet | 🔦 | First the torch, / then the hammer
@title 🔦 🔨
- Something breaks at night. Which tool do you take first, the torch or the hammer? {hop 1}
@stall
r: You're on call. The payment service starts, stops, and starts again. {sign 🔁 It keeps restarting}
j: Then I delete it, and a fresh one comes!
p: When my lamp goes out, I don't hit it. I look inside first. {table 🔦🔨}
r: Right. A quick hammer can destroy the answer.
@place | 👀 Get | 📋 Describe | 📜 Old logs | 🔔 Events
- So we look, always in the same order. First, get: which pod is ill? A pod is one running copy. {hot 1}
- Then describe: what does the cluster know about it? {cool 1} {hot 2}
- Then the logs, the diary of the program. {cool 2} {hot 3}
- And then the events, the news of the cluster. {cool 3} {hot 4}
@map a 📗 New diary > p 💳 Payment ; b 📕 Old diary > p
- Careful with the logs. After a restart, the pod has a new, empty diary. {no a}
- The crash is in the diary before it. {hot b}
- So ask for the previous logs. {b>p found it} {ok b} {sign logs --previous}
@decide The pod crashed. Its exit code is 137, reason OOMKilled | 💥
- Now you. OOMKilled means that it used too much memory. What do you do?
A Delete the pod = The new one has the same limit, and crashes again. C is better: compare its use with its limit.
B Rewrite the code = Maybe the code is fine. C is better: compare its use with its limit first.
C* Check use against the limit = Good choice! You see the real peak. Then you raise the limit, or look for a leak.
@compare 🔦 Safe to do | 🔨 Think first
- Looking changes nothing. You can do it at any hour. {left Get and describe} {left Read old logs}
- Deleting and draining change things. {right Delete} {right Empty a machine}
- And first check which cluster your commands go to. {right Which cluster?}
- Many sad stories start in the wrong one. {rule Look first, | then change.}
@lesson 🔦 | Look before you change. | Read the logs from before the crash. | Know your cluster
r: Look before you change anything.
j: And the crash is in the old logs, not in the new ones.
p: First the torch, then the hammer. My lamp only needed oil! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
