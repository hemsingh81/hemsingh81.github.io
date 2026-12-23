LabFilm.kit("sre-azure-monitor", `
# sre-azure-monitor | 🔔 | The bell went out / with the rubbish
@title 🔔 🗑️
- You clean the house to save space. One old box goes out. Inside it was the fire bell. {hop 1}
@stall
r: At PulsePay, the bill for logs grew. Logs are the notes that systems write. {sign 📈 3.1 times month 1}
j: Then put the notes somewhere cheaper!
r: Somebody did, on a Friday evening. One big table, which almost nobody read. {sign Friday 17:30, a cheaper place}
r: On Tuesday night, 312 payouts got stuck. And no alarm came. {sign 🔕 312 payouts wait}
p: Before I throw a box away, I look inside. Did he? {table 📦🔔}
@map a 📝 Notes > b 🗄️ Table > c 🔔 Alarm
- The notes go into a table. An alarm reads that table again and again. {a>b notes} {b>c all fine?}
- The cheap place only stores. Alarms can't read there. {cut b>c} {no c}
- And you can change the place only once a week. So there was no quick way back. {sign Change: once a week}
@decide A big table costs too much | 🗄️
- Now you. A big table is expensive, and few people open it. What do you do first?
A* Ask who reads it = Good choice! People read it, and alarms read it too. Then you choose the place.
B Move it tonight = Perhaps an alarm goes silent, and nobody notices. A is better: first ask who reads it.
C Delete it = Then the notes are gone when you need them. A is better: first ask who reads it.
@map a 📱 App > b 🚪 Rule > c 🗄️ Store
- So how do you save money? The cheapest note is the one you never store. {hot b}
- At the door stands a rule. It drops the noise, and lets the useful notes in. {a>b all notes} {b>c useful ones}
@compare 💰 You save | 🧾 It costs
- The bill gets smaller, and the alarms stay awake. {left A smaller bill} {left Alarms stay awake}
- But every table needs an owner, and every change needs a check. {right An owner per table} {right A check each time}
- Cut the noise at the door, and ask who reads the rest. {rule Cut the noise at the door, | and ask who reads the rest.}
@lesson 🔔 | Don't store the noise. | Ask who reads each table. | Look inside the box first
r: Don't store the noise. That's the cheapest way.
j: And before I move a table, I ask who reads it.
p: Good. And please bring the bell back. I smell smoke! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
