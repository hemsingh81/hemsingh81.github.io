LabFilm.kit("hc-privacy", `
# hc-privacy | 🍫 | The plants are wet. / The chocolate is gone
@title 🪴 🍫
- The neighbour has our key, to water the plants. The plants are happy. But where's the chocolate? {shake 2}
@stall
p: A man repairs the stove in my kitchen. Does he look under my bed? {table 🔧🛏️}
j: Of course not!
r: In one hospital, somebody did look. {sign 🛏️👀}
@scene home | Radha, patient
- Radha calls the clinic. {table ☎️}
Radha: Yesterday, my neighbour asked how my operation went.
Radha: I haven't told anybody about an operation. {look radha}
@scene office | Linda, privacy officer ; Shweta, security lead ; John, head of IT
John: Did somebody steal a password? {sign ❓ 14 days later}
Shweta: No. It was a real login, from a front desk. But there was no task for Radha. {sign 🪪 Real login, no task}
Linda: Only Radha? {look linda}
Shweta: No. Neighbours, a former teacher, a cousin. {num 18 | people in one year}
John: Nine years ago, a doctor couldn't open a record in an emergency. So we opened them all, for all staff. {look john}
@decide Night, and an emergency | 🚑
- Now you. A doctor needs a record. But the system sees no link to this patient. What should it do?
A Say no, that's the rule = The doctor must see the allergies now. B is better: care goes on.
B* Ask why, open, check later = Good choice! Care goes on, and a person reads the reason later.
C Open it, ask nothing = Then nobody can explain it later. B is better: one short question.
@bars The system had to ask: why? | First month = 1900 = 1,900 | +Third month = 240 = 240
- In the first month, it asks 1,900 times. Who can read so many reasons? {hot 1}
- It learned too late who lies on which ward. They repair that. {show 2} {hot 2}
- Now people need 20 hours a month to read them. And they do read them. {sign 👓 20 hours a month}
@scene desk | Lisa, patient representative ; Radha, patient
Radha: Who opened my record? {hop radha}
Lisa: Here's the list: which unit, when, and why. {table 📄}
Lisa: It took ten minutes, not fourteen days. {num 10 | minutes, not 14 days}
Radha: And if somebody has no reason? {look radha}
Lisa: Then we ask the manager, politely. {rule A login is not a reason. | Ask why, and read the answers.}
@lesson 🍫 | A login is not a reason. | Never block care, but ask why. | I counted the chocolate!
r: A login is not a reason.
j: Never block care. But ask why.
p: The key is for the plants, dear neighbour. And I counted the chocolate! {hop thing}
- On the page, 2,100 openings a day look strange. You find the 36 that matter.
`);
