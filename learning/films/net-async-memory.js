LabFilm.kit("net-async-memory", `
# net-async-memory | 📮 | The postman stays / until you answer
@title 📮 🚪
- The postman rings. Now he stays, until you've written your answer. {shake 1}
@scene control | Kavita, staff engineer ; Manoj, platform lead
- 12:10. All the graphs are green. Only one isn't. {sign 🐌 14 seconds}
Manoj: 14 seconds for one parcel! The processor must be on fire.
Kavita: It's at 18 percent. It's bored. {sign 😴 Processor: 18%}
Manoj: Then take 30 copies, not 12! {look manoj}
- They wait. Nothing gets better. {dark}
@map a 👥 Requests > b 📋 Line > c 👷 Worker > d 🚚 Carrier
- Each request needs a worker, called a thread. {a>b} {b>c}
- He asks the carrier, and stands still until the answer comes. {c>d when?} {hot c}
- The answer comes back. But who takes it? They all stand still! {d>c Friday!} {no c}
- So the answer waits in the line, too. {hot b} {sign 📋 Thousands in the line}
@stall
p: Like our new postman. He stood here while I wrote back! {table ✉️🚪}
j: And the whole street got no letters?
@compare 🧍 Stand and wait | 🚶 Go on
- He stands and waits? Then one small server needs 22 workers. {left 22 workers}
- With the word await, he goes on. Now not even one is always busy. {right Less than one}
- One small word. {rule Waiting is fine. | But don't hold a worker.}
@decide Slow page, bored processor | 🐌
- Now you. What do you do first?
A* Find who stands still = Good choice! Repair that place, and the workers are free.
B Start more copies = Their workers stand still, too. A is better: find who stands still.
C Buy a faster processor = It's only bored faster. A is better: find who stands still.
@scene control | Kavita, staff engineer ; Deepak, test lead
Deepak: 2,500 requests a second, and I made the carrier slow. {sign 📈 2,500 a second}
Kavita: And? {look kavita}
Deepak: 240 milliseconds! {sign ✅ 0.24 seconds} {hop deepak}
@lesson 📮 | Slow, and the processor is bored? | Then somebody stands and waits. | Give the letter, and go on
r: Slow, and the processor is bored? Then somebody stands and waits.
j: So don't hold a worker while you wait.
p: Our postman goes on now. But he still looks back at my samosas! {hop thing}
- On the page, you count the workers that one slow answer needs.
`);
