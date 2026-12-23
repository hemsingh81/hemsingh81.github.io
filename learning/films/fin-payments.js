LabFilm.kit("fin-payments", `
# fin-payments | 👦 | The boy with the money / isn't back yet
@title 👦 💵 🥛
- You send a boy with money to the milkman. He doesn't come back. Do you send a second boy? {hop 1}
@stall
r: One Monday, 1,240 customers wrote the same thing: you charged me twice! {sign 📮 1,240 letters}
j: Did we press the button twice?
r: Our program did. The answer was slow, so it sent the payment again. {sign ⏳ No answer, so again}
p: Oh no. The first boy was only slow, and now the milkman has it twice! {table 🥛🥛}
@map a 📱 Our app > b 🚪 Pay service > c 🏦 Her bank
- Look closer. We ask for the money, and we wait 10 seconds. {a>b take 100} {b>c take 100}
- The service needs 11. It works, but we don't hear it. {ok c} {sign Done, but too late}
- We think it failed, and we send a new one. {a>b take 100} {b>c take 100} {no c}
@decide The answer doesn't come | ⏳
- Now you. You sent a payment, and there's silence. What do you do?
A* Ask about the same payment = Good choice! You ask: what happened to this one? Nothing is paid twice.
B Send a new payment = Perhaps the first one worked. A is better: ask about the same one.
C Say that it failed = Perhaps the money is already gone. A is better: ask about the same one.
@place 1 | ✅ Paid | ❌ Refused | +❓ Unknown
- So a payment has a third answer: unknown. {show 3} {bubble 3 Let me ask}
- And every payment gets its own key, a name that stays the same. {sign 🔑 One payment, one key}
- If the same key comes again, nothing is paid again. {ok 3} {rule Silence is not a no. | Ask again with the same key.}
@compare 🔔 Only a hint | 🏦 The last word
- The service also sends us messages. They can come twice, or in the wrong order. {left Comes twice} {left Wrong order}
- So every day we compare our list with the bank's. The bank has the last word. {right The bank's list} {right Every day}
@lesson 👦 | Silence isn't a no. | One payment, one key. | First ask the milkman
r: Silence doesn't mean that it failed.
j: One payment has one key, and you ask with the same one.
p: The boy was at the cricket ground. But the milk was paid! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
