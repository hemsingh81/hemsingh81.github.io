LabFilm.kit("react-architecture", `
# react-architecture | 🧊 | One fridge / for seven teams
@title 🧊 👥
- Seven friends share one fridge. Day one: everybody is polite. A month later: who ate my cheese? {shake 1}
@stall
p: My seven cousins share a flat. Each of them buys his own milk. {table 🥛🥛🥛}
j: Good! Then there's always milk.
p: Yes. And every bottle has another date. Which one do you drink?
@scene office | Mohan, product manager ; Karan, React lead
Mohan: One hoodie, on three of our screens. Look at the price. {table 👕🧾}
Mohan: The creator's manager asks which one we charged. {look mohan}
Karan: Which one is it? {look karan}
- Nobody in the room can say. {dark}
@bars One hoodie, in rupees | Shop = 1299.50 = 1,299.50 | +Sales = 1300 = 1,300 | +Refund = 1299 = 1,299
- The shop is right: 1,299 rupees and 50 paise. {hot 1}
- The sales table rounds it up. {show 2} {hot 2}
- And the refund screen cuts the 50 paise off. {show 3} {hot 3}
@decide Six copies of the same small helper | 🏷️
- Now you. Seven teams have six copies of the code that writes a price. What now?
A Every team repairs its copy = Today they agree. Next month, they don't. B is better: one copy, one owner.
B* One copy, with one owner = Good choice! Then a price can only be right everywhere, or wrong everywhere.
C Every team gets its own app = Then every app brings its own copy again. B is better: one copy, one owner.
@map a 🛒 Shop > d 🏷️ One price ; b 📊 Sales > d ; c 💳 Refund > d
- Now all the code lives in one home. And everybody asks at the same door. {a>d price?} {b>d price?} {c>d price?}
- What if a team takes something from another team's shelf? A tool says no. {hot d} {sign 🚧 The tool says no}
@scene office | Mohan, product manager ; Karan, React lead
Mohan: Three screens, one price. I can answer her now! {hop mohan} {table 👕🧾}
Karan: But one mistake in that helper now hits all three. {sign ⚠️ One mistake, three screens}
- So every change is tested in every app that uses it. {rule One thing, one home, | and one team that owns it.}
@lesson 🧊 | One copy, in one home. | One owner, and a tool as a guard. | One fridge, one milk
r: One copy, in one home.
j: One owner. And a tool guards the shelves.
p: I told my cousins: buy one milk together. Now they have none! {hop thing}
- On the page, 184 old parts move into a new house, and nobody stops working.
`);
