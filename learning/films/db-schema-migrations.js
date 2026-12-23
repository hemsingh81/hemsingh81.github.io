LabFilm.kit("db-schema-migrations", `
# db-schema-migrations | 🪜 | The painter / in the shop door
@title 🪜 🎨 🚪
- The painter needs five seconds for your door. But he waits in the doorway, and nobody gets in. {hop 1}
@stall
r: A developer changed a table a little. The checkout stopped for 12 minutes. {sign 12 minutes, no checkout}
j: Then it was a very big change!
r: For the first five minutes, it did nothing at all. It only waited. {sign It only waited}
p: Like the painter at my cousin's shop. He stood in the door! {table 🪜🎨}
@map r 📊 Report > t 🗄️ Orders ; m 🎨 Change > t ; c 🛒 Checkout > t
- A long report is reading the table. That's no problem for the others. {r>t reading}
- Now the change comes. It needs the table for itself, so it waits. {m>t please} {hot m}
- And everybody after it must wait behind it. {c>t new order} {no c}
- Nobody was working much. One waiting change stopped them all. {shake m} {shake c}
@place | ⏱️ 3 seconds | +🚶 Go away | +🔁 Try again
- So tell the change how long it may wait. Three seconds, for example. {hot 1}
- No luck? Then it gives up, and the others go in. {cool 1} {show 2}
- A little later, it tries again. {show 3} {rule Not the size is dangerous, | but the waiting.}
@decide A new column name, and customers all day | 🏷️
- Now you. A busy table needs a new name for a column. The app uses it all day. What do you do?
A* New one beside the old = Good choice! Write to both, copy the old data in small steps, and remove the old one last.
B Rename it at once = Then the running app asks for a name that's gone. A is better: put the new one beside the old.
C Close the shop at night = Your customers would find a closed door, each time. A is better: put the new one beside the old.
@compare 👍 You get | 🧾 You pay
- You can go back at every step, except the last. {left A way back}
- But it takes several releases. A small, quiet table doesn't need it. {right More steps, more time}
@lesson 🪜 | Waiting blocks the others. | Wait 3 seconds, then go. | New beside old
r: A change that waits stops everybody behind it.
j: So it waits a short time, and new comes beside old.
p: And the painter? He comes back when the door is free! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
