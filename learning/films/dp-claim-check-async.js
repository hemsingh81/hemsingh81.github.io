LabFilm.kit("dp-claim-check-async", `
# dp-claim-check-async | 🧥 | A small ticket / for a big coat
@title 🧥 🎫
- A big coat goes in. A small paper ticket comes out. What's the trick? {hop 2}
@stall
r: At NexusCommerce, a supplier uploaded a price catalogue of 200 MB. {sign 📄 200 MB}
r: The program held all of it in memory, and fell over. {sign 📄 200 MB 💥}
j: So we cut it into pieces, and send all the pieces!
p: At the dry cleaner, do you carry the coat around? No, only the ticket. {table 🧥🎫}
@map a 🏭 Supplier > b 📨 Messages > c ⚙️ Worker ; a > +d 🗄️ Storage > c
- Messages are like letters. A whole warehouse doesn't fit in. {a>b 200 MB} {no b}
- So the big file goes into storage first. {show d} {a>d file}
- Then a small ticket travels. It says where the file is. {ok b} {a>b ticket} {b>c ticket}
- The worker follows the ticket and gets the file. That's a claim check. {d>c file}
@place | 🙋 You ask | +🎫 A ticket | +✅ The answer
- Slow work goes the same way. One price list took 4 minutes. {hot 1}
- Don't let people wait. Give them an address where they can check. {cool 1} {show 2}
- When it's ready, they get it. {show 3}
@decide One big file, one small ticket | 🎫
- Now you. You have the file and the ticket. What do you do first?
A* Save the file, then send = Good choice! Whoever gets the ticket will find the file.
B Send the ticket, then save = A quick worker finds nothing there. A is better: save first.
C Send both at the same moment = Sometimes the ticket wins the race. A is better: file first, then ticket.
@compare 🎫 It helps | 🧹 It costs
- Now the messages stay small and quick. {left Small messages} {left Nobody waits}
- But the file needs an owner, and somebody must clean up. {right The file needs an owner} {right Old files to clean}
- Send the ticket, not the load. {rule Send the ticket, | not the load.}
@lesson 🧥 | Store the big thing. | Send a small ticket to it. | Leave the coat there
r: Store the big thing, and send a small ticket.
j: And answer slow work later.
p: Nobody walks through town with ten coats. Take the ticket! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
