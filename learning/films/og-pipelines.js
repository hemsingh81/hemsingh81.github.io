LabFilm.kit("og-pipelines", `
# og-pipelines | 😎 | The star never blinks. / He's made of cardboard
@title 😎 🍿
- A fan talks to the film star in front of the cinema. The star smiles, and never answers! {big 1}
@stall
r: A pipeline carries oil for 180 kilometres. One week, 2,300 barrels seemed to be missing. {sign 2,300 barrels missing?}
j: Then the pipe has a hole!
r: Maybe. So a patrol went out the same day. And we checked the numbers. {sign 🚙 Patrol, and numbers}
p: Hot milk fills my pot to the top. Cold, it's a bit less. Who drank it? {table 🥛🌡️}
@map a 🛢️ Meter > b 🌡️ Sensor > c 🧾 Ticket
- Warm oil takes more space. So the volume is converted to one agreed temperature. {a>b barrels} {b>c converted}
- The ticket is the receipt. It said exactly 100 degrees, for seven days! {hot c} {sign 100.0 · 100.0 · 100.0}
- The sensor was broken. The meter's computer used a fixed number, a stand-in. {no b}
@place 😎 Stand-in | 🚩 Flag | 🖥️ Software
- It also raised a flag: not measured! But our software dropped the flag. {1>3 100.0} {no 2}
- The oil was really at 118 degrees. So we had counted too much. {num 1,886 | barrels that never existed}
@decide The sensor breaks again | 🌡️
- Now you. The next stand-in arrives. What should the software do?
A Use it quietly = All looks perfect, and it's wrong. B is better: show the flag.
B* Show the flag, ask a person = Good choice! The ticket can't close before somebody has looked.
C Throw the ticket away = Then a whole day of oil is missing. B is better: show the flag.
@compare 🔢 The sum | 👷 The people
- At the end, 319 barrels were left. The two meters can't measure that exactly. {left 319 left over} {left Meters: plus or minus 742}
- But a small leak can hide there. So the patrol looked, and people closed the case. {right Patrol: no oil seen} {right People close the case}
- The green light only said: all messages arrived. {rule A stand-in isn't a measurement. | Its flag must travel with it.}
@lesson 😎 | Convert first, then compare. | A stand-in needs a flag. | Nice smile, but it's cardboard
r: Bring both numbers to the same temperature first.
j: And show which numbers are only stand-ins.
p: My son hugged the star. The star fell over! {shake thing}
- That's the idea in two minutes. The details are on the page.
`);
