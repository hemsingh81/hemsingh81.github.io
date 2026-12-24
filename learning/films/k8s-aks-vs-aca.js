LabFilm.kit("k8s-aks-vs-aca", `
# k8s-aks-vs-aca | 🍳 | A hotel kitchen / for one omelette
@title 🍳 🥚 🏨
- You want one omelette. How long do you wait for a hotel kitchen? {hop 3}
@scene office | Divya, loyalty lead ; Vikram, CTO
Divya: We have eight weeks to launch. And my team is waiting.
Vikram: Since this morning? {look vikram}
Divya: For eleven days. For a name. {num 11 | days for a name}
- The name of a small place in the big cluster, where they may start. {clear}
Divya: On Friday, we tried the simple service. One afternoon, and it all ran. {look divya}
@stall
j: So the big one is bad. Throw it out!
p: No, no! For one omelette, I take my pan. For a wedding, I want the hotel. {table 🍳🏨}
@scene office | Ritu, platform lead ; Vikram, CTO
- Ritu leads the team behind the queue. Four people. {sign 🎫 Thirty-four open tickets}
Ritu: Ten steps for each new team. And every step protects somebody. {look ritu}
Vikram: So nobody's wrong. Then tell me who needs what.
@compare 🍳 Container Apps | 🏨 AKS
- Both are Kubernetes inside. Here, Microsoft runs the kitchen. {left Microsoft runs it}
- It can sleep at night. But the first caller waits. {left Sleeps at night} {left First caller waits}
- There, you may touch everything. And you repair it, too. {right You control it all} {right You repair it all}
@decide Points: small, quiet nights. Shop: big, busy all day | 🧭
- Now you. Two kinds of work, and two kitchens. Who goes where?
A All to AKS = Divya's team must first learn for six weeks. B is better: each one where it fits.
B* Each one where it fits = Good choice! The points go to Container Apps. The big shop stays on AKS.
C All to Container Apps = The shop's search needs its own disks, and there are none. B is better: each one where it fits.
@scene office | Kiran, on-call lead ; Ritu, platform lead
Kiran: Two kitchens? At 3 a.m., I want one place to look. {look kiran}
- So they share the network, the keys and the logs. {table 🌐🔑📊}
Ritu: And the next team gets a template. Not a queue. {hop ritu}
- And who wants to move, writes down why. {rule Start simple, | move for a written need.}
@lesson 🍳 | Ask what the work needs. | Start with the simple one. | A pan for one, a hotel for 200
r: Don't ask which one is better. Ask what the work needs.
p: And if 200 guests want omelettes, I'll call the hotel! {hop thing}
- On the page, twelve questions show you where your own work belongs.
`);
