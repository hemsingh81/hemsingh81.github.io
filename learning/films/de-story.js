LabFilm.kit("de-story", `
# de-story | 🕰️ | The clock that ticks, / and is wrong
@title 🕰️ 🚆
- It ticks all day. It's also one hour late. And you have a train to catch. {hop 2}
@scene desk | Anita, head of BI ; Rahul, data engineer
- Tuesday, 6:30. In half an hour, the bosses open this page. {sign 🕡 6:30}
Anita: No error today. Everything is green! {hop anita}
Rahul: At last, a quiet night.
- A manager calls. Why is the tax four times higher? {sign 📞 Tax: 4 times higher}
Anita: But it's green ... {dark}
@map a 📄 Seller's file > b ⚙️ Job > c 📊 Dashboard
- Last night, the seller's file had a new column in the middle: loyalty points. {a>b new column}
- The job only counts the columns. It doesn't read their names. {hot b}
- So points became discounts, and discounts became tax. {b>c wrong place} {no c}
- And the file had 90 days in it. {num 90 | days of wrong history}
@stall
p: My old clock stopped, and I saw it. This one is only late. I missed my bus! {table 🕰️🚌}
j: So green only says that it ticks?
@decide A new column in the file | 📄
- Now you. A column is in a new place. What should the job do?
A Load it anyway = Then it ticks, and it's wrong. C is better: stop, and tell a person.
B Guess the right column = Tomorrow it guesses wrong. C is better: stop, and tell a person.
C* Stop, and tell a person = Good choice! A late number is bad. A wrong one that nobody sees is worse.
@scene desk | Anita, head of BI ; Rahul, data engineer
- Month seven, 6:30 again. {sign ⛔ One number is missing}
Anita: The check stopped it?
Rahul: Yes. Something had moved in a file. I'm on it. {look rahul}
Anita: Then I say "late" at seven. That's much better than "wrong". {hop anita}
@bars Bad mornings in three months | Before = 31 = 31 | +After = 2 = 2
- 31 bad mornings before. {hot 1}
- And now two. Both were stopped before seven. {show 2}
- Things still break. {rule A job can be green, | and the number still wrong.}
@lesson 🕰️ | Green says: it ran. | Check the data before you load. | Ticking is not enough
r: Green only says that the job ran.
j: So check the data before you load it.
p: My clock ticks very well. It only shows the time of another country! {hop thing}
- On the page, three more things break in the same week. One of them counts a Sunday twice.
`);
