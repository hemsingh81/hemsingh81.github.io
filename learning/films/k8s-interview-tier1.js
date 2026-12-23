LabFilm.kit("k8s-interview-tier1", `
# k8s-interview-tier1 | 🚦 | Restarting the car / at a red light
@title 🚗 🚦
- The light is red. The driver starts his engine again, and again. Does it get green? {shake 1}
@stall
r: This is a favourite interview question. A shop's database was away for 20 seconds. {sign 🗄️ Away for 20 seconds}
r: Then every pod restarted, and the whole shop was down. {sign 💥 Everything restarted}
j: But a restart helps! It always helps my laptop.
p: The engine is fine. The light is red. Why start the car again? {table 🚗🚦}
@place | 🌅 Started? | 🚦 Ready? | 💓 Stuck?
- Kubernetes asks each program three questions. We call them probes. {hop 1}
- Startup: are you awake? Until then, the others wait. {hot 1}
- Readiness: can you take customers now? If not, it gets none for a while. {hot 2}
- Liveness: are you stuck? If yes, it's restarted. {hot 3} {sign 🔁 Stuck means restart}
@map k 🩺 Checker > a 🛒 Shop app > d 🗄️ Database
- In this shop, the stuck question went on to the database. {k>a stuck?} {a>d stuck?}
- The database was away. So the answer was wrong. {no d} {shake a}
- The checker restarted healthy apps, everywhere at the same time. {no a} {sign Healthy apps, restarted}
- Then they all ran to the database together. {a>d all of us!}
@decide What should the stuck question check? | 💓
- Now you, in the interview. What should liveness look at?
A The app and its database = Then a short trouble there restarts everything here. B is better: only the app itself.
B* Only the app itself = Good choice! A restart can repair a stuck app. It can't repair a database.
C Nothing at all = Then a stuck app stays stuck. B is better: ask only about the app itself.
@compare 🚦 Ready? | 💓 Stuck?
- So keep the two questions apart. A no to ready means: wait. {left No: no customers now}
- A no to stuck means: start again. {right No: restart}
- The price: somebody must think about each check, in each service. {hot left} {hot right}
- One copied mistake can stop the whole shop. {rule Restart only | what a restart can repair.}
@lesson 🚦 | Ready is about customers. | Stuck is about the app, nothing else. | A restart isn't medicine
r: Readiness decides about customers. Liveness decides about a restart.
j: So liveness never asks the database.
p: And at a red light, I just wait. The engine likes it too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
