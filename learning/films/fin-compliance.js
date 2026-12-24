LabFilm.kit("fin-compliance", `
# fin-compliance | 🏢 | Nobody answers. / So come in?
@title ✉️ ☕
- Rekha reads the subject line twice. Then she forgets her coffee. {hop 1}
@scene desk | Rekha, head of compliance ; Rajesh, CEO
- Monday, nine o'clock. The bank has checked us. {table ✉️☕}
Rekha: High. High. And high again. {sign 🔴 High, high, high}
Rajesh: What does it say?
Rekha: 12,000 customers. We never finished checking who they are. {num 12000 | never fully checked}
Rajesh: But they can't move any money yet. Can they?
- Rekha doesn't answer. 1,900 of them already have. {dark}
@stall
j: But they check everybody at the door!
p: Our watchman calls the flat. Nobody answers. Does the visitor go in? {table 🏢📞}
@map a 🙂 Customer > b 🚪 Our door > c 🔎 Checker ; b > +d 👛 Money
- Another company checks each person for us. One day, it's silent. {b>c is it real?} {no c}
- No bad news, says our program. So come in! {show d} {b>d come in}
- Nobody wrote that rule. The program had no word for: we don't know. {hot b} {sign ❓ We don't know yet}
@decide The checker is silent | ⏳
- Now you. The checker doesn't answer, and the customer is waiting. What do you do?
A Let the customer in = Then money moves, and nobody knows whose it is. B is better: wait, and a person looks.
B* Wait, and a person looks = Good choice! No money moves until somebody really knows.
C Send the customer away = But perhaps this person is honest. B is better: wait, and a person looks.
@place 2 | ✅ Yes | ❌ No | +❓ Not yet
- Our program knew two answers. {hop 1} {hop 2}
- Now it knows a third one. {show 3} {bubble 3 Not yet!}
- Then a person looks, decides, and writes down why. {hot 3}
@scene desk | Rekha, head of compliance ; Rajesh, CEO
- Another morning. The checker is silent again. {sign ⏳ Waiting for a person}
Rajesh: Honest people have to wait now? They won't like it. {look rajesh}
Rekha: No. But when the bank asks why, I've got an answer. {rule No answer | is not a yes.}
@lesson 🏢 | Check before money moves. | No answer is not a yes. | Nobody answers? Wait!
r: Check first. Then let the money move.
p: Our visitor waits downstairs now. He's my best customer! {hop thing}
- The letter had five findings. On the page, you work on the other four.
`);
