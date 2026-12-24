LabFilm.kit("azs-integration", `
# azs-integration | 🔔 | The doorbell / and the parcel
@title 🔔 📦
- The bell rings. But who takes the parcel? {hop 1}
@scene home | Raju, customer ; Geeta, customer
Raju: I pressed "Pay". Nothing happens. {sign ⏳ Please wait}
Geeta: Then press it again. {hop geeta}
- So he presses it again. {sign 💳💳 Pay, pay}
Raju: Did I pay now? Or did I pay twice? {look raju}
@map a 🛒 Shop > b 🏭 Warehouse
- Behind the button, the shop calls the warehouse. And it waits. {a>b stock?}
- The warehouse is slow today. So the whole shop stands still. {no b} {shake a}
@time Fri 18:00 🔧 Closed | +Sat 18:00 🔕 Bell stops | +Mon 09:00 🏭 Open again
- And at the weekend, some orders only rang a bell. The warehouse was closed. {hot 1}
- After 24 hours, the bell stops ringing. {show 2}
- On Monday, the door opens. And nobody rings. {show 3}
- 41 orders are gone, without a trace. {num 41 | lost orders}
@stall
p: If I'm not at home, who keeps my parcel? The bell? {table 🔔📦}
@decide The job: ship this order | 📦
- Now you. The warehouse must ship an order. Who carries this job?
A Event Grid, the doorbell = It tells the news, and tries for a while. C is better: a job must wait safely.
B Event Hubs, the fast belt = It's for millions of small facts, like clicks. C is better: each order needs somebody.
C* Service Bus, the waiting place = Good choice! It keeps the order until the warehouse has done it.
@map a 🛒 Shop > b 📮 Service Bus > c 🏭 Warehouse ; b > +d 🚨 Side place
- Now the shop hands over the order, and goes on. {a>b order}
- The warehouse takes it when it's ready. {b>c order}
- If an order fails every time, it goes to a side place. Somebody must look there. {show d} {b>d}
- That's the whole trick. {rule News needs a bell. | A job needs a place to wait.}
@scene home | Raju, customer ; Geeta, customer
Raju: Oh no. I pressed it twice again! {sign 💳💳}
Geeta: One order, one payment. They know its number now. {sign 📦 Only one}
@lesson 🔔 | News needs only a bell. | A job needs a place to wait. | The bell carries no parcel
j: So first I ask: is it news, or is it a job?
p: Ring my bell. But give the parcel to a person! {hop thing}
- On the page, that shop has one bad day after another, Monday to Friday.
`);
