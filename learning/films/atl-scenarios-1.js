LabFilm.kit("atl-scenarios-1", `
# atl-scenarios-1 | 🍬 | Fifty laddus, / or fifteen?
@title ☎️ 🍬
- A shop orders 50 laddus, round yellow sweets. In the morning, 15 arrive. What happened? {hop 2}
@stall
r: A family has 4 sweet shops. Every evening, each shop phones the kitchen. {sign ☎️ 4 shops phone the kitchen}
r: Grandmother writes it all down, for 90 kinds of sweets. {sign ✏️ 90 kinds of sweets}
r: Twice last month, her note said 15, not 50. {sign 50 became 15, twice}
j: A nephew studies computers. He wants to build an app for each shop!
p: And who repairs it when he has exams? {table 📱📚}
@map a 🏪 Shop > b 👂 Ear > c ✏️ Paper > d 🍬 Kitchen
- First, find the place that hurts. The shop knows the right number. {ok a}
- The number goes by phone, from a mouth to an ear. {a>b 50}
- And here it changes. {no b} {b>c 15}
- Paper and kitchen do their work well. {ok c} {ok d}
@place 👥 5 people | +🌙 Once a day
- Now count. How many people would use the app? Only five. {hop 1}
- And how often? Once a day. That's very little for a big app. {show 2}
@decide This evening, the shops phone again | ☎️
- Now you. The family wants no more wrong numbers. What do you give them?
A* One shared online table = Good choice! Each shop types its numbers into one sheet. A typed 50 stays 50.
B An app for each shop = It needs logins and updates, and one student does it all. A is better: it's ready tonight.
C An app that works offline = Clever, but the trouble is the hearing, not the network. A is better: just type the number.
@compare 📋 Shared table | 🧾 It costs
- Everybody can learn it in ten minutes. {left Learned in 10 minutes} {left Typed, not heard}
- But people can type wrong, too. So add a warning for very big numbers. {right Warning for big numbers}
- With more than 8 people, look again. Then buy a small product. {right Over 8 people: look again}
- Until then, small is good. {rule Find what hurts, | then take the smallest help.}
@lesson 🍬 | Find the place that hurts. | Take the smallest help that works. | Type it, don't shout it
r: Find the place that hurts.
j: Then take the smallest help that works. Even if an app is more fun!
p: And the nephew gets 50 laddus for his exams. Or was it 15? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
