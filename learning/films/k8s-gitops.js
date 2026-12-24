LabFilm.kit("k8s-gitops", `
# k8s-gitops | 🪑 | The chairs / that walk back
@title 🪑 🌙 🪑
- In the evening, you move a chair. In the morning, it's back. Did you only dream it? {hop 3}
@scene desk | Kiran, on-call lead
- Tuesday, lunchtime. Some customers can't pay. {sign 💳 4% of payments fail}
- Kiran opens one setting. How long do we wait for a payment? {table 💻}
Kiran: Three seconds. But I changed this on Friday. To eight! {look kiran}
- She reads the line again. {sign ⏱️ 3 seconds}
Kiran: Didn't I? {dark}
@map p 📁 Files in Git > b 🏭 Release > c ☸️ Cluster
- She did. But by hand, in the running system. The files still said 3. {hot p}
- Today, somebody released something else. {p>b 3} {b>c 3}
- And the old 3 came along. No message, no alarm. {no c}
@scene office | Ritu, platform lead ; Amit, developer
Ritu: One small question. Does our system match our files?
- Amit looks at his shoes. {look amit}
- So they count. {num 41 | things didn't match}
@stall
p: In our school, the caretaker has a drawing. Each night, he puts the chairs back. {table 🪑📐}
r: Git is the drawing. And a helper in the cluster follows it, all the time. {sign That's GitOps}
j: Then I don't push the chair. I change the drawing!
@decide A new version is bad. Customers are waiting | 😟
- Now you. The helper follows Git. How do you get the old version back?
A Repair it by hand = Minutes later, the helper brings the bad version back. C is better: undo it in Git.
B Send the helper home = Then nobody keeps order, and it's easy to forget. C is better: undo it in Git.
C* Undo the change in Git = Good choice! The helper brings the old one back. And everybody sees why.
@scene desk night | Kiran, on-call lead
- The next sale. The waiting time must change again. {sign 🕢 19:20}
- Kiran changes the drawing. Somebody reads it and says yes. {table 💻📐}
- Three minutes later, it's live, with her name on it. {sign ✏️ Kiran: 8 seconds}
Kiran: I did change it. Look! {hop kiran}
- But guard the drawing well. It moves the whole shop. {rule Change the drawing, | not the room.}
@lesson 🪑 | Git holds the plan. | A helper keeps the order. | To go back, undo it in Git
r: Git holds the plan, and a helper keeps the order.
p: So don't fight with the chairs at night. Visit the caretaker! {hop thing}
- On the page, you find out what an undo in Git can't bring back.
`);
