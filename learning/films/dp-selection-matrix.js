LabFilm.kit("dp-selection-matrix", `
# dp-selection-matrix | 🎒 | The backpack / got too heavy
@title 🎒 🥵
- Everything in this backpack was useful once. So why is every step so hard now? {shake 1}
@scene office | Seema, CFO ; Amit, lead developer ; Arjun, architect
Seema: Cloud costs are up 38%. Orders are up only 12%. {sign Costs +38%, orders +12%}
Amit: But each of these 41 boxes solved a real problem! {sign 41 boxes on one poster}
Seema: And which ones still do? {look seema}
@scene home night | Geeta, paint supplier
Geeta: I changed my bank details. Why do I see the old ones? {table 📱🎨}
Geeta: Then I'll type them in again. {hop geeta}
- That starts new checks. For a week, no money comes. {dark}
@map a ✍️ Bank form > b 🗄️ Real data > c 📋 Read copy > d 📱 Her screen
- Her screen read from a copy, made only for reading. {hot c} {c>d old}
- And the copy was 40 seconds late. {num 40 | seconds behind}
@decide The copy gives this page nothing | 📋
- Now you. On this small page, nobody needs the copy. What do you do?
A Make the copy faster = Geeta looks after one second, and two are too late. B is better: take it out.
B* Take the copy out = Good choice! Her screen reads the real data. And there's one part less to carry.
C Write a help text for her = Then she knows why it's wrong, but it's still wrong. B is better: take it out.
@place | 📋 Short copy | +🗃️ Ready view | +✂️ Two models
- Is reading really slow somewhere? Then climb slowly. First a cache, a copy with a short life. {hot 1}
- Then a view that's prepared before. Only then, two models. {cool 1} {show 2} {show 3}
- Take the smallest step that works. {rule Take the smallest step | that works.}
@scene office | Rohan, junior developer ; Seema, CFO
Rohan: A new pattern? That's two of our twelve points. Is it worth it? {sign 12 points per team}
Seema: Finally, a question that I understand! {hop seema}
- Soon the cloud costs are 17% lower. {sign Cloud costs: 17% lower}
@lesson 🎒 | Start from the problem. | Take the smallest step. | Pack light
r: Start from the problem, never from the pattern.
j: Then take the smallest step that works.
p: And look into your bag sometimes. Out with the stones! {hop thing}
- On the page, you find out which patterns fight each other.
`);
