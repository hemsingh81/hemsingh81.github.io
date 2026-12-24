LabFilm.kit("dp-cqrs-event-sourcing", `
# dp-cqrs-event-sourcing | 📒 | The full notebook / and the board
@title 📒 📋
- A notebook with every sale. A board with only the total. Why keep both? {hop 2}
@time 08:55 ☕ Sales pages | 09:02 📞 Kiran | +09:06 🛒 Mary's stores
- Nine in the morning. 412 suppliers want to know what they sold. {hot 1}
- At 09:02, Kiran's phone rings. {hot 2}
- Then, in 30 of Mary's stores, nobody can order any more. {show 3} {no 3}
@scene control | Kiran, on call ; Rahul, data engineer
Kiran: One order takes 14 seconds! Who's so busy in there? {alarm}
Rahul: The suppliers. For each of them, we add up everything again. {sign 🧮 Add up. Again. And again.}
Kiran: And the stores stand in the same queue? {look kiran}
@stall
p: My neighbour asks about my day. I don't add it up. I point to the board! {table 📒📋}
r: That's CQRS. One place to write, and another one to look. {sign CQRS: write here, look there}
@map a 🛒 Order > b 📒 Records > +c 📋 Board ; +d ☕ Geeta > c
- A new order goes into the records. {a>b order}
- A small program brings the new total to the board. {show c} {b>c total}
- Geeta looks at the board, and the orders run freely. {show d} {d>c my sales?} {ok b}
@decide The board is a few seconds old | 💳
- Now you. A store wants to buy on credit. Where do you look before you say yes?
A* In the real records = Good choice! For a decision, you need what is true now.
B On the board, it's quick = It may be a little old, and you say yes too early. A is better: the real records.
C On both, take the higher = Then the old number may win. A is better: only the real records.
@scene office | Seema, CFO ; Rohan, junior developer ; Divya, head of product
Seema: Who raised this credit limit, and why? {sign ❓ Who? And why?}
- Only the last number is there. The story is gone. {dark}
Rohan: Then we keep every change. Of everything! {dark off}
Divya: For credit, yes. But for the text on a paint tin? {rule Keep every change | where somebody will ask.}
@lesson 📒 | The board is for looking. | The records are for deciding. | Keep the notebook
r: The board is a copy. It's for looking.
j: And before you decide, you open the records.
p: Once, my board was wrong. The notebook won! {hop thing}
- On the page, the auditors get their answer, to the minute.
`);
