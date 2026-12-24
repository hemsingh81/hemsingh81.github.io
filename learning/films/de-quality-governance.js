LabFilm.kit("de-quality-governance", `
# de-quality-governance | 🥄 | Two spoons of chili! / Which spoon?
@title 🌶️ 🥄
- The recipe says: two spoons of chili. Dinner was very quiet that night. {hop 2}
@scene desk | Anita, head of BI ; Nikhil, AI engineer
Anita: Garden sales are up 9,900 percent. {sign 📈 +9,900%}
Nikhil: Everybody bought a garden hose?
Anita: A hose for 2,499? And every light here is green. {sign ✅ All green}
- In 40 minutes, the finance chief opens this page. {look anita}
@map a 🏷️ Prices > b 🔍 Check > c 📊 Reports
- Last night, one team began to write prices in cents. Everybody else reads dollars. {sign 24.99 became 2499}
- Is it a number? Yes. Is it in the right column? Yes. {a>b 2499} {ok b}
- So it went through, and 3,100 members got far too many points. {b>c 2499} {num 3,100 | members with wrong points}
@stall
j: But the team tested everything!
p: Two spoons is two spoons. But nobody said which spoon! {table 🌶️🥄}
@bars The middle price of garden things | Usual = 1 = as always | +Tonight = 100 = 100 times
- So a new check looks at the whole delivery. This is a usual night. {hot 1}
- And this is tonight. {show 2} {shake 2}
@decide Nearly every price looks strange | 🏷️
- Now you. It isn't one row, it's nearly all of them. What do you do?
A Put them all aside = Then half the shop is missing in the report. B is better: stop the delivery.
B* Stop the whole delivery = Good choice! The reports keep the last good prices. Old but right is better.
C Let it through, on time = Then the finance chief decides with wrong numbers. B is better: stop the delivery.
@scene desk | Rekha, data governance ; Anita, head of BI
Rekha: The price now has a unit, a rule and an owner. In writing. {table 📜}
Anita: And who writes that for all the others?
Rekha: 40 tables, in 6 weeks. I've bought a lot of coffee. {sign 📜 40 promises}
- {rule Don't only check the shape. | Check the meaning.}
@lesson 🥄 | Write down the unit and the owner. | Check if the value makes sense. | Which spoon?
r: Write down the unit, the rules and the owner.
j: And check if the value makes sense.
p: My recipe now says: the small spoon! {hop thing}
- On the page, you follow one wrong price through the whole night.
`);
