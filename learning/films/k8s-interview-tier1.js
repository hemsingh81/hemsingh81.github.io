LabFilm.kit("k8s-interview-tier1", `
# k8s-interview-tier1 | 🚦 | Restarting the car / at a red light
@title 🚗 🚦
- The light is red. So the driver starts his engine again. And again. {shake 1}
@scene desk | Ritu, platform lead ; Neha, candidate
Ritu: Our shop app doesn't answer. What do you do? {table 📱📋}
Neha: I restart it!
- That took one second. Ritu writes something down. {look ritu}
Ritu: And if only the database is away, for 20 seconds? {sign 🗄️ Away for 20 seconds}
Neha: Then I restart... hm. Why? {look neha}
@map k 🩺 Checker > a 🛒 Shop app > d 🗄️ Database
- It really happened. A checker asks each app: are you stuck? {k>a stuck?}
- And each app asked the database first. {a>d and you?}
- The database was away. So every app said: yes, I'm stuck. {no d} {a>k yes!}
- They were fine. And they were all restarted. {no a} {shake a}
@bars How long was it away? | Database = 2 = 20 seconds | +Shop = 137 = 23 min
- The database was back after 20 seconds. {hot 1}
- The shop was back after 23 minutes. {show 2} {hot 2}
@stall
p: The light is red. Is the engine broken? {table 🚗🚦}
j: No! The engine is fine.
p: Then leave it alone, and wait.
@decide The checker may restart the app | 🩺
- Now you. It asks: are you stuck? What should it look at?
A The app and the database = Then a short trouble there restarts everything here. B is better: only the app itself.
B* Only the app itself = Good choice! A restart can repair a stuck app. It can't repair a database.
C Nothing at all = A crashed app starts again anyway. But a stuck one stays stuck. B is better: only the app itself.
@scene desk | Ritu, platform lead ; Neha, candidate
Ritu: So, again. The app doesn't answer. {table 📱📋}
- Neha says nothing for three seconds. {look neha}
Neha: Can a restart repair it? If not, it only waits, without customers. {rule Restart only | what a restart can repair.}
@lesson 🚦 | Not ready? It waits. | Stuck? It's restarted. | The engine was fine
r: An app that isn't ready gets no customers for a while. That's all.
j: And only a stuck app is restarted.
p: At a red light, I look out of the window. The engine likes it! {hop thing}
- On the page, sixteen fast questions wait for a slow answer.
`);
