LabFilm.kit("de-adf-orchestration", `
# de-adf-orchestration | 🚨 | The smoke alarm / under the pillow
@title 🚨 🛏️
- The alarm was too loud at night. So somebody put it under a pillow. {hop 1}
@stall
r: The screen said: 1,400 coffee machines. In the warehouse, there were 300. {sign ☕ Screen 1,400, warehouse 300}
j: So the screen was full of red lights?
r: No. All 500 jobs were green. {sign 🟢 500 jobs, all green}
p: Did your alarm see the smoke, and only write it in a notebook? {table 🚨📓}
@map a 🎬 Data Factory > b 🚚 Copy > c 📊 Report ; b > +d 📓 Error list
- Azure Data Factory starts jobs in the right order. Other machines copy the data. {a>b start}
- One night, 19 copies failed. {no b} {cut b>c}
- Each job wrote its error in a list. That worked, so the job said: success. {show d} {b>d error}
- The report showed old numbers, and nobody was told. {sign 😴 Nobody was told}
@decide A copy fails at night | 🚚
- Now you. The copy failed, and the error is in the list. What does the job say?
A Success, the error is saved = Nobody reads that list at night. C is better: say that it failed.
B Nothing, just try tomorrow = Then the shops work with old numbers all day. C is better: say that it failed.
C* It failed = Good choice! Now the alarm can ring, and a person can help.
@map a 🚚 Copy > b 📓 Error list > c ❌ Fail > d 🔔 Alarm
- So first, write the error down. {a>b error}
- Then fail on purpose. Now the alarm rings for the owner. {b>c fail} {c>d ring} {hot d}
- And check how old the data is. Too old? Ring again. {sign ⏰ How old is the data?}
@compare 🔔 It helps | 🧾 It costs
- The team hears it before the shops do. {left You hear it early} {left Trust in green}
- But somebody must get up at night. So each alarm needs an owner. {right Someone must get up} {right Each needs an owner}
- And writing isn't repairing. {rule A failure in a list | is still a failure.}
@lesson 🚨 | Write the error down. | Then say that it failed. | Take the pillow away
r: Write the error down, and then say that it failed.
j: And check that the data is fresh, even when all is green.
p: Take the pillow away! An alarm that only writes is a diary. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
