LabFilm.kit("de-warehouse-showdown", `
# de-warehouse-showdown | 💡 | The wedding lights, / two months later
@title 💒 💡 💡
- The wedding was two months ago. The lights are still on. Who pays? {hop 2 3}
@stall
r: At OmniRetail, the computer bill grew and grew. After four months, it was almost three times as big. {sign 🧾 Almost 3 times as big}
j: Did somebody attack us?
r: No. A very big machine was needed for one night. Then it stayed on. {sign 💡 On for two months}
p: Like my cousin's wedding lights! Nobody pulled the plug. {table 💡🔌}
@map a 👤 Question > b ⚙️ Machines > c 🗄️ Data
- In a cloud warehouse, the data lies in cheap storage. {hot c}
- Machines read it. They cost money as long as they're on. {a>b ask} {b>c read}
- Nobody asks anything? The meter still runs. {cut a>b} {sign ⏱️ The meter still runs}
@place 1 | 🐘 How big? | +👥 How many? | +😴 When asleep?
- Three settings make the bill. The first is size. Big machines are for hard questions.
- The second is how many. More machines are for many people. {show 2}
- The third is when they go to sleep. Here, somebody had switched that off. {show 3} {no 3}
@decide The big machine has no work | ⚙️
- Now you. It's quiet, but a question may come later. What do you do?
A Keep it on, for speed = That's how the big bill began. C is better: let it sleep.
B Take a smaller one = It's cheaper, but it still runs for nobody. C is better: let it sleep.
C* Let it sleep after a minute = Good choice! It wakes up by itself when the next question comes.
@compare 😴 It helps | 🧾 It costs
- You pay for work, not for waiting. {left Pay only for work} {left Wakes up by itself}
- But the first question after a sleep is slower. {right First one is slower} {right Someone must set it}
- And give each machine a name on the bill. {rule No work? Then sleep. | And every machine has an owner.}
@lesson 💡 | No work? Then sleep. | Every machine has an owner. | Pull the plug
r: A machine without work must sleep.
j: And every machine needs an owner, who sees the bill.
p: My cousin is still happily married. But now in the dark! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
