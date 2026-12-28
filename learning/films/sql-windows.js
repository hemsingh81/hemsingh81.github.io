LabFilm.kit("sql-windows", `
# sql-windows | 🐐 | I stood on the scale. / So did my goat!
@title 🐐 ⚖️
- One number, and two who made it. Can such a number accuse somebody? {hop 1}
@scene desk | Sunita, shop owner ; Pankaj, runs the shop
- Thursday evening. One cash box, and two people used it today. {sign 📋 A new list}
Sunita: At half past twelve, 500 rupees were missing. Forty minutes later, they were back.
Pankaj: I've been here for eleven years. {look pankaj}
- He puts the key of the shop on the counter. {table 🔑} {dark}
@time 11:50 ✅ It fits | +12:30 ❓ 500 less | +13:10 ✅ It fits
- The list compares the book with the money that Pankaj counted. {hot 1}
- Only at half past twelve, there's less in the box than in the book. {show 2} {hot 2}
- And then it fits again. {show 3} {sign Gone, and back?}
@stall
p: This morning, my scale said that I'm twice as heavy! {table 🐐⚖️}
r: Who else was standing on it? {sign Two at the same time}
@map a 👔 Pankaj's 500 > l 📋 Line at 12:30 ; k 🧥 Kavya's 500 > l
- Pankaj and Kavya both took money in the same minute. {hot a} {hot k}
- For the list, equal times are one moment. So it adds up both. {a>l 500} {k>l 500}
- But Pankaj counted before Kavya put her money in. {cool k} {hot a}
- Nothing was missing. {sign ✅ Nothing was missing}
@decide How do you repair the list? | 📋
- Now you. Two bookings have the same time. What do you do?
A* Sort by the time and the number = Good choice! No two lines are equal now, so each one gets its own sum.
B Look only at the evening = The evening was right all the time. A is better: sort by the time and the number of the line.
C Delete one of the two = Then real money is missing in the book. A is better: sort by the time and the number of the line.
@scene desk | Sunita, shop owner ; Pankaj, runs the shop
- Sunita reads the new list. Every line fits. {sign ✅ All ten lines}
Sunita: I looked at a list, and not at you. {look sunita}
- She pushes the key back over the counter. {table 🔑} {rule First check the list. | Then speak about people.}
@lesson 🐐 | Two at the same moment? | They're added up together. | Give them an order
r: So, one after the other, please.
j: First you, and then the goat.
p: She won't wait. She has already eaten the paper with the number! {hop thing}
- On the page, you build the list yourself, line by line.
`);
