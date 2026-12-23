LabFilm.kit("services-compute", `
# services-compute | 🐄 | A whole cow / for one glass of milk
@title 🥛 🐄
- You'd like a glass of milk. Do you buy a cow? {hop 2}
@stall
r: SwiftBite ran about twelve services, in four different ways. {sign 🧩 12 services, 4 ways}
r: One Saturday night, Sanjana got four alert calls. {sign 📟 4 calls in one night}
j: Put everything on Kubernetes! The machines there cost less.
p: My cousin bought a cow, because milk was expensive. Now he gets up at four. {table 🐄🥛}
@place | 🏨 App Service | 🚕 Functions | 🛋️ Container Apps | 🏢 Kubernetes
- Azure has four homes for your code. How much work do you want to do yourself?
- App Service is a hotel room. It's good for a steady website. {hot 1}
- Functions are a taxi. You pay only for the ride. {cool 1} {hot 2}
- Container Apps is a flat with service. For many small services, it's the usual choice. {cool 2} {hot 3}
- Kubernetes is your own building. You decide everything, and you repair everything. {cool 3} {hot 4}
@compare 🧾 On the bill | 🌙 Not on the bill
- Now count honestly. The bill shows machines and storage. {left Machines} {left Storage}
- It doesn't show updates, or calls at night. {right Updates} {right Calls at night}
- For SwiftBite, Kubernetes needs about two engineers, all the time. {right 2 engineers, always}
- So count both sides. {rule Count the machines, | and the people's hours.}
@decide A small service and a small team | 📦
- Now you. A small team has a service that sends messages. Where should it live?
A On Kubernetes = It would run, but the small team must look after a whole building. B is better: Container Apps.
B* On Container Apps = Good choice! Azure does most of the work, and the team has time for the service.
C On its own machine = Then you do all the updates, and it often waits. B is better: Container Apps.
@map q 📨 Queue > a 📦 Copy 1 ; q > +b 📦 Copy 2 ; q > +c 📦 Copy 3
- One more thing. Azure can look at the messages that wait.
- Many are waiting? Then it starts more copies. {shake q} {show b} {show c}
- It's quiet? Then the extra copies go away again. {hide b} {hide c} {ok a}
@lesson 🐄 | Choose a home for each service. | People's hours cost money too. | Who milks the cow?
r: Choose a home for each service, not one for all.
j: And count the people's hours, not only the machines.
p: My cousin sold the cow. Now he buys milk again, and sleeps! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
