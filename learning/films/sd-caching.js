LabFilm.kit("sd-caching", `
# sd-caching | 🥖 | One empty tray, / 180,000 bakers
@title 🥖 ❓
- One tray of bread is empty. Why is the whole kitchen in trouble? {hop 1}
@scene control night | Rajesh, founder ; Amit, backend engineer ; Nisha, database engineer
- Two minutes to eight. Every light is green. {sign 🟢🟢🟢 All green}
Rajesh: Priya posts at eight, to millions of phones! {look rajesh}
Amit: The fast copies are ready. We're fine. {sign ✅ We're fine}
- One minute after eight. {alarm} {sign 🔴 Too many requests}
Nisha: But nobody new has come. It's the same crowd as a minute ago! {look nisha}
@map a 📱 Readers > b ⚡ Cache > c 🗄️ Database
- A cache keeps a ready copy in a fast place. Almost everyone stops there. {a>b post?} {ok b}
- But this copy lives for 60 seconds. Then it's gone. {no b} {sign ⏱️ 60 seconds are over}
- And the crowd runs on, all together. {b>c all of us!} {num 180,000 | requests a second}
@stall
p: When my bread tray is empty, does every customer run into the kitchen? {table 🥖}
@decide The tray is empty, and the queue is long | 🥖
- Now you. The popular copy is gone, and thousands ask for it. What do you do?
A Buy a much bigger cache = It wasn't full. The copy was missing. B is better: one fetches it, the others wait.
B* One fetches it, the others wait = Good choice! The database gets one question, and everybody gets the answer.
C Let everyone try again = Then the same crowd comes twice. B is better: one fetches it for all.
@time 20:00 📣 New post | 20:01 ⚡ One copy | +00:00 📦 2 million
- And the night wasn't over. At midnight, 2 million copies ended in the same second. {show 3} {hot 3}
- So give each copy a little random extra time. Then they end one by one. {cool 3} {sign 🎲 A little extra time}
@scene control night | Rajesh, founder ; Amit, backend engineer
- The next big evening. All green again. {sign 🟢🟢🟢 All green}
Rajesh: So, we're fine? {look rajesh}
Amit: Ask me what happens when the copy is gone.
Rajesh: What happens?
Amit: Some people see an old copy for a moment. And the database gets one question. {rule The database must survive | an empty cache.}
@lesson 🥖 | One bakes, the others wait. | Mix the time limits. | Plan for the empty tray
r: Plan for the minute when the tray is empty.
p: One baker, please. The others stay out of my kitchen! {hop thing}
- You've seen two ways to fail. On the page, two more are waiting.
`);
