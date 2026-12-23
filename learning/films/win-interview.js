LabFilm.kit("win-interview", `
# win-interview | 🛺 | How long to the station? / It depends, sir
@title 🛺 🚉 ⏱️
- You ask how long to the station. The driver gives a long speech about roads. {shake 1}
@stall
r: An interview page has 40 questions about bids, prices and growth. That looks a lot. {num 40 | questions}
j: I'll learn all the answers by heart!
r: A few ideas sit behind them. And one shape for an answer. {sign 🔑 One shape}
p: A good driver says, 20 minutes, by the main road, more if it rains. {table 🛺🌧️}
@place 🛠️ Method | 🔢 Number | 🚧 Limit
- Say your method, how you work. {hot 1}
- Give a number. {hot 2} {bubble 2 How big?}
- And say the limit, where it stops being true. Then one real example. {hot 3} {ok 3}
@map a 💬 Short answer > b ❓ More? > c 📖 Details
- Some people want more depth. So give the short answer first. {hot a}
- Then ask if they'd like more detail. {a>b ask} {hot b}
- Only then go deeper. {b>c yes} {hot c}
@compare 📏 Change scope | ✂️ Cut estimate
- If the budget is too small, you change the scope. {left Less work} {left Honest price}
- Cutting the estimate only hides the work. {right Same work} {right Team pays later}
- Method, number and limit. {rule Change the scope, | not the estimate.}
@decide A rival's price arrives | 📨
- Now you. Someone at the client sends you a rival's price. What do you do?
A Use it, keep quiet = That breaks the honest rules. B is better: don't use it.
B* Don't use it, tell = Good choice! Inside information can end trust and the bid.
C Copy it to the team = Now more people hold it. B is better: don't use it, and tell.
@lesson 🛺 | Method, number and limit. | Start with the client's need. | Say which road, and go
r: Say a method, a number and a limit, then give one true example.
j: And start with the client's problem, not your list of services.
p: My driver says: 20 minutes, unless a cow sits down. Perfect answer! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
