LabFilm.kit("llmops-agent-eval", `
# llmops-agent-eval | 🌳 | It's done! / But the wrong tree
@title 🌳 🪚 🌳
- The gardener calls: it's done! You come home, and your best tree is gone. {hop 2}
@scene desk | Pankaj, customer success ; Nikhil, AI engineer
Pankaj: Our AI agent wrote to a customer: it's done! So why is she angry? {sign 💬 It's done!}
Nikhil: Strange. That message got 5 out of 5 in our test. {sign ⭐ 5 out of 5}
Pankaj: She has two cards. The mistake was on her credit card. {table 💳💳}
- Nikhil opens the list of steps. The agent took the other card. {dark}
Nikhil: Every word is polite. And it's the wrong card. {dark off} {look nikhil}
@stall
p: My gardener also says it's done. I still walk into the garden. {table 🌳👀}
j: So where is the garden of an AI agent?
@map a 🤖 Agent > b 🧰 Tools > c 🗄️ Records ; a > d 💬 Message
- The message is only a claim. The agent wrote it about itself. {a>d done!} {hot d}
- The tool calls are the receipts. Which card? How many times? {a>b which card?} {cool d} {hot b}
- And the records show what has really changed. {b>c change} {cool b} {ok c}
@bars 120 test requests | It sounds fine = 110 = 110 | +It is fine = 92 = 92
- The team tests 120 requests again. By the messages, 110 are fine. {hot 1}
- By the records, only 92. {show 2} {sign Nice words, wrong work}
@decide The agent says: your card limit is changed | 💳
- Now you. The agent says that the card limit is changed. How do you check it?
A* Look at the records = Good choice! They show which card was changed, and how.
B Read the message again = The words can be perfect and still wrong. A is better: look at the records.
C Ask the agent if it's sure = It will probably say yes. A is better: the records don't guess.
@scene desk | Pankaj, customer success ; Nikhil, AI engineer
Nikhil: Now we test with a small pretend bank. No real card can be hurt. {table 🧪💳}
Pankaj: And what does that cost us? {look pankaj}
Nikhil: Work. We compare it with the real one every week. {sign 🧾 Checked every week}
- Read the words, but grade the work. {rule Don't grade the words. | Grade the steps and the records.}
@lesson 🌳 | The last message is a claim. | Check the steps and the records. | Walk into the garden
r: The last message is only a claim.
j: So I check every step, and then the records.
p: And I walk into the garden, before I pay for the wrong tree! {hop thing}
- On the page, you follow seven steps, and find the two that nobody needed.
`);
