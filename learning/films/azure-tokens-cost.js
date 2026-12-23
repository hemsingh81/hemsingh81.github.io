LabFilm.kit("azure-tokens-cost", `
# azure-tokens-cost | 🧳 | The suitcase / that grows every day
@title 🧳 🧳 🧳
- You travel for four days. Every day you pack everything again, and a bit more. {hop 3}
@stall
r: A team got its first bill. It was three times bigger than planned. {sign 🧾 3 times the plan}
r: There were no new users, and it was the same model. {sign No new users. Same model.}
j: Then the price went up. Let's look for a cheaper model!
p: Maybe your suitcase is heavier. The porter counts the kilos, not the trips. {table 🧳⚖️}
@place 1 | 📜 Rules | +💬 Old chat | +📄 Pages | +🔧 Tools
- You pay for tokens, small pieces of text. You see the question, but more goes with it. {hot 1}
- The old chat travels along, every time. {cool 1} {show 2}
- So do the pages from the search. {show 3}
- And the list of tools, also the ones that nobody uses. {show 4}
@map a 1️⃣ Round 1 > b 2️⃣ Round 2 > c 3️⃣ Round 3 > d 4️⃣ Round 4
- An agent, a helper with tools, works in rounds. Round one sends 1,200 tokens. {sign Round 1: 1,200 tokens}
- Round two sends all of that again, plus the new result. {a>b all again}
- And so on, round after round. {b>c all again} {c>d all again}
- Together that's almost six times as much. {num 6,960 | tokens instead of 1,200}
- So look into the suitcase first. {rule Every round | sends everything again.}
@decide The chat gets longer and longer | 💬
- Now you. Each message sends the whole old chat again. What do you do?
A Forget the old chat = It's cheap, but the helper forgets the problem. B is better: a short summary.
B* Send a short summary = Good choice! The helper still knows the story, and the suitcase stays light.
C Wait for the next bill = Then you learn it a month too late. B is better: a short summary now.
@compare 👍 You save | 🧾 Take care
- Send fewer pages and fewer tools. {left Fewer pages} {left Fewer tools}
- But if you take out too much, the answers get worse. So measure both. {right Good answers too}
- And set an alarm before you start, not after the bill. {right An alarm for the cost}
@lesson 🧳 | You pay for all the text you send. | Each round sends it again. | Pack only what you need
r: You pay for everything that you send.
j: And an agent sends it again in every round.
p: So pack a small suitcase. Your back will be happy too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
