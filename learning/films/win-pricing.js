LabFilm.kit("win-pricing", `
# win-pricing | 🎂 | Less money, / same flour
@title 🎂 🪙 🌾
- The host has less money for the cake. But the cake needs the same flour. {shake 2} {hop 3}
@scene office | Ashok, finance ; Sandeep, head of sales ; Rajesh, CEO
- Friday, half past five. Ashok turns the laptop. {num 65,078 | credits: our price}
Sandeep: The city has only 60,000. We're out before page one! {clear} {shake sandeep}
Sandeep: Take 10% off. Everybody works a bit faster. {look sandeep}
Rajesh: Ashok, what does that cost us? {look rajesh}
@bars What 10% off takes away | From the price = 10 = a tenth | +From the profit = 33 = a third
- The price falls by a tenth. {hot 1}
- And the profit falls by a third. The work still costs the same. {show 2} {hot 2}
@stall
p: A man has less money. Do I fill half a glass, and call it full? {table 🥛🪙}
r: No. But must you wash every glass yourself? {sign 🧽 Who does the work?}
@scene office | Rajesh, CEO ; Arjun, architect ; Ashok, finance
Rajesh: Arjun, who builds the simple screens? {look rajesh}
Arjun: Two senior developers.
Rajesh: Why?
Arjun: Because I trust them. {look arjun}
Ashok: That's a nice reason. And a very expensive one. {hop ashok}
@decide The price must fall by Monday | 🏷️
- Now you. The work is estimated well. What do you change?
A The number of days = The work doesn't shrink on paper. B is better: change the team.
B* Who does which work = Good choice! Developers build the simple screens, and a senior checks them.
C The reserve, take it out = The risks stay, but the money is gone. B is better: change the team.
@place 👥 Team | 💼 Profit | 📅 Days
- 90 days move from senior developers to developers. That saves a part. {hot 1} {bubble 1 90 days move}
- The bigger part is less profit. Rajesh decides that, and says it openly. {hot 2} {bubble 2 My decision}
- And the days? They stay the same. {hot 3} {ok 3}
- On Monday, the price is under the budget. {num 59,100 | credits, budget 60,000}
- Nobody has to work faster. {rule Change the team or the scope. | Never the estimate.}
@lesson 🎂 | A discount eats the profit. | So change something real. | The flour doesn't get less
r: A discount comes out of the profit.
j: So change something real: the team, or the work.
p: My nephew can do the icing. But the flour stays! {hop thing}
- And if the buyer says: your rival is 8% cheaper? Try your answer on the page.
`);
