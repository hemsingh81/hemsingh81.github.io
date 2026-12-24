LabFilm.kit("sd-networking", `
# sd-networking | 🍪 | The bored server / and the slow app
@title 🍪 🌍
- A server has nothing to do, and still the app is slow. How? {hop 1}
@scene desk night | Amit, backend engineer ; Rajesh, CEO
- Tuesday, 22:15. The inbox is full, in four languages. {table 💻📱} {sign ✉️ Is this app broken?}
Rajesh: 400 new users, and they all wait. Why? {look rajesh}
Amit: The server's bored. It works at 6 percent! {sign 🖥️ 6% busy}
Rajesh: Then who makes them wait? {shake rajesh}
- Amit looks at the green screen. He doesn't know. {look amit}
@bars One page, opened in Brazil | The server = 9 = 9 ms | +The whole page = 3600 = 3.6 s
- Ritu, the network engineer, measures it. The server needs 9 milliseconds. {hot 1}
- The user waits 3.6 seconds. {show 2} {hot 2}
@map a 📱 Brazil > b 🖥️ Pune
- It's the road. There and back takes 330 milliseconds. {a>b hello?} {sign One trip: 330 ms}
- And one page needs many trips: connect, make it safe, then ask. {a>b connect} {a>b safe?} {a>b the page?}
@stall
j: So we need a faster server!
p: If my biscuits come from far away, does a faster baker help? {table 🍪🚚}
@decide The server is fast, the road is long | 🌍
- Now you. People in Brazil wait too long. What do you do?
A Buy a faster server = It saves a part of 9 milliseconds. The road stays long. B is better: bring copies near them.
B* Put copies near the users = Good choice! The trip gets short, and the server gets fewer questions.
C Make the pictures smaller = That helps a little, but each trip stays long. B is better: bring copies near them.
@place 1 | 🏭 Pune | +🏪 Copy nearby | +🙂 User
- That's a CDN: servers in many cities, with copies of your files. {show 2} {1>2 copy}
- The next user gets it from the shop around the corner. {show 3} {2>3 🍪}
@compare 🎬 For everybody | 🔒 For one person
- A video picture is the same for everybody. Copy it. {left Video pictures}
- Raju's cart is only for Raju. Never put it in a shared copy. {right Raju's cart} {no right}
- And before you buy something faster, look at the road. {rule Shorter trips, | and fewer of them.}
@lesson 🍪 | Slow can mean far away. | Make fewer trips. | Bring the shop closer
j: Slow can mean far away, not weak.
p: The baker sleeps, and the biscuits are already here! {hop thing}
- On the page, you walk with one click, and count each trip.
`);
