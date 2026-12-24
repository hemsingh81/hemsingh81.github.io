LabFilm.kit("sre-interview-tier1", `
# sre-interview-tier1 | 🌶️ | All the chili / on one plate
@title 🌶️ 🍽️
- The cook puts all the chili on one plate. The others get none. On average, the food is perfect! {shake 1}
@scene desk | Kiran, SRE lead ; Neha, candidate
Kiran: How long do our customers wait when they pay? {sign ⏱️ How long do they wait?}
Neha: 120 milliseconds, on average. {num 120 | milliseconds, on average}
- Quick and correct. Neha is a little proud. {look neha}
Kiran: Good. So what do I tell this man? {table 📱😠}
@scene home | Raju, customer
- Raju buys shoes on his phone. A small circle turns. {sign ⭕ Please wait …}
Raju: One. Two. Three. Four.
Raju: No, thank you. {sign ❌ He closes the page}
@scene desk | Kiran, SRE lead ; Neha, candidate
- Her number is still right. And it doesn't help him. {look neha}
@bars Out of 10,000 customers | Most = 50 = 50 ms | Some = 150 = 150 ms | +150 people = 4050 = 4 s
- Most customers wait 50 milliseconds, and some wait 150. {hot 1}
- But 150 people wait about four seconds. {show 3} {hot 3}
- Mix them all, and you get 120. Nobody here waited 120! {num 120 | the wait that nobody had}
@decide Kiran asks for a better number | ⏱️
- Now you. You sit on Neha's chair. Which number do you say?
A The average, but every hour = Then you have 24 numbers that hide Raju. B is better: the time of the slowest few.
B* The time of the slowest few = Good choice! Now you see the people who leave.
C The fastest time = That's nice on a poster, but Raju is still waiting. B is better: the time of the slowest few.
@scene desk | Kiran, SRE lead ; Neha, candidate
Neha: 99 of 100 customers are faster than this number. It's called p99. {sign p99: about 4 seconds}
Kiran: And at night, with ten customers?
Neha: Then it jumps up and down. I'd look at more hours together.
- Kiran takes her pen. It's the first thing that she writes down. {table 📝} {rule Don't ask the average. | Ask who waits longest.}
@lesson 🌶️ | The average can be right. | It hides the people who wait. | Who got the chili plate?
r: The average can be right, and help nobody.
j: So I ask who waits longest, and I find Raju.
p: And I need a glass of water. That plate was mine! {hop thing}
- On the page, sixteen questions wait. And behind each one, there's a second one.
`);
