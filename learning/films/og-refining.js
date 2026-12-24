LabFilm.kit("og-refining", `
# og-refining | 🧄 | Garlic, half the price! / Dinner is at midnight
@title 🧄 🕛
- The market sells garlic for half the price. At home: so many tiny pieces to peel! {shake 1}
@stall
r: A company bought cheap crude oil for its refinery. On paper, it saved 3.6 million credits. {sign Saved: 3.6 million}
j: Great! So it was a good month?
r: No. It earned about 3 million less than with the normal oil. {sign Earned: 3 million less}
p: And who peels the cheap garlic? I have only two hands! {table 🧄⏰}
@map a 🛢️ Cheap oil > b 🧽 Cleaning > c ⛽ Fuel
- A refinery makes fuel from crude oil. This oil had more sulphur, and that must come out. {a>b sulphur} {hot b}
- But the cleaning units have a limit. Now they were full. {shake b} {sign Cleaning: full}
- So the whole plant ran slower for ten days, and made less fuel. {b>c less} {num 88% | of the normal speed}
@place 📄 Old report | 🧪 New report | 🧮 Plan
- Didn't they know? The plan used a laboratory report. It was four years old. {1>3 2.2% sulphur}
- A new one was there before they bought. But nobody had copied it into the plan. {hot 2} {bubble 2 It's 3.0%!}
@decide The cheap oil is offered again | 🛢️
- Now you. Three months later, it's even cheaper. What do you do?
A* Plan again with the new report = Good choice! Now you buy only what the plant can clean.
B Never buy it again = Then you miss the good deals too. A is better: plan with fresh data.
C Buy a lot, it's cheap = Then the cleaning is full again. A is better: plan with fresh data.
@compare 🏷️ The price | 🏭 The plant
- The price is easy to see, and the same for every buyer. {left Easy to see} {left Same for every buyer}
- But the value depends on your own plant. And you need a fresh sample of each cargo. {right Has its own limits} {right Needs fresh samples}
- This time they bought less, and the plan showed a small gain. {rule The price is only half of the sum. | The other half is your plant.}
@lesson 🧄 | Find the limit before you buy. | Use the new report, not the old one. | Count the hands, then buy garlic
r: Ask which part of the plant is full first.
j: And look at the date of the report.
p: Dinner was at midnight. Next time, my wife says, I peel! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
