LabFilm.kit("ng-azure-deploy", `
# ng-azure-deploy | 🧸 | The toy shop / said yes
@title 🧸 🛒
- You order a cake in a toy shop. The child says: yes, thank you! When does it come? {hop 1}
@scene home night | Asha, customer in the US
- An evening in the US. Somebody finds a present, just in time. {sign 🎁 Just in time}
Asha: Order confirmed. And it's green. Done! {sign ✅ Order confirmed}
- She closes the laptop. And nothing will ever ship. {dark}
@scene office | Seema, CFO ; Manoj, platform engineer ; Vivek, builds the APIs
Seema: The US stopped selling at 17:05. Is something wrong? {sign 📉 US sales: nothing}
Manoj: All our servers are green. {look manoj}
Vivek: I've found the orders. They're in our test shop. {alarm}
- 58 people think that they've bought something. {alarm off} {num 58 | orders, and nothing ships}
@place 🧪 Test | 📦 Europe | 📦 US | 📦 Asia
- The list said: build the app four times, once for each place. {hop 1 2 3 4}
- On the screen, all four look the same. And the test one went to the US. {1>3 this one?} {shake 3}
@stall
p: My granddaughter has a toy shop. I ordered a cake, and she said yes. I'm still waiting! {table 🧸🎂}
j: But she didn't lie. In her shop, it was true!
@decide It must never happen again | 📦
- Now you. Four versions, a long list, and one tired evening. What do you change?
A* Build only one version = Good choice! The same files go everywhere. A small note tells them where they are.
B Look twice each time = That helps, until somebody is tired again. A is better: one version, nothing to mix up.
C Let two people do it = Then two people can be tired. A is better: one version, nothing to mix up.
@map a 📦 One build > b 🧪 Test shop ; a > c 🛍️ Real shop ; n 📝 Small note > c
- First, the one version goes to the test shop. {a>b same files} {ok b}
- Then exactly these files go to the real shop. {a>c same files} {ok c}
- Only the note is different: this is the real shop, in the US. {n>c US} {hot n}
- And no tired person builds it. {rule Build it once. | Then tell it where it is.}
@lesson 🧸 | Build it once. | Take the same files everywhere. | Is the shop real?
r: Build it once, and take the same files everywhere.
j: Because "order confirmed" is only true in the real shop.
p: My cake has come! It's made of sand. {hop thing}
- On the page, Pankaj presses a button on the same day, and nothing happens at all.
`);
