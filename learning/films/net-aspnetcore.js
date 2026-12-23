LabFilm.kit("net-aspnetcore", `
# net-aspnetcore | 🪥 | One toothbrush / for the whole hotel
@title 🏨 🪥
- A hotel shares the pool with all guests. But not the toothbrush. Why does software forget this? {hop 2}
@stall
r: One morning, a homeware shop's tracking page showed a sports shop's logo. {sign 🏷️ The wrong logo!}
r: Even the address for returns was wrong. {sign 📦 The wrong address, too}
j: So somebody typed in the wrong logo?
r: No. One line of code had changed how long an object lives.
p: In a hotel, the pool is for all. The toothbrush is for one guest. {table 🏊🪥}
@place 🏊 Singleton | 🪥 Scoped
- A singleton is one object for the whole app. Everybody shares it. {hot 1} {bubble 1 For everybody}
- A scoped object is made for one request, then thrown away. {cool 1} {hot 2} {bubble 2 For one request}
@map a 🏬 Shop one > c 🏊 Shared cache > d 🪥 Database link ; b 🏟️ Shop two > c
- Here, the shared cache kept a database link that was made for one request. {hot c} {c>d keeps it}
- So shop two's data came back to shop one. {b>c my logo} {c>a wrong logo} {no a}
@decide The one line is repaired | 🔧
- Now you. How do you stop the next mistake like this?
A* Automatic checks at the start = Good choice! The app checks all lifetimes, and a bad one stops the start.
B Tell reviewers to look harder = Even good reviewers miss one line. A is better: automatic checks never get tired.
C Make everything a singleton = Then even more is shared. A is better: automatic checks at the start.
@compare 🔎 Checks see | 🙈 Checks miss
- By default, this check runs only in Development. Turn it on everywhere. {left Wrong lifetimes} {left In every environment}
- It can't see everything. So write a test with two shops at once. {right Some hidden sharing} {right So test two shops}
- Depend only on things that live as long as you. {rule Depend only on things | that live as long as you.}
@lesson 🪥 | Know how long it lives. | Let the app check at the start. | Not the toothbrush!
r: For each object, ask how long it lives.
j: And let the app check it at every start.
p: Share the pool, share the garden. But please, bring your own toothbrush! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
