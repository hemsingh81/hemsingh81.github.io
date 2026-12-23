LabFilm.kit("ng-migration", `
# ng-migration | 📺 | From episode 8 / straight to 22
@title 📺 😵
- He missed a few episodes. Who's this man? And why is everybody crying? {shake 2}
@stall
r: One night, a big warehouse needed a small change. Only one old machine could still build the app. {sign 💻 Only one machine}
j: Throw it away, and write a new one!
r: Then everybody waits for a long time. Better: bring the old one up, step by step.
j: Good. From version 8 straight to 22! {sign 8 ➡️ 22 ?}
p: I did that with a TV series. In the last episode, the dead man was the bride's father. I think! {table 📺😵}
@map a 🏚️ Old app > b ⬆️ One step > c 🧪 Tests
- First, build a safety net: tests that click through the old app. {hot c}
- Then go up one version, and run the tests again. {a>b one version} {b>c still fine?}
- Something broke? Then it was this small step. You find it quickly. {ok c} {sign Small step, small trouble}
@place 📦 Version 8 | +🤖 Helper | +📦 Next one
- Why not jump? With each version comes a helper that changes your old code. {show 2}
- Jump over a version, and its changes are missing. {show 3} {1>3 step by step} {hot 2}
@decide The shop wants a new page | 📄
- Now you. You're in the middle of the work, and a new page is needed. What do you do?
A Everybody must wait = That can take many months. C is better: the work goes on.
B Build it in the old app = Then you must move it later, too. C is better: build it new, once.
C* Build it in the new app = Good choice! New pages start there, and the old ones follow, a few at a time.
@compare 🪜 Step by step | 🧾 It costs
- No change is missed, and the shop still gets new things. {left No step is missed} {left Work goes on}
- But for a while, you look after two apps. {right Two apps for a while} {right Many small steps}
- It's slow, and it's safe. {rule First the tests, | then one version at a time.}
@lesson 📺 | First a safety net. | Then one version at a time. | No missed episodes
r: First the safety net.
j: Then one version at a time, and nobody has to stop working.
p: And I now watch from episode one. Please don't tell me who the bride is! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
