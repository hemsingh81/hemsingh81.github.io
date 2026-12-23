LabFilm.kit("win-architect", `
# win-architect | 🎹 | Nobody asked / about the piano
@title 🚚 🎹 🪜
- The movers give a price for your furniture. Then they see the piano, and the narrow stairs. {hop 2} {shake 3}
@stall
r: An architect drew 14 boxes for a water company. All neatly joined. {sign 🧩 14 boxes}
j: That's a lovely design. Let's put it in the offer!
r: Finance asked one thing: which box can ruin us? {sign 💣 Which one?}
p: My cart has many parts. Which wheel is the old one? {table 🛒🛞}
@map a 🌐 Portal > b 🔗 Link > c 🧾 Old billing
- The new website must get bills from the old billing system. {a>b bill?}
- That thin line looks small. But nobody has seen the old system. {hot b} {b>c ???}
- It can change the price, the risk and the date. {no b} {sign Price · Risk · Date}
@place 🤔 Assumption | 🤝 Dependency | 🚫 Exclusion
- So write three lists. An assumption is what you believe. {hot 1}
- A dependency is what others must do, and by when. {hot 2}
- An exclusion is what you won't do. {hot 3}
@decide Is the old system fast? | 🤔
- Now you. Two answers would need two different designs. What do you do before the price?
A Guess it's fast = If it's slow, you pay for the change. B is better: ask the client.
B* Ask the client = Good choice! Then you price a fact, not a hope.
C Leave it out = The client thinks it's included. B is better: ask first.
@compare 🌫️ Nice words | 🔢 Numbers
- Nobody can test the word fast. {left Fast} {left Easy to use}
- A number can be tested, but then you must really meet it. {right Within 10 minutes} {right Must be met}
- Give each promise a number and an owner. {rule Give each promise | a number and an owner.}
@lesson 🎹 | Find the choice that hurts. | Ask before you price. | Did you count the piano?
r: Look for the few decisions that change price, risk or date.
j: And ask before you price, not after.
p: I asked about my old wheel. It was the whole problem! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
