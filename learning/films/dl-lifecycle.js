LabFilm.kit("dl-lifecycle", `
# dl-lifecycle | 🐫 | A birthday camel! / Who feeds it at four?
@title 🎁 🐫
- What a big birthday present! It eats at four in the morning. Who gets up? {hop 2}
@scene office | John, client ; Arjun, architect ; Suresh, operations
- Eleven days before the start. The new reports are built, and all tests are green. {sign ✅ 11 days to go}
Suresh: One question. It's 4:30 in the morning, and the data is late. Who gets the call? {look suresh}
Arjun: Your team, I thought!
Suresh: My team has no access. And I heard the date today. {sign 🔑❌ No access}
John: Wait. I told my managers that you do it! {look john}
- Nobody says a word. {dark}
@stall
p: My brother bought a camel for his son. Nobody asked who gets up! {table 🎁🐫}
r: We finished the build. But we didn't finish the project.
@decide Ten days to go | 📅
- Now you. The reports are right, but nobody can look after them. What do you tell John?
A* Start one week later = Good choice! We pay for the week. The old reports keep running, so John loses nothing.
B Start now, and help somehow = Two tired people, and no guide. A is better: one week more.
C Nothing, and hope = Then John hears it at 4:30. A is better: say it now.
@map a 👷 Project > b 📖 Runbook > c 🎧 Operations
- The project team writes a runbook. It says what to do when something breaks. {a>b 9 cases} {hot b}
- First, operations only watches. Later they work, and the project team watches. {b>c practise} {ok c}
@time 2:30 📭 No file | +4:10 📞 Call | +5:48 📊 Ready | +6:00 ⏰ Deadline
- Morning 12. It's 2:30, and the file isn't there. {hot 1}
- Operations opens the runbook, case two. At 4:10, John's team knows it. {show 2} {cool 1} {hot 2}
- At 5:48, the reports are ready. 12 minutes early! {show 3 4} {ok 3}
- And the project team? It only watched. {rule Ask in the first week: | who runs it when we're gone?}
@lesson 🐫 | Ask early who runs it. | Leave with proof, not with a date. | First the stable, then the camel
r: Ask in the first week who runs it after you.
j: And leave when you have proof, not because the date has come.
p: Now my brother gets up at four. The camel is very happy! {hop thing}
- On the page, John signs the last sheet. Two points on it are still open.
`);
