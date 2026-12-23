LabFilm.kit("agentic-coding", `
# agentic-coding | 🪣 | Three painters, / one bucket
@title 🖌️ 🖌️ 🖌️ 🪣
- Three painters, one bucket, one wall. What could go wrong? {hop 4}
@stall
r: Chirag started three AI agents at the same time. All in one folder! {sign 3 agents, 1 folder}
r: One saved its work, and the next one wiped it away. For twenty minutes. {sign Twenty minutes, nothing done}
j: Then he must tell them to be careful!
p: My cousins painted one wall together. One had blue, one had yellow. Now it's green! {table 🪣🖌️}
@map a 🤖 Agent one > f 📄 One file ; b 🤖 Agent two > f
- The first agent writes its change into the file. {a>f change}
- The second one writes too, and the first change is gone. {b>f change} {shake f}
- Each one thinks: something is broken, I'll repair it. {no f} {sign They undo each other}
@place | 📁 Own folder | 🚧 Own part | 📜 Same rules
- So each agent gets its own folder, with its own copy. {ok 1}
- Each one may change only its own part. {ok 2}
- And they can't see each other. So write down the shared rules first. {ok 3}
@decide The agent says: my code is good | 🧐
- Now you. An agent has written some code. Who checks it?
A The same agent again = It thinks the same way, and misses the same mistake. B is better: fresh eyes.
B* Another agent, then a person = Good choice! Fresh eyes see more, and a person has the last word.
C Nobody, it sounds sure = It always sounds sure. B is better: fresh eyes.
@map p 📝 Planner > c 🤖 Coder > r 🔍 Checker > h 🧑 Person
- So one agent plans, one writes and one checks. {p>c plan} {c>r code}
- Then a person says yes. No agent sends it out alone. {r>h ready?} {ok h}
- But more agents cost more. So begin with one. {rule Own room, own bucket, | fresh eyes.}
@lesson 🪣 | Every agent has its own place. | Somebody else checks the work. | Own room, own bucket
r: Every agent needs its own place to work.
j: And somebody else checks it, with fresh eyes.
p: Now each cousin has his own room. But my wall is still green! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
