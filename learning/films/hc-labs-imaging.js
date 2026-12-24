LabFilm.kit("hc-labs-imaging", `
# hc-labs-imaging | 🐹 | I thought you / had the hamster!
@title 🐹 🏫
- School holidays! The whole class got the note: please look after the hamster. So who has it? {hop 1}
@map a 🔬 Laboratory > b 🗄️ Records > c 📥 Mailbox 14
- Twelve past seven. A laboratory sends a critical result. One second later: a green tick. {a>b 07:12} {ok b}
- The doctor who ordered it has gone home. So it moves on, to a shared mailbox. {b>c critical}
- And there it lies. {hot c} {sign ⏳ Nobody comes}
@scene ward | Emma, head nurse ; Geeta, patient
- A quarter past twelve. Emma only wants to print some labels. {table 🏷️}
Emma: A red number. From seven this morning? {sign 🔴 07:12}
- Geeta gets help in minutes, and feels well the next day. {sign 💐 Geeta is well}
@scene office | Dr Sarah, medical information ; James, head of laboratory IT ; David, head of integration
David: Our message arrived. No errors! {sign ✅ Green tick}
James: Yes, in mailbox 14. Somebody made it four years ago. {sign 📥 Mailbox 14}
Dr Sarah: And who reads it? {look sarah}
James: It has no members. {num 0 | members}
- Five hours. Every machine did its job, and not one person knew. {dark}
@decide A new critical result | 🔬
- Now you. The doctor who ordered the test has gone home. Who gets the message first?
A The doctor who ordered it = That doctor is asleep now. C is better: ask where the patient is.
B Everybody in the hospital = Then each one thinks: somebody else has it. C is better: one person on duty.
C* The nurse on the patient's ward = Good choice! That nurse is on duty now, and near the patient.
@stall
p: I call: tea is ready! But did anybody take the cup? {table 📣☕}
r: Right. So a person must now press a button: I take it. {sign 🙋 I take it}
@time 07:12 🔬 Result | +07:22 🩺 Doctor | +07:24 🙋 I take it!
- They play that morning again, as a test. The nurse gets the message, but is busy. {hot 1}
- No answer in ten minutes? Then the doctor on duty gets it too. {show 2} {1>2 10 min}
- I take it! 12 minutes, not five hours. {show 3} {ok 3}
- Only now, somebody really has it. {rule Delivered is not read. | Somebody must say: I take it.}
@lesson 🐹 | Delivered is not read. | Ask where the patient is now. | I have the hamster!
r: Delivered is not read.
j: So ask where the patient is now, and who is on duty there.
p: I have the hamster! See? That's the message we need. {hop thing}
- On the page, somebody asks: and what if the Wi-Fi is down?
`);
