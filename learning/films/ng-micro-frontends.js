LabFilm.kit("ng-micro-frontends", `
# ng-micro-frontends | 🧦 | Socks everywhere? / Don't buy a house
@title 🧦 🏠
- Socks in the kitchen, socks on the lamp. Do we need a second house? {hop 1}
@stall
r: Nine teams worked in one app. A tiny change had to wait 28 minutes. {sign ⏳ 28 minutes}
j: Then cut the app into nine pieces!
r: Perhaps later. First we asked why it was so slow. {sign Why is it so slow?}
p: My wife found socks in every room. We didn't buy a second house. We bought a box! {table 🧦📦}
@place 📦 Products | 📦 Checkout | 📦 Account
- First, every team got its own box in the code. {hop 1 2 3}
- Each box says who may use it. A check stops everybody else. {2>1 may I?} {sign 🛑 Not your box}
@map a ✏️ Change > b 📦 Checkout > c ✅ Tests ; a > d 📦 Products
- Second, check only what a change can break. {a>b small change} {cut a>d}
- And what was built before isn't built again. {b>c only these} {ok c}
- Now it takes about 6 minutes, and no test was thrown away. {num 6 | minutes instead of 28}
@decide Who gets an app of their own? | ✂️
- Now you. Everything is quick again. Which teams should still get their own small app?
A* Only who really needs it = Good choice! Here it was two teams. The others stayed together.
B All nine, that's fair = Then you have nine versions, and phones load things twice. A is better: only real need.
C The team that shouts most = Shouting isn't a reason. A is better: who must release alone?
@compare ✂️ Own small app | 🧾 It costs
- A team can release alone, on its own day. {left Release alone} {left More freedom}
- But versions drift apart, and a mistake is harder to find. {right Different versions} {right Mistakes hide better}
- So keep the order. {rule First clear borders, then speed. | Cut only if you must.}
@lesson 🧦 | First clear borders. | Then only check what changed. | Buy a box
r: First clear borders, then speed.
j: And I cut the app only for a team that really needs it.
p: The box is full now. My wife says: one more sock, and you get your own house! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
