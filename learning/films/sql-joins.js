LabFilm.kit("sql-joins", `
# sql-joins | 🧦 | One sock too many, / one sock too few
@title 🧦 🧦
- You count your socks. The number is right. So everything is fine? {hop 1}
@scene desk | Kavya, customer support ; Neha, junior developer
- Monday morning. The red silk loses its colour in water. {sign 🌧️ Rain at five}
Kavya: Radha gets married outside, tonight, in this silk! And I have no phone numbers here. {shake kavya}
Neha: They're in the other table. I'll put the two side by side.
@stall
p: I washed ten socks. I counted ten socks. Wonderful! {table 🧦🧦}
j: So why is one of your feet cold?
p: Two blue ones came from my neighbour. And two of mine are still in his machine. {sign Ten is ten?}
@map o 📄 Orders > j 🔗 Join > l 📋 The list
- A join looks for partners. An order and its payment make one pair. {hot j}
- Radha paid two times. So she makes two pairs. {o>j twice} {ok l}
- Lata hasn't paid for her kurta yet. No partner, no pair. {no o}
- She falls out of the list, and nobody hears it. {cut j>l}
@bars Rows on the call list | Right list = 5 = 5 | With payments = 5 = 5 | Really there = 4 = 4
- Five before, and five now. But only four of the five orders are there. {num 1 | order that nobody sees}
@decide How do you test the new list? | 📋
- Now you. You've added a table to your query. How do you test it?
A Count the rows = Five is five, and still it's wrong. B is better: look if each order is there once.
B* Look for each order once = Good choice! Then you see the double one, and the missing one.
C Remove double rows = The two rows aren't equal, and the lost one stays lost. B is better: look if each order is there once.
@scene desk | Kavya, customer support ; Neha, junior developer
Neha: The list doesn't need the payments at all. I took them out. {table 📋☎️}
Kavya: Then I call each of them once. Radha first! {hop kavya} {rule One row for each pair. | Not for each order.}
@lesson 🧦 | No partner: gone. | Two partners: twice. | Look for each one, once
r: The right number isn't yet the right list.
j: So I don't only count. I look who is there.
p: And I ring my neighbour. He has my socks! {hop thing}
- On the page, you join the tables yourself, one after the other.
`);
