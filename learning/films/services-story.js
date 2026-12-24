LabFilm.kit("services-story", `
# services-story | 🦆 | A traffic light / for three ducks
@title 🦆 🦆 🦆 🚦
- Three ducks cross a quiet village street. Do they need a traffic light? {hop 1 2 3}
@scene home night | Geeta, customer
- Lakeview, on a Thursday evening. Geeta is hungry, and she finds a new app. {sign 6:42 p.m.}
Geeta: Is this butter chicken? The photo isn't clear. {table 📱}
- She's brave, and she taps. {look geeta}
@scene office night | Meera, co-founder ; Amit, engineer ; Arjun, architect
- On the other side of the city, a number changes. {num 3 | orders on launch day}
Meera: Three! Three real people want dinner from us! {clear} {hop meera}
Amit: One of them is my mum. {look amit}
Meera: Then two are real customers. Arjun, what do we build next? Many small services? {table 💻🍕}
@bars Engineers | SwiftBite = 4 = 4 | +In her blog post = 2000 = 2,000
- She has read a blog post. SwiftBite has four engineers. {hot 1}
- The company in the post has 2,000. {show 2} {hot 2}
@stall
j: But one day, they'll be big too!
p: In my village, three ducks cross the street. Shall we buy a traffic light? {table 🦆🚦}
@decide 3 orders, 4 engineers, one question | 🚦
- Now you. Meera waits for an answer. What do you build?
A Many small services, today = Then four people look after machines, and not after dinner. B is better: one clean app.
B* One clean app, and watch it = Good choice! It's quick and cheap, and you see when it isn't enough any more.
C One app, and never look back = It works today. But the city grows. B is better: one clean app, and watch it.
@scene office night | Meera, co-founder ; Arjun, architect
Meera: And how will we know when it's not enough?
Arjun: The system will tell us. Very loudly. {look arjun}
Arjun: Probably on a Friday night. {dark}
- First you feel the problem. Then you choose the answer. {rule First the problem, | then the answer.}
@scene home night | Geeta, customer
- Then a bell rings in Lakeview. {sign 🔔}
Geeta: It is butter chicken! {table 🍛} {hop geeta}
@lesson 🦆 | Build for today, and watch. | Let the problem choose the answer. | No traffic light for ducks
r: Build for today. And keep your eyes open.
p: When the ducks buy cars, call me again! {hop thing}
- On the page, you see every bad evening from 3 orders to 10 million users.
`);
