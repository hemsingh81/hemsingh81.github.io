LabFilm.kit("og-ot", `
# og-ot | 🖼️ | My holiday photos, / not my house key
@title 🖼️ 🚪
- A friend wants to see our holiday photos. So he asks for the key to our house! {shake 2}
@scene control | John, operations director ; David, control systems ; Sanjay, security engineer
- A gas plant. One pump shakes, and the vendor is on the phone. {sign 📞 The vendor calls}
John: They'll send us a box with a SIM card. For free!
David: How long does the box stay?
- As long as you like, says the vendor. {sign 📦 It stays}
Sanjay: Can you also change something with it? {look sanjay}
- A short pause. Technically, yes. {sign Technically, yes.}
John: Then give me another way. The pump still shakes! {look john}
@stall
j: But they only want to help!
p: My neighbour moved away three years ago. He still has my key! {table 🏠🔑}
r: And who else has one? David looked. {sign ❓ Who else has a key?}
@scene plant night | David, control systems ; Rohan, junior developer
- David's list shows seven ways into the plant. They open every cabinet. {sign 📋 7 ways on the list}
Rohan: Behind the cables, something blinks! {dark} {sign 🟢 A small green light}
David: An old vendor's box. The contract ended three years ago. {dark off} {sign 📦 Still online!}
- In the end, they find eleven. {num 11 | ways in, not 7}
@decide The vendor wants to help | ⚙️
- Now you. The pump still shakes. What do you do?
A Connect the box for a week = And who takes it out again? B is better: ask what they need.
B* Ask which values they need = Good choice! 22 values, from 14 days. That fits in a file.
C Say no, and close the door = The plant is closed, but the pump still shakes. B is better: ask what they need.
@map a 🏭 Plant > b 🗄️ Copy > c 📄 File > d 🔎 Vendor
- The plant sends its values out to a copy. The file comes from there. {a>b values} {b>c one pump}
- And the vendor sees it: at night, too little flows through the pump. Solved, without a box! {c>d file} {ok d}
@bars Hours with an open door, in three months | Before = 24024 = 24,024 | +Now = 35 = 35
- Before, eleven doors were open, day and night. {hot 1}
- Now a door opens for one person, and closes again. {show 2} {hot 2} {cool 1}
- At night, a vendor waits two hours. The box would be faster. For everybody! {rule First ask if a file is enough. | If not, open the door for a short time.}
@lesson 🖼️ | Maybe a file is enough. | A door needs a name and an end. | Photos yes, key no
r: Ask what they want to see. Maybe a file is enough.
j: And a door needs a name and an end.
p: My friend got his photos. And for my neighbour, I changed the lock! {hop thing}
- On the page, you follow one value from the sensor to the cloud.
`);
