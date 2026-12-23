LabFilm.kit("atl-scenarios-2", `
# atl-scenarios-2 | 🍚 | A sack of rice, / one plate a day
@title 🍚 🍽️
- A huge sack of rice stands before your door. Can you ever eat all that? {hop 1}
@stall
r: An energy company has 50,000 new meters. They count the electricity in houses. {sign 🔌 50,000 meters}
r: Each one sends a number every 15 minutes. {sign ⏱️ A number every 15 minutes}
r: Together, that's 4.8 million numbers a day. {sign 4.8 million a day}
j: So many! Then we need very big machines!
p: My rice sack is big, too. But I cook one small pot a day. {table 🍚🍲}
@place 📦 14 products | 👥 5 people
- A supplier has a plan with 14 products. {hop 1}
- The team has five people. Who will look after all that? {shake 2} {bubble 2 All of it?}
- And nobody has done the sum yet. {sign Who has done the sum?}
@place 📅 One day | +⏱️ One second
- So let's do it. A day has 86,400 seconds. {num 86,400 | seconds in a day}
- Divide the big number by that. It's only 56 a second! {show 2} {num 56 | numbers a second}
- For a computer, that's a quiet day. {ok 2}
@decide Customers want to see yesterday's use | 📊
- Now you. 56 numbers a second, and five people. What do you build?
A All 14 products = They're made for millions of devices. B is better: five people can look after it.
B* A queue and one database = Good choice! A queue is a waiting line for work. One ordinary database is enough.
C The very fastest system = But yesterday's numbers can wait until morning. B is better: simple, and fast enough.
@map a 🔌 Meters > b 📬 Queue > c 👷 Workers > d 🗄️ Database
- The numbers wait in the line. A few workers write them down. {a>b 56} {b>c next} {c>d write}
- It has a price. The table grows, so somebody must sum up old months. {hot d} {sign Old months: keep the sum}
- And with a million meters, do the sum again. {rule First do the sum, | then choose the tool.}
@lesson 🍚 | Big numbers can be small. | Divide them by the seconds of a day. | One plate a day
r: A big number can be small, when you divide it.
j: First the sum, then the tool. Not the other way round!
p: And please, never cook the whole sack today! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
