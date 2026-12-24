LabFilm.kit("sre-pillars", `
# sre-pillars | 🐈 | A crash at night. / Was it the cat?
@title 💥 🐈
- Crash! Something broke in the dark. But what? And in which room? {hop 1}
@stall
p: I heard it too! I ran to the kitchen. Wrong room. {table 🏺🐈}
r: We had a night like that. Fifteen people ran to fifteen rooms.
@scene control night | Manoj, platform engineer ; Pankaj, head of operations ; Anjali, on-call engineer
- Half of the payments fail. Fifteen people are on the call. {sign 🕒 03:15}
Manoj: My servers are fine. All green. {sign 🟢🟢🟢}
Pankaj: So who owns checkout, from start to end?
- He asks three times. Nobody answers. {look pankaj}
@scene control night | Anjali, on-call engineer ; Amit, backend engineer
- 03:27. Amit joins late and reads the chat. {sign 🕞 03:27}
Amit: I changed a setting at 02:44. Could that be it? {look amit}
- Silence. {dark}
- That's it. And his quiet sentence ends the night. {dark off} {hop amit}
@bars Minutes that night | Asking where = 18 = 18 | +Repair = 2 = 2
- They asked "where?" for 18 minutes. {hot 1}
- The repair took two. {show 2} {hot 2}
@map a 📈 Metric > b 🧵 Trace > c 📝 Log
- A metric is a number over time. It says: something's wrong. {hot a}
- A trace follows one payment, step by step. It shows the room. {a>b where?} {hot b}
- A log tells you what broke there. {b>c what?} {hot c}
- All three carry the same ID, so you can walk from one to the next. {rule Metrics say that, traces say where, | logs say what.}
@decide One shop asks about its payments | 🛍️
- Now you. You must find this one shop again. Where do you write its number?
A On the metric = Every shop makes new numbers to store. C is better: write it in the trace.
B Nowhere = Then you can't help this shop. C is better: write it in the trace.
C* In the trace = Good choice! Every payment has its own record there, and you can search it.
@scene office | Anjali, on-call engineer ; Amit, backend engineer
- Later, they ask the same question again, with the new data. {sign ❓ Where is it stuck?}
Amit: There. The payments wait in line, since my change. {sign ⏱️ Under a minute}
@lesson 🐈 | Each signal has one job. | One ID joins them all. | It was the cat
r: Each signal has its own job.
j: And one ID takes me from the alarm to the right room.
p: It was the cat. It's always the cat. Now I can prove it! {hop thing}
- On the page, one small label turns off the only useful screen.
`);
