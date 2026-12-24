LabFilm.kit("win-estimate-case", `
# win-estimate-case | 🚌 | The school trip / with spare money
@title 🚌 🎟️ 🪙
- The school trip has money for the bus and the tickets. And if it rains? {shake 1} {hop 3}
@scene office night | Anjali, senior developer ; Sandeep, head of sales ; Arjun, architect
- Thursday evening. Paper notes cover the whole wall, one for each part. {table 📝📝📝📝}
Anjali: One thousand. Exactly one thousand days! {sign 🎉 1,000 days}
Sandeep: I love it. Can I write that into the offer?
Arjun: How sure are we that it's enough? {look arjun}
- Two hours later, they know. With 1,000 days, it's almost never enough. {num 7 | of 100 times it's enough}
@stall
j: But they added the likely number of every part!
p: When it rains, my milk is late, my wood is wet, and nobody comes. All on one day! {table 🌧️🥛🪵}
@map a 🧩 16 parts > b 🎲 Play it > c 📊 Result
- So Arjun's program plays the project 20,000 times. Bad days hit many parts together. {a>b 20,000 times} {hot b}
- In 8 of 10 games, 1,200 days are enough. {b>c 8 of 10} {hot c}
@decide Which number goes into the offer? | 🤝
- Now you. The plan needs 1,076 days. With 1,200, you're quite safe. What do you write?
A 1,000, easy to remember = It's enough in only 7 of 100 games. C is better: show the reserve.
B 1,200, and say nothing = Then nobody knows what the extra days are for. C is better: show them.
C* 1,200, with an open reserve = Good choice! The city sees 124 days for bad luck, on their own line.
@bars The link to the old billing system | Planned = 88 = 88 days | +Real = 151 = 151 days
- Six months later. For one part, the plan said 88 days. {hot 1}
- It took 151. Nobody had seen the old system before they planned. {show 2} {hot 2}
@scene office | Jennifer, IT director ; Mohan, project manager
Jennifer: One part took so long. And the end of the project? {look jennifer}
Mohan: Month 11, as promised. All parts together are still under 1,200. {sign 1,174 of 1,200 days}
Jennifer: I'm not happy. But I'm not surprised. {look jennifer}
- The risk was in the offer from the first day. {rule Don't hide the reserve. | Show what it's for.}
@lesson 🚌 | The likely sum is too small. | Bad days come together. | The rain money has a name
r: Don't promise the sum of the likely numbers.
j: And show your reserve openly.
p: On my box I write: money for rain. Then nobody buys sweets! {hop thing}
- On the page, find the 41 days that were the team's own mistake.
`);
