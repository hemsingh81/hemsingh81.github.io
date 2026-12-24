LabFilm.kit("sd-storage-engines", `
# sd-storage-engines | 🥛 | Milk, spices / and one cupboard
@title 🥛 🌶️
- Milk and spices, in one cupboard. That's fine, until one evening. {hop 1 2}
@stall
p: My milk boiled over. Now my spices are wet, and I can't read my orders! {table 🥛🌶️📋}
j: But the orders have nothing to do with the milk.
p: No. They only live next door.
@scene home night | Nisha, database engineer
- Nisha is at her cousin's wedding, with music and a plate of biryani. {table 🍛🎶}
- Then her phone lights up. {sign 📈 Straight up}
Nisha: All this from one short video? {look nisha}
- She puts the plate down. {dark}
@map a ❤️ Likes > d 🗄️ Database ; b 👆 Taps > d ; c 🧾 Orders > d
- All likes for the video change the same row. So they wait in a queue. {a>d +1} {hot d}
- The app also saves every tap there. 40,000 a second! {b>d taps} {num 40,000 | taps a second}
- And behind all of them stand the people who want to pay. {c>d order} {no c}
@decide Likes, taps and orders share one database | 🗄️
- Now you. The flood of taps stops the orders. What do you do?
A Buy the most famous database = A famous name doesn't stop the flood. C is better: first separate the kinds of work.
B Add more indexes = An index helps you find things, but it makes each write slower. C is better: move the taps.
C* Give the taps their own home = Good choice! The flood can come, and the orders don't feel it.
@scene office | Rajesh, founder ; Nisha, database engineer
Rajesh: More databases? Isn't one enough? {sign 🗄️🗄️🗄️ More than one?}
Nisha: Each one needs care, and the name of a person. That's the price. {look nisha}
Rajesh: And what do I get for it?
Nisha: A like may be wrong for a second. An order, never. {sign 🧾 An order is never wrong}
@place | 🧾 Strict tables | ❤️ Fast counter | 👆 Only adding
- So each kind of work gets its own place. {hot 1 2 3}
- Priya posts again, and the taps rush in. The orders stay calm. {cool 1 2} {ok 1} {shake 3}
- Start with the work. {rule First ask how you use it, | then choose the database.}
@lesson 🥛 | Look at how you use the data. | Keep floods away from orders. | Milk goes in the cold
r: Keep the flood away from the orders.
p: Milk in the cold, spices on the shelf. And no wet pepper! {hop thing}
- On the page, you look inside a database, and see what one small write really does.
`);
