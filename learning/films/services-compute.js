LabFilm.kit("services-compute", `
# services-compute | 🐄 | A whole cow / for one glass of milk
@title 🥛 🐄
- You'd like a glass of milk. Do you buy a cow? {hop 2}
@scene home night | Ritu, SRE lead
- Half past four. The phone rings, for the fourth time tonight. {table 📱} {shake ritu}
Ritu: I'm awake. Which one is it now? {look ritu}
@time 01:12 📩 Messages | +02:40 🍽️ Portal | +03:05 🏢 Cluster | +04:30 🛒 Ordering
- First, the messages stopped. {hot 1}
- Then the restaurants' portal. Then a machine that needed an update. {show 2} {show 3}
- And now the orders. Four homes for code, four kinds of trouble, one Ritu. {show 4} {shake 4}
@scene office | Meera, co-founder ; Vivek, Delivery team ; Ritu, SRE lead
Meera: And this is the bill for it. Who can explain it? {table 🧾}
- Everybody studies the table. {look meera}
Vivek: Let's put everything on Kubernetes. The machines cost less.
Ritu: The machines, yes. And who looks after them? {look vivek}
- She has counted. {num 2 | engineers, all the time}
@stall
p: My cousin bought a cow. The milk is cheap, but he gets up at four. {table 🐄🥛}
r: For a whole village, a cow is a good idea.
@decide Kubernetes, for twelve services? | 🏢
- Now you. Today, no service needs its special powers. What do you tell Vivek?
A Yes, the machines cost less = Then you save on machines, and pay with nights. C is better: not now.
B No, and never = One day, you may really need it. C is better: say when.
C* Not now, and say when = Good choice! He knows the reason, and what would change it.
@place | 🏨 Hotel room | 🚕 Taxi | 🛋️ Serviced flat
- The portal has steady work all day. It gets a hotel room. {hot 1}
- Messages come in bursts. They take a taxi, and pay for the ride. {cool 1} {hot 2}
- Most others get a flat with cleaning. {cool 2} {hot 3}
- Each home has its price. {rule Count the machines, | and the people's hours.}
@scene office | Vivek, Delivery team ; Meera, co-founder
- On Friday, there's one page on the table. {table 📄}
Vivek: Not now, and five reasons to ask again. Fair. {sign 📄 When we'd say yes}
Vivek: One of them goes into my calendar. {hop vivek}
@lesson 🐄 | Choose a home for each service. | People's hours cost money too. | Who milks the cow?
j: Choose a home for each service.
r: And ask who gets up at four.
p: My cousin sold the cow. Now he sleeps, and so does the cow! {hop thing}
- On the page, every service gets its address, and a reason.
`);
