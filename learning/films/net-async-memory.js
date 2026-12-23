LabFilm.kit("net-async-memory", `
# net-async-memory | 📮 | The postman stays / until you answer
@title 📮 🚪
- A letter for you! Thank you. And now the postman waits for your answer. {shake 2}
@stall
r: At ParcelPath, the website was very slow at lunch. But the processor had nothing to do. {sign 🐌 Slow. Processor: 18%}
j: Nothing to do, and slow? Then we need more computers!
r: No. All the workers were busy. Busy with waiting! {sign ⏳ All workers are waiting}
p: Like our new postman. He gave me a letter, and stood there until I wrote back! {table ✉️🚪}
j: And the whole street had no letters?
@map a 👥 Users > b 📋 Line > c 👷 Worker > d 🌍 Partner
- A server has a few workers, called threads. Each one takes a request. {a>b request} {b>c request}
- He asks another service, and stands still until the answer comes. {c>d when?} {hot c}
- Soon they all stand still. And the line grows. {no c} {hot b} {sign 📋📋📋 The line grows}
@compare 🧍 Stand and wait | 🚶 Go on
- The old way: ask, and hold the worker. {left One worker, one wait} {left The line grows}
- With await, the worker goes on. When the answer comes, a free worker goes on with it. {right Free for the next one} {right Few workers are enough}
- It's one small word in the code. {rule Waiting is fine. | But don't hold a worker.}
@decide The line grows, the processor sleeps | 🐌
- Now you. Everything is slow, and the processor has nothing to do. What do you do?
A Add more workers = They come slowly, and then they wait, too. B is better: find who stands still.
B* Find the place where they wait = Good choice! Repair that one line, and the workers are free again.
C Buy a faster processor = It would only sleep faster. B is better: find who stands still.
@place 🔗 All the way | ⏱️ A time limit | 📏 A short line
- The price: you must do it everywhere. One place that stands still is enough for trouble. {hot 1}
- And each wait needs a time limit, and each line a maximum. {hot 2} {hot 3}
@lesson 📮 | Slow, but nothing to do? | Then somebody is waiting. | Give the letter, and go on
r: Slow, and the processor sleeps? Then somebody is waiting.
j: Don't hold a worker while you wait.
p: Our postman goes on now. But he still looks back at my samosas! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
