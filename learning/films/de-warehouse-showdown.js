LabFilm.kit("de-warehouse-showdown", `
# de-warehouse-showdown | 💡 | The wedding lights, / two months later
@title 💒 💡 💡
- The wedding was two months ago. The lights are still on. Who pays? {hop 2 3}
@scene office night | Seema, cost analyst ; Vikram, chief data officer
- Late in the evening. Vikram wants to go home. Seema still sits over a bill. {table 🧾🔦}
Seema: No new project. No attack. Nothing broke. {look seema}
Vikram: So why is it almost three times as high? {sign 🧾 22K, now 60K}
@scene office | Seema, cost analyst ; Vikram, chief data officer ; Arjun, data architect
Seema: This big machine ran day and night, for two months. {sign ⚙️ On for two months}
Vikram: And who used it?
- Nobody says a word. {dark}
Arjun: Finance needed it, five nights a month. The rest was waiting. {dark off} {sign 🌙 5 nights of work}
@stall
p: My cousin's wedding lights! All thought, somebody else pulls the plug. {table 💡🔌}
j: So somebody made a mistake.
r: No. It was a good idea on that night. But nothing reminded them. {sign 🔕 No reminder}
@decide The big machine has no work | ⚙️
- Now you. It's quiet, but a question may come later. What do you do?
A Keep it on, for speed = That's how the big bill began. C is better: let it sleep.
B Take a smaller one = It's cheaper, but it still runs for nobody. C is better: let it sleep.
C* Let it sleep after a minute = Good choice! It wakes up by itself when the next question comes.
@map a 👤 Question > b ⚙️ Machine > c 🗄️ Data
- The machine sleeps. The data waits in cheap storage. {ok c}
- A question comes, and it wakes up. The first answer is a bit slower. {hot b} {a>b hello?} {b>c read}
- Then it's quiet again. {cut a>b} {rule No work? Then sleep. | And every machine has an owner.}
@bars One month, in thousands | Before = 60 = 60 | +A week later = 27 = 27 | +Useful work = 7 = 7
- The old bill was 60 thousand. {hot 1}
- One week of small changes, and it's 27. {show 2}
- And the useful work? 7, before and after. Nothing is missing. {show 3} {hot 3}
@lesson 💡 | No work? Then sleep. | Every machine has an owner. | Pull the plug
r: A machine without work must sleep.
j: And it needs an owner, who sees the bill.
p: My cousin is still happily married. But now in the dark! {hop thing}
- On the page, you take the whole bill apart. There are four more surprises in it.
`);
