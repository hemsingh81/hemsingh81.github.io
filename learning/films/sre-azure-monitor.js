LabFilm.kit("sre-azure-monitor", `
# sre-azure-monitor | 🔔 | The bell went out / with the rubbish
@title 📦 🔔
- You tidy the house, and one big old box goes out. So much space! But what was in it? {hop 1}
@scene office | Seema, cost analyst ; Manoj, platform engineer
Seema: Look at this before Vikram does. The bill for our logs! {sign 📈 3.1 times month 1}
Manoj: This table is huge. And nobody ever opens it. {table 🗄️}
Manoj: Friday, 17:30. I've moved it to a cheaper place! {sign Friday 17:30, much cheaper}
- He goes home pleased. No screen gave him a warning. {look manoj}
@map a 📝 Payouts > b 🗄️ Table > c 🔔 Alarm
- But somebody did read that table. An alarm, day and night. {a>b notes} {b>c all fine?}
- In the cheap place, alarms can't read. {cut b>c} {no c}
@time Fri 17:30 🗄️ Moved | +Tue 01:10 📄 Sent back | +Tue 03:00 🔕 No alarm | +Tue 07:40 📧 Emails
- On Tuesday night, a bank sends back 312 payouts. {show 2} {hot 2}
- At three, the bell should ring. {show 3}
- In the morning, the shops write: where's our money? {show 4} {shake 4}
@decide The alarm can't read its table | 🔔
- Now you. A table may move only once a week. So the way back is closed until Friday. What do you do?
A Wait until Friday = Then nobody watches the banks for days. B is better: copy the few rows that the alarm needs.
B* Copy the few rows it needs = Good choice! A small table for the alarm, and the big one stays cheap. By lunchtime, the alarm can read again.
C Switch the alarm off = It's quiet already, and that's the problem. B is better: copy the few rows that it needs.
@stall
p: I have 20 old boxes. How do I know which one has the bell? {table 📦📦🔔}
r: Write on each box who needs it. They did that with every table. {sign Who reads this?}
@scene office | Vikram, CTO ; Seema, cost analyst
Vikram: Two thirds cheaper! And what can't we see any more? {sign 🧾 Bill: 310 before, 105 now}
Seema: Nothing that anybody ever opened. {hop seema}
- First ask who reads it. {rule First ask who reads it, | then look at the price.}
@lesson 🔔 | Big doesn't mean useless. | An alarm is a reader too. | Look inside the box first
r: A big table isn't a useless table.
j: And an alarm is a reader too. It just never complains!
p: Now I know why nobody visits me. My doorbell was in that box! {hop thing}
- On the page, you find out in six steps what makes a bill grow.
`);
