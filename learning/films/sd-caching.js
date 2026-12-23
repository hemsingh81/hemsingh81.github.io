LabFilm.kit("sd-caching", `
# sd-caching | 🥖 | One empty tray, / 180,000 bakers
@title 🥖 ❓
- One tray of bread is empty. Why is the whole kitchen in trouble? {hop 1}
@stall
r: Our creator Anushka had just posted. 180,000 requests came every second. {sign 180,000 requests a second}
r: For one minute all was calm. Then the database couldn't keep up.
j: So many new visitors, all at once?
r: No. The same visitors. Only one small copy was gone. {sign Same visitors, no copy}
p: When my bread tray is empty, does every customer start baking? {table 🥖}
@map a 📱 Readers > b ⚡ Cache > c 🗄️ Database
- A cache keeps a ready copy in a fast place. Most requests stop there. {a>b read} {ok b}
- But each copy has a time limit. After 60 seconds, this one ended. {sign 60 seconds are over} {no b}
- Now every reader missed it, and all went to the database together. {b>c all of us!} {shake c}
@decide The bread tray is empty, and the queue is long | 🥖
- Now you. The popular copy is gone, and thousands ask for it. What do you do?
A Buy a much bigger cache = It wasn't slow or full. The copy was missing. B is better: one bakes, the others wait.
B* One rebuilds it, the others wait = Good choice! The database gets one question, and everybody gets the answer.
C Let everyone ask the database = Then the same question arrives thousands of times. B is better: one asks for all.
@place 1 | 🥖 One popular copy | +📦 Many copies | +🎲 A random extra
- That night came a second wave. 2 million copies ended in the same second. {show 2} {shake 2}
- So add a little random time to each limit. Then they end one by one. {show 3} {still 2}
@compare 🎁 You get | 🧾 You pay
- A cache is fast and cheap. But a copy can be old, so delete it when the data changes. {left Fast reading} {right Old copies}
- And plan for the bad minute, too. {rule The database must survive | an empty cache.}
@lesson 🥖 | One rebuilds, the others wait. | Mix the time limits. | Plan for the empty tray
r: When a popular copy ends, only one request rebuilds it.
j: And I mix the time limits, so they don't end together.
p: One baker, please. The others stay out of my kitchen! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
