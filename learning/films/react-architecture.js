LabFilm.kit("react-architecture", `
# react-architecture | 🧊 | One fridge / for seven teams
@title 🧊 👥
- Seven friends share one fridge. On the first day, everybody is polite. And after a month? {shake 1}
@stall
r: At PulseStream, seven teams worked in five repositories. That's five separate homes for code. {sign 7 teams, 5 homes for code}
r: Every small change waited 41 minutes for its checks. {num 41 | minutes for each check}
j: Then put everything into one place!
p: One place is good. But who takes the milk from whose shelf? {table 🥛🧀}
@map a 🔎 Search > d 📦 Shared ; b 💳 Checkout > d ; c 📊 Dashboard > d
- One repository with many projects is called a monorepo. Shared code lives there once, with one owner. {hot d}
- Everybody takes it from the same door. {a>d price} {b>d price} {c>d price}
- A tool remembers finished work. If only search changes, it builds only search again. {cool d} {hot a} {sign Only the changed part}
@decide A team reaches into another team's shelf | 🧊
- Now you. Search uses a hidden file of checkout. Tomorrow checkout changes it. How do you stop this?
A* A tool checks every change = Good choice! The tool is never tired, and it says no before anything breaks.
B Write a rule on paper = Good start, but people forget it on a busy day. A is better: a tool checks.
C Ask everybody to be careful = They'll try, and still it happens again. A is better: a tool checks.
@compare 🧊 One shared home | 🧩 Separate releases
- One home means one copy, and one change for everybody. {left One true copy} {left One change for all}
- Some teams also release parts of one screen separately. They wait for nobody. {right Teams work alone}
- But users pay with a slower page. So do it only for really independent teams. {right A slower page} {right More to look after}
@place 🏷️ Clear owner | 🚧 Checked border | 👣 Small steps
- Moving into one home takes time too. Go in small steps, never all at once. {hot 3}
- And then keep the order. {rule Share one home, | and let a tool guard the shelves.}
@lesson 🧊 | One home for shared code. | A tool guards the borders. | One fridge, clear shelves
r: One home for shared code, and one owner for each part.
j: And a tool guards the borders, not our good will.
p: In my fridge, too, every shelf has a name. The milk is still gone! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
