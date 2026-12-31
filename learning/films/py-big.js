LabFilm.kit("py-big", `
# py-big | 🗄️ | Forty minutes / for one question
@title ⏳ 🗄️ ❓
- A program is right. But nobody wants to use it. Why? {hop 1}
@scene desk | Suresh, keeps the room ; Nisha, data engineer
- Suresh looks at a screen on which nothing happens. {table 💻⏳}
Nisha: What are you doing?
Suresh: I'm waiting. It takes forty minutes! {sign ⏳ 40 minutes}
Nisha: And how many questions have you asked today?
Suresh: Two. And there's one more, but it isn't worth it. {look suresh}
@map a ❓ Question > b 📦 All things
- For each question, the program looks at half a million things. {a>b 1}
- Then it takes the next question, and looks at all of them again. {a>b 2} {hot b}
- It does that 50,000 times. {num 50,000 | times the whole shelf}
@stall
r: Gopal, how do you find the pepper so quickly?
p: My spice box! Each spice has its own place. {table 🌶️🧂🌿}
j: So you fill it once, and then you only open one lid? {sign Each thing in its place}
@decide The program is too slow | ⏳
- Now you. What does Nisha do first?
A* Ask all the questions at once = Good choice! With a merge, each thing goes into a drawer once. Then each question opens one drawer.
B Buy a faster computer = It would do the same silly work, only faster. A is better: ask all the questions at once.
C Take only the last two years = Then you never know what was in the other nine. A is better: ask all the questions at once.
@bars How often it looks at all the things | Loop = 50000 = 50,000 | +Merge = 1 = once
- The loop goes along the whole shelf 50,000 times. {hot 1}
- The merge goes along it once. {show 2} {rule Fill the drawers once. | Then open only one.}
@scene desk | Suresh, keeps the room ; Nisha, data engineer
Suresh: It's broken. It stopped at once! {shake suresh}
Nisha: It's finished. {sign ✅ Finished} {hop nisha}
@lesson 🗄️ | Try a small piece first | Don't search the same table twice | Fast answers bring new questions
r: Try a small piece first, and look at the clock.
j: And when it's fast, I dare to ask more!
p: Then ask me for the pepper. {hop thing}
- On the page, Suresh asks his last question after all.
`);
