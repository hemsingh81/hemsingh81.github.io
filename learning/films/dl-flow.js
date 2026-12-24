LabFilm.kit("dl-flow", `
# dl-flow | 🛵 | Eighteen scooters, / and not one can leave
@title 🛵 🔧
- A repair shop takes every scooter. Now the floor is full, and not one can leave! {shake 1}
@scene office | John, client ; Mohan, project manager
John: Four weeks ago, our new portal was 80% done. And today? {sign 📞 John calls}
Mohan: 80%. But everybody is very busy! {sign 80%, and still 80%}
John: I can see that. I asked what is finished. {look john}
@time 10:00 💻 Portal | +11:00 🆘 Help! | +14:00 📊 A wish | +17:00 💻 Portal
- One day of Anjali, a developer. At ten, the portal. {hot 1}
- At eleven, a report is slow. At two, somebody wants a new column. Urgent! {show 2 3} {shake 3}
- At five, the portal again. And Anjali has to read the code from the start. {show 4} {hot 4}
@scene office | Suresh, operations ; Arjun, architect
Suresh: Every request says urgent. So I help the one who called last. {sign 📞📞📞 Urgent!}
Arjun: We don't have a lazy team. We have 18 open doors. {num 18 | things open, 6 people}
- And each open door makes all the others wait. {look arjun}
@decide The phone rings: urgent! | 📞
- Now you. The next caller says: urgent! What do you do?
A Help the loudest first = Tomorrow, somebody else is louder. B is better: ask what happens.
B* Ask what happens if it waits = Good choice! If a client can't work, it goes first. If not, it waits in line.
C Quickly start with it, too = Then one more door is open. B is better: ask what happens.
@compare 🆘 Support | 💻 Portal
- The new rule: only 8 things may be open. Support gets three places. {left 3 places}
- The portal gets four, and support can't take them. {right 4 places} {sign And 1 place to tidy up}
@bars Time for one thing | Before = 3 = 3 weeks | +Six weeks later = 1 = 1 week
- Before, one thing took three weeks. {hot 1}
- Now it takes one week. With the same six people! {show 2} {cool 1} {hot 2}
- But every day, somebody must say: not yet. {rule First finish one thing. | Then start the next.}
@lesson 🛵 | Urgent needs a rule. | Finish before you start. | One goes out, then one comes in
r: Urgent needs a rule, not a loud voice.
j: And finish one thing before you start the next.
p: One scooter goes out, then one comes in. And I can see the floor again! {hop thing}
- On the page, Mohan gives John a new date. And this time, John believes it.
`);
