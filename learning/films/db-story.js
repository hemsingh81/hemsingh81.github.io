LabFilm.kit("db-story", `
# db-story | 🏟️ | A bigger stadium, / one man at the gate
@title 🏟️ ✍️
- The new stadium has more seats. But one man writes down every name at the gate. {hop 2}
@stall
r: Friday, 20:00. ShopScale starts its big sale. By 20:03, something is full. {sign 20:03, something is full}
j: The processor?
r: No, that had time. Still, they bought a bigger server. {sign A bigger server!}
p: And the man at the gate? Did he get faster? {table 🏟️✍️}
@map s 🛒 Shoppers > d 🗄️ Database > l 📒 Log
- Orders jumped from 40 to 900 per second. {s>d orders} {before 40 per second} {after 900 per second}
- Before an order is safe, it must be written in the log. {d>l write} {hot l}
- The log is the database's diary, and it was completely full. {shake l} {num 100 | percent, the log}
- So every order stood in this one queue. {no s}
@place | 🖥️ Server | +🖥️ Bigger server | 📒 Same queue
- At 20:22 they said yes to a bigger server. {hot 1}
- It helped a little. Then it was slow again. {show 2} {shake 3}
- The seats were not the problem. The gate was. {hot 3} {rule Slow, but not busy? | Ask what it waits for.}
@decide It's slow, but the processor has time | 🐌
- Now you. The shop is slow, but the processor has time. What do you do first?
A Buy an even bigger one = You pay more, and the queue stays the same. B is better: look at what it waits for.
B* See what it waits for = Good choice! The database keeps a list of its waits. Here, most of it was the log.
C Tell the app to retry = Then even more orders come to the same gate. B is better: look at what it waits for.
@place | 📍 Where is it? | +⏱️ What waits? | +🧾 Who pays?
- After that night, the team wrote down three rules. Know where your data lives. {hot 1}
- Measure the waiting, don't guess. {cool 1} {show 2}
- And every faster read makes the writes pay. {show 3}
@lesson 🏟️ | Bigger isn't always faster. | Find the queue first. | Then spend money
r: A bigger server doesn't help every queue.
j: First I find out what it's waiting for. Then I spend money.
p: So buy the man at the gate a second pen! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
