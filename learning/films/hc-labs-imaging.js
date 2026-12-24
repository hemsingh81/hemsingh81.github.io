LabFilm.kit("hc-labs-imaging", `
# hc-labs-imaging | 🐹 | I thought you / had the hamster!
@title 🐹 🏫
- School holidays! The whole class got the note: please look after the hamster. So who has it? {hop 1}
@stall
r: One blood result was critical. It waited five hours before anybody saw it. {sign Critical, and 5 hours unread}
j: Then the message was lost!
r: No. It arrived in one second. The laboratory had a green tick. {sign ✅ Delivered in 1 second}
p: I call: tea is ready! But did anybody take the cup? {table 📣☕}
@map a 🔬 Laboratory > b 🗄️ Records > c 📥 Mailbox ; b > +d 🛏️ Ward
- A night doctor ordered the test. At seven, that doctor went home. {a>b 07:12} {hot b}
- So a rule sent the result to a shared mailbox. Nobody was a member of it. {b>c critical} {no c}
- On the ward, nurse Emma found it by chance. The patient, Geeta, got help and is well. {show d} {ok d}
@place 📨 Arrived | 🗄️ Stored | 🙋 I take it
- Received can mean three things. The message arrived. Or the record stored it. {hot 1} {hot 2}
- Or a person says: I take it. Only this closes the case. {ok 3} {bubble 3 I take it!}
@decide A new critical result | 🔬
- Now you. The doctor who ordered the test has gone home. Who gets the message first?
A The doctor who ordered it = That doctor is asleep now. C is better: ask where the patient is.
B Everybody in the hospital = Then each one thinks: somebody else has it. C is better: one person on duty.
C* The nurse on the patient's ward = Good choice! That nurse is on duty now, and near the patient.
@compare 🙋 A name | 🧾 It costs
- If nobody answers in 10 minutes, the doctor on duty gets it too. {left A person takes it} {left 10 minutes, then the next}
- That needs a duty plan, and a normal phone if the Wi-Fi is down. {right A duty plan} {right A phone without Wi-Fi}
- And it only works for critical results. Too many messages, and nobody looks. {rule Delivered is not read. | Somebody must say: I take it.}
@lesson 🐹 | Delivered is not read. | Ask where the patient is now. | I have the hamster!
r: Delivered is not read.
j: So ask where the patient is now, and who is on duty there.
p: I have the hamster! See? That's the message we need. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
