LabFilm.kit("sd-storage-engines", `
# sd-storage-engines | 🥛 | Milk, spices / and one cupboard
@title 🥛 🌶️ ❓
- Do you keep milk, spices and today's orders in one cupboard? {hop 1 2}
@stall
r: Anushka posted a short video, and a flood of likes came in. {sign ❤️❤️❤️}
r: Three minutes later, nobody could pay in our shop. {sign Paying doesn't work!}
j: Likes stop the payments? They're two different things!
r: Yes. But they lived in the same database.
p: If my milk boils over, my spices get wet, too. {table 🥛🌶️}
@map a ❤️ Likes > d 🗄️ Database ; b 👆 Clicks > d ; c 💳 Orders > d
- All likes for one video change the same row. So they stand in a queue. {a>d +1} {hot d}
- The app also saved every tap and every scroll. 40,000 a second! {b>d taps} {num 40,000 | taps and scrolls a second}
- And the orders had to wait behind all of them. {c>d order} {no c}
@decide Likes, clicks and orders share one database | 🗄️
- Now you. The flood of clicks stops the orders. What do you do?
A* Give the clicks their own store = Good choice! The flood can come, and the orders don't even feel it.
B Buy the most famous database = A famous name doesn't stop the flood. A is better: first separate the kinds of work.
C Add more indexes = An index is a helper list for finding things. Each one makes writing slower. A is better: move the clicks.
@place | 💳 Money: tables | ❤️ Likes: counter | 👆 Clicks: stream
- Money and stock stay in strict tables. There, every number must be right. {hot 1}
- Likes go to a counter. It may be wrong by a few, for a second. {cool 1} {hot 2}
- Clicks go to a store that only adds, and tidies up later. {cool 2} {hot 3}
@compare 🎁 You get | 🧾 You pay
- Each one does what it's good at. But each new database needs care, and an owner. {left Orders are safe} {right One more to look after}
- So add one only when something really hurts. {rule First ask how you use it, | then choose the database.}
@lesson 🥛 | Look at how you use the data. | Keep floods away from money. | Milk goes in the cold
r: Start with the work, not with the famous name.
j: And I keep the flood of clicks away from the money.
p: Milk in the cold, spices on the shelf. And no wet pepper! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
