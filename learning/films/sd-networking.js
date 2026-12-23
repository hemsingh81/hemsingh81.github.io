LabFilm.kit("sd-networking", `
# sd-networking | 🍪 | The bored server / and the slow app
@title 🍪 🌍
- The server has nothing to do, and the app is slow. How can both be true? {hop 1}
@stall
r: Our server was in Pune, in India. One evening, users came from Brazil. {sign Is this app broken?}
j: Slow? Then buy a faster server!
r: It answered in 9 milliseconds. It was bored. {sign The server: 9 milliseconds}
p: If my biscuits come from far away, does a faster baker help? {table 🍪🚚}
@map a 📱 Brazil > b 🖥️ Pune
- One trip to Pune and back takes about 330 milliseconds. {a>b hello} {sign One trip: 330 ms}
- And one page needs many trips. Find the address, connect, make it safe, then ask. {a>b connect} {a>b safe?}
- So the first page came after 3.6 seconds. Nearly all of it was the road. {num 3.6 | seconds, most of it road}
@decide The users are far away | 🌍📱
- Now you. People in Brazil wait too long. What do you do?
A Buy a faster server = It saves a part of 9 milliseconds. The road stays long. C is better: bring copies near them.
B Ask them to wait = They think the app is broken, and they leave. C is better: bring copies near them.
C* Put copies near the users = Good choice! The trip becomes short, and the server gets fewer questions.
@place 1 | 🏭 The server | +🏪 A copy near you | +🙂 The user
- That's a CDN: many servers in many cities, with copies of your files. {show 2} {1>2 copy}
- Most answers come from the shop around the corner. {show 3} {2>3 🍪}
@compare 🌍 Share it | 🔒 Never share it
- Pictures and videos are the same for everyone. Copy them. {left Pictures, videos}
- But a personal page belongs to one person. Never keep it in a shared copy. {right Personal pages}
- Before you buy something faster, look at the road. {rule Shorter trips, | and fewer of them.}
@lesson 🍪 | Slow is often far away. | Make fewer trips. | Bring the shop closer
r: Slow often means far away, not weak.
j: So I make fewer trips, and I bring copies closer.
p: The baker can rest. The biscuits are already in my shop! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
