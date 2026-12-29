LabFilm.kit("st-engines", `
# st-engines | 📏 | The best oven / in the whole country
@title 🏆 ❓ 📏
- Everybody knows the best tool. Only, best for what? {hop 3}
@scene office | Rahul, data ; Kiran, operations
- Rahul compared five tools for streams. It took him all of Sunday. {table 📊☕}
Rahul: 23 rows. And Flink wins, with 84 points! {sign 🏆 84 points}
Kiran: Who was first at midnight?
Rahul: Spark. Then I changed one row. {look rahul}
@stall
p: My brother bought the best oven in the country. {table 🏆🍕}
j: Was it good?
p: Wonderful! It could bake for a whole wedding. {sign 🍕🍕🍕 For a wedding}
j: And how many people live with him?
p: Nobody. He lives alone.
@scene home | Rahul, data ; Kiran, operations
- In the evening, she turns the sheet around. The back is empty.
Kiran: Forget the tools. How many events do we have in one second?
- He calculates. 40 carts, once a minute. {table 📏}
Rahul: Less than one. {sign 0.67 a second} {shake rahul}
Kiran: And for that, you didn't sleep?
@bars Events in one second | Our 40 carts = 1 = under 1 | +400 carts = 7 = 7 | +The cousin's company = 80000 = 80,000
- The small bar is us, today. {hot 1}
- With 400 carts, it's only about seven. {show 2}
- And this is the company where Flink is really needed. {show 3} {hot 3}
@decide 40 carts, one rule in SQL, two people | 🧰
- Now you. Which tool do they take?
A* The one with the least care = Good choice! It does the job, and somebody else looks after the machines.
B The one with the most points = Points say what you want to hear. A is better.
C The one for 80,000 events = It works. But who gets up at night for it? A is better.
@map h 📚 Event Hubs > s ⚙️ Old job > a 🗄️ Alarms ; h > +f 🆕 New job > +b 📋 Compare
- And if they're wrong? The events belong to them, not to the tool. {hot h}
- So a new job can read them, too, beside the old one. {show f} {show b} {h>f same}
- {rule First measure your street. | Then look at the tools.}
@lesson 📏 | Count the events first | Cross out what doesn't fit | Take what needs the least care
r: Most streams are smaller than people think.
j: And write down what would change your mind!
p: The oven? It didn't fit through my brother's door. {hop thing}
- On the page, a very good lorry has the same problem.
`);
