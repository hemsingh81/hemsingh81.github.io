LabFilm.kit("messaging-dapr-keda", `
# messaging-dapr-keda | 🪣 | 340 buckets, / one small well
@title 🪣 🪣 🪣
- The village needs more water. So 340 people come with buckets. But there's only one well. {hop 2}
@stall
r: One Friday, many payments were waiting. So the system added more workers, by itself. {sign More work, more workers}
j: Wonderful! Nobody has to wake up. And then all was fast?
r: Then the whole shop stopped. {sign Then everything stopped}
p: I can call ten helpers. But I've only one stove. {table 🔥🍳}
@map q 📬 Queue > k 📈 KEDA > w 👷 Workers > d 🗄️ Database
- KEDA is a helper that counts the waiting work. {q>k count} {hot k}
- Much work? It starts more copies of the worker. From 4 to 340. {k>w more} {num 340 | workers, before only 4}
- Each worker opened many lines to the same database. {w>d lines} {shake d}
- The database had no more lines free. So checkout failed too. {no d} {sign No free line}
@decide Many jobs wait, the database is full | 🪣
- Now you. The queue is long, and the database is at its limit. What do you do?
A* Limit the number of workers = Good choice! The jobs wait safely in the queue, and the database can breathe.
B Add still more workers = More buckets, and the same small well. A is better: set a limit.
C Turn KEDA off = Then somebody must count and add workers by hand. A is better: keep it, with a limit.
@place | 🧮 Count lines | +🛑 A maximum | +🐢 Slowly down
- First count: how many lines can the database give? {hot 1}
- Then set a maximum, so that all workers together stay below it. {show 2}
- Add workers fast, but take them away slowly. The work may come back. {show 3}
@compare 👍 You get | 🧾 You pay
- Quiet times need few workers, or even none. {left Few workers at night}
- But the first message then waits, until a worker is awake. {right A slow first message}
- And with a limit, some jobs wait longer. That's better than a closed shop. {right Some jobs wait}
- So always look behind the workers. {rule More workers don't help, | if the well is too small.}
@lesson 🪣 | Workers can grow by themselves. | The database behind them can't. | Look into the well first
r: Workers can grow in minutes.
j: The database behind them can't. So I set a limit.
p: And nobody takes my bucket! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
