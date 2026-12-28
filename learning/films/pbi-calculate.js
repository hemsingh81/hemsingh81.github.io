LabFilm.kit("pbi-calculate", `
# pbi-calculate | 🍬 | A hundred sweets / for three shops
@title 🍬 🛍️ 🔍
- One hundred sweets, three shops, and one fair rule. {hop 1}
@scene desk | Kavya, front desk ; Sunita, owner ; Rohan, junior developer ; Ashok, finance
- A box from Raju stands on the counter. By one o'clock, it must be shared. {table 🍬🍬🍬}
Sunita: Each shop gets as many as it has earned.
Rohan: Easy! Each shop has 100 percent. {sign 100% 100% 100%}
Kavya: Then we need three hundred. {look kavya}
@map r 🏷️ Row: Station > c 🔍 Cell ; s 🗓️ Slicer > c ; p 📋 Filters pane > c
- Each cell has its own filters. {hot c}
- They come from the row, and from every click on the page. {r>c} {s>c}
- So the cell for Station can't see the other shops. {hot r}
@compare 🧍 100 percent | 👀 26 percent
- Station divided by Station is always one hundred. {left Station of Station}
- Take the filter away below the line, and the cell sees all the shops. {right Station of all shops}
- With CALCULATE, you change what a cell can see. {rule Percent | of what?}
@decide Now the page says 34, and not 26. Why? | 🔍
- Now you. The bags are packed. Ashok checks one number with a pencil. It should be 26, and the page says 34. The formula hasn't changed.
A Write a new formula = The formula is fine. It has never changed. B is better.
B* Look for a filter = Good choice! A forgotten filter on this page keeps only the finished dresses.
C Trust the page = The total is 100 percent, and it still answers another question. B is better.
@stall
p: I drank 100 percent of the tea!
j: Of what tea? {table 🍵}
p: Of my own cup.
@bars Sweets for Station | Season = 26 = 26 | +Finished = 34 = 34
- For the whole season, it's 26 sweets. {hot 1}
- For the finished dresses, it's 34. {show 2} {hot 2}
- Both numbers are right. They only answer two questions. {sign Of what?}
@lesson 🍬 | Ask: percent of what? | First filter, then calculate | Look for the hidden filter
r: So a percent needs the word of.
j: And a filter needs a place where people see it!
p: And I need a bigger cup. {hop thing}
- On the page, a small note changes everything.
`);
