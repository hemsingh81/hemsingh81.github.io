LabFilm.kit("win-rfx", `
# win-rfx | 🌻 | They ask a price. / Seven files want more
@title 🌻 💬 📚
- What does a garden cost, asks the neighbour. And puts a heavy bag of papers on your table. {hop 3}
@stall
p: A man asks me: how much? One glass, or a whole wedding? {table 🥛💒}
j: One glass is easy. For a wedding, I have ten questions!
@scene office | Sandeep, head of sales ; Neha, junior developer
- Monday morning. A mail from a city water company. {sign 📎 7 files}
Sandeep: They need a quote. Can we send a price this week?
Neha: I can do it today! {hop neha}
- By the evening, there's a neat price sheet. {table 🧾} {sign 🧾 Ready!}
@scene office | Neha, junior developer ; Arjun, architect ; Sandeep, head of sales ; Prakash, legal
- Tuesday. Arjun opens the first file. {table 📄📄📄📄📄📄📄}
Neha: What would my price sheet get? {look neha}
Arjun: At most 30 points. Of 100. {num 30 | points of 100}
Sandeep: Then I'll call their IT director. Just a friendly talk! {clear}
Prakash: Page 19. One friendly talk can put us out. {look prakash}
@map a ❓ RFI > b 📋 RFP > c 🏷️ RFQ
- A buyer who is still learning sends an RFI. It asks: what is possible? {hot a} {sign Tell us what you know}
- A buyer with a problem sends an RFP: show us your plan, your team and your price. {cool a} {hot b} {sign Plan, team and price}
- Only an RFQ asks for just a price. {cool b} {hot c} {sign Only the price}
@decide The mail says: a quote | 📎
- Now you. The mail says quote. The files want a plan and a team. What do you send?
A The price sheet, fast = It wins 30 points at most. C is better: answer all of it.
B A nice company brochure = It answers none of their questions. C is better: answer all of it.
C* A plan, a team, a price = Good choice! The files decide, not the word in the mail.
@place 📅 Dates | ⛔ Stop rules | 💯 Points
- So read before you write. First the last day for questions, and for the offer. {hot 1}
- Then what puts you out. One missing signature, and nobody reads your idea. {hot 2} {no 2}
- And then how they give points. {hot 3}
- One hour of reading, before you write one word. {rule The name is only a hint. | Read what they ask for.}
@lesson 🌻 | Look inside the files. | Find what puts you out. | First the bag, then the garden
r: Look at what they ask, not at the title.
j: And find what can put you out.
p: First I open the bag. Then I talk about flowers! {hop thing}
- The page has one finished card about these seven files. Copy it for your next request.
`);
