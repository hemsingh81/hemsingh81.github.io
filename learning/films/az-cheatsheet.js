LabFilm.kit("az-cheatsheet", `
# az-cheatsheet | 🎫 | First the town, / then the ticket
@title 🎫 🏙️ ❓
- One ticket, please! Yes, but where do you want to go? {shake 1}
@scene desk | Sandeep, CIO ; Manoj, cloud platform lead ; Kavita, architect
Sandeep: RoutePlan needs a new database. Which one? You have thirty seconds. {sign ⏱️ 30 seconds}
Manoj: SQL Server, on our own machine! I know it best. {hop manoj}
- Kavita says nothing. The clock is very loud. {look kavita}
- Now everybody looks at her. {dark}
Kavita: What exactly did the team ask for? {dark off} {look kavita}
Sandeep: Little work. And it must stay private. {sign 📝 Little work, private}
@compare 👂 They say | 🚫 So it's out
- Little work? Then a server that you repair yourself is out. {left Little work} {right Your own server}
- Private? Then an open public address is out. {left Stay private} {right Public address}
@map a 🏢 Leeds > +b 🔒 Private door > c 🗄️ Database
- What's left? A database that Azure looks after. {ok c}
- And a private door, so Leeds can reach it. {show b} {a>b hello} {b>c hello}
@decide Move old servers, change very little | 🚚
- Now you. Old servers must move to Azure, with little change. What do you pick?
A* Virtual machines = Good choice! You heard the words "little change". The old software moves as it is.
B The newest service = It's nice, but then the team must rebuild the software. A is better: virtual machines.
C The one you know best = That's comfortable, but nobody asked for it. A is better: virtual machines.
@stall
j: So I learn all the names, and I'm ready!
p: My brother bought the best ticket. It went to the wrong town. {table 🎫🚆}
@scene desk | Sandeep, CIO ; Manoj, cloud platform lead
Sandeep: Next one. What do we put in front of the website? {sign ❓ Which one?}
Manoj: First tell me: where are the users? {look manoj}
- Now Sandeep needs the thirty seconds. {hop sandeep} {rule Read the need first, | then say the name.}
@lesson 🎫 | Small words decide. | Say why the other one fails. | First the town
r: Small words decide, like "private" or "little work".
j: And I say why the other one fails.
p: First the town, then the ticket! {hop thing}
- On the page, each decision table tells you why the other one fails.
`);
