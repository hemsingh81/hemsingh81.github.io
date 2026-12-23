LabFilm.kit("sre-kql", `
# sre-kql | 🍞 | The dark house / and the new toaster
@title 🏠 🍞
- The whole house is dark. Do you take every lamp apart? Or ask one good question? {hop 1}
@stall
r: A big ticket sale started at night. Suddenly, only 81% of the payments worked. {sign 🎫 Only 81% can pay}
j: Call everybody!
r: We did that in week one. Fifteen people guessed for 45 minutes. {sign 15 people, 45 minutes}
p: When my light goes out, I ask: the street, or only me? {table 💡🏘️}
r: Yes! Start wide, then go narrow.
@map a 🌍 How bad? > b 🏠 Where? > c 🔌 Which part? > d 🍞 What's new?
- The systems write notes all the time. With KQL, you ask those notes questions. {hot a}
- How bad is it, and where? In the payment page. {a>b payments} {hot b}
- What was it waiting for? For the fraud check, and that was waiting for its database. {b>c fraud check} {hot c}
- And what's new? A new version, from the evening before. That's the toaster! {c>d version 2.14.0} {no d}
@decide You know what's new | 🍞
- Now you. The new version is the likely cause. Payments are failing. What do you do?
A* Go back to the old version = Good choice! First the light, then the questions. After 25 minutes, all was well.
B Keep searching for details = Customers wait while you read. A is better: go back first, and read tomorrow.
C Restart everything = The same problem starts again. A is better: go back to the old one.
@place 📝 Kept note | 👥 Real requests
- But be careful when you count. To save money, only some notes are kept.
- So one kept note stands for several requests. Add those up. {hot 2} {bubble 1 I stand for many}
- Counting only the notes gives a number that's too small. {no 1} {sign Don't count the notes}
@compare 🔎 One by one | 🧾 It costs
- Three people can read the answer. Nobody guesses. {left Three people, not 15} {left No guessing}
- But you must write and save the questions before the bad night. {right Prepare the questions} {right Practise them}
- Go narrow step by step, and stop when you can act. {rule Go narrow, step by step. | Stop when you can act.}
@lesson 🍞 | How bad? Where? What's new? | Stop when you can act. | Pull out the toaster!
r: How bad, where, which part, and what's new?
j: And when I can act, I stop asking.
p: My light is back. But now I have to eat cold bread! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
