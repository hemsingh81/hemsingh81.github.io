LabFilm.kit("why-story", `
# why-story | 🐕 | Why this dog? / He has four legs!
@title 🐕 ❓
- Why this dog? He has four legs, and a tail. {hop 1}
@scene office | Kavita, interviewer ; Rohan, junior
Kavita: We tell a customer: your order is on its way. Which service? {sign 📦 On its way}
Rohan: Service Bus! It's reliable. And it scales. {hop rohan}
Kavita: Event Grid is reliable too, and it scales. So why not that one? {look kavita}
- Rohan is silent. {look rohan}
@place 🚌 Service Bus | 📣 Event Grid | 🌊 Event Hubs
- Reliable? Yes. {ok 1}
- But that's true for this one. And for that one. {ok 2 3}
@stall
p: Four legs? Every dog has four legs! {table 🐕🐩🦮}
j: So a good reason fits only one of them.
@map a 🏠 Need > +b 🐕 Choice > +c 🧒 Why > +d 🦮 Why not > +e 🌳 Change
- First, the need: a small flat, and children. {hot a}
- Then the choice, and why: this dog is small, and he loves children. {show b c} {cool a} {hot c}
- Why not the big one? He guards better, but he needs more room. {show d} {cool c} {hot d}
- And when would I change? When I have a garden. {show e} {cool d} {hot e}
@decide Kavita asks: why not Kafka? | 🤔
- Now you. Kafka is a service that keeps old events. What do you say about it?
A Kafka is bad = That's a warning sign. It sounds as if you never compared. B is better: first its strength, then your need.
B* Strong, but not needed here = Good choice! It can read last week again, and nobody here needs that. That's fair, and it's a real reason.
C Everybody here knows Service Bus = That's a habit, not a reason. B is better: say what Kafka does well, then compare.
@scene office | Kavita, interviewer ; Rohan, junior
Kavita: Next one. Our riders send their position. Which service? {sign 🛵 Where are the riders?}
Rohan: How many riders, and how often? {look rohan}
Kavita: 9,000, every 5 seconds. And three teams read it. {sign 🛵 9,000 riders}
Rohan: That's 1,800 a second. Event Hubs. It keeps the stream for all three. {sign 🌊 1,800 a second}
Rohan: Service Bus is better for jobs. If each message is a job, I'd change. {sign ⚖️ Stream or job?}
- Now Kavita is silent. {rule Praise the other one. | Then say why not here.}
@lesson 🐕 | Ask for the numbers first. | Need, choice, why, why not, change | Four legs are not a reason
r: Ask for the numbers first. Then name a service.
j: Need, choice, why, why not the other one, and when I'd change.
p: And my dog? He chose me! {hop thing}
- On the page, 20 hard questions wait for you, one for each chapter.
`);
