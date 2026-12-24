LabFilm.kit("dl-distributed", `
# dl-distributed | 🏃 | Four fast runners, / and a dropped stick
@title 🏃 🏃 🏃 🏃
- Four fast runners. But the stick falls down, right between two of them! {hop 2 3}
@scene office | Amit, senior developer ; Robert, head of completions
- Monday. 140 certificates for the gas plant are missing. {num 140 | are missing}
- Five companies are in the call. Our part works, says the first one. {sign 🟢 Our part works}
Amit: Our part works, too. The app has sent all 140. {sign 🟢🟢 Our part works, too}
Robert: So everything works. And I have nothing! {look robert}
@scene office | Arjun, architect
- Arjun takes one certificate, and follows it by hand. For four hours. {table 📄🔎}
Arjun: Here! Before, the number was 0417. Now it's only 417. {sign 0417 is now 417}
- One little zero is gone. {look arjun}
@map a 🗄️ Database > b 📱 App > c 📚 Archive
- An update took the zero away. The app didn't check it. {a>b 417} {hot b}
- The archive doesn't know 417. So it goes into a folder that nobody reads. {b>c 417} {no c}
@scene office night | Linda, contracts ; Robert, head of completions
Linda: Five contracts. And who looks after the path between them? {table 📄📄📄📄📄}
- They look at each other. Nobody! {dark}
Robert: Then we give it to one person. Arjun, from tomorrow. {dark off} {sign ✍️ One owner for the path}
@decide The next call with everybody | 📞
- Now you. On Tuesday, all five companies are on the line again. How do you begin?
A Ask who made the mistake = Then everybody defends their own part. C is better: show the certificate.
B Ask everybody to test again = All parts pass again, and nothing arrives. C is better: show the certificate.
C* Show the one certificate = Good choice! All see the same number, and nobody has to argue.
@time Tuesday 🔍 30 minutes | +Wednesday 📬 All 140 | +Each night 🌙 One test
- After 30 minutes, everybody knows what to do. {hot 1}
- On Wednesday at noon, all 140 are there. {show 2} {ok 2}
- And now, a test certificate runs the whole path every night. {show 3} {hot 3}
- It takes a third of Arjun's time. Nobody had planned that. {rule Every part has an owner. | The path needs one, too.}
@lesson 🏃 | Don't look for the guilty one. | Follow one piece all the way. | Somebody must watch the stick
r: Don't look for the guilty one. Follow one piece all the way.
j: And give the whole path one owner.
p: I can't run fast. But I can watch the stick! {hop thing}
- On the page, a one-page agreement protects the next little zero.
`);
