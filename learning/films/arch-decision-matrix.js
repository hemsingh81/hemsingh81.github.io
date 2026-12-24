LabFilm.kit("arch-decision-matrix", `
# arch-decision-matrix | 🔑 | 22 good keys, / one locked door
@title 🔑 🔑 🔑 🔒
- Ten tabs are open, and every one has a good answer. That's the trouble. {hop 1 2 3}
@scene desk | Neha, junior developer
- The design review starts at five. {sign 20 minutes left}
Neha: A queue? A cache? Both? {table 💻📝}
Neha: They all sound right. I'll just take all of them. {look neha}
@stall
p: I found a box with 22 keys. Which one is the best? {table 🔑🔑🔑}
r: For which door?
p: Ah. I forgot to look at the door. {sign 🚪 Which door?}
@scene desk | Neha, junior developer ; Arjun, cloud architect
Arjun: Close the tabs for a moment. What hurts?
Neha: The sales page for the organisers. It's so slow! {sign 📊 Slow sales page}
Arjun: And how many people look at it?
Neha: 40. Oh. Only 40. {look neha}
@map s 📊 Sales page > d 🗄️ Database
- The page asks again every five seconds. {s>d how many?}
- That makes 8 questions in a second. Not many! {num 8 | questions a second}
- But each time, the database counts every sold seat again. {hot d} {shake d}
@decide 40 people, one slow sum | 📊
- Now you. What do you give this page?
A* A small table with the sum = Good choice! Each sale adds itself to the sum. Nobody counts again.
B A queue before the database = Then the answers come later, and it still counts every seat. A is better: keep the sum ready.
C All 22, to be safe = Then you pay for all 22, and one was enough. A is better: keep the sum ready.
@compare ⚡ A cache | 📨 A queue
- A cache is fast, but the answer can be old. {left Fast answers} {left Maybe a little old}
- A queue keeps things calm, but people wait. {right Calm in the rush} {right People wait}
- Good keys, both. But for other doors. {rule First the door, | then the key.}
@scene desk | Neha, junior developer ; Arjun, cloud architect
- Five o'clock. Neha closes nine tabs. {sign 17:00}
Arjun: And what does your table cost us?
Neha: A little more work with every sale. I wrote it down! {hop neha}
@lesson 🔑 | Say what hurts. | Say the gain and the price. | Then choose the pattern
r: First, say what hurts.
j: Then say what you gain, and what you pay.
p: I still have 22 keys. And my stall has no door! {hop thing}
- Now open the table. Find your own trouble, and read the price before you choose.
`);
