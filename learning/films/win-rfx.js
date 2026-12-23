LabFilm.kit("win-rfx", `
# win-rfx | 🌻 | They ask a price. / Seven files want more
@title 🌻 💬 📚
- A neighbour asks, what does a garden cost? Then she hands you a thick bag of papers. {hop 3}
@stall
r: A mail reached NeemTree from a water company. It had seven files. {sign 📎 7 files}
j: The boss wrote: they need a quote. Let's send a price!
r: The files ask for a plan, a team and a price. {sign Plan · Team · Price}
p: A man asks me the price. For one cup, or for his whole shop? {table 🫖❓}
@map a ❓ RFI > b 📋 RFP > c 🏷️ RFQ
- An RFI is a request to learn what's possible. You send ideas and risks. {hot a} {a>b later}
- An RFP asks for a solution: a plan, a team and a price. {cool a} {hot b}
- An RFQ asks for a price only. The buyer already knows what he wants. {cool b} {b>c price only} {hot c}
@place 📅 Dates | ⛔ Stop rules | 💯 Points | 📜 Contract
- So read before you write. First the dates. {hot 1}
- Then what puts you out. One missing form can cost the whole bid. {hot 2} {no 2}
- Then how they give points, and the sample contract. The work list comes after. {hot 3} {hot 4}
@decide The mail says quote | 📎
- Now you. The title says quote. The files ask for a plan and a team. What do you do?
A* Treat it as an RFP = Good choice! What the files ask for decides, not the title.
B Send a price today = A price sheet wins only the price points. A is better: answer the whole request.
C Send a company brochure = A brochure answers no question. A is better: give the plan, team and price.
@compare 📖 Read first | 🏃 Price first
- Reading takes an hour, and one page holds what you found. {left One hour} {left One page}
- A fast price looks helpful, but it can miss a must rule. {right Missed form} {right Out of the race}
- The name is a hint. What it asks decides. {rule The name is only a hint. | What it asks decides.}
@lesson 🌻 | Check what they really ask. | Look for what puts you out. | Read the whole bag!
r: The title is a hint, so check what the files ask for.
j: And look for the rule that can put you out.
p: Now I ask first. One cup, or the whole shop? {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
