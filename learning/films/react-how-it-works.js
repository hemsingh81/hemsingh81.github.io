LabFilm.kit("react-how-it-works", `
# react-how-it-works | 🚕 | Say where to go, / not every turn
@title 🚕 📍
- You sit in a taxi. Do you tell the driver every turn, or just the address? {hop 1}
@stall
r: On launch night, the comments panel counted by hand. Plus one, plus one, plus one. {sign 💬 212 comments?}
r: Slow answers overlapped. Some comments came twice, and no two screens agreed. {sign 💬 💬 The same one, twice}
j: Then we count more carefully!
p: One wrong turn, and the taxi is lost. Why not give him the address? {table 🚕📍}
@compare 🗺️ Every turn | 📍 The address
- By hand, you say: add a line, change the number, remove the button. {left Add a line} {left Change the number}
- One step is missing, and the screen is wrong. {left One mistake stays} {no left}
- With React, you only say how the screen should look now. {right This is the data} {right It should look so} {ok right}
@map a 🗂️ Data > b 📝 New picture > c 🔍 Compare > d 📱 Screen
- Something changes in your data. React makes a new picture of the screen from it. {a>b change} {hot b}
- It compares the new picture with the old one. {b>c new} {hot c}
- Then it changes only what's different, all in one go. {c>d one change} {ok d}
@decide The header shows the number of comments | 💬
- Now you. You already have the list of comments. Where does the number come from?
A* Count the list each time = Good choice! There's one truth, so the number and the list always agree.
B Save the number separately = Then you have two truths, and one day they don't agree. A is better: count the list.
C Read it from the screen = The screen is only the result, not the truth. A is better: count the list.
@place 🗂️ Little data | 🧼 Clean drawing | 🧾 More work
- This asks something of you. Keep only the data that you really need. {hot 1}
- And drawing may only draw. React may do it twice, or stop and start again. {hot 2}
- Comparing is extra work, too. But the screen is right. {rule Describe the screen. | React finds the way.}
@lesson 🚕 | The screen comes from the data. | Don't save what you can count. | Give the address
r: The screen is the result of your data.
j: And I don't save what I can count.
p: I gave my driver the address. He still asked me the way! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
