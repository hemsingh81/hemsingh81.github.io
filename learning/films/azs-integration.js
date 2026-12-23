LabFilm.kit("azs-integration", `
# azs-integration | 🔔 | The doorbell / and the parcel
@title 🔔 📦
- The doorbell rings. But a doorbell can't carry your parcel. {hop 1}
@stall
r: At HorizonCloud, 41 orders disappeared. There was no record of them. {sign 📦 41 orders are gone}
r: The shop had sent each order as a short notice. The warehouse was closed for repairs. {sign 🔧 Warehouse closed}
j: Then the shop should just ring more often!
p: If I'm not at home, who keeps the parcel? The bell? {table 🔔📦}
@map a 🛒 Shop > b 🔔 Event Grid > c 🏭 Warehouse
- Event Grid is the doorbell. It tells others that something happened. {a>b order}
- It tried again and again. But the warehouse didn't answer. {no c} {b>c ring}
- After some time it stopped, and nobody had chosen a place for failed notices. {no b}
- So 41 orders were lost. {num 41 | lost orders}
@map a 🛒 Shop > b 📮 Service Bus > c 🏭 Warehouse ; b > +d 🚨 Failed
- An order isn't news. Someone must do it. So it needs a safe waiting place. {hot b}
- Service Bus keeps it until the warehouse is ready again. {a>b order} {b>c order}
- If an order fails many times, it goes to a side place, and someone must look there. {show d}
- Ask this before anything else. {rule Is it a job, | or is it news?}
@decide A customer has paid: charge and ship | 📦
- Now you. The shop must tell the warehouse to ship an order. It must not get lost. What do you use?
A* Service Bus, the waiting place = Good choice! Shipping is a job. It waits safely until the warehouse takes it.
B Event Grid, the doorbell = It only says that something happened. Nobody promises to act. A is better: a safe waiting place.
C Event Hubs, the fast stream = That's for huge numbers of tiny events, like clicks. A is better: each order must be done.
@compare ✅ You gain | 🧾 You pay
- Now the warehouse can be closed, and the orders wait. {left No lost orders}
- But the answer comes later, and failed messages need an owner. {right Answers come later} {right Failed ones need an owner}
@lesson 🔔 | A job needs a waiting place. | News needs only a bell. | The bell carries no parcel
r: A job needs a safe waiting place.
j: And for news, a bell is enough.
p: Ring my bell, yes. But give the parcel to a person! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
