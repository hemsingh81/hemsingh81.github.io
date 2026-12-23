LabFilm.kit("sre-pillars", `
# sre-pillars | 🐈 | A crash at night. / Was it the cat?
@title 💥 🐈
- Crash! In the middle of the night. Which room? What broke? And where is the cat? {hop 1}
@stall
r: One night, our payments stopped for 45 minutes. {sign ⏱️ 45 minutes}
r: Fifteen people were on the call. Nobody could say where it was stuck. {sign ❓ But where?}
j: We had many numbers! Everything was measured.
p: You heard the crash. But did you look into the rooms? {table 🐈🏺}
@map a 📈 Metric > b 🧵 Trace > c 📝 Log > d 🔬 Profile
- There are four kinds of signals. A metric is a number over time. It tells you: something's wrong. {hot a}
- A trace follows one request. It shows the room. {a>b where?} {hot b}
- A log says what happened there. A profile shows which code takes the time. {b>c what?} {c>d which code?}
@place 📈 One number | +🏷️ Few labels | +🤯 Many labels
- A number is cheap. That's why it's good for alarms. {ok 1}
- With a few labels, like the country, it's still cheap. {show 2} {ok 2}
- But with a label for every customer, one number becomes thousands. {show 3} {shake 3}
@decide You want to find one customer's payment | 🧑
- Now you. You need the customer's number somewhere. Where do you put it?
A As a label on the metric = Each new customer makes new numbers to store. B is better: put it in the trace.
B* In the trace = Good choice! There, each request has its own record, and you can search it.
C Nowhere = Then you can't help this customer. B is better: put it in the trace.
@compare 🔎 All four | 🧾 It costs
- Together they tell the whole story, joined by one trace ID. {left The whole story} {left One ID joins them}
- But every signal costs money, so give each one its own job. {right All data costs money} {right One job for each}
- Remember this. {rule Metrics say that, traces say where, | logs say what.}
@lesson 🐈 | Each signal has its own job. | One ID joins them all. | It was the cat
r: Each signal has its own job.
j: And I go from the alarm to the room, and then to the broken thing.
p: It was the cat. It's always the cat. But now I can prove it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
