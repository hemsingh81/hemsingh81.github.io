LabFilm.kit("win-business-case", `
# win-business-case | ☕ | Borrow the machine, / count the queue
@title ☕ 🚶 ⏱️
- A new coffee machine will save time, says the office. How much? Nobody has counted. {shake 2}
@stall
r: A gas plant gets about 300 certificates a week. Many come back with mistakes. {num 300 | certificates a week}
j: A tool that checks them will save a fortune!
r: Maybe. What does the problem cost today? {sign ❓ Cost today}
p: You say a second stove saves time. How long do people wait now? {table 🫖⏳}
@map a 📏 Measure > b 🎯 Change > c ⚖️ Costs > d 📄 Decide
- First measure the cost today, together with the client. It's called a baseline. {hot a}
- Say what will change, by how much, and until when. {a>b goal} {hot b}
- Compare that with all costs, also the client's own time. {b>c add all} {hot c}
- Then people decide, and the client's owner presents it. {c>d one page} {ok d}
@place 📉 Low | 📊 Likely | 📈 High
- One number is easy to attack. Show three cases. {show 1}
- The low case can even lose money. {no 1} {bubble 1 We could lose}
- It shows what must be true for the idea to work. {hot 1}
@decide Before you spend it all | 🧪
- Now you. The idea looks good, but one part is risky. What do you do?
A Build it all now = If it fails, all the money is gone. B is better: test a small part.
B* Pilot with a stop rule = Good choice! You agree when to stop before you see the result.
C Promise the high case = The client will ask for it later. B is better: test first.
@compare 🧪 A pilot | 🏗️ Build all
- A pilot costs little, and it can stop early. {left Cheap stop} {left Real numbers} {right One big step}
- But it takes weeks before the big gain starts. {left Takes weeks} {right Big risk}
- Measure first, count every cost, test cheaply. {rule Measure first. | Then test cheaply.}
@lesson ☕ | Count before you promise. | Test the risky part small. | Borrow the machine first
r: Without a baseline, nobody can prove a benefit.
j: And count every cost, also the client's own time.
p: I borrowed a stove for a month. The queue hardly moved! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
