LabFilm.kit("services-deployments", `
# services-deployments | 🌶️ | The new spice / on two plates
@title 🌶️ 🍽️ 🍽️
- Friday evening. Somebody says: it's just one small release. {hop 1}
@scene office | Amit, engineer ; Ritu, platform lead ; Meera, CTO
- 18:40. Coats are on, and bags are packed. {table 🎒🧥}
Amit: Six weeks of work, and every test is green. Go! {sign 🚀 New checkout for everybody}
- Twelve minutes later, a phone buzzes. {alarm}
Ritu: Amit, are you seeing this? Android customers can't pay. {sign 📱 Android can't pay}
Meera: Then go back to the old version!
Amit: The old version needs a column in the database. And it's gone. {clear} {dark}
@time 18:40 🚀 Release | 18:52 📱 Trouble | 19:01 ⏪ Go back! | +19:31 ✅ It works
- At 19:01, everybody wants to go back. {hot 3}
- It takes 30 minutes, in the dinner rush. {show 4} {3>4 30 min}
@stall
p: My new spice goes on two plates first. Then I watch the faces. {table 🌶️🍽️🍽️}
j: And if they cry?
p: Then only two people cry.
@map u 👥 Customers > g 🚦 Switch > a 📦 Old checkout ; g > +b 🎁 New checkout
- So the new checkout starts next to the old one. Nobody sees it yet. {show b}
- Then a few customers get it, and we watch. {g>b a few} {hot b}
- Trouble? The switch sends them back in seconds. {no b} {g>a back} {ok a}
@decide A column gets a new name | 🗄️
- Now you. The old code still needs the old name. What do you do?
A Rename it tonight = Then the old code can't find it. C is better: keep both for a while.
B Stop the app, rename it = Then nobody can order, and going back is still hard. C is better: keep both for a while.
C* Keep both for a while = Good choice! Old and new code both work, so you can always go back.
@scene home night | Meera, CTO
- Two months later. Friday again, and Meera is at dinner. {table 🍛📱}
- Her phone buzzes. A problem was found, and the switch went back by itself. {sign 🚦 Back by itself}
Meera: One minute, not forty. {hop meera}
- And she goes on eating. {rule First a few people, | and always a way back.}
@lesson 🌶️ | Give it to a few people first. | Always keep the way back open. | Two plates first
r: Give it to a few people first, and watch.
j: And keep the way back open, in the database too.
p: Two plates first. If they cry, I eat the rest myself! {hop thing}
- On the page, you live through this Friday twice.
`);
