LabFilm.kit("messaging-interview-production", `
# messaging-interview-production | 🚲 | Pump, ride, / and pump again
@title 🚲 💨
- The tyre is flat, so you pump. After a few metres it's flat again. So you pump. {hop 1}
@scene desk | Meera, CTO ; Rohan, candidate
Meera: Payments from last week have failed. They wait in a side queue. {sign 10,000 failed messages}
Meera: What do you do with them?
Rohan: There's a button for that. I send them all again. {table 🔘}
Meera: All right. Let's press it. {hop meera}
@map s 📥 Side queue > w 👷 Worker > p 💳 PayGate
- All of them go back at once. {s>w all}
- But the old mistake is still in the worker. They fail again. {no w} {w>s failed}
- And now? As many as before. {num 10,000 | failed messages, again} {shake s}
@stall
j: But the button was there! So why didn't it help?
p: My pump works very well too. Only the hole was happy. {table 🚲🕳️}
@decide The mistake is repaired. The payments wait | 🔧
- Now you. The worker is repaired. But the payments are from last week. What do you do?
A Send them all at once = Some of these orders are cancelled by now. You'd take the money anyway. B is better: check, then try 10.
B* Check them, then try 10 = Good choice! You ask which orders are still wanted. And 10 messages show you if the repair works.
C Delete them, they're old = Then some orders are never paid, and nobody decided that. B is better: check, then try 10.
@place | 🔧 Repair | +❓ Still wanted? | +🔟 Try 10 | +🐢 Small groups
- So, first find the hole. Why did they fail? {hot 1}
- Then look at each order. Does the customer still want it? {show 2}
- Send 10, and follow them to the end. {show 3}
- Then the others, in small groups. That's slow, and somebody must watch. {show 4}
@scene desk | Meera, CTO ; Rohan, candidate
Meera: Once more, please. What do you do with them? {sign 10,000 failed messages}
Rohan: I ask why they're there. The button can wait. {look rohan}
Meera: And when all of them are through?
Rohan: Then I write down what I sent, and who said yes. {rule First the hole, | then the air.}
@lesson 🚲 | Repair the cause first. | Try 10, then small groups. | A pump can't close a hole
r: Repair the cause, before you send anything again.
j: Try 10 first. Then the others, in small groups.
p: Today I walk. My shoes have holes too, but they don't need air! {hop thing}
- On the page, you find out why nobody should turn one number up to 100.
`);
