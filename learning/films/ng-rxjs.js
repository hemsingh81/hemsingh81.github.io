LabFilm.kit("ng-rxjs", `
# ng-rxjs | 🌳 | Stop! / The tree is down
@title 🪓 🌳
- Stop, don't cut the tree! Too late. It's already down. {shake 2}
@time Mon 🛏️ A headboard | +Wed 💥 A dead tab | +Fri 💳 Paid twice
- Somebody looks for headphones. The screen shows a headboard. {hot 1}
- In a warehouse, a browser tab crashes at lunchtime. {show 2}
- And a customer gets her money back twice. {show 3} {sign What do they share?}
@scene desk | Rohan, junior developer ; Anjali, payments lead
- Somebody at the support desk clicked Refund. Nothing moved. So they clicked again. {sign Refund! Refund!}
Anjali: Both went out. 249 euros became 498. {num 498 | euros, instead of 249}
Rohan: Easy. The second click cancels the first! {look rohan}
Anjali: Does it? {dark}
@map a 👆 Click > b 🗄️ Server > c 💳 Paid
- The first click is already on its way. {a>b refund} {b>c paid}
- Now we cancel. The server doesn't hear it. {cut a>b} {hot c}
- We only stopped listening. {sign You only stopped listening}
@stall
p: I called the gardener: please don't cut my tree! He said: which tree? {table 🪓🌳}
j: So for a search, cancel is fine. Nothing falls down.
@decide A refund runs. A second click comes | 💳
- Now you. What does the second click do?
A Cancel the first one = Perhaps that one is paid already. Then you pay again. B is better: do nothing.
B* Nothing at all = Good choice! While the first one runs, more clicks are ignored.
C Wait, then run too = Then she gets her money twice again. B is better: do nothing.
@place 🔍 Search | 💥 Old screens | 💳 Refund
- Three bugs, one forgotten question. Something new starts. What about the old? {hot 1 2 3}
- The old search: cancel it. The old screen: stop listening. {ok 1 2}
- The refund: ignore more clicks, and give it its own number. {ok 3}
- The server pays each number once. {rule Cancel a question. | Never cancel a change.}
@lesson 🌳 | Something new starts. | What happens to the old? | The tree is down
r: Always ask it: what happens to the old one?
j: A search, I drop. A refund, I never cancel.
p: I planted a new tree. The gardener doesn't know where! {hop thing}
- On the page, four small words answer that question.
`);
