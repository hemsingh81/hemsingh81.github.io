LabFilm.kit("hc-medication", `
# hc-medication | 🦚 | The peacock screams. / Oh, only a leaf again
@title 🦚 🍃
- The neighbour's peacock screams at every leaf. One day it's a snake, and nobody looks! {shake 1}
@scene desk | Robert, pharmacist ; Nisha, data lead
Robert: Stop. This medicine is for Asha? Asha is allergic to it! {sign ⚠️ Allergy}
- One call, and Asha gets another medicine. Asha never notices anything. {table ☎️💊}
Robert: Why didn't the screen warn the doctor? {look robert}
Nisha: It did. Then somebody closed the window. {num 2 | seconds, and it was closed}
@stall
r: That doctor saw 41 warnings in one day. {sign ⚠️ 41 warnings in one day}
p: My kettle whistles all day. Do I still jump? {table 🫖}
@bars Warnings in one week | All = 18000 = 18,000 | +Useful = 2160 = 2,160
- In one week, the hospitals see 18,000 warnings. {hot 1}
- And only so few are useful. {show 2} {hot 2}
- So the doctors weren't careless. The screen had taught them to click. {cool 1} {sign One in eight is useful}
@scene office | John, head of IT ; Emma, head nurse ; Dr Sarah, medical information
John: Then make it red! Full screen! And they must type 20 letters! {alarm}
Emma: They will, John. I've seen it. {alarm off} {sign ⌨️ Aaaaaaaaaaaaaaaaaaaa}
Dr Sarah: Forty times a day, we taught them not to read. {look sarah}
@decide A small risk, not a serious one | 💊
- Now you. Two medicines affect each other, but only a little. What should the screen do?
A* A quiet line beside the order = Good choice! The doctor can read it, and the work goes on.
B A big red window = People only click it away faster. A is better: visible, but quiet.
C Show nothing at all = Then the doctor can't know about it. A is better: visible, but quiet.
@compare ⚠️ A window | 📝 A quiet line
- A window opens only for serious things. That's 3,600 a week now, not 18,000. {left Only serious things} {left 3,600 a week}
- All small things stand quietly beside the order. {right Small things}
- But some useful ones are quiet now too. So people check what they made quiet. {right Checked by people}
- A louder warning isn't a better one. {rule Interrupt only when it's serious. | Show the rest quietly.}
@lesson 🦚 | Interrupt only when it's serious. | Check what you made quiet. | For a leaf, just show your tail!
r: Interrupt only when it's serious.
j: And check what you made quiet.
p: Dear peacock, for a snake, scream! For a leaf, just show your tail. {hop thing}
- On the page, 400 warnings show who was right: the doctor or the screen.
`);
