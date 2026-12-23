LabFilm.kit("dp-cqrs-event-sourcing", `
# dp-cqrs-event-sourcing | 📒 | The full notebook / and the board
@title 📒 📋
- One notebook keeps everything. One board shows only the total. Why have both? {hop 2}
@stall
r: Every morning at nine, 412 suppliers opened their sales page. {sign 412 suppliers at 9:00}
r: And in the shop, one order suddenly took 14 seconds. {sign 🛒 14 seconds for an order}
j: Then buy a bigger database!
p: I write every sale in my notebook. The board only shows the total. {table 📒📋}
@map a 🛒 Order > b 🗄️ Database > +d 📋 Ready view ; c 📊 Sales page > b
- A new order is one small line. {a>b one line}
- The sales page adds up a huge number of lines, every time. {c>b add up!} {shake b}
- There was also a mistake in the code. They fixed that first. {sign First fix the bug}
- Then they prepared a ready view, only for reading. {show d} {b>d total}
- Reading and writing now go separate ways. That's called CQRS. {ok b d} {sign CQRS: read and write apart}
@compare 📒 The notebook | 📋 The ready view
- The view is quick. But it's a copy, and may be late. {right Quick to read} {right Maybe a little late}
- The notebook is right. From it, you can build the view again. {left Always right} {left Builds the view again}
- Look at the view, decide from the notebook. {rule Look at the view, | decide from the notebook.}
@decide A shop wants to buy on credit | 💳
- Now you. A shop wants more credit. Where do you look before you say yes?
A The ready view, it's quick = It may be late, and then you decide wrong. B is better: the real records.
B* The real credit records = Good choice! For a decision, you need what is true now.
C Both, and take the higher = Then the old number may win. B is better: only the real records.
@place | 🧩 Separate code | +📋 Ready view | +📒 Every change
- So go in small steps. Separate code, one database. That's often enough. {hot 1}
- Then a ready view, if you need it. {cool 1} {show 2}
- Storing every change is called event sourcing. It costs a lot, so only credit got it. {show 3}
@lesson 📒 | Separate only as far as needed. | A view is a copy. | Trust the notebook
r: Separate reading from writing, but only as far as needed.
j: And a view is only a copy.
p: When the board is wrong, I open the notebook! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
