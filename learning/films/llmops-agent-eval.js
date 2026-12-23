LabFilm.kit("llmops-agent-eval", `
# llmops-agent-eval | 🌳 | It's done! / But the wrong tree
@title 🌳 🪚 🌳
- The gardener calls: it's done! You come home, and your best tree is gone. {hop 2}
@stall
r: Our agent is an AI that uses tools. It can dispute a wrong card payment. {sign 🤖 It uses tools}
r: A customer had two cards. The agent wrote: done! But it took the wrong card. {sign Done! ❌ The wrong card}
j: But we have a test. A second model reads the last message.
r: Yes. It gave that message 5 out of 5. {sign 5 out of 5}
p: My gardener also says it's done. I still walk into the garden. {table 🌳👀}
@map a 🧑 Customer > b 🤖 Agent > c 🧰 Tools > d 🗄️ Records
- The last message is only a claim. The agent wrote it about itself. {b>a done!} {hot b}
- The tool calls are the receipts. Which card? How many steps? {b>c which card?} {sign Tool calls are the receipts}
- And the records show what really changed. {c>d change} {ok d}
@place 🗣️ Its words | +🗄️ The records
- The team tested 120 requests. By its words, 110 were fine. {num 110 | of 120 sound fine}
- By the records, only 92 were. {show 2} {num 92 | of 120 are really fine}
@decide The agent says: your card limit is changed | 💳
- Now you. How do you check that it worked?
A Read the message again = The words can be perfect and still wrong. B is better: look at the records.
B* Look at the records = Good choice! They show which card was changed, and how.
C Ask the agent if it's sure = It will probably say yes. B is better: the records don't guess.
@compare 🧪 A safe garden | 🧾 It costs
- Test with fake tools and pretend customers. There, no real card can be hurt. {left Fake tools} {left Pretend customers}
- But somebody must build this world, and keep it close to the real one. {right Work to build it} {right It must stay realistic}
- Don't grade the words. Grade the steps and the records. {rule Don't grade the words. | Grade the steps and the records.}
@lesson 🌳 | The last message is a claim. | Check the steps and the records. | Walk into the garden
r: The last message is only a claim.
j: So I check every step, and then the records.
p: And I walk into the garden, before I pay for the wrong tree! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
