LabFilm.kit("sre-interview-tier1", `
# sre-interview-tier1 | 🌶️ | All the chili / on one plate
@title 🌶️ 🍽️
- The cook puts all the chili on one plate. The others get none. On average, the food is perfect! {shake 1}
@stall
r: An interview question. The average time is fine, but customers complain. Why? {sign Average fine, customers angry?}
j: Perhaps the customers are wrong?
r: PulsePay's average was 120 milliseconds. That's very quick. {sign Average: 120 ms}
p: I put ten spoons of sugar in one cup, and none in nine. Is the average good? {table 🥤🥤🥤😖}
r: Exactly. Nobody drinks the average.
@place 😀 Most | 🙂 Some | 😡 A few
- Look at 10,000 payments. Most of them needed only 50 milliseconds. {bubble 1 50 ms}
- Some needed 150. That's still fast. {bubble 2 150 ms}
- But 1.5 in 100 people waited about 4 seconds. {bubble 3 4 seconds!} {shake 3}
- Mix all of them together, and the slow ones disappear. {sign Average: 120 ms, looks fine} {hide 3}
@map a 🛒 Payment > b ⚡ Cache > c 🗄️ Database
- Why were they slow? Most answers come from a quick store, the cache. {a>b quick}
- Sometimes the answer isn't there. Then the payment waits for the database. {b>c wait} {hot c}
@decide How do you measure waiting? | ⏱️
- Now you. You want to know if people wait too long. Which number do you watch?
A* The time of the slowest few = Good choice! Now you see the people who really wait, and often leave.
B The average = It mixes fast and slow, and looks healthy. A is better: look at the slowest few.
C The fastest one = That's nice for a poster, but it helps nobody. A is better: look at the slowest few.
@compare 🧮 Average | 📏 p99
- This number is called p99. 99 of 100 people are faster than that. {right 99 of 100 are faster}
- The average said 120 milliseconds. The p99 said about 4 seconds. {left 120 ms, all is fine} {right About 4 seconds}
- The price: you must store more than one number. And with few visitors, it jumps up and down. {right Jumps with few visitors}
- Don't ask how the average feels. Ask who waits longest. {rule Don't ask the average. | Ask who waits longest.}
@lesson 🌶️ | The average hides people. | p99 shows the slowest few. | Who got the chili plate?
r: The average hides the people who wait.
j: So I look at p99, and I find them.
p: And I'll find the cook. That chili plate was mine! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
