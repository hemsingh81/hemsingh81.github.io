LabFilm.kit("azure-tokens-cost", `
# azure-tokens-cost | 🧳 | The suitcase / that grows every day
@title 🧳 🧳 🧳
- You travel for four days. Every morning you pack everything again, and a bit more. {hop 3}
@scene desk night | Arjun, builds the copilot
- Everybody has gone home. Arjun opens the first real bill. {table 🧾}
- He reads it once. Then he reads it again. {look arjun}
Arjun: Three times the plan? But we don't have one new customer! {num 3 | times the plan}
- The same model, the same people. And nobody bought anything. {dark}
@place 1 | 📜 Rules | +💬 Old chat | +📄 Pages | +🔧 Tools
- So he opens one single message. A short question, and the rules. {hot 1}
- But the whole old chat travels with it, every time. {show 2}
- So do ten pieces from the search. {show 3}
- And 18 tools. This ticket needs three! {show 4} {shake 4}
@bars ⚖️ Tokens for one question | Plan = 3150 = 3,150 | +Real = 9650 = 9,650
- You pay for tokens, small pieces of text. The plan was 3,150. {hot 1}
- He puts the real suitcase on the scales. {show 2} {shake 2}
@scene office | Kavya, support lead ; Arjun, builds the copilot
Kavya: My managers ask me what we bought. What do I tell them?
Arjun: Nothing new. We sent the same suitcase, again and again. {sign 🧳🧳🧳 Again and again}
@decide The chat gets longer and longer | 💬
- Now you. Each message sends the whole old chat again. What do you do?
A* Send a short summary = Good choice! The copilot still knows the story, and the suitcase stays light.
B Forget the old chat = It's cheap, but Geeta must explain her rattle again. A is better: a short summary.
C Wait for the next bill = Then you learn it a month too late. A is better: a short summary now.
@compare 🏠 Stays at home | 🧳 Comes along
- Tools that nobody needs stay at home. {left Unused tools}
- So do pages that don't help. But check that the answers stay good. {left Extra pages} {right Good answers}
- And take an alarm that rings today, not after the bill. {right An alarm}
- It was never one big mistake. {rule Every message | sends everything again.}
@lesson 🧳 | You pay for all that you send. | Every message packs it again. | Pack only what you need
r: You pay for everything that you send.
j: And the next message sends it all again.
p: So pack a small suitcase. Your back will be happy, too! {hop thing}
- On the page, a helper makes four rounds. Guess how heavy the suitcase is then!
`);
