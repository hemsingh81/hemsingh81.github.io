LabFilm.kit("de-spark-internals", `
# de-spark-internals | 🎻 | The conductor / plays all the violins
@title 🧑‍🏫 🎻 🎻 🎻
- He wants to help. So he takes every violin himself. And then the music stops. {hop 1}
@stall
r: Spark works through huge data, with many computers together. {sign Many computers, one job}
r: Somebody wanted a quick look at the result. One short line. And the whole job died. {sign One line, and all is dead}
j: Then the computers were too small. Take more!
p: At a wedding, the band leader waves his stick. Does he carry the drums too? {table 🥁🎻}
@map d 🧑‍💼 Driver > a 💻 Worker 1 ; d > b 💻 Worker 2 ; d > c 💻 Worker 3
- One computer is the leader. It's called the driver. It makes the plan. {hot d}
- The others are called executors. Each one works on a small part. {d>a part 1} {d>b part 2} {d>c part 3}
- So a very big table is no problem. Nobody has to carry all of it. {ok a} {ok b} {ok c}
@map a 💻 Worker 1 > d 🧑‍💼 Driver ; b 💻 Worker 2 > d ; c 💻 Worker 3 > d
- But one command says: bring me everything. It's called collect. {hot d} {sign collect = bring me all}
- Now all the parts travel to the leader. {a>d all} {b>d all} {c>d all}
- His memory is full, and he falls. Without him, everybody stops. {no d} {shake a} {shake c}
@decide You want to check a huge result | 🔍
- Now you. How do you look at it?
A Bring it all to the leader = Then he falls again. B is better: save it as a table, and look at a few rows.
B* Save it, look at a few rows = Good choice! The workers write the table together. And a few rows are light to carry.
C Buy more workers = The leader still has to carry everything. B is better: save it as a table, and look at a few rows.
@compare 👍 Together | 🧾 The price
- Sharing the work makes big jobs quick. {left Big jobs get quick} {left Small part for each}
- But sending data between workers takes time. For small data, one computer is easier. {right Sending takes time} {right Too much for small data}
- When something breaks, ask first who was full. {rule The leader plans. | The workers carry.}
@lesson 🎻 | The driver makes the plan. | The workers do the heavy part. | Only wave the stick
r: The driver plans, and the workers carry.
j: So never bring everything to the driver. A few rows are enough.
p: Dear conductor, put down the violins. Just wave! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
