LabFilm.kit("db-schema-migrations", `
# db-schema-migrations | 🪜 | The painter / in the shop door
@title 🪜 🎨 🚪
- The painter needs five seconds for your door. But first he waits, right in the doorway. {hop 1}
@time 14:05 ▶️ One line | +14:06 🥪 Sandwich | +14:09 ⏳ 1,800 wait | +14:17 🛑 Stopped
- A quiet Tuesday. The release tool writes one line: a small change is running. {hot 1}
- One minute later, Kiran's phone rings. She puts her sandwich down. {show 2} {cool 1} {hot 2}
- Soon, 1,800 connections wait. Nobody can order. {show 3} {cool 2}
- For twelve minutes. {show 4}
@scene office | Kiran, on-call lead ; Rahul, database expert
Kiran: The database has almost nothing to do. Look! {sign Processor: 12 percent}
Kiran: So who is stopping us?
Rahul: Somebody who isn't working. Somebody who waits. {look rahul}
@map r 📊 Report > t 🗄️ Orders ; m 🔧 Change > t ; c 🛒 Checkout > t
- A long report reads the table. The checkout works next to it, no problem. {r>t reading} {c>t order}
- The change needs the table for itself. So it waits. {m>t alone, please} {hot m}
- And everybody who comes later waits behind it. {no c} {shake c}
@stall
p: Like the painter at my cousin's shop. He waited in the door! {table 🪜🎨}
r: So give him a limit. After three seconds, he goes, and comes back later.
@bars How long everybody waits | No limit = 100 = 5 minutes | +With a limit = 1 = 3 seconds
- That Tuesday, the change waited five minutes for its turn. {hot 1}
- With a limit, it's only three seconds. {show 2} {cool 1} {hot 2}
- So the danger was not only the work. It was the queue. {rule A change that waits | stops everybody behind it.}
@decide A new column name, two billion rows | 🏷️
- Now you. The shop is open all day, and a column needs a new name. What do you do?
A* New one beside the old = Good choice! Write to both, copy the old rows in small steps, and remove the old one last.
B Rename it at once = Then the running app asks for a name that's gone. A is better: put the new one beside the old.
C Close the shop for a night = Your customers find a closed door, each time. A is better: put the new one beside the old.
@scene office | Kiran, on-call lead ; Rahul, database expert
Kiran: The new column name. When do we start? {table 🥪}
Rahul: We finished this morning. {sign ✅ Nobody noticed}
@lesson 🪜 | Waiting stops the others. | Wait 3 seconds, then go. | New beside old
r: Give every change a short limit for waiting.
j: And put the new thing beside the old one.
p: And the painter? He may come back when the door is free! {hop thing}
- On the page, you ask two questions before you change any table.
`);
