LabFilm.kit("agentic-security", `
# agentic-security | 💌 | The note said: / cash box outside
@title 💌 🔐
- A stranger leaves a note. And the friendly helper does what it says. {hop 1}
@scene desk | Vivek, back-end ; Amit, full-stack ; Ritu, CI and Azure
- Thursday morning. In this team, an AI agent answers the bug reports. {table 💻📋}
Vivek: Why is our test key in a public comment? {sign 🔑 A key, in public}
Amit: The bot did it. A bug report told it to. {look amit}
- The order was hidden in the text. People didn't see it. The agent did. {dark}
Amit: But I wrote it in its rules. Never show a secret! {dark off} {shake amit}
- For five hours, everybody could read the key. {num 5 | hours in public}
@map s 🥷 Stranger > a 🤖 Agent > o 🌍 Everybody ; k 🔑 Key > a
- For the agent, a text and an order look the same. {s>a a text} {hot a}
- It can reach a key. And it can write where everybody reads. {k>a key} {a>o key}
@stall
j: Then write the rule in bigger letters!
p: My nephew found a note: put the cash box outside, please. So politely written! {table 💌🔐}
r: So leave the letters. Put the cash box where he can't reach it.
@decide Your agent answers strangers | 📬
- Now you. Your agent must read messages from everybody. How do you make it safe?
A Write a stricter rule = It's still only words against words. C is better: no key, no theft.
B Read only friendly messages = This one was friendly, too. C is better: no key, no theft.
C* Take the key away = Good choice! Somebody can still fool it. But it has nothing to give away.
@scene desk | Ritu, CI and Azure ; Amit, full-stack
Ritu: The new bot has no secret key. And simple code checks every answer. {sign 🔑 No secret key inside}
Amit: And what do we lose? {look amit}
Ritu: It can't try out a bug alone. One of us has to say go. {sign 🧑 One of us says go}
- That's the price, and they pay it. {rule It can be fooled. | So give it nothing to steal.}
@lesson 💌 | For an agent, a text is an order. | Take away the key or the way out. | No cash box, no theft
r: For an agent, any text can be an order.
j: So I take something away: the key, or the way out.
p: My nephew still reads every note. But the cash box is with me! {hop thing}
- On the page, a bank attacks itself, to find its own open doors.
`);
