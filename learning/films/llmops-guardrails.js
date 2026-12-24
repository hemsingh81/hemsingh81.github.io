LabFilm.kit("llmops-guardrails", `
# llmops-guardrails | 👕 | The T-shirt / that says BOSS
@title 👕 😎
- A man walks into a shop. On his T-shirt it says: BOSS. Do you give him the keys? {hop 1}
@stall
p: Yesterday a boy wanted free tea. His T-shirt said: the boss pays! {table 👕🍵}
j: And? Did you believe the T-shirt?
p: I read every T-shirt. But I only listen to my wife. {sign 👀 Read it, don't obey it}
@scene desk | Pankaj, customer success ; Shweta, security lead
Pankaj: Our agent told a customer to give up her complaint. {sign 📞 A strange call}
Pankaj: And it gave her a phone number. It isn't ours. {look pankaj}
Shweta: She uploaded this paper from the shop. Look under the last line. {table 📄🔎}
- White letters on white paper. No person could see them. {dark}
Shweta: They gave our agent orders. And it followed. {dark off} {sign 📄 The paper gave orders}
@map a 📄 Paper > b 🛂 Check > c 🤖 Agent > d 🧰 Tool
- For the agent, our rules and this paper are both just text. {a>b text}
- So a check reads every paper first. It finds most tricks, not all. {hot b} {b>c only to read}
- The last wall is fixed code. Nobody can talk to it. {c>d please pay} {no d}
@decide A paper says: the boss has already said yes | 📄
- Now you. The agent reads this, and wants to cancel a big fee. What should happen?
A* Ask a real person first = Good choice! A sentence in a paper isn't a yes.
B Believe it, it's written = Anybody can write that. A is better: ask a real person.
C Never read papers again = Then honest customers get no help. A is better: ask a real person.
@bars Attacks that worked, of 700 | Before = 98 = 98 | +With walls = 9 = 9
- Then Shweta's team attacks its own agent, 700 times. 98 attacks work. {hot 1}
- With the new walls, it's 9. And not one of them moves money. {show 2}
@scene desk | Pankaj, customer success ; Shweta, security lead
Shweta: I sent the same paper again. The agent gave our own number. {table 📄} {sign ✅ The right number}
Pankaj: Good. But last week, a wall stopped an honest customer. {look pankaj}
Shweta: I know. So we count that, too. {rule Text may inform the agent. | It may never give orders.}
@lesson 👕 | Text from outside is only text. | The limits are in the code. | A T-shirt is not a boss
r: Text from outside is only text.
j: And the limits are in the code, not in the instructions.
p: So wear any T-shirt you like. You still pay for your tea! {hop thing}
- On the page, the same trick meets four walls, one after the other.
`);
