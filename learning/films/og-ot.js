LabFilm.kit("og-ot", `
# og-ot | 🌴 | My holiday photos, / not my house key
@title 🌴 🔑
- A friend wants to see our holiday photos. So he asks for the key to our house! {shake 2}
@stall
r: At a gas plant, a pump was shaking. The vendor offered a free box with a SIM card. {sign 📦 A free box}
j: Free help! Let's connect it.
r: Then they can come in at any time. They could even change something. {sign 🚪 A door that never closes}
p: My neighbour moved away three years ago. He still has my key! {table 🔑🥛}
@place 📋 On the list | 🔦 Really there
- David's team had a list of all ways into the plant. It showed 7. {hot 1} {bubble 1 7 ways}
- Then they opened every cabinet, and found 11. {hot 2} {num 11 | ways in, not 7}
- One was from an old vendor. The contract had ended, but the SIM card still worked. {bubble 2 Still online!}
@decide The vendor wants to help | ⚙️
- Now you. The pump still shakes, and the vendor is waiting. What do you do?
A* Ask which values they need = Good choice! It was 22 values from 14 days. That fits in a file.
B Connect the box for a week = And who takes it out again? A is better: ask what they need.
C Say no, and close the door = The plant is closed, but the pump still shakes. A is better: ask what they need.
@map a 🏭 Plant > b 🗄️ Copy > c 📄 File > d 🔎 Vendor
- The plant sends its values out to a copy. {a>b values}
- The file comes from the copy, so nobody has to come in. {b>c one pump}
- The vendor found the reason: at night, too little flowed through the pump. {c>d file} {ok d}
@compare 🚪 A short visit | 🧾 It costs
- Sometimes a file isn't enough. Then one named person gets in, for two hours. {left A name} {left It ends by itself}
- The price: a vendor waits 40 minutes on average, and two hours at night. {right 40 minutes of waiting} {right At night, 2 hours}
- The box would be faster. For everybody! {rule First ask if a file is enough. | If not, open the door for a short time.}
@lesson 🌴 | Maybe a file is enough. | A door needs a name and an end. | Photos yes, key no
r: Ask what they want to see. Maybe a file is enough.
j: And a door needs a name and an end.
p: My friend got his photos. And for my neighbour, I changed the lock! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
