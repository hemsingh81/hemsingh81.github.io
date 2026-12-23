LabFilm.kit("net-azure-devops", `
# net-azure-devops | 💯 | My own exam, / my own marks
@title 📝 💯
- A pupil writes an exam. Then he marks it himself. Full marks, every time! {hop 2}
@stall
r: At ParcelPath, no changes were allowed before the busy weeks. It was called the freeze. {sign ❄️ Freeze!}
r: Then, at 16:40, a change went to production. Nobody was asked. {sign 16:40 a change went live}
j: But there was a rule!
r: Yes, in a calendar invite. A calendar can't stop anything. {sign 📅 The rule was only a note}
p: In my school, the teacher kept the red pen. Never the pupil. {table 📝🖍️}
@map a 🧑‍💻 Developer > b 📜 Pipeline > c 🚧 Gate > d 🏭 Production
- A pipeline is a list of steps that brings code to production. {a>b code}
- The steps live in Git, and people review them like code. {hot b} {sign Steps: in Git}
- But the gate stands at production. Only the owners of production can change it. {cool b} {hot c} {sign Gate: with the owners}
@decide Where does the approval live? | 🚧
- Now you. You want an approval before production. Where do you put it?
A In the pipeline file = Whoever edits the file can take it out. B is better: put it on production itself.
B* On production itself = Good choice! Editing the pipeline doesn't touch the gate.
C In a friendly message = A message can't stop a run. B is better: put it on production itself.
@map a 📜 Pipeline > b ❄️ Freeze check > c 🏭 Production ; b > +d 🚑 Emergency
- Now the freeze is a real check. It says no, and the run stops. {a>b may I?} {no b}
- For an urgent fix there's an emergency path. It's written down each time. {show d} {b>d recorded}
@compare 🚧 It helps | 🧾 It costs
- Everybody uses one road, and the rules hold. {left One road for all} {left Rules that hold}
- The price: moving old pipelines is work. So they did it after the busy weeks. {right Moving takes time} {right Not before the rush}
- Put the gate where the pipeline can't change it. {rule Put the gate where | the pipeline can't change it.}
@lesson 💯 | Steps in Git. | Gates with the owners. | Who holds the red pen?
r: Keep the steps in Git, where all can read them.
j: And keep the gate with the owners of production.
p: I marked my own exam once. I was the best in the class! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
