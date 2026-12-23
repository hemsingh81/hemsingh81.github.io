LabFilm.kit("de-quality-governance", `
# de-quality-governance | 🥄 | Two spoons of chili! / Which spoon?
@title 🌶️ 🥄
- The recipe says: two spoons of chili. The small spoon, or the big one? Dinner was very quiet. {hop 2}
@stall
r: At 6 in the morning, every light was green. {sign ✅ All green}
r: But garden sales were up 9,900 percent. {sign Garden sales: +9,900%}
j: Everybody bought a garden hose?
r: No. One team now wrote prices in cents. The others still read dollars. {sign 24.99 became 2499}
p: Two spoons is two spoons. But nobody said which spoon! {table 🌶️🥄}
@map a 🏷️ Prices > b 🔍 Check > c 📊 Reports
- There was a check. Is it a number? Yes. Is it in the right column? Yes. {a>b 2499} {ok b}
- So it went through. The shape was right, but the meaning was wrong. {b>c 2499} {shake c}
@map a 🏷️ Prices > b 📜 Promise > c 📊 Reports ; b > +d 🧺 Waiting
- So write down a promise: this price is in dollars, and this team looks after it. {hot b} {sign Unit, rules, owner}
- That's called a data contract. And now the check knows what's normal. {a>b 2499?} {cool b}
- One strange row waits in a basket, with the reason. The good rows go on. {show d} {b>d strange} {b>c good rows}
@decide Today, almost every price looks strange | 🏷️
- Now you. It isn't one row, it's nearly all of them. What do you do?
A* Stop the whole delivery = Good choice! A few bad rows can wait aside. But if everything is strange, something bigger is wrong.
B Put them all in the basket = Then the report is almost empty, and that's wrong too. A is better: stop the whole delivery.
C Let it through, be on time = Then the boss decides with wrong numbers. A is better: stop the whole delivery.
@compare 👍 It helps | 🧾 It costs
- Mistakes stop at the door, not on the boss's screen. {left Stops at the door} {left Everybody knows the unit}
- But somebody must write the promise, and look into the basket. {right Write the promise} {right Look in the basket}
- A shared table is a promise. {rule Don't only check the shape. | Check the meaning.}
@lesson 🥄 | Write down the unit and the owner. | Check if the value makes sense. | Which spoon?
r: Write the promise: the unit, the rules, the owner.
j: And check if the value makes sense, not only its shape.
p: And in my kitchen, we now write: the small spoon! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
