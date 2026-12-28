LabFilm.kit("sql-modelling", `
# sql-modelling | 🥘 | As last time, it says. / Last time, it was burnt!
@title 🥘 📖
- An old recipe, and only three words: as last time. {hop 2}
@scene desk | Shyam, rents out tents ; Neha, junior developer
- Saturday, ten past eleven. The truck leaves at two. {table 📓}
Shyam: Here is the order. Asha, chairs, as last time. {sign 📓 As last time}
Neha: How many was it last time? {look neha}
Shyam: I'd know it if I knew when last time was. {shake shyam}
@stall
p: A tent, chairs and lamps. So I'd draw one line, with three boxes. {table ⛺🪑💡}
r: And when he buys carpets? {sign 4 things, 3 boxes}
@decide Where do the chairs go? | 🪑
- Now you. A booking has many things. And chairs are in many bookings. Where do you write the eighty chairs?
A Beside the customer = She may book again, with other things. C is better: a table in the middle.
B In three boxes: item 1, 2 and 3 = The fourth thing has no place. C is better: a table in the middle.
C* In a table in the middle = Good choice! One row for each thing in each booking. There's always room for one more.
@map b 📅 Booking > m 📋 Middle ; i 🪑 Items > m
- Asha's party stands on one side, and the chairs on the other. {b>m party} {i>m chairs}
- In the middle, there's one row for the pair. And there's the eighty. {hot m} {sign 🪑 80}
@bars Chairs on Saturday | Owned = 250 = 250 | +Booked = 280 = 280
- Now they ask the new tables. He owns 250 chairs. {hot 1}
- And 280 are booked. Thirty are missing! {show 2} {hot 2}
@scene home | Babu, his brother ; Shyam, rents out tents
- The wedding is over. In the garden, there are two hundred empty chairs. {table 🪑🪑🪑}
Shyam: I need thirty of them. Now! {hop shyam}
Babu: Take them. But leave me this one. {rule One row is one what? | Ask it for each table.}
@lesson 📖 | Listen first | One fact in each field | Then ask your questions
r: First listen. What do they want to know?
j: One row, one thing. And what belongs to both goes in the middle.
p: And how long in the oven? Write it down! Not as last time. {hop thing}
- On the page, you build the four tables.
`);
