LabFilm.kit("de-spark-internals", `
# de-spark-internals | 🎻 | 99 violins go home, / one plays all night
@title 🎻 🎻 🎻 🎻
- A hundred violins play. 99 finish together. One has a mountain of notes. {hop 1}
@bars One job, a hundred tasks | 99 tasks = 2 = 2 minutes | +Task 87 = 45 = 45 minutes
- A night job is cut into 100 tasks. 99 are ready in two minutes. {hot 1}
- Task 87 works for 45 minutes. Then its memory is full, and it falls. {show 2} {hot 2}
@scene office | Anita, head of BI ; Vikram, chief data officer ; Nisha, platform lead
- Seven in the morning. The dashboard is a day old. {sign 📊 Yesterday's numbers}
Anita: The board meets at nine. What do I show them? {look anita}
Vikram: We have 40 machines. Then take 80! {sign 🖥️ 40, or better 80?}
Nisha: 39 of them had nothing to do. {dark}
@map a 🛒 Online shop > c 🧺 Task 87 ; b 🏬 Other stores > d 🧺 99 tasks
- To add up a store, all its rows must meet in one task. {b>d shared out}
- But the whole online shop counts as one store. {hot a} {a>c every row}
- So one task gets 38% of everything. {shake c} {num 243 | GB for one task}
@decide The orders are huge. The store list is small. | 📋
- Now you. How do you help task 87?
A* Copy the list to every machine = Good choice! Then the orders stay where they are. No task gets the mountain.
B Take twice as many machines = They stand around task 87 and watch. A is better: copy the small list to every machine.
C Try it again = It failed four times, for the same reason. A is better: copy the small list to every machine.
@map s 📋 Store list > a 💻 Machine 1 ; s > b 💻 Machine 2 ; s > c 💻 Machine 3
- Each machine gets its own small list. {s>a copy} {s>b copy} {s>c copy}
- Now each one works with the orders that it has. {ok a} {ok b} {ok c}
- But the list must stay small, or it fills every memory. {rule Look at the slowest task. | Then talk about machines.}
@scene office | Anita, head of BI ; Vikram, chief data officer ; Nisha, platform lead
- Another morning, the same room. {sign 📊 Ready since 03:30}
Vikram: And how many new machines did we buy? {look vikram}
Nisha: None. {hop nisha}
@lesson 🎻 | Look at the slowest task. | More machines can't share one pile. | Share the notes
r: One slow task holds up the whole job.
j: So first ask why its pile is so big.
p: And give the poor violin less to play! {hop thing}
- On the page, one short query finds the store that stopped the night.
`);
