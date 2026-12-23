LabFilm.kit("db-execution-plans", `
# db-execution-plans | 🥚 | The wedding pot / for one egg
@title 🥘 🥚
- A pot for a whole wedding, and inside, one small egg. It takes a long time to boil. {hop 2}
@stall
r: Tuesday morning. A search took 9 milliseconds yesterday, and now it's terribly slow. {sign Yesterday fast, today slow}
j: So somebody released something new!
r: Nobody did. The question is the same. The plan is new. {sign Same question, new plan}
p: Yesterday I cooked for a wedding. Today I want one egg. {table 🥘🥚}
@map g 🏬 Giant > p 📋 Plan > d 🗄️ Orders ; f 💐 Florist > p
- A plan is the database's recipe for finding your rows. It's saved and used again.
- At 02:00, a giant shop asked first. It has 41 million orders. {g>p search}
- So the recipe says: read the whole table. For the giant, that's right. {hot p} {p>d read all}
- At 07:00, a florist asks for 14 orders, and gets the giant's recipe. {f>p search} {shake f}
@compare 📋 Small recipe | 📋 Giant's recipe
- The database took the small recipe back. The florist was happy again. {left Florist: fast} {right Florist: slow}
- But then the giant had a sale, and waited 30 seconds. {left Giant: 30 seconds} {right Giant: good}
@place | 🔮 Guess: 9 | 📊 Real: 612,000
- In the plan, each step shows two numbers. One is the guess, how many rows will come. {hot 1}
- The other is what really came. Here, the gap was huge. {cool 1} {hot 2} {rule Compare the guess | with the real rows.}
@decide Small shops and one giant ask the same | 📋
- Now you. One recipe is good for small shops, another for the giant. What do you do?
A Always use the small recipe = Then the giant waits 30 seconds, and its customers leave. C is better: keep a plan for each size.
B Make a new plan each time = It works, but this search runs 4,000 times a minute. Planning costs work. C is better: keep a plan for each size.
C* A plan for each size = Good choice! New versions can do this. But first check whether a better index helps everybody.
@lesson 🥚 | A plan is a saved recipe. | Compare guess and real rows. | Big pot, big party
r: A plan is a recipe, saved from the first question.
j: If it's suddenly slow, I compare the guess with the real rows.
p: And for one egg, I take the small pot! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
