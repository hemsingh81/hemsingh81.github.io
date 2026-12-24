LabFilm.kit("og-safety", `
# og-safety | 🥘 | Two notes, one pan: / pancakes with fish
@title 🥘 📝
- Two notes hang in the kitchen. Both are neat. And both need the same pan at six! {shake 1}
@scene plant | Linda, process safety ; Rohan, junior developer ; Arjun, architect
- Early morning in a gas plant. On the wall hang 46 permits. Each paper allows one job. {sign 📄 46 permits}
Rohan: Excuse me. Is this V-31 the same valve as that V-31? {table 📄📄}
- It becomes very quiet. {look rohan}
Linda: This job is cancelled. And the other one waits. {sign ✋ Two jobs, one valve}
Arjun: But both papers are complete, and signed!
Linda: Yes. That's what worries me. {look linda}
@map a 🔧 Job one > b 🔩 Valve V-31 ; c 📏 Job two > b
- Job one needs this valve closed. Job two wants to move it. {a>b closed} {c>b move} {hot b}
- One paper named only the place, the other one the valve. {hot a c}
- And they were sorted by number. So they never met. {sign Sorted by number, not by valve}
@scene control | Linda, process safety ; Arjun, architect
- Three months later, a board puts all papers for one valve together. {sign 🔎 One valve, all its papers}
Arjun: In the first month, it gave 96 warnings!
Linda: We looked at each one. Only 22 were real. {num 22 | of 96 warnings were real}
@stall
j: Then it should simply warn less!
p: My wife writes: the big pan. My son writes: grandma's pan. It's the same pan! {table 🍳🐟}
r: Yes. First the board must understand the words. {sign Same thing, two names}
@decide 96 warnings, only 22 are real | 🖥️
- Now you. How do you make the board better?
A* Tell it what each job does = Good choice! With better data, it warns less, and people still decide.
B Hide the weak warnings = Then a real one can disappear, too. A is better: give it better data.
C Let the software decide = It can't go there and look. A is better: better data, and people decide.
@bars Warnings in the same month | First board = 96 = 96 | Strict filter = 41 = 41 | +Better data = 58 = 58
- A strict filter looked best. But one real warning was gone. {hot 2} {sign 1 real warning is gone}
- Linda asked: which of my people is that one? {shake 2}
- With better data, all 22 real ones were there. {cool 2} {show 3} {hot 3} {sign All 22 are there}
- The board helps. The people decide. {rule Good papers | must find each other.}
@lesson 🥘 | Put all about one thing together. | Better data, not a stricter filter. | One pan, one list
r: Put everything about one thing together.
j: And don't hide a warning only because it's one of many.
p: We had pancakes with fish. Only the cat asked for more! {hop thing}
- On the page, Linda reads 200 papers without a warning. Two of them surprise her.
`);
