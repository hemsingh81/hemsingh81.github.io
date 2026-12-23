LabFilm.kit("dp-saga", `
# dp-saga | 💍 | First the tattoo, / then: marry me?
@title 🌹 💍 💔
- He has her name on his arm. In big letters. And now he asks her. She says no. {hop 3}
@stall
r: A buyer ordered paint for her shops. Our system took the money at once. {sign 💳 Money taken}
r: Then it looked for the paint. There wasn't enough. {sign 🪣 No paint}
j: Just go back to the start! A database can do that.
r: One database can. But here four services each had their own. {sign 4 services, 4 databases}
p: Flowers you can give to your mother. A tattoo stays. {table 🌹💪}
@map a 💳 Hold money > b 📦 Keep goods > c 💰 Take money > d 🚚 Send
- So make a chain of small steps. That's called a saga. {a>b} {b>c} {c>d}
- Each early step has a way back. Hold the money, or let it go. {hot a} {sign Hold, or let go}
- Keep the goods aside, or put them back. {cool a} {hot b} {sign Keep, or put back}
- Taking the money comes late. After it, we only go forward. {cool b} {hot c} {sign From here, only forward}
@map b 📦 Goods > a 💳 Money > c 👤 Buyer
- And if there's no paint? Then the chain runs back. {no b} {b>a let go}
- The held money is free again. The buyer gets a clear answer. {ok a} {a>c sorry, no paint}
@decide The order of the steps | 💍
- Now you. Which step should come as late as possible?
A* The one you can't take back = Good choice! First do everything that has a way back. Then there's little left to go wrong.
B The slowest one = Slow isn't the problem. A is better: the one you can't take back.
C Asking if there are goods = Then you find out too late, as we did. A is better: the one you can't take back.
@compare 🔗 A chain of steps | 🧾 It costs
- Services stay free, and nobody is left hanging. {left Each has its own data} {left Always a clear end}
- But you write a way back for each step. And others can see half an order. {right A way back for each} {right Half orders are seen}
- All in one database? Then you don't need this. {rule Every step needs a way back, | until the last big one.}
@lesson 💍 | Plan the way back for each step. | What can't go back comes late. | First ask!
r: Give each step a way back.
j: And what you can't take back comes as late as possible.
p: So, young man: first the question, then the tattoo! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
