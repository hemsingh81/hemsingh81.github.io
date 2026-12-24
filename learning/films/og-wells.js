LabFilm.kit("og-wells", `
# og-wells | 🎣 | How deep is the hook? / It depends where you sit
@title 🎣 🌊
- Two friends look at one fishing hook. Each of them says a different depth! {shake 1}
@stall
r: Emma is a drilling engineer. Her report said 2,940 metres. Our live page said 2,914. {sign 2,940 or 2,914?}
j: Easy! I'll add 26 to every value.
r: Do you know why it's 26? {sign ❓ Why 26?}
p: On the bridge, I need more line than my friend in the boat. {table 🎣🌉}
@place 🏗️ Rig floor | 🌊 Sea level | 🕳️ Hole bottom
- The report counts from the rig floor. People work there, high above the sea. {hot 1} {1>3 2,940 m}
- The page counts from sea level. That explains 24 metres. {hot 2} {2>3 2,914 m} {sign 24 metres explained}
@map a 🏗️ Rig > b 📡 Weak link > c 🖥️ Page
- And the last 2 metres? The link to the shore was slow. {hot b} {a>b 05:50}
- The page still showed 05:50. The report said 06:00. {b>c 05:50} {sign ⏱️ 10 minutes old}
- In between, the drill went 2 metres deeper. And the delay changes all the time. {hot c} {sign 2 metres explained}
@decide The page and the report disagree | 🖥️
- Now you. You don't know the reason yet. What do you do with the page?
A Add 26 to every value = It fits at six and is wrong at seven. B is better: first find the reason.
B* Take it offline, find out why = Good choice! And write openly on the page: please don't use this.
C Keep it, it's live = Live can be old too. B is better: first find the reason.
@compare 🏷️ A full label | 🧾 It costs
- A good depth says where it starts, when it was measured, and by whom. {left Start point} {left Time and source}
- That's work. Another rig has another height, and somebody must type it in. {right More work} {right Another rig, new height}
- The crew used the driller's depth, as always. Our page only informs. {rule Don't close a gap | with a number you can't explain.}
@lesson 🎣 | Counted from where? | Measured when? | One hook, two depths
r: Ask where the counting starts.
j: And ask how old the number is.
p: My friend and I were both right. Only the fish was gone! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
