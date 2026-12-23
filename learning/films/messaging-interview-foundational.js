LabFilm.kit("messaging-interview-foundational", `
# messaging-interview-foundational | ✍️ | Sign first, / parcel later?
@title 📦 ✍️
- The postman says: sign here, the parcel comes later. Would you sign? {hop 2}
@stall
r: This is a favourite interview question. When does a worker say: I got it, I'm done? {sign When do you say done?}
j: At once! Then the queue is empty fast.
p: The boy says done, and then he drops the plates. {table 🍽️💥}
r: That's the whole question. {sign Before or after the work?}
@map b 📬 Broker > w 👷 Worker > r 🔔 Reminder
- A broker keeps the messages. It gives one to the worker. {b>w message}
- The worker says done at once. The broker deletes the message. {w>b done} {still b}
- Then the worker crashes. The reminder never goes out. {no w} {sign The message is lost}
@map b 📬 Broker > w 👷 Worker > r 🔔 Reminder
- Now the other way. The worker does the work first. {b>w message} {w>r send} 
- Then he crashes, before he can say done. {no w} {sign Nobody said done}
- So the broker sends the message again. Nothing is lost, but it comes twice. {b>w again} {num 2 | times, but not lost}
@decide A payment message arrives | ✍️
- Now you. The message says: take the money for this order. When do you say done?
A Before the work = After a crash, the message is gone. Nobody pays. C is better: after the work, with a check.
B Never = Then it comes again and again. C is better: say it after the work, with a check.
C* After it, and check for repeats = Good choice! Nothing gets lost, and the check stops a second payment.
@place | 🔢 Read number | +📝 On the list? | +✅ Work, then done
- How does the check work? Each message has a number that never changes. {hot 1}
- The worker looks at his list. Is it there already? Then he only says done. {show 2}
- If not, he does the work, and writes the number down. {show 3}
- The price is that list. But a lost order costs more. {rule First the work, | then say done.}
@lesson ✍️ | Say done after the work. | Then expect some messages twice. | Parcel first, then sign
r: Say done after the work, never before.
j: Then a message can come twice, so I check the number.
p: And I sign when I hold the parcel! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
