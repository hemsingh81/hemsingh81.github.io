LabFilm.kit("de-adf-orchestration", `
# de-adf-orchestration | 🚨 | The smoke alarm / under the pillow
@title 🚨 🛏️
- The alarm was too loud at night. So now it lives under a pillow. {hop 1}
@place 🟢 500 jobs | +🖥️ Screen: 1,400 | +📦 Really: 300
- Monday morning. 500 jobs ran, and 500 ticks are green. {hop 1}
- The screen says: 1,400 coffee machines in the warehouse. {show 2}
- A manager counts them. 300! {show 3} {shake 3}
@scene desk | Anita, head of BI ; Arjun, data architect
Anita: Every light is green. Which one was supposed to be red? {sign 🟢 All green}
Arjun: 19 of them. At 2:14, 19 copies failed. {sign 🔴 19 failed}
Anita: So the system knew it. And it told nobody? {look anita}
- Nobody says a word. {dark}
@map a 🚚 Copy > b 📓 Error list > c 🟢 Success
- The copy fails. The job writes the error in a list. {no a} {a>b error}
- And the writing works! So the job says: success. {b>c it worked} {hot c}
- Nobody reads that list at night. {sign 😴 Nobody reads it}
@decide A copy fails at night | 🚚
- Now you. The error is in the list. What should the job say?
A Success, it's written down = Then everybody sleeps, and the shops order wrong things. C is better: say that it failed.
B Nothing, just try tomorrow = Then the numbers are old all day. C is better: say that it failed.
C* It failed = Good choice! Now the alarm can ring, and a person can help.
@stall
p: Mine rang for every toast. So I put it under the pillow. {table 🚨🍞}
j: So it should ring less, and only for a real fire?
@scene home night | Rahul, data engineer
- Some weeks later, 2 in the morning. Rahul's phone rings. {alarm}
Rahul: One copy has failed. Good! {hop rahul}
- Good? Yes. Now he knows it five hours before the bosses open the page. {alarm off} {sign 🕑 5 hours left}
Rahul: One click, it runs again. And back to bed.
- It costs a bit of sleep. {rule Write the error down. | Then say that it failed.}
@lesson 🚨 | A failure in a list still fails. | Let it ring for one person. | Take the pillow away
r: Write the error down, and then say that it failed.
j: And look how old the data is, even when all is green.
p: No pillow now. It rang once this month, and the toast was really black! {hop thing}
- On the page, Tuesday is the opposite: 64 clocks ring at once, and the shops feel it.
`);
