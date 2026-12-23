LabFilm.kit("services-deployments", `
# services-deployments | 🌶️ | The new spice / on two plates
@title 🌶️ 🍛
- You have a new spice. Do you put it on every plate tonight? {hop 1}
@stall
r: Friday evening at SwiftBite. A new checkout went to all users at once. {sign 🚀 100% of the users}
r: On Android phones, payments failed for 40 minutes. Going back took 30 of them. {sign ⏳ 30 minutes to go back}
j: So next time, we test more!
p: I test too. But a new spice goes on two plates first. Then I watch the faces. {table 🌶️🍛}
@map u 👥 Users > g 🚦 Split > a 📦 Old version ; g > +b 🎁 New version
- The old version is running, and everybody uses it.
- Now the new version starts next to it. No user sees it yet. {show b} {sign Running, but not released}
- Then a few users get the new one, and we watch. {g>b a few} {hot b}
- Payments fail? Then everybody goes back to the old one, in seconds. {no b} {g>a all back} {ok a}
- This small first step is called a canary release. {sign 🐤 Canary release}
@compare 👥 Who feels it? | ⏪ How fast back?
- Before every release, ask two questions.
- Who feels a mistake? Everybody, or only a few? {left Everybody} {left Or only a few}
- And how long does it take to go back? {right 30 minutes} {right Or some seconds}
- Now you can choose. {rule Show it to a few, | and keep the way back.}
@decide A database column needs a new name | 🗄️
- Now you. The new code wants another column name. The old code still runs. What now?
A* Add the new, keep the old = Good choice! Both versions work, and you can still go back.
B Rename it tonight = Then the old code can't find it. A is better: keep both for a while.
C Stop the app and change it = Then nobody can order, and going back is still hard. A is better: keep both for a while.
@place | 🗄️ Old column | +🆕 New column | +🧹 Clean up
- At SwiftBite, the old column was gone. So the old code couldn't come back.
- Better do it in steps. First, add the new column. {show 2}
- For a while, keep both. It's more work, but safe. {hot 1 2}
- When nobody needs the old one, clean up. {cool 1 2} {show 3}
@lesson 🌶️ | Start with a few users. | Always keep the way back open. | Two plates first
r: Start with a few users, and watch.
j: And always keep the way back open, in the database too.
p: Two plates first. If they cry, I eat it myself! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
