LabFilm.kit("net-hosting-aot", `
# net-hosting-aot | 🎹 | My helper came, / with his piano
@title 🏃 🎹
- The shop is full. You call for help. And your helper brings his piano. {hop 2}
@bars Lookups in one second | Quiet = 700 = 700 | +At six = 2600 = 2,600
- Before six it's quiet. 700 people a second look for their parcel. {hot 1}
- At six, millions of phones buzz. {show 2}
@scene control | Deepak, test lead ; Kavita, staff engineer ; Manoj, platform lead
- It's only a practice for December. But the screen turns red. {alarm}
Manoj: We have 30 copies of the service now. The help is there!
Kavita: Then why is everybody still waiting? {look kavita}
Deepak: Four minutes. The shoppers see no parcel. {sign 📵 Tracking unavailable}
@time 0 s 📣 Called | +11 s 📦 Loaded | +25 s ✅ Helps
- So they follow one new copy with a clock. {hot 1}
- 11 seconds, only to download its box. {show 2}
- After 25 seconds, it really helps. Too late. {show 3} {shake 3}
@stall
r: The box was full of build tools. No parcel needs them. {sign 📦 900 MB}
p: My cousin is like that! He comes to help, and first he unpacks the piano. {table 🎹}
@place 1 | 🎹 900 MB | +🎒 120 MB
- So they pack only the app. {no 1} {show 2}
@decide The new copy has started, but it's cold | 🚦
- Now you. When may it say: send me people?
A As soon as it starts = Then the first people wait. B is better: warm up first.
B* After a real warm-up = Good choice! Its first real user gets a quick answer.
C After a long, fixed wait = Then a warm copy does nothing. B is better: ready means warm.
@scene control | Deepak, test lead ; Kavita, staff engineer
- One week later. Six o'clock again. Nobody speaks. {dark}
Deepak: Six seconds, and the new copy helps! {dark off} {num 6 | seconds, not 25}
Kavita: And before a rush that we know, we start some early.
- The line on the screen stays flat. {rule Pack light. | Ready means warm.}
@lesson 🎹 | Pack only what you need. | Warm up, then open the door. | Leave the piano!
r: Pack only what you need.
j: Warm up first, and then open the door.
p: My cousin comes tomorrow. I told him: bring only your hands! {hop thing}
- On the page, you cut the 25 seconds into pieces, and find the biggest one.
`);
