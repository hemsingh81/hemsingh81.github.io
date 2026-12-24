LabFilm.kit("hc-medication", `
# hc-medication | 🦚 | The peacock screams. / Oh, only a leaf again
@title 🦚 🍃
- The neighbour's peacock screams at every leaf. One day it's a snake, and nobody looks! {shake 1}
@stall
r: A hospital screen warned about an allergy. Two seconds later, the window was closed. {sign ⚠️ Closed after 2 seconds}
j: Then we make it bigger. And red!
r: That doctor saw 41 windows in one day. {sign 41 windows in one day}
p: My kettle whistles all day. Do I still jump? {table 🫖🔔}
@map a 💻 Screen > b 💊 Pharmacy > c 👩 Asha
- Robert, the pharmacist, read the order and stopped it. {a>b order} {hot b}
- The patient, Asha, got another medicine. One check failed, but the next one worked. {b>c safe} {ok c}
@place 🔔 All warnings | 💡 Useful ones
- In one week, there were 18,000 warnings. Doctors closed 94% without a change. {hot 1} {num 18,000 | warnings in one week}
- Experts looked at 400 of them. Only one in eight was useful. {hot 2} {bubble 2 1 in 8}
- So the doctors weren't careless. The screen had taught them to click. {cool 1} {sign Too many, so nobody reads}
@decide A small risk, not a serious one | 💊
- Now you. Two medicines affect each other, but only a little. What should the screen do?
A* A quiet line beside the order = Good choice! The doctor can read it, and the work goes on.
B A big red window = People only click it away faster. A is better: visible, but quiet.
C Show nothing at all = Then the doctor can't know about it. A is better: visible, but quiet.
@compare 🔕 Fewer windows | 🧾 It costs
- Now a window opens only for serious things. And it offers a better choice. {left Only serious things} {left A better choice ready}
- The windows fell from 18,000 to 3,600 a week. {left 3,600, not 18,000}
- But some useful warnings are quiet now too. Somebody must check them. {right Some useful ones quiet} {right Check what is silent}
- A louder warning isn't a better one. {rule Interrupt only when it's serious. | Show the rest quietly.}
@lesson 🦚 | Interrupt only when it's serious. | Check what you made quiet. | For a leaf, just show your tail!
r: Interrupt only when it's serious.
j: And check what you made quiet.
p: Dear peacock, for a snake, scream! For a leaf, just show your tail. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
