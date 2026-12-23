LabFilm.kit("k8s-gitops", `
# k8s-gitops | 🪑 | The chairs / that walk back
@title 🪑 🌙
- In the evening you move a chair. In the morning it's back in its old place. Magic? {hop 1}
@stall
r: In a big sale, Indira changed a waiting time by hand, from 3 to 8 seconds. {sign ⏱️ 3 → 8 seconds}
r: It helped. But on Tuesday it was 3 again, and payments failed. {sign ⏱️ 3 seconds again!}
j: Somebody changed it back? Who?
p: In our school, the caretaker has a drawing. Each night he puts the chairs back. {table 🪑📐}
@map g 📐 Git > p 🏭 Pipeline > c ☸️ Cluster
- The drawing is Git, the place where we keep our files. It still said 3. {hot g}
- The next release carried the 3 into the cluster. {g>p 3} {p>c 3}
- No message told anybody. Her good fix was gone. {no c} {sign Nobody was told}
@map h 🙋 You > g 📐 Git > a 🤖 Agent > c ☸️ Cluster
- So we make one rule. People change only Git. {h>g 8}
- An agent, a small helper program in the cluster, reads Git all the time. {g>a 8}
- It makes the cluster the same as the drawing, every few minutes. {a>c 8} {ok c}
- This way of working is called GitOps. {sign GitOps}
@decide A new version is bad. Customers are waiting | 😟
- Now you. The agent follows Git. How do you go back to the old version?
A Change the cluster by hand = Minutes later, the agent brings the bad version back. C is better: undo it in Git.
B Switch the agent off = Then nobody keeps order, and somebody forgets it. C is better: undo it in Git.
C* Undo the change in Git = Good choice! The agent brings the old version back. And everybody can see why.
@compare 👍 You get | 🧾 You pay
- Now you always know what's running, and who changed it. {left You know what runs}
- And the build system needs no keys to the cluster. {left Fewer keys outside}
- But Git is now as precious as the shop itself. Protect it. {right Protect Git well}
- And quick fixes by hand don't stay. {right No fixes by hand} {rule Change the drawing, | not the room.}
@lesson 🪑 | Git holds the plan. | An agent keeps the cluster the same. | To go back, undo it in Git
r: Git holds the plan for the cluster.
j: And the agent repairs every difference.
p: So don't fight with the chairs. Change the caretaker's drawing! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
