LabFilm.kit("og-wells", `
# og-wells | 🎣 | How deep is the hook? / It depends where you sit
@title 🎣 🌊
- Two friends look at one fishing hook. Each of them says a different depth! {shake 1}
@scene rig | Emma, drilling engineer ; Rohan, junior developer ; Kavita, staff engineer
- Quarter past six in the morning. They drill a well. {sign 06:15}
Emma: The report says 2,940 metres. Your page says 2,914! {sign 2,940 or 2,914?}
Emma: We must stop at 2,960. Do I have 20 metres left, or 46? {sign 20 metres left, or 46?}
Rohan: I'll add 26 to every value. Five minutes!
Kavita: Do you know why it's 26? {look kavita}
Rohan: No. {look rohan}
@place 🏗️ Rig floor | 🌊 Sea level | 🕳️ Hole bottom
- The report counts from the rig floor, where people work. {hot 1} {1>3 2,940 m}
- The page counts from the sea. That's 24 metres lower. {hot 2} {2>3 2,914 m} {sign 24 metres explained}
@time 05:50 📏 Page | 06:00 📄 Report | 06:15 👀 Emma looks
- And the last 2 metres? The link was slow. The page still showed ten minutes to six. {hot 1}
- In those ten minutes, the drill went 2 metres deeper. {1>2 + 2 m} {sign 24 + 2 = 26}
@stall
j: So 26 was right!
r: At six, yes. At seven, the page was 40 minutes old. {sign ⏱️ 40 minutes old}
p: From the bridge, I need more line than from the boat. And while we talk, the water rises! {table 🎣🌉}
@decide The page and the report disagree | 🖥️
- Now you. Everybody can see the wrong page. What do you do?
A Add 26 to every value = It fits at six, and it's wrong at seven. C is better: first find the reason.
B Leave it, it's live = Live can be old, too. C is better: first find the reason.
C* Warn everybody, find the reason = Good choice! Write it on the page: please don't use this.
@scene rig | Emma, drilling engineer ; Arjun, architect
- Three days later, the page is back. {sign 2,940 m from the rig floor}
Emma: It says from where. And an old number turns grey. Good!
Emma: But who types in the height of the floor?
Arjun: A person. {look arjun}
Emma: Then I want two signatures. {rule Don't close a gap | with a number you can't explain.}
@lesson 🎣 | Counted from where? | Measured when? | One hook, two depths
r: Ask where the counting starts.
j: And ask how old the number is.
p: My friend and I were both right. Only the fish was gone! {hop thing}
- On the page, you walk from 2,914 to 2,940, step by step.
`);
