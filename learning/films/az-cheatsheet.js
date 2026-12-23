LabFilm.kit("az-cheatsheet", `
# az-cheatsheet | 🎫 | First the town, / then the ticket
@title 🎫 ❓
- Someone asks which Azure service to pick. You have thirty seconds. How? {hop 2}
@stall
r: In a meeting, somebody asks: which one? You have thirty seconds. {sign Which one? 30 seconds}
j: Easy! I know all the service names. I say the best one.
p: Do you buy a train ticket before you know the town? {table 🎫🚆}
r: That's it. The need comes first, the name comes second. {sign First the need}
@compare 👂 They say | 🚫 It rules out
- So listen for the small words. Each one removes some options.
- Least admin work? Then running your own server is out. {left Least admin work} {right Your own server}
- It must stay private? Then an open public address is out. {left Must stay private} {right Public address}
@map a 🏢 Office > +b 🔒 Private door > c 🗄️ Database
- A clinic needs a new database, private, with little work.
- So we take a managed database. Azure does the patches and backups. {ok c}
- A private endpoint gives it an address inside the network. {show b} {a>b hello}
- And the office must find its name too. {b>c name} {hot a}
@decide Move old servers to Azure, change little | 🚚
- Now you. A team must move its old servers to Azure, with little change. What do you pick?
A* Virtual machines = Good choice! The words were little change. A virtual machine is a computer in Azure, so the old software moves as it is.
B The newest service = New is nice, but the team must rewrite the software. A is better: virtual machines need little change.
C The one you know best = It's comfortable, but it may not fit the need. A is better: virtual machines need little change.
@place | 👂 Need | +✅ Choice | +🚫 Why not
- A good answer has three parts. First, repeat the need. {hot 1}
- Then name your choice. {show 2}
- Then say why the other good one fails. That takes practice. {show 3}
- And check limits and dates before you promise. {rule Read the need first, | then say the name.}
@lesson 🎫 | Small words decide. | Say why the other one fails. | First the need
r: Small words decide, like private or cheapest.
j: And I say why the other one fails.
p: First the town, then the ticket! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
