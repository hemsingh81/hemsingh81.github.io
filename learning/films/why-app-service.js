LabFilm.kit("why-app-service", `
# why-app-service | 🪑 | Six guests, four chairs. / So we build a house?
@title 🪑 🏠
- Six guests are coming, and you have four chairs. So you build a new house? {hop 2}
@scene office | Rohan, candidate ; Kavita, interviewer
- Rohan practises for a job interview. {sign 🎤 Where does the shop run?}
Rohan: On App Service. Azure looks after the machines. We only bring the code. {sign ☁️ App Service}
Kavita: And in the festival sale? Is it big enough? {look kavita}
- Rohan has no number. {dark}
@bars Requests in one second | We can carry = 4000 = 4,000 | +The sale = 6000 = 6,000
- One copy carries 400 requests a second. The Standard plan allows 10 copies. {hot 1}
- But the sale brings 6,000. The sale has just failed. {show 2} {shake 1}
@stall
j: Then we need something really big. Kubernetes!
p: Two more guests come. Do I build a second stall? {table 🪑🪑}
r: And Kubernetes needs a team that runs it. {sign 👷 Who runs it?}
@decide 6,000 requests a second, no night shift | 🛒
- Now you. What do you choose for this one shop?
A Move to Kubernetes = It could carry the sale. But who repairs it at night? B is better: a bigger plan.
B* Take a bigger App Service plan = Good choice! Premium goes up to 30 copies. And nobody has to learn a new system.
C Stay with ten copies = Then customers wait in the best 20 minutes of the year. B is better: a bigger plan.
@place 🏢 Zone 1 | 🏢 Zone 2 | 🏢 Zone 3
- Now count with room. 24 copies, in three separate places. {sign 24 copies}
- One place fails. 16 copies stay, and the sale goes on. {no 3} {sign 16 copies stay}
@scene office | Rohan, candidate ; Kavita, interviewer
Kavita: Again. Why App Service, and why not Kubernetes?
Rohan: We need 24 copies, and Premium has room. A cluster needs a team. {sign 24 copies = Premium}
Rohan: The price? We pay for the plan at night, too. {sign 🌙 Empty shop, same price}
- That's an answer. {rule First the number, | then the service.}
@lesson 🪑 | Calculate before you choose. | Then say why not the other one. | Two chairs, not a new house!
r: Calculate first. Then you choose.
j: And say why you don't take the other one.
p: Two guests more? I bring two chairs. The house can wait! {hop thing}
- On the page, App Service meets four more rivals.
`);
