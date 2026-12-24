LabFilm.kit("db-story", `
# db-story | 🏟️ | A bigger stadium, / one man at the gate
@title 🏟️ ✍️
- The new stadium has more seats. But one man writes down every name at the gate. {hop 2}
@scene office | Vikram, CTO ; Rahul, senior DBA ; Kavita, architect
- Friday, ten to eight. The sale starts in ten minutes. {sign Friday, 19:50} {table ☕☕}
Vikram: Last Friday's sale was fine. So tonight is probably fine.
Rahul: Last Friday's sale was a tenth of the size.
- Kavita has worked here for four days. She holds her coffee, and says nothing. {look kavita}
@time 20:00 🛒 Sale | +20:06 ⏳ It hangs | +20:31 🖥️ Bigger server | +21:00 🐌 Still slow
- The doors open. From 40 orders a second to 900. {hot 1}
- Six minutes later, people press Pay, and nothing comes back. {show 2} {hot 2} {cool 1}
- So they get a bigger server. For a moment, it's better. {show 3} {hot 3} {cool 2}
- Then it's slow again. {show 4} {cool 3} {no 3}
@stall
p: And the man at the gate? Did he write faster? {table 🏟️✍️}
r: No. More seats, and still one pen.
@decide Slow, but the processor has time | 🐌
- Now you. The shop is slow, but the processor has time. What do you do first?
A Buy an even bigger one = You pay more, and the queue stays. B is better: ask what it waits for.
B* Ask what it waits for = Good choice! The database counts its waits. Here, six of ten seconds were for the log.
C Let the app try again = Then even more orders come to the same gate. B is better: ask what it waits for.
@map s 🛒 Orders > d 🗄️ Database > l 📒 Log
- Every order must first be written in the log, the diary of changes. {d>l write} {hot l}
- That was the gate. {no l} {num 100 | percent full}
@scene office | Vikram, CTO ; Rahul, senior DBA ; Kavita, architect
Vikram: Where is one order stored? On which page? {sign Saturday, 09:00}
- Good engineers, and a silent room. {dark}
Kavita: Then we look first, and buy later. {dark off} {rule Slow, but not busy? | Ask what it waits for.}
@lesson 🏟️ | Bigger isn't always faster. | Find the queue first. | Then spend the money
r: A bigger server doesn't help every queue.
j: So first I find the queue. Then I spend the money.
p: And I buy the man at the gate a second pen! {hop thing}
- On the page, Vikram asks five questions. Try to answer one.
`);
