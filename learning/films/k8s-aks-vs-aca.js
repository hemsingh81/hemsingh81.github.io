LabFilm.kit("k8s-aks-vs-aca", `
# k8s-aks-vs-aca | 🍳 | A hotel kitchen / for one omelette
@title 🍳 🏨
- You want one omelette. Do you need a hotel kitchen? Some teams get one, and wait for it. {hop 2}
@stall
r: Malini's team had eight weeks to build a points service. {sign 8 weeks to launch}
r: They waited eleven days, only to get a space on the cluster. {sign 11 days of waiting}
j: So Kubernetes is too slow. We should drop it!
p: When I want one omelette, I don't rent a hotel kitchen. {table 🍳🥚}
@compare 🍳 Container Apps | 🏨 AKS
- Azure has two ways to run containers. Both are Kubernetes inside. {hot left} {hot right}
- In Container Apps, Microsoft runs it and hides most controls. {left Microsoft looks after it}
- In AKS you see everything, and you look after it. {right You see everything} {right You look after it}
- So ask: how much do you need to see? {sign How much do you need to see?}
@map p ✈️ Partner > a 📦 Points app
- The small one can sleep. At night, the points app shrinks to zero. {sign 😴 Zero copies at night}
- Then a partner calls. The first call must wait until the app wakes up. {p>a points} {hot a}
- That is the price of sleeping. {sign ⏳ The first call waits}
@decide A new team: small web services, quiet nights | 🧑‍💻
- Now you. The team has small services and no Kubernetes skills. Where do they start?
A AKS, to be ready = They'd care for a big kitchen that they don't use. B is better: start simple.
B* Container Apps = Good choice! It covers all their needs. They can move later, if a real need appears.
C Let the team vote = Taste changes with every new person. B is better: let the needs decide.
@place | 📜 Written need | 🚚 Move to AKS | 🤝 Same basics
- When do you move up? When a hard need is written down. {hot 1}
- Special storage is one, or control of the machines. Then AKS is right. {ok 2}
- Both can live together, if they share network, identity and monitoring. {ok 3}
- Without that, every problem gets harder. {rule Start simple, | move for a written reason.}
@lesson 🍳 | Both are Kubernetes. | Start with the simple one. | Move for a written need
r: Both are Kubernetes. The question is who looks after it.
j: So start simple, and move when a hard need is written down.
p: And for one omelette, my small pan is enough! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
