LabFilm.kit("pbi-first-report", `
# pbi-first-report | 🧵 | Three shops, one number. / One of them has a drawer full of labels.
@title 🧵📊❓
- A van, twelve rolls of cloth, and a very beautiful chart. {hop 1}
@scene desk | Sunita, owner ; Rohan, junior developer
- Monday, his first day. A van stands at the door, and at eleven it leaves. {table 🧵🧵🧵} {sign 12 rolls}
Sunita: Which shop needs how many? {look sunita}
Rohan: I've made a chart! All three have sold the same: 377 pieces. {hop rohan} {sign 377 = 377 = 377}
Sunita: Then it's four, four and four.
@scene station | Sunita, owner ; Pankaj, customer support
- She phones Pankaj, at the smallest shop. {table 🏷️🏷️🏷️}
Sunita: You've sold 377 pieces!
Pankaj: Me? With one machine? {shake pankaj}
Pankaj: I count my labels. In November, it was 25. {sign 25 labels}
@map s 🏪 Shops > f 📋 Sales > c 📊 Chart
- So look behind the chart. There are tables, and lines between them. {hot f} {f>c then}
- But no line leads from the shops to the sales. {cut s>f}
- So no shop can choose its own rows. Each bar gets all of them. {hot c}
@decide "Three equal bars. What now?" | 🤔
- Your turn. Where do you look first?
A The colours of the chart = A nicer chart is still wrong. C is better: look at the model.
B The Excel file = The rows are right, 377 of them. C is better: a line is missing.
C* The lines between the tables = Good choice! The same number everywhere means that a line is missing.
@bars Pieces in November | Lake Road = 15 = 15 | Old Market = 20 = 20 | +Station = 25 = 25
- He draws the line, and clicks on November. {hot 2}
- And the smallest shop has sold the most. {show 3}
@stall
j: So the program saw the mistake, and said nothing?
p: My scale is the same. It shows a number, even if my elbow is on it. {table ⚖️}
r: So keep one number that you know from somewhere else. {rule Check one number | that you know.}
@lesson 🏷️ | Check one number first | Look at the lines | Then trust the chart
r: Pankaj got five rolls that day, and not three.
j: Because he counts labels!
- On the page, you draw the line yourself. And you see where a filter travels.
`);
