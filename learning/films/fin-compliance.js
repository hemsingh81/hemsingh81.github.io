LabFilm.kit("fin-compliance", `
# fin-compliance | 🏢 | Nobody answers. / So come in?
@title 🏢 🚶 ❓
- A visitor stands at the gate. The watchman calls the flat. Nobody answers. Does the visitor go in? {hop 2}
@stall
r: A letter came from our partner bank. Many customers were never fully checked. {sign ✉️ 12,000 not checked}
j: But how? We check everybody at the door!
r: We ask another company: is this person real? One day it didn't answer. {sign ⏳ No answer}
p: And no answer meant: come in? {table 🚪❓}
@map a 🙂 Customer > b 🏢 Our door > c 🔎 Checker ; b > +d 💰 Money
- Look. A new customer comes, and we ask the checker. {a>b hello} {b>c is it real?}
- The checker is slow. No answer comes back. {no c}
- Our program thought: nothing bad, so it's fine. {show d} {b>d come in} {sign No answer = good?}
- Nobody wrote that rule. The program had no word for: we don't know yet. {hot b} {sign We don't know yet}
@decide The checker doesn't answer | ⏳
- Now you. The checker is silent, and the customer is waiting. What do you do?
A Let the customer in = Some of them moved money, unchecked. B is better: unknown means wait.
B* Wait, and a person looks = Good choice! No money moves until somebody really knows.
C Send the customer away = Perhaps this person is honest. B is better: wait, and let a person look.
@place 1 | ✅ Checked | ❌ Refused | +⏳ Unknown
- Before, our program knew two answers. {hop 1} {hop 2}
- Now it knows a third one: unknown. {show 3} {bubble 3 Not yet!}
- And we write down why, for every decision. {rule Unknown is a real answer, | and it's never a yes.}
@compare ⏳ It costs | 🛡️ It protects
- Waiting costs something. Honest customers wait a little, and people have to look. {left A short wait} {left People who look}
- But the bank can see every decision, and unchecked money stays still. {right Every decision has a why} {right No unchecked money}
@lesson 🏢 | Check before money moves. | No answer is not a yes. | Nobody answers? Wait!
r: Check first, and then let the money move.
j: No answer isn't a yes. It has its own name: unknown.
p: Some customers wait longer now. They can wait at my stall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
