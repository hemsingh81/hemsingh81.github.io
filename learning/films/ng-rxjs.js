LabFilm.kit("ng-rxjs", `
# ng-rxjs | 🌳 | Stop! / The tree is down
@title 🪓 🌳
- Stop, don't cut the tree! Too late. It's already down. {shake 2}
@stall
r: A colleague clicked Refund two times. The customer got her money back twice. {sign 💳 Refund! Refund!}
j: Easy. The second click cancels the first!
r: That's good for a search. For a refund, it isn't. {sign Search or refund?}
p: I called the gardener: please don't cut my tree! He said: which tree? {table 🪓🌳}
@map a ⌨️ Typing > b 🔍 Search > c 📋 List
- In a search, somebody types "head", and then "headphones". {a>b head}
- We drop the old search. Only the new answer counts. That's fine. {a>b headphones} {b>c headphones} {sign switchMap: drop the old one}
@map a 🖱️ Click > b 🗄️ Server > c 💳 Refund
- But a refund changes something. The first click is already on its way. {a>b refund} {b>c paid}
- Now you cancel. The server doesn't hear it. {cut a>b} {hot c}
- You only stopped listening. The tree is down. {sign You only stopped listening}
@decide A second click on Refund | 🖱️
- Now you. The first refund is still running. What should the second click do?
A Cancel the first one = It may already be paid, and then you pay again. B is better: do nothing.
B* Nothing at all = Good choice! While the first one runs, the app doesn't listen to more clicks.
C Wait, and then run too = Then she gets her money twice again. B is better: do nothing.
@compare 📱 The screen | 🗄️ The server
- The screen stops most double clicks. But not all of them. {left Ignores more clicks} {left Helps, not always}
- So each refund has its own number. The server pays each number only once. {right One number for each} {right Pays it only once}
- Two kinds of work, two rules. {rule You can cancel a question. | You can't cancel a change.}
@lesson 🌳 | Old search? Drop it. | Refund? One number, paid once. | The tree is down
r: An old search, you can drop.
j: But a refund gets its own number, and it's paid only once.
p: And I planted a new tree. The gardener isn't allowed to know where! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
