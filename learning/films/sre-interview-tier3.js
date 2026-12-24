LabFilm.kit("sre-interview-tier3", `
# sre-interview-tier3 | 💐 | Roses or tulips? / Eleven people wait
@title 💐 📱
- A man buys flowers. Roses or tulips? He calls his wife. Behind him, eleven people wait. {shake 2}
@scene office night | Kiran, SRE lead ; Kavita, architect
Kiran: People can't get through the checkout. They wait and wait. {sign ⏳ Two seconds, and more}
Kavita: Is a machine too busy?
Kiran: No. They're all under 30 percent. {sign 🟢 All under 30 percent}
Kavita: Errors?
Kiran: Zero. {num 0 | errors}
- Every light is green. And the line gets longer. {dark}
@decide No errors, and everybody waits | 🚦
- Now you. The next five minutes are yours. What do you do first?
A* Ask where the time goes = Good choice! Follow one slow payment, step by step, until it stands still.
B Add more machines = Then more payments stand in the same line. A is better: ask where the time goes.
C Look for the busiest machine = None of them is busy. You look for a long time. A is better: ask where the time goes.
@bars One small step in the database | Fast one = 3 = 3 ms | +Slow one = 900 = 900 ms
- Kavita takes a fast payment. One small step needs 3 milliseconds. {hot 1}
- In a slow payment, the same step needs 900. {show 2} {hot 2}
- And the database did almost nothing in that time. {sign 😴 It wasn't working. It was waiting}
@stall
p: The flower seller isn't busy either. She stands there and looks at the man with the phone. {table 💐📱}
j: Then he must call first, and come to the counter after that!
r: That's what Kavita found. {sign 📱 A call at the counter}
@map d 💳 Next ones > b 🔒 The counter > a 💳 First one > c 📞 Fraud check
- One payment takes its place at the counter, and locks it. {a>b lock}
- Then it calls the fraud check, and waits for an answer. {a>c roses or tulips?}
- All the others want the same place. {d>b wait} {shake d}
@scene office night | Kiran, SRE lead ; Kavita, architect
Kavita: That call came with a new feature. Switch it off. {table 🔘}
Kiran: Off. And look, the line moves! {hop kiran}
Kavita: Tomorrow, we make the call first. Then we lock.
Kiran: And I want a number for waiting. We only measured who's busy. {rule Nobody is busy? | Look for the line.}
@lesson 💐 | Quiet machines can mean waiting. | Ask where the time goes. | Call first, then come in
r: A machine that waits looks like a machine that rests.
j: So I don't ask who's busy. I ask where the time goes.
p: And the man bought roses. She wanted tulips! {hop thing}
- On the page, you find this lock yourself, query by query, in five minutes.
`);
