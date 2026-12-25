LabFilm.kit("why-container-apps", `
# why-container-apps | ✈️ | My own plane! Hooray! / The pilot is on holiday
@title ✈️ 🏖️
- You buy your own plane. Wonderful! But the pilot is on the beach. {hop 1} {hop 2}
@scene office | Rohan, developer ; Ritu, platform engineer
- The shop now has eleven small programs, each in its own container. {table 📦📦📦}
Rohan: So we need Kubernetes. Everybody has it! {hop rohan}
Ritu: Who's everybody?
Rohan: The blogs. {shake rohan}
Ritu: And who looks after it? We're two, with holidays in the same week. {sign 🏖️🏖️ Same week}
- Nobody says a word. {dark}
@stall
r: Kubernetes runs containers on many machines. But it needs care all year.
p: Why buy a plane? Where do you want to go? {table 🎫🗺️}
@place 📈 Grow alone | 📬 Follow queue | 🐤 10% first | 🔒 Stay private
- Good question. So they write down the needs. Each program grows alone. {hot 1}
- Workers follow a queue. A new version meets 10% of the customers first. {hot 2} {hot 3}
- And they talk in private. Does the list say Kubernetes? No. {hot 4} {sign 📋 No Kubernetes here}
@decide Eleven programs, two engineers | 📦
- Now you. Where do the eleven containers live?
A* Container Apps = Good choice! It does all four things. And Azure looks after the machines.
B Kubernetes = You get every switch. But two people must care for it. A is better: Container Apps.
C App Service, all together = Fine for one web app. But here, each program must grow alone. A is better: Container Apps.
@time Quiet 💤 0 copies | +Rush 📬 30 copies | +Later 😴 0 again
- The stock worker has nothing to do. Zero copies, nothing to pay. {hot 1}
- 3,000 messages arrive, and 30 copies get up. {show 2} {hot 2}
- The queue is empty. Good night! {show 3} {hot 3}
@compare 🎫 Container Apps | ✈️ Kubernetes
- You lose something: the switches deep inside. {left No cluster work} {right Every switch}
- With 30 services and a team of your own, take the plane. {left Small team} {right Own team}
- But ask first. {rule First the need, | then the product.}
@lesson ✈️ | Write down what you need. | No Kubernetes on the list? Fine! | A ticket, and I'm there!
r: Write down what you need. Not what the blogs have.
j: No Kubernetes on the list? Then take the smaller answer.
p: I buy a ticket. And the pilot isn't my problem! {hop thing}
- On the page, you calculate the copies for a full queue.
`);
