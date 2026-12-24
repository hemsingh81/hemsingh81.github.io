LabFilm.kit("og-refining", `
# og-refining | 🧄 | Garlic, half the price! / Dinner is at midnight
@title 🧄 🕛
- The market sells garlic for half the price. Tiny, tiny pieces. And somebody must peel them all! {shake 1}
@stall
p: I bought the whole bag! Then I peeled until midnight. {table 🧄🧄🧄}
j: But you saved money!
p: Did I? My children ate at midnight! {sign 🕛 Dinner at midnight}
@scene office | Sarah, crude oil trader ; Rohan, junior developer
Sarah: This crude oil was cheaper. We saved 3.6 million! {sign Saved: 3.6 million}
Rohan: Great! So it was a good month?
Sarah: No. We earned about 3 million less than with the normal oil. {sign Earned: 3 million less}
@scene plant | Kavita, staff engineer ; Rohan, junior developer
- So they go to the refinery. Here, crude oil becomes fuel. {table ⛽}
Kavita: The cheap oil has more sulphur. That must come out. And the cleaning units are full.
Rohan: And everything else waits for them?
Kavita: For ten days. {num 88% | of the normal speed}
@bars Tonnes of sulphur in a day | What we can clean = 135 = 135 | +What the plan said = 128.8 = 128.8 | +What really came = 151.9 = 151.9
- The plan said: it fits. {show 2}
- Then came the ship. {show 3} {shake 3}
@place 📄 Old report | 🧪 New report
- The plan used a laboratory report. It was four years old. {hot 1}
- The new one was there before we bought. But nobody had copied it. {hot 2} {bubble 2 Hello? I'm here!}
@decide The same oil, and even cheaper | 🛢️
- Now you. Three months later, they offer it again. What do you do?
A* Plan again, with the new report = Good choice! You buy only what the plant can clean.
B Never buy it again = Then you miss the good deals too. A is better: plan with fresh data.
C Buy a lot, it's cheap = Then the cleaning is full again. A is better: plan with fresh data.
@scene harbour | Sarah, crude oil trader ; Nisha, data engineer
Nisha: The ship is here. Wait! First a sample. {table 🧪}
Sarah: We buy less this time. The gain is small. {sign A small gain}
Sarah: But this time it's real. {rule The price is only half of the sum. | The other half is your plant.}
@lesson 🧄 | Find the limit before you buy. | Look at the date of the report. | Count the hands, then buy garlic
r: Ask which part of the plant is full first.
j: And ask how old the report is.
p: Next time, my wife says, she shops, and I still peel! {hop thing}
- On the page, you calculate the sulphur of one day yourself. A calculator is enough.
`);
