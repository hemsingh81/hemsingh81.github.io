LabFilm.kit("agentic-coding", `
# agentic-coding | 🪣 | Three painters, / one bucket
@title 🖌️ 🖌️ 🖌️ 🪣
- Three painters, one bucket, one wall. What could go wrong? {hop 4}
@place | 🤖 Agent one | 🤖 Agent two | 🤖 Agent three | 📁 One folder
- Three features by Monday. So Amit starts three agents, all in one folder. {hop 1 2 3} {hot 4}
- The second one saves its work, and the first work is gone. {2>4 save} {no 1}
- The first one repairs it. Now the second work is gone. {1>4 save} {no 2}
- They undo each other for twenty minutes. {shake 4}
@scene desk | Amit, senior engineer ; Ritu, builds and Azure
Amit: Now each one has its own folder. All green! {table 💻☕}
- It's 17:12. Every waiting list page is broken. {alarm} {sign 🔴 No waiting list}
Ritu: Two agents made a change number 42. The system skipped the second one. {alarm off} {sign 42 and 42}
Amit: But they were in different rooms! {look amit}
Ritu: Yes. So nobody saw the other one's number. {look ritu}
@stall
p: My cousins paint in different rooms, too. {table 🪣🖌️}
j: Good idea!
p: One took blue, one took pink. It's one flat!
@decide Tomorrow, three agents start again | 🤖
- Now you. What does each agent get?
A* Own folder, own part, same rules = Good choice! Nobody overwrites anything, and the shared things are fixed before they start.
B Its own folder, nothing else = The files are safe, but number 42 comes twice. A is better: also an own part and the same rules.
C A note: please be careful = Careful with what? They can't see each other. A is better: own folder, own part, same rules.
@map a 🤖 Agent > c 🔍 Checker > h 🧑 Person
- And who checks the work? Another agent, with fresh eyes. {a>c code} {hot c}
- Then a person says yes. {c>h ready?} {ok h}
@scene desk | Ritu, builds and Azure ; Amit, senior engineer ; Vivek, payments engineer
Vivek: An agent wanted something in my payments. It stopped and asked. {sign It stopped and asked}
Amit: Three features. But it took the whole day! {look amit}
Ritu: And tonight, we all go home. {hop ritu}
- That's the price, and it's a good one. {rule Own room, shared rules, | one after the other.}
@lesson 🪣 | Every agent has its own place. | Shared things are fixed first. | Own room, one colour
r: Every agent gets its own folder and its own part.
j: And what they share is fixed before they start.
p: Now I buy the paint. One colour! {hop thing}
- On the page, the agents also get doors to real data. You decide which ones stay shut.
`);
