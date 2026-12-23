LabFilm.kit("azs-networking", `
# azs-networking | 🚪 | Two doors, / the same number
@title 🚪 🚪
- Two doors in one street have the same number. Poor postman! {shake 1 2}
@stall
r: HorizonCloud had a network for the shop, and one for the courses. {sign 🛒 Shop and 🎓 Learn}
r: Rasika wanted to connect them. Azure said no. {sign ❌ Can't connect}
j: Then something is broken. We try again tomorrow!
p: If two doors have the number 10, where does the letter go? {table 🚪✉️🚪}
@map a 🛒 Shop > b 🔗 Connect > c 🎓 Learn
- Every network has a range of addresses, like the house numbers of a street. {hot a c}
- Azure offers a first range. Mangesh took it for both, because nobody had a plan. {cool a c}
- So both had exactly the same numbers. They can't be connected. {no b} {shake a c}
@place 1 | 📋 One plan | +🛒 Shop numbers | +🎓 Learn numbers
- So make one plan for all networks, before you build. {hot 1}
- The shop gets its own numbers. {show 2} {1>2 numbers}
- The courses get others, and your offices too. No number comes twice. {show 3} {1>3 numbers}
- It's a small table, and it saves you a big repair. {rule Plan the numbers first, | then build the streets.}
@decide Two networks, the same numbers, week 3 | 🚪
- Now you. Both networks have the same numbers. They are still almost empty. What do you do?
A Wait until there's more time = Every week, more things move in, and the repair grows. C is better: build again now.
B Never connect them = But the courses need the shop's list. C is better: build again now, with a plan.
C* Build them again now = Good choice! They're nearly empty, so it's quick. Months later, it would be a very big job.
@compare 📅 Early | 🕰️ Late
- Early, a new address plan costs you a little time. {left A small table}
- Late, real customers are on the network, and it can cost a whole weekend. {right A whole weekend}
- And plan the way out too. New networks have no open door to the internet. {left Plan the way out}
@lesson 🚪 | One address plan for all networks. | Give each one a way out. | Every door has its own number
r: Make one address plan for all networks.
j: And give each network a planned way out.
p: One door, one number. Then the postman is happy! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
